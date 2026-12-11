/**
 * Configuración central del servidor: carga `.env`, valida variables obligatorias
 * y expone el pool de MySQL junto con `jwtSecret` y helpers de caja diaria.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Pool, type PoolClient } from 'pg';

const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  const envFile = fs.readFileSync(envPath, 'utf8');
  for (const line of envFile.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const equalsIndex = trimmed.indexOf('=');
    if (equalsIndex === -1) continue;
    const key = trimmed.slice(0, equalsIndex).trim();
    const rawValue = trimmed.slice(equalsIndex + 1).trim();
    const value = rawValue.replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = value;
  }
}

const required = ['DB_HOST', 'DB_NAME', 'DB_USER', 'JWT_SECRET'] as const;
for (const key of required) {
  if (!process.env[key]) throw new Error(`Falta ${key} en .env`);
}

export const jwtSecret = process.env.JWT_SECRET!.trim();
const weakJwtSecrets = new Set(['1234', 'secret', 'jwt_secret', 'cambia-esta-clave-por-una-larga-y-privada']);
if (jwtSecret.length < 32 || weakJwtSecrets.has(jwtSecret.toLowerCase())) {
  throw new Error('JWT_SECRET es débil o de ejemplo. Define una clave aleatoria de al menos 32 caracteres en .env.');
}

const dbHost = process.env.DB_HOST!.trim();
const dbPort = Number(process.env.DB_PORT || 5432);
const dbName = process.env.DB_NAME!.trim();
const dbUser = process.env.DB_USER!.trim();
const dbPassword = process.env.DB_PASSWORD ?? '';
const isLocalHost = dbHost === 'localhost' || dbHost === '127.0.0.1';

export const pool = process.env.DATABASE_URL?.trim()
  ? new Pool({
      connectionString: process.env.DATABASE_URL.trim(),
      max: 10,
      ssl: isLocalHost ? false : { rejectUnauthorized: false }
    })
  : new Pool({
      host: dbHost,
      port: dbPort,
      database: dbName,
      user: dbUser,
      password: dbPassword,
      max: 10,
      ssl: isLocalHost ? false : { rejectUnauthorized: false }
    });

type PgQueryable = Pick<Pool, 'query'> | Pick<PoolClient, 'query'>;

/** Obtiene o crea la caja diaria de una finca para la fecha dada y devuelve su `id_caja`. */
export const ensureDailyCaja = async (
  executor: PgQueryable,
  fincaId: number,
  fecha: string
): Promise<number> => {
  const upsertResult = await executor.query<{ id_caja: number }>(
    `INSERT INTO cajas_diarias (id_finca, fecha, saldo_inicial)
     VALUES ($1, $2, 0)
     ON CONFLICT (id_finca, fecha)
     DO UPDATE SET saldo_inicial = EXCLUDED.saldo_inicial
     RETURNING id_caja`,
    [fincaId, fecha]
  );

  if (upsertResult.rows[0]?.id_caja !== undefined) {
    return Number(upsertResult.rows[0].id_caja);
  }

  const cajaRows = await executor.query<{ id_caja: number }>(
    'SELECT id_caja FROM cajas_diarias WHERE id_finca = $1 AND fecha = $2 LIMIT 1',
    [fincaId, fecha]
  );
  return Number(cajaRows.rows[0].id_caja);
};
