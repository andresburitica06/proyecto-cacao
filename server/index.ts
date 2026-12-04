/**
 * Punto de entrada del servidor API REST de AppCacao (Express + MySQL + JWT).
 * Conecta los routers por dominio, configura el manejo global de errores y ejecuta
 * las verificaciones de esquema al iniciar.
 */
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import type { RowDataPacket } from 'mysql2/promise';
import { pool } from './config';
import { ensureMarketHistoryTable } from './cacaoMarket';
import { ensureCultivationCalendarSchema } from './calendarSchema';
import { ensurePasswordRecoveryTable } from './passwordRecovery';
import authRoutes from './routes/authRoutes';
import assistantRoutes from './routes/assistantRoutes';
import calendarRoutes from './routes/calendarRoutes';
import fincasRoutes from './routes/fincasRoutes';
import cosechaInventarioRoutes from './routes/cosechaInventarioRoutes';
import ventasCajaRoutes from './routes/ventasCajaRoutes';

const app = express();
app.use(cors());
app.use(express.json());

// Routers por dominio
app.use(authRoutes);
app.use(assistantRoutes);
app.use(calendarRoutes);
app.use(fincasRoutes);
app.use(cosechaInventarioRoutes);
app.use(ventasCajaRoutes);

/** Middleware global de errores no controlados: registra el detalle y responde HTTP 500. */
app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
  console.error(error);
  if (res.headersSent) return next(error);
  res.status(500).json({ message: 'Error interno del servidor.' });
});

// -----------------------------------------------------------------------------
// Tareas idempotentes de inicialización de esquema al arrancar
// -----------------------------------------------------------------------------

const ensureWorkspaceStateTable = async () => {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS estado_aplicacion (
      clave VARCHAR(64) PRIMARY KEY,
      payload JSON NOT NULL,
      actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `);
};

const cleanupLegacyWorkspaceState = async () => {
  await pool.execute('DELETE FROM estado_aplicacion WHERE clave = ?', ['workspace_state']);
};

const ensureRecoleccionMalEstadoColumn = async () => {
  const [columns] = await pool.query<RowDataPacket[]>(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recolecciones'
       AND COLUMN_NAME = 'kilos_mal_estado' LIMIT 1`
  );
  if (columns.length === 0) {
    await pool.execute(
      'ALTER TABLE recolecciones ADD COLUMN kilos_mal_estado DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER kilos_seco_obtenidos'
    );
  }
};

const ensureBuyerOwnershipColumn = async () => {
  const [columns] = await pool.query<RowDataPacket[]>(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'clientes_compradores'
       AND COLUMN_NAME = 'id_usuario_registra' LIMIT 1`
  );
  if (columns.length === 0) {
    await pool.execute(
      'ALTER TABLE clientes_compradores ADD COLUMN id_usuario_registra BIGINT UNSIGNED NULL AFTER municipio'
    );
  }
};

const ensureDefaultAdmin = async () => {
  const [rows] = await pool.query<RowDataPacket[]>('SELECT id_usuario FROM usuarios WHERE rol = \'admin\' LIMIT 1');
  if (rows.length > 0) return;

  const adminCedula = (process.env.ADMIN_CEDULA || 'admin').trim();
  const initialPassword = (process.env.ADMIN_INITIAL_PASSWORD || '').trim();
  if (initialPassword.length < 8) {
    console.warn('[seguridad] No existe cuenta admin. Define ADMIN_INITIAL_PASSWORD (>= 8 caracteres) en .env una sola vez para crearla.');
    return;
  }

  const passwordHash = await bcrypt.hash(initialPassword, 12);
  await pool.execute(
    'INSERT INTO usuarios (cedula,nombre_completo,telefono,password_hash,rol) VALUES (?,?,?,?,\'admin\')',
    [adminCedula, 'Administrador ADSO', null, passwordHash]
  );
  console.info(`[seguridad] Cuenta admin '${adminCedula}' creada. Elimina ADMIN_INITIAL_PASSWORD de .env tras el primer arranque.`);
};

const ensureFincaPropietario = async () => {
  await pool.execute(`
    UPDATE fincas f
    INNER JOIN usuario_finca uf ON uf.id_finca = f.id_finca AND uf.rol_en_finca = 'propietario'
    INNER JOIN usuarios u ON u.id_usuario = uf.id_usuario
    SET f.propietario = u.nombre_completo
    WHERE f.propietario IS NULL OR TRIM(f.propietario) = ''
  `);
};

const startServer = async () => {
  await ensureWorkspaceStateTable();
  await ensureMarketHistoryTable(pool);
  await ensureCultivationCalendarSchema(pool);
  await ensurePasswordRecoveryTable(pool);
  await ensureBuyerOwnershipColumn();
  await ensureRecoleccionMalEstadoColumn();
  await ensureFincaPropietario();
  await cleanupLegacyWorkspaceState();
  await ensureDefaultAdmin();
  app.listen(Number(process.env.PORT || 3001), () =>
    console.log(`API lista en http://localhost:${process.env.PORT || 3001}/api`)
  );
};

startServer().catch((error) => {
  console.error(error);
  process.exit(1);
});
