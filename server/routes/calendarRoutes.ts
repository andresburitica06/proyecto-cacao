/**
 * Rutas del calendario de seguimiento del cultivo y sus alertas.
 */
import { pool } from '../config';
import { auth, canAccessFinca, createAsyncRouter } from '../middleware/auth';
import type { AuthRequest } from '../middleware/auth';

const router = createAsyncRouter();

const calendarLaborTypes = new Set([
  'siembra', 'abonado', 'fumigacion', 'poda', 'control_maleza', 'cosecha_estimada', 'otro'
]);

type CalendarRow = {
  id_evento?: number;
  id_finca?: number;
  id_zona?: number | null;
  estado?: string;
  [key: string]: unknown;
};

const isValidSqlDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const getCalendarEvent = async (eventId: number) => {
  const result = await pool.query<CalendarRow>(
    `SELECT c.*, z.nombre_zona
     FROM calendario_cultivo c
     LEFT JOIN zonas_cultivo z ON z.id_zona=c.id_zona
     WHERE c.id_evento=$1 LIMIT 1`,
    [eventId]
  );
  return result.rows[0] || null;
};

/** GET /api/calendario/alertas (debe declararse antes de /:idFinca) */
router.get('/api/calendario/alertas', auth, async (req: AuthRequest, res) => {
  const result = req.user!.rol === 'admin'
    ? await pool.query<CalendarRow>(
        `SELECT * FROM vw_calendario_alertas
         WHERE dias_restantes <= notificar_dias_antes
         ORDER BY proxima_fecha, titulo`
      )
    : await pool.query<CalendarRow>(
        `SELECT a.*
         FROM vw_calendario_alertas a
         INNER JOIN usuario_finca uf ON uf.id_finca = a.id_finca
         WHERE uf.id_usuario = $1 AND a.dias_restantes <= a.notificar_dias_antes
         ORDER BY a.proxima_fecha, a.titulo`,
        [req.user!.id]
      );
  res.json(result.rows);
});

/** GET /api/calendario/:idFinca */
router.get('/api/calendario/:idFinca', auth, async (req: AuthRequest, res) => {
  const fincaId = Number(req.params.idFinca);
  if (!Number.isInteger(fincaId) || fincaId <= 0) return res.status(400).json({ message: 'Finca inválida.' });
  if (!(await canAccessFinca(req, fincaId))) return res.status(404).json({ message: 'Finca no encontrada.' });

  const result = await pool.query<CalendarRow>(
    `SELECT c.*, z.nombre_zona
     FROM calendario_cultivo c
     LEFT JOIN zonas_cultivo z ON z.id_zona=c.id_zona
     WHERE c.id_finca=$1
     ORDER BY c.proxima_fecha, c.titulo`,
    [fincaId]
  );
  res.json(result.rows);
});

/** GET /api/calendario/alertas/:idFinca */
router.get('/api/calendario/alertas/:idFinca', auth, async (req: AuthRequest, res) => {
  const fincaId = Number(req.params.idFinca);
  if (!Number.isInteger(fincaId) || fincaId <= 0) return res.status(400).json({ message: 'Finca inválida.' });
  if (!(await canAccessFinca(req, fincaId))) return res.status(404).json({ message: 'Finca no encontrada.' });

  const result = await pool.query<CalendarRow>(
    `SELECT * FROM vw_calendario_alertas
     WHERE id_finca=$1 AND dias_restantes <= notificar_dias_antes
     ORDER BY proxima_fecha, titulo`,
    [fincaId]
  );
  res.json(result.rows);
});

/** POST /api/calendario */
router.post('/api/calendario', auth, async (req: AuthRequest, res) => {
  const body = req.body as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ message: 'Los datos de la labor no son válidos.' });
  }

  const fincaId = Number(body.id_finca);
  const zonaId = body.id_zona === null || body.id_zona === undefined || body.id_zona === ''
    ? null
    : Number(body.id_zona);
  const title = typeof body.titulo === 'string' ? body.titulo.trim() : '';
  const laborType = typeof body.tipo_labor === 'string' && calendarLaborTypes.has(body.tipo_labor)
    ? body.tipo_labor
    : null;
  const plantingDate: string | null = typeof body.fecha_siembra === 'string' && body.fecha_siembra !== ''
    ? body.fecha_siembra
    : null;
  const startDate = typeof body.fecha_inicio === 'string' ? body.fecha_inicio : '';
  const frequency = body.frecuencia_dias === null || body.frecuencia_dias === undefined || body.frecuencia_dias === ''
    ? null
    : Number(body.frecuencia_dias);
  const notifyDays = body.notificar_dias_antes === undefined ? 1 : Number(body.notificar_dias_antes);
  const notesValue = body.notas;
  if (notesValue !== null && notesValue !== undefined && typeof notesValue !== 'string') {
    return res.status(400).json({ message: 'Las notas no son válidas.' });
  }
  const notes: string | null = typeof notesValue === 'string' ? notesValue : null;

  if (!Number.isInteger(fincaId) || fincaId <= 0) return res.status(400).json({ message: 'Selecciona una finca válida.' });
  if (zonaId !== null && (!Number.isInteger(zonaId) || zonaId <= 0)) return res.status(400).json({ message: 'Selecciona una zona válida.' });
  if (!(await canAccessFinca(req, fincaId))) return res.status(404).json({ message: 'Finca no encontrada.' });
  if (!title || title.length > 150) return res.status(400).json({ message: 'El título es obligatorio y no debe superar 150 caracteres.' });
  if (!laborType) return res.status(400).json({ message: 'El tipo de labor no es válido.' });
  if (!isValidSqlDate(startDate)) return res.status(400).json({ message: 'La fecha de inicio no es válida.' });
  if (plantingDate !== null && !isValidSqlDate(plantingDate)) return res.status(400).json({ message: 'La fecha de siembra no es válida.' });
  if (frequency !== null && (!Number.isInteger(frequency) || frequency < 1 || frequency > 65535)) {
    return res.status(400).json({ message: 'La frecuencia debe ser un número entero entre 1 y 65535 días.' });
  }
  if (!Number.isInteger(notifyDays) || notifyDays < 0 || notifyDays > 255) {
    return res.status(400).json({ message: 'Los días de aviso deben ser un número entre 0 y 255.' });
  }
  if (zonaId !== null) {
    const zones = await pool.query(
      'SELECT id_zona FROM zonas_cultivo WHERE id_zona=$1 AND id_finca=$2 AND activa=TRUE LIMIT 1',
      [zonaId, fincaId]
    );
    if (zones.rowCount === 0) return res.status(400).json({ message: 'La zona seleccionada no pertenece a la finca.' });
  }

  const inserted = await pool.query<{ id_evento: number }>(
    `INSERT INTO calendario_cultivo
       (id_finca,id_zona,id_usuario_registra,titulo,tipo_labor,fecha_siembra,fecha_inicio,frecuencia_dias,proxima_fecha,notificar_dias_antes,estado,notas)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$7,$9,'pendiente',$10)
     RETURNING id_evento`,
    [fincaId, zonaId, req.user!.id, title, laborType, plantingDate, startDate, frequency, notifyDays, notes]
  );
  const event = await getCalendarEvent(Number(inserted.rows[0].id_evento));
  return res.status(201).json(event);
});

/** PATCH /api/calendario/:idEvento/completar */
router.patch('/api/calendario/:idEvento/completar', auth, async (req: AuthRequest, res) => {
  const eventId = Number(req.params.idEvento);
  if (!Number.isInteger(eventId) || eventId <= 0) return res.status(400).json({ message: 'Labor inválida.' });
  const events = await pool.query<CalendarRow>(
    'SELECT id_finca,estado FROM calendario_cultivo WHERE id_evento=$1 LIMIT 1',
    [eventId]
  );
  const event = events.rows[0];
  if (!event || !(await canAccessFinca(req, Number(event.id_finca)))) {
    return res.status(404).json({ message: 'Labor no encontrada.' });
  }
  if (event.estado !== 'pendiente') return res.status(409).json({ message: 'Esta labor ya no está pendiente.' });

  const result = await pool.query(
    `UPDATE calendario_cultivo
     SET proxima_fecha=CASE
           WHEN frecuencia_dias IS NOT NULL AND frecuencia_dias > 0
             THEN proxima_fecha + frecuencia_dias * INTERVAL '1 day'
           ELSE proxima_fecha
         END,
         estado=CASE
           WHEN frecuencia_dias IS NOT NULL AND frecuencia_dias > 0 THEN 'pendiente'
           ELSE 'completado'
         END
     WHERE id_evento=$1 AND estado='pendiente'`,
    [eventId]
  );
  if (result.rowCount === 0) return res.status(409).json({ message: 'La labor ya fue actualizada.' });
  return res.json(await getCalendarEvent(eventId));
});

/** DELETE /api/calendario/:idEvento */
router.delete('/api/calendario/:idEvento', auth, async (req: AuthRequest, res) => {
  const eventId = Number(req.params.idEvento);
  if (!Number.isInteger(eventId) || eventId <= 0) return res.status(400).json({ message: 'Labor inválida.' });
  const events = await pool.query<CalendarRow>(
    'SELECT id_finca FROM calendario_cultivo WHERE id_evento=$1 LIMIT 1',
    [eventId]
  );
  const event = events.rows[0];
  if (!event || !(await canAccessFinca(req, Number(event.id_finca)))) {
    return res.status(404).json({ message: 'Labor no encontrada.' });
  }
  await pool.query('DELETE FROM calendario_cultivo WHERE id_evento=$1', [eventId]);
  return res.status(204).send();
});

export default router;
