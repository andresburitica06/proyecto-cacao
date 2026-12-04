/**
 * Rutas CRUD para fincas y zonas de cultivo (lotes).
 */
import type mysql from 'mysql2/promise';
import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../config';
import { auth, canAccessFinca, createAsyncRouter } from '../middleware/auth';
import type { AuthRequest } from '../middleware/auth';

const router = createAsyncRouter();

/** GET /api/fincas */
router.get('/api/fincas', auth, async (req: AuthRequest, res) => {
  const query = req.user!.rol === 'admin'
    ? 'SELECT f.* FROM fincas f WHERE f.activa = 1 ORDER BY f.id_finca'
    : `SELECT f.*
       FROM fincas f
       INNER JOIN usuario_finca uf ON uf.id_finca = f.id_finca
       WHERE uf.id_usuario = ? AND f.activa = 1
       ORDER BY f.id_finca`;
  const [rows] = req.user!.rol === 'admin'
    ? await pool.query(query)
    : await pool.execute(query, [req.user!.id]);
  res.json(rows);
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
    const [ownerRows] = await pool.execute<RowDataPacket[]>(
      'SELECT nombre_completo FROM usuarios WHERE id_usuario = ? LIMIT 1',
      [req.user!.id]
    );
    propietarioNormalizado = String(ownerRows[0]?.nombre_completo ?? '').trim();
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
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute<mysql.ResultSetHeader>(
      `INSERT INTO fincas
       (nombre, propietario, vereda, municipio, hectareas_total, hectareas_cacao, codigo_predial, imagen, tecnificada, nivel_tecnificacion)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [nombreNormalizado, propietarioNormalizado, veredaNormalizada, municipioNormalizado, Number(hectareasTotal), Number(hectareasCacao), codigoPredial || null, imagen || null, Boolean(tecnificada), nivelTecnificacion || null]
    );
    await connection.execute(
      'INSERT INTO usuario_finca (id_usuario, id_finca, rol_en_finca) VALUES (?, ?, ?)',
      [req.user!.id, result.insertId, 'propietario']
    );
    await connection.commit();
    const [rows] = await connection.execute('SELECT * FROM fincas WHERE id_finca = ?', [result.insertId]);
    res.status(201).json((rows as unknown[])[0]);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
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
  const [existingRows] = await pool.execute<RowDataPacket[]>('SELECT nombre, propietario, vereda, municipio FROM fincas WHERE id_finca = ?', [id]);
  const existente = existingRows[0];
  if (!existente) return res.status(404).json({ message: 'Finca no encontrada.' });
  const nombreNormalizado = String(nombre ?? '').trim() || String(existente.nombre ?? '').trim();
  const propietarioNormalizado = String(propietario ?? '').trim() || String(existente.propietario ?? '').trim();
  const veredaNormalizada = String(vereda ?? '').trim() || String(existente.vereda ?? '').trim();
  const municipioNormalizado = String(municipio ?? '').trim() || String(existente.municipio ?? '').trim();
  if (!Number.isFinite(Number(hectareasTotal)) || !Number.isFinite(Number(hectareasCacao)) || Number(hectareasCacao) > Number(hectareasTotal)) {
    return res.status(400).json({ message: 'Las hectáreas de cacao no pueden superar las hectáreas totales.' });
  }
  const [result] = await pool.execute<mysql.ResultSetHeader>(
    `UPDATE fincas
     SET nombre=?, propietario=?, vereda=?, municipio=?, hectareas_total=?, hectareas_cacao=?,
         codigo_predial=?, imagen=?, tecnificada=?, nivel_tecnificacion=?
     WHERE id_finca=?`,
    [nombreNormalizado, propietarioNormalizado, veredaNormalizada, municipioNormalizado, Number(hectareasTotal), Number(hectareasCacao), codigoPredial || null, imagen || null, Boolean(tecnificada), nivelTecnificacion || null, id]
  );
  if (result.affectedRows === 0) {
    const [existingAfterUpdate] = await pool.execute<RowDataPacket[]>(
      'SELECT * FROM fincas WHERE id_finca = ?',
      [id]
    );
    if (existingAfterUpdate.length === 0) return res.status(404).json({ message: 'Finca no encontrada.' });
  }
  const [rows] = await pool.execute('SELECT * FROM fincas WHERE id_finca = ?', [id]);
  res.json((rows as unknown[])[0]);
});

/** DELETE /api/fincas/:id */
router.delete('/api/fincas/:id', auth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Finca inválida.' });
  const scope = req.user!.rol === 'admin' ? 'id_finca = ?' : 'id_finca = ? AND id_finca IN (SELECT id_finca FROM usuario_finca WHERE id_usuario = ?)';
  const params = req.user!.rol === 'admin' ? [id] : [id, req.user!.id];
  const [result] = await pool.execute<mysql.ResultSetHeader>(`UPDATE fincas SET activa = 0 WHERE ${scope}`, params);
  if (result.affectedRows === 0) return res.status(404).json({ message: 'Finca no encontrada.' });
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
      ? 'SELECT * FROM zonas_cultivo WHERE activa = 1 AND id_finca = ? ORDER BY nombre_zona'
      : 'SELECT * FROM zonas_cultivo WHERE activa = 1 ORDER BY id_finca,nombre_zona';
    params = fincaId ? [fincaId] : [];
  } else {
    sql = fincaId
      ? `SELECT z.* FROM zonas_cultivo z INNER JOIN usuario_finca uf ON uf.id_finca=z.id_finca
         WHERE z.activa=1 AND z.id_finca=? AND uf.id_usuario=? ORDER BY z.nombre_zona`
      : `SELECT z.* FROM zonas_cultivo z INNER JOIN usuario_finca uf ON uf.id_finca=z.id_finca
         WHERE z.activa=1 AND uf.id_usuario=? ORDER BY z.id_finca,z.nombre_zona`;
    params = fincaId ? [fincaId, req.user!.id] : [req.user!.id];
  }
  const [rows] = await pool.execute(sql, params);
  res.json(rows);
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
  const [result] = await pool.execute<mysql.ResultSetHeader>(
    'INSERT INTO zonas_cultivo (id_finca,nombre_zona,variedad_cacao,arboles_estimados,hectareas,ano_siembra) VALUES (?,?,?,?,?,?)',
    [Number(fincaId), nombreZona.trim(), variedadCacao.trim(), Number(arbolesEstimados), Number(hectareas), anoSiembra || null]
  );
  const [rows] = await pool.execute('SELECT * FROM zonas_cultivo WHERE id_zona=?', [result.insertId]);
  res.status(201).json((rows as RowDataPacket[])[0]);
});

/** PUT /api/zonas/:id */
router.put('/api/zonas/:id', auth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Lote inválido.' });
  const { nombreZona, variedadCacao, arbolesEstimados = 0, hectareas = 0, anoSiembra } = req.body || {};
  if (![nombreZona, variedadCacao].every((v: unknown) => typeof v === 'string' && v.trim())) {
    return res.status(400).json({ message: 'Completa el nombre y la variedad del lote.' });
  }
  const [owned] = await pool.execute<RowDataPacket[]>(
    req.user!.rol === 'admin'
      ? 'SELECT id_finca FROM zonas_cultivo WHERE id_zona=? LIMIT 1'
      : `SELECT z.id_finca FROM zonas_cultivo z INNER JOIN usuario_finca uf ON uf.id_finca=z.id_finca
         WHERE z.id_zona=? AND uf.id_usuario=? LIMIT 1`,
    req.user!.rol === 'admin' ? [id] : [id, req.user!.id]
  );
  if (owned.length === 0) return res.status(404).json({ message: 'Lote no encontrado.' });
  const [result] = await pool.execute<mysql.ResultSetHeader>(
    'UPDATE zonas_cultivo SET nombre_zona=?,variedad_cacao=?,arboles_estimados=?,hectareas=?,ano_siembra=? WHERE id_zona=?',
    [nombreZona.trim(), variedadCacao.trim(), Number(arbolesEstimados), Number(hectareas), anoSiembra || null, id]
  );
  if (result.affectedRows === 0) return res.status(404).json({ message: 'Lote no encontrado.' });
  const [rows] = await pool.execute('SELECT * FROM zonas_cultivo WHERE id_zona=?', [id]);
  res.json((rows as RowDataPacket[])[0]);
});

/** DELETE /api/zonas/:id */
router.delete('/api/zonas/:id', auth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Lote inválido.' });
  const [owned] = await pool.execute<RowDataPacket[]>(
    req.user!.rol === 'admin'
      ? 'SELECT id_finca FROM zonas_cultivo WHERE id_zona=? LIMIT 1'
      : `SELECT z.id_finca FROM zonas_cultivo z INNER JOIN usuario_finca uf ON uf.id_finca=z.id_finca
         WHERE z.id_zona=? AND uf.id_usuario=? LIMIT 1`,
    req.user!.rol === 'admin' ? [id] : [id, req.user!.id]
  );
  if (owned.length === 0) return res.status(404).json({ message: 'Lote no encontrado.' });
  const [result] = await pool.execute<mysql.ResultSetHeader>('UPDATE zonas_cultivo SET activa=0 WHERE id_zona=?', [id]);
  if (result.affectedRows === 0) return res.status(404).json({ message: 'Lote no encontrado.' });
  res.status(204).send();
});

export default router;
