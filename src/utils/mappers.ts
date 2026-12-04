/**
 * Funciones de mapeo entre las filas devueltas por la API REST y los modelos del frontend.
 * Evita duplicar conversiones dentro de App.tsx.
 */
import type {
  ApiCajaRow,
  ApiClientRow,
  ApiClienteRow,
  ApiFincaRow,
  ApiInventarioRow,
  ApiRecoleccionRow,
  ApiVentaRow,
  ApiZonaRow
} from '../services/api';
import type {
  Cliente,
  Finca,
  MovimientoCaja,
  ProductoInventario,
  Recoleccion,
  Usuario,
  Venta,
  ZonaCultivo
} from '../types';

export const mapAdminClientRow = (row: ApiClientRow): Usuario => ({
  id: String(row.id_usuario),
  nombreCompleto: row.nombre_completo,
  cedula: row.cedula,
  celularWhatsApp: row.telefono || '',
  nombreFincaVereda: row.finca || 'Sin finca asignada',
  fincaId: row.id_finca ? String(row.id_finca) : undefined,
  rol: 'productor',
  fechaRegistro: new Date().toISOString().split('T')[0]
});

export const toApiFinca = (finca: Omit<Finca, 'id' | 'fechaRegistro'>) => ({
  nombre: String(finca.nombre || '').trim(),
  propietario: String(finca.propietario || '').trim(),
  vereda: String(finca.vereda || '').trim(),
  municipio: String(finca.municipio || '').trim(),
  hectareasTotal: finca.hectareasTotal,
  hectareasCacao: finca.hectareasCacao,
  codigoPredial: finca.codigoPredial,
  imagen: finca.imagen,
  tecnificada: finca.esTecnificada,
  nivelTecnificacion: finca.nivelTecnificacion
});

export const mapApiFinca = (row: ApiFincaRow, fallbackOwner?: string): Finca => ({
  id: String(row.id_finca),
  nombre: row.nombre,
  propietario: row.propietario || fallbackOwner || 'Sin propietario',
  vereda: row.vereda || 'Por completar',
  municipio: row.municipio || 'Por completar',
  hectareasTotal: Number(row.hectareas_total),
  hectareasCacao: Number(row.hectareas_cacao),
  codigoPredial: row.codigo_predial || undefined,
  imagen: row.imagen || undefined,
  esTecnificada: Boolean(row.tecnificada),
  nivelTecnificacion: row.nivel_tecnificacion || undefined,
  fechaRegistro: String(row.creado_en).slice(0, 10)
});

export const mapApiZona = (row: ApiZonaRow): ZonaCultivo => ({
  id: String(row.id_zona),
  fincaId: String(row.id_finca),
  nombreZona: row.nombre_zona,
  variedadCacao: row.variedad_cacao,
  arbolesEstimados: Number(row.arboles_estimados),
  hectareas: Number(row.hectareas),
  anoSiembra: row.ano_siembra || undefined
});

export const mapApiRecoleccion = (row: ApiRecoleccionRow): Recoleccion => ({
  id: String(row.id_recoleccion),
  fincaId: String(row.id_finca),
  zonaId: row.id_zona ? String(row.id_zona) : 'finca-general',
  fecha: String(row.fecha_recoleccion).slice(0, 10),
  kilosBaba: Number(row.kilos_baba),
  rendimientoEstimadoSeco: Number(row.rendimiento_estimado_seco),
  kilosSecoObtenidos: row.kilos_seco_obtenidos ? Number(row.kilos_seco_obtenidos) : undefined,
  kilosMalEstado: Number(row.kilos_mal_estado || 0),
  estadoProceso: row.estado_proceso === 'merma_mal_estado' ? 'seco_listo' : row.estado_proceso,
  jornalesUtilizados: Number(row.jornales_utilizados),
  responsable: row.responsable,
  notas: row.notas || undefined
});

export const mapApiInventario = (row: ApiInventarioRow): ProductoInventario => ({
  id: String(row.id_inventario),
  fincaId: String(row.id_finca),
  tipoProducto: row.codigo_tipo_producto,
  nombreProducto: row.nombre_producto,
  cantidadKg: Number(row.cantidad_kg),
  cantidadRecolectadaKg: Number(row.cantidad_recolectada_kg),
  cantidadVendidaKg: Number(row.cantidad_vendida_kg),
  estadoCalidad: row.estado_calidad,
  precioRefKg: Number(row.precio_ref_kg),
  ubicacionBodega: row.ubicacion_bodega,
  fechaUltimaActualizacion: String(row.fecha_ultima_actualizacion).slice(0, 10)
});

export const mapApiCliente = (row: ApiClienteRow): Cliente => ({
  id: String(row.id_cliente),
  nombre: row.nombre,
  documento: row.documento,
  telefono: row.telefono || '',
  tipoCliente: row.tipo_cliente,
  municipio: row.municipio || 'Por completar'
});

export const mapApiVenta = (row: ApiVentaRow, ventaDirectaOverride?: boolean): Venta => ({
  id: String(row.id_venta),
  clienteId: row.id_cliente ? String(row.id_cliente) : `venta-${row.id_venta}`,
  clienteNombre: row.cliente_nombre_libre,
  fincaId: String(row.id_finca),
  fecha: String(row.fecha_venta).slice(0, 10),
  tipoProducto: row.codigo_tipo_producto,
  kilosVendidos: Number(row.kilos_vendidos),
  precioPorKg: Number(row.precio_por_kg),
  totalVenta: Number(row.total_venta),
  estadoCalidad: row.estado_calidad_vendido,
  estadoVenta: row.estado_pago === 'anulado' ? 'anulada' : 'confirmada',
  metodoPago: row.metodo_pago,
  pagado: row.estado_pago === 'pagado',
  comprobanteNumero: row.comprobante_numero || undefined,
  notas: row.notas || undefined,
  ventaDirecta: Boolean(ventaDirectaOverride) || (typeof row.notas === 'string' && /venta directa/i.test(row.notas))
});

export const mapApiCaja = (row: ApiCajaRow, registradoPor = 'Sistema MySQL'): MovimientoCaja => ({
  id: String(row.id_movimiento_caja),
  fincaId: row.id_finca ? String(row.id_finca) : undefined,
  fecha: String(row.fecha_caja || row.fecha_movimiento || '').slice(0, 10),
  tipo: row.tipo,
  concepto: row.concepto,
  monto: Number(row.monto),
  categoria: row.categoria,
  referenciaId: row.referencia || undefined,
  registradoPor
});
