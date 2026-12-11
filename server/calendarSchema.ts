import type { Pool } from 'pg';

export async function ensureCultivationCalendarSchema(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS calendario_cultivo (
      id_evento BIGSERIAL PRIMARY KEY,
      id_finca BIGINT NOT NULL,
      id_zona BIGINT NULL,
      id_usuario_registra BIGINT NULL,
      titulo VARCHAR(150) NOT NULL,
      tipo_labor VARCHAR(30) NOT NULL DEFAULT 'otro'
        CHECK (tipo_labor IN ('siembra', 'abonado', 'fumigacion', 'poda', 'control_maleza', 'cosecha_estimada', 'otro')),
      fecha_siembra DATE NULL,
      fecha_inicio DATE NOT NULL,
      frecuencia_dias SMALLINT NULL CHECK (frecuencia_dias IS NULL OR frecuencia_dias >= 0),
      proxima_fecha DATE NOT NULL,
      notificar_dias_antes SMALLINT NOT NULL DEFAULT 1 CHECK (notificar_dias_antes >= 0),
      estado VARCHAR(20) NOT NULL DEFAULT 'pendiente'
        CHECK (estado IN ('pendiente', 'completado', 'omitido')),
      notas TEXT NULL,
      creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (id_finca) REFERENCES fincas(id_finca) ON DELETE CASCADE,
      FOREIGN KEY (id_zona) REFERENCES zonas_cultivo(id_zona) ON DELETE SET NULL,
      FOREIGN KEY (id_usuario_registra) REFERENCES usuarios(id_usuario) ON DELETE SET NULL
    )
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_calendario_finca_fecha
    ON calendario_cultivo (id_finca, proxima_fecha)
  `);

  await pool.query(`
    CREATE OR REPLACE VIEW vw_calendario_alertas AS
    SELECT
      c.id_evento,
      c.id_finca,
      f.nombre AS finca_nombre,
      c.id_zona,
      z.nombre_zona,
      c.titulo,
      c.tipo_labor,
      c.fecha_siembra,
      c.frecuencia_dias,
      c.proxima_fecha,
      c.notificar_dias_antes,
      c.estado,
      c.notas,
      (c.proxima_fecha - CURRENT_DATE) AS dias_restantes,
      CASE
        WHEN (c.proxima_fecha - CURRENT_DATE) < 0 THEN 'atrasada'
        WHEN (c.proxima_fecha - CURRENT_DATE) = 0 THEN 'hoy'
        WHEN (c.proxima_fecha - CURRENT_DATE) = 1 THEN 'manana'
        ELSE 'proxima'
      END AS prioridad_alerta
    FROM calendario_cultivo c
    INNER JOIN fincas f ON f.id_finca = c.id_finca
    LEFT JOIN zonas_cultivo z ON z.id_zona = c.id_zona
    WHERE c.estado = 'pendiente' AND f.activa = TRUE
  `);
}
