/**
 * Configuración central del servidor: carga `.env`, valida variables obligatorias
 * y expone el pool de MySQL junto con `jwtSecret` y helpers de caja diaria.
 */
import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import type { RowDataPacket } from 'mysql2/promise';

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

export const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  waitForConnections: true,
  connectionLimit: 10
});

/** Obtiene o crea la caja diaria de una finca para la fecha dada y devuelve su `id_caja`. */
export const ensureDailyCaja = async (
  executor: Pick<mysql.Pool, 'execute'>,
  fincaId: number,
  fecha: string
): Promise<number> => {
  await executor.execute(
    `INSERT INTO cajas_diarias (id_finca,fecha,saldo_inicial) VALUES (?,?,0)
     ON DUPLICATE KEY UPDATE saldo_inicial=saldo_inicial`,
    [fincaId, fecha]
  );
  const [cajaRows] = await executor.execute<RowDataPacket[]>(
    'SELECT id_caja FROM cajas_diarias WHERE id_finca=? AND fecha=? LIMIT 1',
    [fincaId, fecha]
  );
  return Number(cajaRows[0].id_caja);
};
