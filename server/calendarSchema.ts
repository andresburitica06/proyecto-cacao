import type mysql from 'mysql2/promise';

export async function ensureCultivationCalendarSchema(pool: mysql.Pool): Promise<void> {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS calendario_cultivo (
      id_evento BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      id_finca BIGINT UNSIGNED NOT NULL,
      id_zona BIGINT UNSIGNED NULL,
      id_usuario_registra BIGINT UNSIGNED NULL,
      titulo VARCHAR(150) NOT NULL,
      tipo_labor ENUM('siembra', 'abonado', 'fumigacion', 'poda', 'control_maleza', 'cosecha_estimada', 'otro') NOT NULL DEFAULT 'otro',
      fecha_siembra DATE NULL,
      fecha_inicio DATE NOT NULL,
      frecuencia_dias SMALLINT UNSIGNED NULL,
      proxima_fecha DATE NOT NULL,
      notificar_dias_antes TINYINT UNSIGNED NOT NULL DEFAULT 1,
      estado ENUM('pendiente', 'completado', 'omitido') NOT NULL DEFAULT 'pendiente',
      notas TEXT NULL,
      creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_calendario_finca_fecha (id_finca, proxima_fecha),
      FOREIGN KEY (id_finca) REFERENCES fincas(id_finca) ON DELETE CASCADE,
      FOREIGN KEY (id_zona) REFERENCES zonas_cultivo(id_zona) ON DELETE SET NULL,
      FOREIGN KEY (id_usuario_registra) REFERENCES usuarios(id_usuario) ON DELETE SET NULL
    ) ENGINE=InnoDB
  `);

  await pool.execute(`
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
      DATEDIFF(c.proxima_fecha, CURDATE()) AS dias_restantes,
      CASE
        WHEN DATEDIFF(c.proxima_fecha, CURDATE()) < 0 THEN 'atrasada'
        WHEN DATEDIFF(c.proxima_fecha, CURDATE()) = 0 THEN 'hoy'
        WHEN DATEDIFF(c.proxima_fecha, CURDATE()) = 1 THEN 'manana'
        ELSE 'proxima'
      END AS prioridad_alerta
    FROM calendario_cultivo c
    INNER JOIN fincas f ON f.id_finca = c.id_finca
    LEFT JOIN zonas_cultivo z ON z.id_zona = c.id_zona
    WHERE c.estado = 'pendiente' AND f.activa = 1
  `);
}
