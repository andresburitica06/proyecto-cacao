/**
 * Rutas CRUD para fincas y zonas de cultivo (lotes).
 */
import type { PoolClient } from 'pg';
import { pool } from '../config';
import { auth, canAccessFinca, createAsyncRouter } from '../middleware/auth';
import type { AuthRequest } from '../middleware/auth';

const router = createAsyncRouter();

/** GET /api/fincas */
router.get('/api/fincas', auth, async (req: AuthRequest, res) => {
  const query = req.user!.rol === 'admin'
    ? 'SELECT f.* FROM fincas f WHERE f.activa = TRUE ORDER BY f.id_finca'
    : `SELECT f.*
       FROM fincas f
       INNER JOIN usuario_finca uf ON uf.id_finca = f.id_finca
       WHERE uf.id_usuario = $1 AND f.activa = TRUE
       ORDER BY f.id_finca`;
  const result = await pool.query(query, req.user!.rol === 'admin' ? [] : [req.user!.id]);
  res.json(result.rows);
});

/** POST /api/fincas */
router.post('/api/fincas', auth, async (req: AuthRequest, res) => {
  const body = req.body?.finca && typeof req.body.finca === 'object' ? req.body.finca : req.body;
  const {
    nombre = body?.nombreFinca ?? body?.name,
    propietario = body?.owner,
    vereda = body?.veredaNombre,
    municipio = body?.municipioNombre,
    hectareasTotal = 0, hectareasCacao = 0,
    codigoPredial, imagen, tecnificada = false, nivelTecnificacion
  } = body || {};
  const nombreNormalizado = String(nombre ?? '').trim();
  let propietarioNormalizado = String(propietario ?? '').trim();
  if (!propietarioNormalizado) {
    const ownerRows = await pool.query<{ nombre_completo: string }>(
      'SELECT nombre_completo FROM usuarios WHERE id_usuario = $1 LIMIT 1',
      [req.user!.id]
    );
    propietarioNormalizado = String(ownerRows.rows[0]?.nombre_completo ?? '').trim();
  }
  const veredaNormalizada = String(vereda ?? '').trim();
  const municipioNormalizado = String(municipio ?? '').trim();
  if (!nombreNormalizado) return res.status(400).json({ message: 'El nombre de la finca es obligatorio.' });
  if (!propietarioNormalizado) return res.status(400).json({ message: 'El propietario de la finca es obligatorio.' });
  if (!municipioNormalizado) return res.status(400).json({ message: 'El municipio de la finca es obligatorio.' });
  if (!veredaNormalizada) return res.status(400).json({ message: 'La vereda de la finca es obligatoria.' });
  if (!Number.isFinite(Number(hectareasTotal)) || !Number.isFinite(Number(hectareasCacao)) || Number(hectareasCacao) > Number(hectareasTotal)) {
    return res.status(400).json({ message: 'Las hectáreas de cacao no pueden superar las hectáreas totales.' });
  }
  const client: PoolClient = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query<{ id_finca: number }>(
      `INSERT INTO fincas
       (nombre, propietario, vereda, municipio, hectareas_total, hectareas_cacao, codigo_predial, imagen, tecnificada, nivel_tecnificacion)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id_finca`,
      [nombreNormalizado, propietarioNormalizado, veredaNormalizada, municipioNormalizado, Number(hectareasTotal), Number(hectareasCacao), codigoPredial || null, imagen || null, Boolean(tecnificada), nivelTecnificacion || null]
    );
    const fincaId = Number(result.rows[0].id_finca);
    await client.query(
      'INSERT INTO usuario_finca (id_usuario, id_finca, rol_en_finca) VALUES ($1, $2, $3)',
      [req.user!.id, fincaId, 'propietario']
    );
    await client.query('COMMIT');
    const rows = await client.query('SELECT * FROM fincas WHERE id_finca = $1', [fincaId]);
    res.status(201).json(rows.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

/** PUT /api/fincas/:id */
router.put('/api/fincas/:id', auth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const body = req.body?.finca && typeof req.body.finca === 'object' ? req.body.finca : req.body;
  const { nombre = body?.nombreFinca ?? body?.name, propietario = body?.owner, vereda = body?.veredaNombre, municipio = body?.municipioNombre, hectareasTotal = 0, hectareasCacao = 0, codigoPredial, imagen, tecnificada = false, nivelTecnificacion } = body || {};
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Finca inválida.' });
  if (!(await canAccessFinca(req, id))) {
    return res.status(404).json({ message: 'Finca no encontrada.' });
  }
  const existingRows = await pool.query<{ nombre: string; propietario: string | null; vereda: string | null; municipio: string }>(
    'SELECT nombre, propietario, vereda, municipio FROM fincas WHERE id_finca = $1',
    [id]
  );
  const existente = existingRows.rows[0];
  if (!existente) return res.status(404).json({ message: 'Finca no encontrada.' });
  const nombreNormalizado = String(nombre ?? '').trim() || String(existente.nombre ?? '').trim();
  const propietarioNormalizado = String(propietario ?? '').trim() || String(existente.propietario ?? '').trim();
  const veredaNormalizada = String(vereda ?? '').trim() || String(existente.vereda ?? '').trim();
  const municipioNormalizado = String(municipio ?? '').trim() || String(existente.municipio ?? '').trim();
  if (!Number.isFinite(Number(hectareasTotal)) || !Number.isFinite(Number(hectareasCacao)) || Number(hectareasCacao) > Number(hectareasTotal)) {
    return res.status(400).json({ message: 'Las hectáreas de cacao no pueden superar las hectáreas totales.' });
  }
  const result = await pool.query(
    `UPDATE fincas
     SET nombre=$1, propietario=$2, vereda=$3, municipio=$4, hectareas_total=$5, hectareas_cacao=$6,
         codigo_predial=$7, imagen=$8, tecnificada=$9, nivel_tecnificacion=$10
     WHERE id_finca=$11`,
    [nombreNormalizado, propietarioNormalizado, veredaNormalizada, municipioNormalizado, Number(hectareasTotal), Number(hectareasCacao), codigoPredial || null, imagen || null, Boolean(tecnificada), nivelTecnificacion || null, id]
  );
  if (result.rowCount === 0) return res.status(404).json({ message: 'Finca no encontrada.' });
  const rows = await pool.query('SELECT * FROM fincas WHERE id_finca = $1', [id]);
  res.json(rows.rows[0]);
});

/** DELETE /api/fincas/:id */
router.delete('/api/fincas/:id', auth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Finca inválida.' });
  const scope = req.user!.rol === 'admin' ? 'id_finca = $1' : 'id_finca = $1 AND id_finca IN (SELECT id_finca FROM usuario_finca WHERE id_usuario = $2)';
  const params = req.user!.rol === 'admin' ? [id] : [id, req.user!.id];
  const result = await pool.query(`UPDATE fincas SET activa = FALSE WHERE ${scope}`, params);
  if (result.rowCount === 0) return res.status(404).json({ message: 'Finca no encontrada.' });
  res.status(204).send();
});

/** GET /api/zonas */
router.get('/api/zonas', auth, async (req: AuthRequest, res) => {
  const fincaId = req.query.fincaId ? Number(req.query.fincaId) : null;
  if (fincaId !== null && (!Number.isInteger(fincaId) || fincaId <= 0)) {
    return res.status(400).json({ message: 'Finca inválida.' });
  }
  let sql: string;
  let params: (string | number)[];
  if (req.user!.rol === 'admin') {
    sql = fincaId
      ? 'SELECT * FROM zonas_cultivo WHERE activa = TRUE AND id_finca = $1 ORDER BY nombre_zona'
      : 'SELECT * FROM zonas_cultivo WHERE activa = TRUE ORDER BY id_finca,nombre_zona';
    params = fincaId ? [fincaId] : [];
  } else {
    sql = fincaId
      ? `SELECT z.* FROM zonas_cultivo z INNER JOIN usuario_finca uf ON uf.id_finca=z.id_finca
         WHERE z.activa=TRUE AND z.id_finca=$1 AND uf.id_usuario=$2 ORDER BY z.nombre_zona`
      : `SELECT z.* FROM zonas_cultivo z INNER JOIN usuario_finca uf ON uf.id_finca=z.id_finca
         WHERE z.activa=TRUE AND uf.id_usuario=$1 ORDER BY z.id_finca,z.nombre_zona`;
    params = fincaId ? [fincaId, req.user!.id] : [req.user!.id];
  }
  const result = await pool.query(sql, params);
  res.json(result.rows);
});

/** POST /api/zonas */
router.post('/api/zonas', auth, async (req: AuthRequest, res) => {
  const { fincaId, nombreZona, variedadCacao, arbolesEstimados = 0, hectareas = 0, anoSiembra } = req.body;
  if (![nombreZona, variedadCacao].every((value: unknown) => typeof value === 'string' && value.trim()) || !Number.isInteger(Number(fincaId))) {
    return res.status(400).json({ message: 'Completa los datos del lote.' });
  }
  if (!(await canAccessFinca(req, Number(fincaId)))) {
    return res.status(403).json({ message: 'No tienes acceso a esta finca.' });
  }
  const result = await pool.query<{ id_zona: number }>(
    'INSERT INTO zonas_cultivo (id_finca,nombre_zona,variedad_cacao,arboles_estimados,hectareas,ano_siembra) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id_zona',
    [Number(fincaId), nombreZona.trim(), variedadCacao.trim(), Number(arbolesEstimados), Number(hectareas), anoSiembra || null]
  );
  const rows = await pool.query('SELECT * FROM zonas_cultivo WHERE id_zona=$1', [result.rows[0].id_zona]);
  res.status(201).json(rows.rows[0]);
});

/** PUT /api/zonas/:id */
router.put('/api/zonas/:id', auth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Lote inválido.' });
  const { nombreZona, variedadCacao, arbolesEstimados = 0, hectareas = 0, anoSiembra } = req.body || {};
  if (![nombreZona, variedadCacao].every((v: unknown) => typeof v === 'string' && v.trim())) {
    return res.status(400).json({ message: 'Completa el nombre y la variedad del lote.' });
  }
  const owned = await pool.query<{ id_finca: number }>(
    req.user!.rol === 'admin'
      ? 'SELECT id_finca FROM zonas_cultivo WHERE id_zona=$1 LIMIT 1'
      : `SELECT z.id_finca FROM zonas_cultivo z INNER JOIN usuario_finca uf ON uf.id_finca=z.id_finca
         WHERE z.id_zona=$1 AND uf.id_usuario=$2 LIMIT 1`,
    req.user!.rol === 'admin' ? [id] : [id, req.user!.id]
  );
  if (owned.rowCount === 0) return res.status(404).json({ message: 'Lote no encontrado.' });
  const result = await pool.query(
    'UPDATE zonas_cultivo SET nombre_zona=$1,variedad_cacao=$2,arboles_estimados=$3,hectareas=$4,ano_siembra=$5 WHERE id_zona=$6',
    [nombreZona.trim(), variedadCacao.trim(), Number(arbolesEstimados), Number(hectareas), anoSiembra || null, id]
  );
  if (result.rowCount === 0) return res.status(404).json({ message: 'Lote no encontrado.' });
  const rows = await pool.query('SELECT * FROM zonas_cultivo WHERE id_zona=$1', [id]);
  res.json(rows.rows[0]);
});

/** DELETE /api/zonas/:id */
router.delete('/api/zonas/:id', auth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Lote inválido.' });
  const owned = await pool.query<{ id_finca: number }>(
    req.user!.rol === 'admin'
      ? 'SELECT id_finca FROM zonas_cultivo WHERE id_zona=$1 LIMIT 1'
      : `SELECT z.id_finca FROM zonas_cultivo z INNER JOIN usuario_finca uf ON uf.id_finca=z.id_finca
         WHERE z.id_zona=$1 AND uf.id_usuario=$2 LIMIT 1`,
    req.user!.rol === 'admin' ? [id] : [id, req.user!.id]
  );
  if (owned.rowCount === 0) return res.status(404).json({ message: 'Lote no encontrado.' });
  const result = await pool.query('UPDATE zonas_cultivo SET activa=FALSE WHERE id_zona=$1', [id]);
  if (result.rowCount === 0) return res.status(404).json({ message: 'Lote no encontrado.' });
  res.status(204).send();
});

export default router;
