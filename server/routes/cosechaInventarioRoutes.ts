/**
 * Rutas de recolecciones (cosechas) e inventario de cacao en bodega.
 */
import { pool } from '../config';
import { auth, canAccessFinca, createAsyncRouter } from '../middleware/auth';
import type { AuthRequest } from '../middleware/auth';

const router = createAsyncRouter();

/** GET /api/recolecciones */
router.get('/api/recolecciones', auth, async (req: AuthRequest, res) => {
  const fincaId = req.query.fincaId ? Number(req.query.fincaId) : null;
  let sql: string;
  let params: (string | number)[];
  if (req.user!.rol === 'admin') {
    sql = fincaId
      ? 'SELECT * FROM recolecciones WHERE id_finca=$1 ORDER BY fecha_recoleccion DESC,id_recoleccion DESC'
      : 'SELECT * FROM recolecciones ORDER BY fecha_recoleccion DESC,id_recoleccion DESC';
    params = fincaId ? [fincaId] : [];
  } else {
    sql = fincaId
      ? `SELECT r.* FROM recolecciones r INNER JOIN usuario_finca uf ON uf.id_finca=r.id_finca
         WHERE r.id_finca=$1 AND uf.id_usuario=$2 ORDER BY r.fecha_recoleccion DESC,r.id_recoleccion DESC`
      : `SELECT r.* FROM recolecciones r INNER JOIN usuario_finca uf ON uf.id_finca=r.id_finca
         WHERE uf.id_usuario=$1 ORDER BY r.fecha_recoleccion DESC,r.id_recoleccion DESC`;
    params = fincaId ? [fincaId, req.user!.id] : [req.user!.id];
  }
  const result = await pool.query(sql, params);
  res.json(result.rows);
});

/** POST /api/recolecciones */
router.post('/api/recolecciones', auth, async (req: AuthRequest, res) => {
  const body = req.body;
  const kilosBaba = Number(body.kilosBaba);
  if (!Number.isInteger(Number(body.fincaId)) || kilosBaba <= 0) {
    return res.status(400).json({ message: 'Finca y kilos válidos son obligatorios.' });
  }
  if (!(await canAccessFinca(req, Number(body.fincaId)))) {
    return res.status(403).json({ message: 'No tienes acceso a esta finca.' });
  }
  const fincaResult = await pool.query<{
    nombre: string;
    propietario: string | null;
    municipio: string;
    vereda: string | null;
    hectareas_total: number;
    hectareas_cacao: number;
  }>(
    'SELECT nombre, propietario, municipio, vereda, hectareas_total, hectareas_cacao FROM fincas WHERE id_finca = $1 AND activa = TRUE LIMIT 1',
    [Number(body.fincaId)]
  );
  const finca = fincaResult.rows[0];
  const isFilled = (v: unknown) => {
    const t = String(v ?? '').trim().toLowerCase();
    return Boolean(t) && t !== 'por completar' && t !== 'sin propietario';
  };
  if (
    !finca || !isFilled(finca.nombre) || !isFilled(finca.propietario) ||
    !isFilled(finca.municipio) || !isFilled(finca.vereda) ||
    Number(finca.hectareas_total) <= 0 || Number(finca.hectareas_cacao) <= 0
  ) {
    return res.status(400).json({ message: 'Debes completar todos los datos de la finca (propietario, municipio, vereda y hectáreas) antes de registrar una cosecha.' });
  }
  const result = await pool.query<{ id_recoleccion: number }>(
    `INSERT INTO recolecciones
     (id_finca,id_zona,id_usuario_registra,fecha_recoleccion,kilos_baba,rendimiento_estimado_seco,kilos_seco_obtenidos,kilos_mal_estado,estado_proceso,tecnificada,jornales_utilizados,responsable,notas)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING id_recoleccion`,
    [Number(body.fincaId), body.zonaId ? Number(body.zonaId) : null, req.user!.id, body.fecha || new Date().toISOString().slice(0, 10),
     kilosBaba, Number(body.rendimientoEstimadoSeco ?? kilosBaba), Number(body.kilosSecoObtenidos ?? kilosBaba), Math.max(0, Number(body.kilosMalEstado || 0)),
     body.estadoProceso || 'baba', Boolean(body.tecnificada), Number(body.jornalesUtilizados || 0),
     body.responsable || 'Propietario', body.notas || null]
  );
  const kilosListos = Number(body.kilosSecoObtenidos ?? kilosBaba);
  const kilosMalEstado = Math.max(0, Number(body.kilosMalEstado || 0));
  if (kilosListos > 0) {
    await pool.query(
      `INSERT INTO inventarios
       (id_finca,codigo_tipo_producto,nombre_producto,estado_calidad,cantidad_recolectada_kg,cantidad_vendida_kg,cantidad_kg,precio_ref_kg,ubicacion_bodega)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (id_finca,codigo_tipo_producto,estado_calidad,ubicacion_bodega)
       DO UPDATE SET cantidad_recolectada_kg=inventarios.cantidad_recolectada_kg+EXCLUDED.cantidad_recolectada_kg,
                     cantidad_kg=inventarios.cantidad_kg+EXCLUDED.cantidad_kg`,
      [Number(body.fincaId), 'cacao_seco_premium', 'Cacao Seco Listo para Venta', 'buen_estado', kilosListos, 0, kilosListos, 0, 'Bodega principal']
    );
  }
  if (kilosMalEstado > 0) {
    await pool.query(
      `INSERT INTO inventarios
       (id_finca,codigo_tipo_producto,nombre_producto,estado_calidad,cantidad_recolectada_kg,cantidad_vendida_kg,cantidad_kg,precio_ref_kg,ubicacion_bodega)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (id_finca,codigo_tipo_producto,estado_calidad,ubicacion_bodega)
       DO UPDATE SET cantidad_recolectada_kg=inventarios.cantidad_recolectada_kg+EXCLUDED.cantidad_recolectada_kg,
                     cantidad_kg=inventarios.cantidad_kg+EXCLUDED.cantidad_kg`,
      [Number(body.fincaId), 'cacao_seco_corriente', 'Cacao en Mal Estado', 'mal_estado', kilosMalEstado, 0, kilosMalEstado, 0, 'Bodega principal']
    );
  }
  const rows = await pool.query('SELECT * FROM recolecciones WHERE id_recoleccion=$1', [result.rows[0].id_recoleccion]);
  res.status(201).json(rows.rows[0]);
});

/** PUT /api/recolecciones/:id */
router.put('/api/recolecciones/:id', auth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Cosecha inválida.' });
  const body = req.body || {};
  const kilosBaba = Number(body.kilosBaba);
  if (!Number.isFinite(kilosBaba) || kilosBaba <= 0) {
    return res.status(400).json({ message: 'Ingresa una cantidad válida de kilos.' });
  }
  const owned = await pool.query<{ id_finca: number }>(
    req.user!.rol === 'admin'
      ? 'SELECT id_finca FROM recolecciones WHERE id_recoleccion=$1 LIMIT 1'
      : `SELECT r.id_finca FROM recolecciones r INNER JOIN usuario_finca uf ON uf.id_finca=r.id_finca
         WHERE r.id_recoleccion=$1 AND uf.id_usuario=$2 LIMIT 1`,
    req.user!.rol === 'admin' ? [id] : [id, req.user!.id]
  );
  if (owned.rowCount === 0) return res.status(404).json({ message: 'Cosecha no encontrada.' });
  const result = await pool.query(
    `UPDATE recolecciones SET kilos_baba=$1,rendimiento_estimado_seco=$2,kilos_seco_obtenidos=$3,kilos_mal_estado=$4,estado_proceso=$5,tecnificada=$6,jornales_utilizados=$7,responsable=$8,notas=$9 WHERE id_recoleccion=$10`,
    [kilosBaba, Number(body.rendimientoEstimadoSeco || 0), body.kilosSecoObtenidos ?? null, Math.max(0, Number(body.kilosMalEstado || 0)),
     body.estadoProceso || 'baba', Boolean(body.tecnificada), Number(body.jornalesUtilizados || 0),
     body.responsable || 'Propietario', body.notas || null, id]
  );
  if (result.rowCount === 0) return res.status(404).json({ message: 'Cosecha no encontrada.' });
  const rows = await pool.query('SELECT * FROM recolecciones WHERE id_recoleccion=$1', [id]);
  res.json(rows.rows[0]);
});

/** GET /api/inventario */
router.get('/api/inventario', auth, async (req: AuthRequest, res) => {
  const result = req.user!.rol === 'admin'
    ? await pool.query('SELECT * FROM inventarios ORDER BY fecha_ultima_actualizacion DESC')
    : await pool.query(
        `SELECT i.* FROM inventarios i INNER JOIN usuario_finca uf ON uf.id_finca=i.id_finca
         WHERE uf.id_usuario=$1 ORDER BY i.fecha_ultima_actualizacion DESC`,
        [req.user!.id]
      );
  res.json(result.rows);
});

/** POST /api/inventario */
router.post('/api/inventario', auth, async (req: AuthRequest, res) => {
  const body = req.body;
  if (!(await canAccessFinca(req, Number(body.fincaId)))) {
    return res.status(403).json({ message: 'No tienes acceso a esta finca.' });
  }
  await pool.query(
    `INSERT INTO inventarios
     (id_finca,codigo_tipo_producto,nombre_producto,estado_calidad,cantidad_recolectada_kg,cantidad_vendida_kg,cantidad_kg,precio_ref_kg,ubicacion_bodega)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (id_finca,codigo_tipo_producto,estado_calidad,ubicacion_bodega)
     DO UPDATE SET nombre_producto=EXCLUDED.nombre_producto,
       cantidad_recolectada_kg=inventarios.cantidad_recolectada_kg+EXCLUDED.cantidad_recolectada_kg,
       cantidad_kg=inventarios.cantidad_kg+EXCLUDED.cantidad_kg,
       precio_ref_kg=EXCLUDED.precio_ref_kg`,
    [Number(body.fincaId), body.tipoProducto, body.nombreProducto, body.estadoCalidad || 'buen_estado',
     Number(body.cantidadRecolectadaKg || body.cantidadKg || 0), 0, Number(body.cantidadKg || 0),
     Number(body.precioRefKg || 0), body.ubicacionBodega || 'Bodega principal']
  );
  const rows = await pool.query(
    'SELECT * FROM inventarios WHERE id_finca=$1 AND codigo_tipo_producto=$2 AND estado_calidad=$3 AND ubicacion_bodega=$4',
    [Number(body.fincaId), body.tipoProducto, body.estadoCalidad || 'buen_estado', body.ubicacionBodega || 'Bodega principal']
  );
  res.status(201).json(rows.rows[0]);
});

/** PUT /api/inventario/:id */
router.put('/api/inventario/:id', auth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Inventario inválido.' });
  const body = req.body || {};
  const cantidadKg = Number(body.cantidadKg);
  if (!Number.isFinite(cantidadKg) || cantidadKg < 0 || typeof body.nombreProducto !== 'string' || !body.nombreProducto.trim()) {
    return res.status(400).json({ message: 'Datos de inventario inválidos.' });
  }
  const owned = await pool.query<{ id_finca: number }>(
    req.user!.rol === 'admin'
      ? 'SELECT id_finca FROM inventarios WHERE id_inventario=$1 LIMIT 1'
      : `SELECT i.id_finca FROM inventarios i INNER JOIN usuario_finca uf ON uf.id_finca=i.id_finca
         WHERE i.id_inventario=$1 AND uf.id_usuario=$2 LIMIT 1`,
    req.user!.rol === 'admin' ? [id] : [id, req.user!.id]
  );
  if (owned.rowCount === 0) return res.status(404).json({ message: 'Inventario no encontrado.' });
  const result = await pool.query(
    'UPDATE inventarios SET cantidad_kg=$1,precio_ref_kg=$2,nombre_producto=$3,ubicacion_bodega=$4 WHERE id_inventario=$5',
    [cantidadKg, Number(body.precioRefKg || 0), body.nombreProducto.trim(), body.ubicacionBodega || 'Bodega principal', id]
  );
  if (result.rowCount === 0) return res.status(404).json({ message: 'Inventario no encontrado.' });
  const rows = await pool.query('SELECT * FROM inventarios WHERE id_inventario=$1', [id]);
  res.json(rows.rows[0]);
});

export default router;
