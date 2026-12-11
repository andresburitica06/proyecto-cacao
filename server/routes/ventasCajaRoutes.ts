/**
 * Rutas de clientes compradores, ventas de cacao, caja diaria y pronóstico de mercado.
 */
import type { PoolClient } from 'pg';
import { getCacaoMarketForecast } from '../cacaoMarket';
import { ensureDailyCaja, pool } from '../config';
import { auth, canAccessFinca, createAsyncRouter } from '../middleware/auth';
import type { AuthRequest } from '../middleware/auth';

const router = createAsyncRouter();

/** GET /api/clientes-compradores */
router.get('/api/clientes-compradores', auth, async (req: AuthRequest, res) => {
  const result = req.user!.rol === 'admin'
    ? await pool.query('SELECT * FROM clientes_compradores ORDER BY nombre')
    : await pool.query('SELECT * FROM clientes_compradores WHERE id_usuario_registra=$1 ORDER BY nombre', [req.user!.id]);
  res.json(result.rows);
});

/** POST /api/clientes-compradores */
router.post('/api/clientes-compradores', auth, async (req: AuthRequest, res) => {
  const { documento, nombre, telefono, tipoCliente = 'particular', municipio } = req.body;
  if (!nombre?.trim()) return res.status(400).json({ message: 'El nombre del cliente es obligatorio.' });
  const result = await pool.query<{ id_cliente: number }>(
    'INSERT INTO clientes_compradores (documento,nombre,telefono,tipo_cliente,municipio,id_usuario_registra) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id_cliente',
    [documento?.trim() || `CLI-${Date.now()}`, nombre.trim(), telefono?.trim() || null, tipoCliente, municipio?.trim() || null, req.user!.id]
  );
  const rows = await pool.query('SELECT * FROM clientes_compradores WHERE id_cliente=$1', [result.rows[0].id_cliente]);
  res.status(201).json(rows.rows[0]);
});

/** GET /api/ventas */
router.get('/api/ventas', auth, async (req: AuthRequest, res) => {
  const result = req.user!.rol === 'admin'
    ? await pool.query('SELECT * FROM ventas ORDER BY fecha_venta DESC,id_venta DESC')
    : await pool.query(
        `SELECT v.* FROM ventas v INNER JOIN usuario_finca uf ON uf.id_finca=v.id_finca
         WHERE uf.id_usuario=$1 ORDER BY v.fecha_venta DESC,v.id_venta DESC`,
        [req.user!.id]
      );
  res.json(result.rows);
});

/** POST /api/ventas */
router.post('/api/ventas', auth, async (req: AuthRequest, res) => {
  const body = req.body;
  const kilos = Number(body.kilosVendidos);
  const precio = Number(body.precioPorKg);
  if (!Number.isInteger(Number(body.fincaId)) || kilos <= 0 || precio < 0) {
    return res.status(400).json({ message: 'Datos de venta inválidos.' });
  }
  if (!(await canAccessFinca(req, Number(body.fincaId)))) {
    return res.status(403).json({ message: 'No tienes acceso a esta finca.' });
  }
  const client: PoolClient = await pool.connect();
  try {
    await client.query('BEGIN');
    const ventaDirecta = Boolean(body.ventaDirecta);
    const estadoCalidad = body.estadoCalidad === 'mal_estado' ? 'mal_estado' : 'buen_estado';
    const tipoProductoNormalizado =
      estadoCalidad === 'mal_estado'
        ? 'cacao_seco_corriente'
        : (body.tipoProducto || 'cacao_seco_premium');

    let inventario: Record<string, unknown> | undefined;
    let tipoProductoVenta = tipoProductoNormalizado;

    if (!ventaDirecta) {
      const inventarioRows = await client.query<Record<string, unknown> & {
        codigo_tipo_producto: string;
        cantidad_kg: number;
        id_inventario: number;
      }>(
        `SELECT * FROM inventarios
         WHERE id_finca=$1 AND estado_calidad=$2
         ORDER BY (codigo_tipo_producto = $3) DESC, cantidad_kg DESC
         LIMIT 1`,
        [Number(body.fincaId), estadoCalidad, tipoProductoNormalizado]
      );
      inventario = inventarioRows.rows[0];
      if (!inventario || Number(inventario.cantidad_kg) < kilos) {
        throw new Error('Inventario insuficiente para registrar la venta.');
      }
      tipoProductoVenta = String(inventario.codigo_tipo_producto || tipoProductoNormalizado);
    }

    let clienteId = body.clienteId ? Number(body.clienteId) : null;
    if (!Number.isInteger(clienteId)) clienteId = null;
    const fechaCaja = body.fecha || new Date().toISOString().slice(0, 10);
    const cajaId = await ensureDailyCaja(client, Number(body.fincaId), fechaCaja);
    const comprobante = body.comprobanteNumero || `FAC-${Date.now()}`;
    const notasVenta = body.notas || (ventaDirecta ? 'Venta directa (sin pasar por bodega)' : null);
    const ventaResult = await client.query<{ id_venta: number }>(
      `INSERT INTO ventas
       (id_finca,id_cliente,cliente_nombre_libre,cliente_documento_libre,id_usuario_registra,id_caja,fecha_venta,codigo_tipo_producto,estado_calidad_vendido,kilos_vendidos,precio_por_kg,total_venta,metodo_pago,estado_pago,comprobante_numero,notas)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       RETURNING id_venta`,
      [Number(body.fincaId), clienteId, body.clienteNombre || 'Cliente', body.clienteDocumento || null, req.user!.id,
       cajaId, body.fecha ? new Date(`${body.fecha}T12:00:00`) : new Date(), tipoProductoVenta,
       estadoCalidad, kilos, precio, kilos * precio, body.metodoPago || 'efectivo',
       body.pagado === false ? 'pendiente' : 'pagado', comprobante, notasVenta]
    );
    if (!ventaDirecta && inventario) {
      await client.query(
        'UPDATE inventarios SET cantidad_kg=cantidad_kg-$1,cantidad_vendida_kg=cantidad_vendida_kg+$2 WHERE id_inventario=$3',
        [kilos, kilos, inventario.id_inventario]
      );
      await client.query(
        'INSERT INTO movimientos_inventario (id_inventario,id_usuario_registra,id_venta,tipo,cantidad_kg,observacion) VALUES ($1,$2,$3,$4,$5,$6)',
        [inventario.id_inventario, req.user!.id, ventaResult.rows[0].id_venta, 'salida_venta', -kilos, 'Venta registrada desde AppCacao']
      );
    }
    if (body.pagado !== false) {
      await client.query(
        'INSERT INTO movimientos_caja (id_caja,id_usuario_registra,id_venta,tipo,categoria,concepto,monto,referencia) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [cajaId, req.user!.id, ventaResult.rows[0].id_venta, 'ingreso', 'venta_cacao',
         ventaDirecta ? `Venta directa ${kilos} Kg cacao` : `Venta ${kilos} Kg cacao`, kilos * precio, comprobante]
      );
    }
    await client.query('COMMIT');
    const rows = await pool.query('SELECT * FROM ventas WHERE id_venta=$1', [ventaResult.rows[0].id_venta]);
    res.status(201).json(rows.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    const message = error instanceof Error ? error.message : 'No fue posible registrar la venta.';
    res.status(400).json({ message });
  } finally {
    client.release();
  }
});

/** GET /api/movimientos-caja */
router.get('/api/movimientos-caja', auth, async (req: AuthRequest, res) => {
  const fincaId = req.query.fincaId ? Number(req.query.fincaId) : null;
  let sql: string;
  let params: (string | number)[];
  if (req.user!.rol === 'admin') {
    sql = fincaId
      ? 'SELECT mc.*,c.fecha AS fecha_caja,c.id_finca FROM movimientos_caja mc INNER JOIN cajas_diarias c ON c.id_caja=mc.id_caja WHERE c.id_finca=$1 ORDER BY mc.fecha_movimiento DESC'
      : 'SELECT mc.*,c.fecha AS fecha_caja,c.id_finca FROM movimientos_caja mc INNER JOIN cajas_diarias c ON c.id_caja=mc.id_caja ORDER BY mc.fecha_movimiento DESC';
    params = fincaId ? [fincaId] : [];
  } else {
    sql = fincaId
      ? `SELECT mc.*,c.fecha AS fecha_caja,c.id_finca FROM movimientos_caja mc
         INNER JOIN cajas_diarias c ON c.id_caja=mc.id_caja
         INNER JOIN usuario_finca uf ON uf.id_finca=c.id_finca
         WHERE c.id_finca=$1 AND uf.id_usuario=$2 ORDER BY mc.fecha_movimiento DESC`
      : `SELECT mc.*,c.fecha AS fecha_caja,c.id_finca FROM movimientos_caja mc
         INNER JOIN cajas_diarias c ON c.id_caja=mc.id_caja
         INNER JOIN usuario_finca uf ON uf.id_finca=c.id_finca
         WHERE uf.id_usuario=$1 ORDER BY mc.fecha_movimiento DESC`;
    params = fincaId ? [fincaId, req.user!.id] : [req.user!.id];
  }
  const result = await pool.query(sql, params);
  res.json(result.rows);
});

/** POST /api/movimientos-caja */
router.post('/api/movimientos-caja', auth, async (req: AuthRequest, res) => {
  const body = req.body;
  const monto = Number(body.monto);
  if (!Number.isInteger(Number(body.fincaId)) || monto <= 0) {
    return res.status(400).json({ message: 'Finca y monto válidos son obligatorios.' });
  }
  if (!(await canAccessFinca(req, Number(body.fincaId)))) {
    return res.status(403).json({ message: 'No tienes acceso a esta finca.' });
  }
  const fecha = body.fecha || new Date().toISOString().slice(0, 10);
  const cajaId = await ensureDailyCaja(pool, Number(body.fincaId), fecha);
  const result = await pool.query<{ id_movimiento_caja: number }>(
    'INSERT INTO movimientos_caja (id_caja,id_usuario_registra,tipo,categoria,concepto,monto,referencia) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id_movimiento_caja',
    [cajaId, req.user!.id, body.tipo || 'egreso', body.categoria || 'otros_gastos',
     body.concepto || 'Movimiento de caja', monto, body.referencia || null]
  );
  const rows = await pool.query(
    `SELECT mc.*, c.fecha AS fecha_caja, c.id_finca
     FROM movimientos_caja mc
     INNER JOIN cajas_diarias c ON c.id_caja = mc.id_caja
     WHERE mc.id_movimiento_caja = $1`,
    [result.rows[0].id_movimiento_caja]
  );
  res.status(201).json(rows.rows[0]);
});

/** GET /api/mercado/pronostico */
router.get('/api/mercado/pronostico', auth, async (req: AuthRequest, res) => {
  const force = req.query.force === '1' || req.query.force === 'true';
  const forecast = await getCacaoMarketForecast(pool, { force });
  res.json(forecast);
});

export default router;
