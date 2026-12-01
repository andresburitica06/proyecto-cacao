/**
 * Vista de ventas de cacao, caja diaria y directorio de clientes.
 * Permite registrar ventas (con ingreso automático a caja), registrar egresos/gastos,
 * administrar clientes compradores y generar tickets o facturas imprimibles en PDF.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Wallet, TrendingUp, Users, ArrowUpRight, ArrowDownRight, Plus, Printer, CheckCircle2, DollarSign, Calendar, Tag, ShieldCheck } from 'lucide-react';
import { Finca, Cliente, Venta, MovimientoCaja, TipoProductoCacao, MetodoPago, CategoriaGasto, EstadoCalidad, Recoleccion } from '../types';
import { VoiceHelpButton } from './VoiceHelpButton';
import { voiceAssistant } from '../services/voiceAssistant';
import { backendConfigured, fetchCacaoMarketForecast } from '../services/api';

/** Propiedades esperadas por el componente VentasCajaView. */
interface VentasCajaViewProps {
  authToken?: string;
  fincas: Finca[];
  clientes: Cliente[];
  ventas: Venta[];
  recolecciones?: Recoleccion[];
  caja: MovimientoCaja[];
  onAddVenta: (venta: Omit<Venta, 'id'>) => void;
  onAddGastoCaja: (movimiento: Omit<MovimientoCaja, 'id'>) => void;
  onAddCliente: (cliente: Omit<Cliente, 'id'>) => void;
  currentUserName: string;
  quickOpenSaleModal?: boolean;
  quickOpenExpenseModal?: boolean;
}

export const VentasCajaView: React.FC<VentasCajaViewProps> = ({
  authToken,
  fincas,
  clientes,
  ventas,
  recolecciones = [],
  caja,
  onAddVenta,
  onAddGastoCaja,
  onAddCliente,
  currentUserName,
  quickOpenSaleModal = false,
  quickOpenExpenseModal = false
}) => {
  // Estados de navegación interna (subpestañas) y visibilidad de modales
  const [subTab, setSubTab] = useState<'ventas_caja' | 'historial_ventas' | 'historial_gastos' | 'clientes'>('ventas_caja');
  const [showSaleModal, setShowSaleModal] = useState(quickOpenSaleModal);
  const [showExpenseModal, setShowExpenseModal] = useState(quickOpenExpenseModal);
  const [showAddClienteModal, setShowAddClienteModal] = useState(false);
  const [printedVentaTicket, setPrintedVentaTicket] = useState<Venta | null>(null);
  const [invoiceVenta, setInvoiceVenta] = useState<Venta | null>(null);

  // Estados del formulario de registro de venta
  const [modoVenta, setModoVenta] = useState<'bodega' | 'directa'>('bodega');
  const [clienteNombreSale, setClienteNombreSale] = useState<string>(clientes[0]?.nombre || '');
  const [fincaIdSale, setFincaIdSale] = useState<string>(fincas[0]?.id || '');
  const [selectedRecoleccionId, setSelectedRecoleccionId] = useState<string>('');
  const [kilosVendidos, setKilosVendidos] = useState<string>('');
  const [precioReferenciaHoy, setPrecioReferenciaHoy] = useState<number | null>(null);
  const [precioPorKg, setPrecioPorKg] = useState<string>('');
  const [estadoCalidadSale, setEstadoCalidadSale] = useState<EstadoCalidad>('buen_estado');
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');
  const [pagadoSale, setPagadoSale] = useState<boolean>(true);
  const [saleError, setSaleError] = useState<string>('');

  // Estados del formulario de registro de gasto/egreso en caja
  const [conceptoGasto, setConceptoGasto] = useState<string>('');
  const [montoGasto, setMontoGasto] = useState<string>('');
  const [categoriaGasto, setCategoriaGasto] = useState<CategoriaGasto>('pago_jornales');
  const [selectedJornalRecoleccionId, setSelectedJornalRecoleccionId] = useState<string>('');
  const [valorPorJornal, setValorPorJornal] = useState<string>('');

  // Estados del formulario para agregar un nuevo cliente/comprador
  const [nombreClienteNew, setNombreClienteNew] = useState('');
  const [docClienteNew, setDocClienteNew] = useState('');
  const [telClienteNew, setTelClienteNew] = useState('');
  const [tipoClienteNew, setTipoClienteNew] = useState<'cooperativa' | 'intermediario' | 'empresa_chocolate' | 'particular'>('cooperativa');

  // Consulta el precio de referencia de hoy para sugerirlo en el formulario de venta
  useEffect(() => {
    if (!authToken || !backendConfigured) return;
    let cancelled = false;
    fetchCacaoMarketForecast(authToken, false)
      .then((data) => {
        if (cancelled || !data.precioReferenciaKgCop) return;
        const ref = Math.round(data.precioReferenciaKgCop);
        setPrecioReferenciaHoy(ref);
        setPrecioPorKg((prev) => (prev ? prev : String(ref)));
      })
      .catch(() => {
        // Si no hay conexión al mercado, el usuario puede escribir el precio manualmente
      });
    return () => {
      cancelled = true;
    };
  }, [authToken]);

  // Abre automáticamente el modal de venta cuando se solicita desde un acceso rápido externo
  useEffect(() => {
    if (quickOpenSaleModal) {
      setShowSaleModal(true);
    }
  }, [quickOpenSaleModal]);

  // Abre automáticamente el modal de gasto cuando se solicita desde un acceso rápido externo
  useEffect(() => {
    if (quickOpenExpenseModal) {
      setShowExpenseModal(true);
    }
  }, [quickOpenExpenseModal]);

  // Mantiene sincronizada la finca seleccionada cuando cargan las fincas
  useEffect(() => {
    if (!fincaIdSale && fincas[0]?.id) {
      setFincaIdSale(fincas[0].id);
    }
  }, [fincas, fincaIdSale]);

  // Cosechas registradas listas para venta de la finca elegida (más antiguas primero para descontar FIFO)
  const cosechasFincaListas = useMemo(
    () =>
      recolecciones
        .filter((r) => r.estadoProceso === 'seco_listo' && (!fincaIdSale || r.fincaId === fincaIdSale))
        .sort((a, b) => a.fecha.localeCompare(b.fecha) || Number(a.id) - Number(b.id)),
    [recolecciones, fincaIdSale]
  );

  // Disponibilidad por calidad y saldo restante por cada cosecha (descontando solo ventas de bodega)
  const { disponibleBuenEstado, disponibleMalEstado, cosechasDisponibles } = useMemo(() => {
    const ventasBodegaFinca = ventas.filter(
      (v) =>
        v.estadoVenta !== 'anulada' &&
        !v.ventaDirecta &&
        !(v.notas && /venta directa/i.test(v.notas)) &&
        (!fincaIdSale || v.fincaId === fincaIdSale)
    );
    let porDescontarBuen = ventasBodegaFinca
      .filter((v) => (v.estadoCalidad || 'buen_estado') === 'buen_estado')
      .reduce((acc, v) => acc + (v.kilosVendidos || 0), 0);
    let porDescontarMal = ventasBodegaFinca
      .filter((v) => v.estadoCalidad === 'mal_estado')
      .reduce((acc, v) => acc + (v.kilosVendidos || 0), 0);

    const conSaldo = cosechasFincaListas.map((r) => {
      const totalBuen = r.kilosSecoObtenidos ?? r.rendimientoEstimadoSeco ?? r.kilosBaba ?? 0;
      const totalMal = r.kilosMalEstado || 0;

      const usadoBuen = Math.min(totalBuen, porDescontarBuen);
      porDescontarBuen = Math.max(0, porDescontarBuen - usadoBuen);
      const restanteBuen = Math.max(0, Math.round((totalBuen - usadoBuen) * 10) / 10);

      const usadoMal = Math.min(totalMal, porDescontarMal);
      porDescontarMal = Math.max(0, porDescontarMal - usadoMal);
      const restanteMal = Math.max(0, Math.round((totalMal - usadoMal) * 10) / 10);

      return { rec: r, restanteBuen, restanteMal };
    });

    const soloPendientes = conSaldo
      .filter((item) => item.restanteBuen > 0 || item.restanteMal > 0)
      .reverse(); // Más recientes primero para el selector

    const dispBuen = Math.round(soloPendientes.reduce((acc, i) => acc + i.restanteBuen, 0) * 10) / 10;
    const dispMal = Math.round(soloPendientes.reduce((acc, i) => acc + i.restanteMal, 0) * 10) / 10;

    return {
      disponibleBuenEstado: dispBuen,
      disponibleMalEstado: dispMal,
      cosechasDisponibles: soloPendientes
    };
  }, [cosechasFincaListas, ventas, fincaIdSale]);

  // Cosecha elegida en el combo (si se eligió una específica con saldo pendiente)
  const selectedCosechaItem = useMemo(
    () => cosechasDisponibles.find((item) => item.rec.id === selectedRecoleccionId) || null,
    [cosechasDisponibles, selectedRecoleccionId]
  );

  // Mantiene válida la cosecha seleccionada cuando cambia la finca o las cosechas disponibles
  useEffect(() => {
    if (selectedRecoleccionId && !cosechasDisponibles.some((item) => item.rec.id === selectedRecoleccionId)) {
      setSelectedRecoleccionId('');
    }
  }, [cosechasDisponibles, selectedRecoleccionId]);

  // Si abre el modal y no hay kilos en bodega, cambia automáticamente a "Directo de la elba"
  useEffect(() => {
    if (showSaleModal && disponibleBuenEstado <= 0 && disponibleMalEstado <= 0) {
      setModoVenta('directa');
    }
  }, [showSaleModal, disponibleBuenEstado, disponibleMalEstado]);

  // Kilos máximos vendibles según la cosecha elegida (solo aplica en modo bodega)
  const kilosBuenParaVenta = selectedCosechaItem ? selectedCosechaItem.restanteBuen : disponibleBuenEstado;
  const kilosMalParaVenta = selectedCosechaItem ? selectedCosechaItem.restanteMal : disponibleMalEstado;

  const disponibleSeleccionado =
    estadoCalidadSale === 'mal_estado' ? kilosMalParaVenta : kilosBuenParaVenta;

  // En modo bodega, si la calidad elegida no tiene kilos pero la otra sí, cambia automáticamente
  useEffect(() => {
    if (modoVenta !== 'bodega') return;
    if (estadoCalidadSale === 'buen_estado' && kilosBuenParaVenta <= 0 && kilosMalParaVenta > 0) {
      setEstadoCalidadSale('mal_estado');
    } else if (estadoCalidadSale === 'mal_estado' && kilosMalParaVenta <= 0 && kilosBuenParaVenta > 0) {
      setEstadoCalidadSale('buen_estado');
    }
  }, [modoVenta, kilosBuenParaVenta, kilosMalParaVenta, estadoCalidadSale]);

  // Al elegir una cosecha específica o cambiar su calidad en modo bodega, prellena los kilos restantes
  useEffect(() => {
    if (modoVenta === 'bodega' && selectedCosechaItem) {
      setKilosVendidos(disponibleSeleccionado > 0 ? String(disponibleSeleccionado) : '');
    }
  }, [modoVenta, selectedCosechaItem, estadoCalidadSale, disponibleSeleccionado]);

  // Cálculo automático del total de la venta en pesos colombianos (COP)
  const kilosNum = parseFloat(kilosVendidos) || 0;
  const precioNum = parseFloat(precioPorKg) || 0;
  const totalVentaCOP = kilosNum * precioNum;
  const superaDisponible = modoVenta === 'bodega' && kilosNum > disponibleSeleccionado;

  // Totales acumulados de la caja diaria (ingresos, egresos y saldo neto)
  const ingresosCaja = caja.filter(c => c.tipo === 'ingreso').reduce((a, b) => a + b.monto, 0);
  const gastosRegistrados = useMemo(
    () => caja.filter(c => c.tipo === 'egreso').sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [caja]
  );
  const egresosCaja = gastosRegistrados.reduce((a, b) => a + b.monto, 0);
  const saldoNetoCaja = ingresosCaja - egresosCaja;

  const categoriaGastoLabels: Record<string, string> = {
    pago_jornales: 'Pago de Jornales',
    insumos_fertilizante: 'Insumos y Fertilizantes',
    transporte_flete: 'Transporte y Fletes',
    mantenimiento_herramientas: 'Herramientas y Mantenimiento',
    alimentacion: 'Alimentación Trabajo',
    otros_gastos: 'Otros Gastos'
  };

  // Genera una ventana imprimible con el historial completo de gastos
  const openExpensesPrintWindow = () => {
    const win = window.open('', '_blank', 'width=900,height=720');
    if (!win) {
      window.print();
      return;
    }
    const esc = (v: string) =>
      v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const fechaReporte = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
    const rowsHtml =
      gastosRegistrados.length === 0
        ? `<tr><td colspan="5" style="text-align:center;padding:16px;color:#57534e;">No hay gastos registrados.</td></tr>`
        : gastosRegistrados
            .map(
              (g) => `
              <tr>
                <td>${esc(g.fecha)}</td>
                <td>${esc(categoriaGastoLabels[g.categoria] || g.categoria)}</td>
                <td>${esc(g.concepto)}</td>
                <td>${esc(g.registradoPor || 'Propietario')}</td>
                <td style="text-align:right;font-weight:700;color:#be123c;">-${esc(formatCOP(g.monto))}</td>
              </tr>`
            )
            .join('');
    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Historial de Gastos</title>
  <style>
    body { font-family: Arial, sans-serif; color: #1c1917; margin: 28px; }
    .header { border-bottom: 3px solid #9f1239; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
    .header h1 { margin: 0; font-size: 22px; color: #881337; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #57534e; }
    .total-box { border: 2px solid #e11d48; background: #fff1f2; border-radius: 12px; padding: 12px 16px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: center; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #d6d3d1; padding: 8px 10px; }
    th { background: #f5f5f4; text-transform: uppercase; font-size: 11px; text-align: left; }
    tfoot td { background: #ffe4e6; font-weight: 900; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>Historial de Gastos y Egresos</h1>
      <p>Fecha de reporte: ${esc(fechaReporte)}</p>
    </div>
    <div style="font-size:12px;font-weight:700;color:#881337;">AppCacao</div>
  </div>
  <div class="total-box">
    <span style="font-size:12px;font-weight:800;text-transform:uppercase;color:#881337;">Total Gastos Registrados (${gastosRegistrados.length})</span>
    <span style="font-size:22px;font-weight:900;color:#be123c;">${esc(formatCOP(egresosCaja))}</span>
  </div>
  <table>
    <thead>
      <tr>
        <th>Fecha</th>
        <th>Categoría</th>
        <th>Concepto</th>
        <th>Registrado por</th>
        <th style="text-align:right;">Monto</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
    <tfoot>
      <tr>
        <td colspan="4">TOTAL EGRESOS</td>
        <td style="text-align:right;color:#be123c;">${esc(formatCOP(egresosCaja))}</td>
      </tr>
    </tfoot>
  </table>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  // Genera una ventana imprimible / PDF con todo el historial de ventas especificado
  const openSalesHistoryPrintWindow = () => {
    const win = window.open('', '_blank', 'width=1050,height=760');
    if (!win) {
      window.print();
      return;
    }
    const esc = (v: string) =>
      v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const fechaReporte = new Date().toLocaleDateString('es-CO', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    const ventasActivas = ventas
      .filter((v) => v.estadoVenta !== 'anulada')
      .slice()
      .sort((a, b) => b.fecha.localeCompare(a.fecha));

    const totalKilos = Math.round(ventasActivas.reduce((acc, v) => acc + (v.kilosVendidos || 0), 0) * 10) / 10;
    const kilosBuenos = Math.round(
      ventasActivas
        .filter((v) => (v.estadoCalidad || 'buen_estado') === 'buen_estado')
        .reduce((acc, v) => acc + (v.kilosVendidos || 0), 0) * 10
    ) / 10;
    const kilosMalos = Math.round(
      ventasActivas
        .filter((v) => v.estadoCalidad === 'mal_estado')
        .reduce((acc, v) => acc + (v.kilosVendidos || 0), 0) * 10
    ) / 10;

    const totalVendido = ventasActivas.reduce((acc, v) => acc + (v.totalVenta || 0), 0);
    const totalPagado = ventasActivas.filter((v) => v.pagado).reduce((acc, v) => acc + (v.totalVenta || 0), 0);
    const totalPendiente = ventasActivas.filter((v) => !v.pagado).reduce((acc, v) => acc + (v.totalVenta || 0), 0);
    const precioPromedioKg = totalKilos > 0 ? Math.round(totalVendido / totalKilos) : 0;

    const metodoPagoLabel = (m: MetodoPago) =>
      m === 'transferencia' ? 'Transferencia' : m === 'fiado_credito' ? 'Fiado / Crédito' : 'Efectivo';

    const rowsHtml =
      ventasActivas.length === 0
        ? `<tr><td colspan="10" style="text-align:center;padding:18px;color:#57534e;">No hay ventas registradas.</td></tr>`
        : ventasActivas
            .map((v) => {
              const cliente = clientes.find((c) => c.id === v.clienteId);
              const clienteVisible = cliente?.nombre || v.clienteNombre || 'Cliente';
              const finca = fincas.find((f) => f.id === v.fincaId);
              const esDirecta = Boolean(v.ventaDirecta) || Boolean(v.notas && /venta directa/i.test(v.notas));
              const calidadTxt = v.estadoCalidad === 'mal_estado' ? 'Mal estado' : 'Buen estado';
              const estadoPagoTxt = v.pagado ? 'Pagada' : 'Pendiente (fiado)';
              return `
                <tr>
                  <td>${esc(v.fecha)}</td>
                  <td style="font-weight:700;">${esc(v.comprobanteNumero || 'VENTA')}</td>
                  <td>${esc(clienteVisible)}</td>
                  <td>${esc(finca?.nombre || 'General')}</td>
                  <td>${esc(esDirecta ? 'Directo de la elba' : 'De bodega')}</td>
                  <td>${esc(calidadTxt)}</td>
                  <td style="text-align:right;font-weight:700;">${esc(String(v.kilosVendidos))} Kg</td>
                  <td style="text-align:right;">${esc(formatCOP(v.precioPorKg))}</td>
                  <td>
                    <span class="badge ${v.pagado ? 'badge-ok' : 'badge-warn'}">${esc(estadoPagoTxt)}</span>
                    <div style="font-size:10px;color:#57534e;margin-top:2px;">${esc(metodoPagoLabel(v.metodoPago))}</div>
                  </td>
                  <td style="text-align:right;font-weight:800;color:#065f46;">${esc(formatCOP(v.totalVenta))}</td>
                </tr>`;
            })
            .join('');

    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Historial Completo de Ventas - AppCacao</title>
  <style>
    @page { size: landscape; margin: 14mm; }
    body { font-family: Arial, sans-serif; color: #1c1917; margin: 20px; }
    .header { border-bottom: 3px solid #065f46; padding-bottom: 10px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; }
    .header h1 { margin: 0; font-size: 21px; color: #064e3b; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #57534e; }
    .summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
    .card { border: 2px solid #d6d3d1; border-radius: 10px; padding: 10px 12px; background: #fafaf9; }
    .card.green { border-color: #10b981; background: #ecfdf5; }
    .card.amber { border-color: #f59e0b; background: #fffbeb; }
    .card .label { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #57534e; }
    .card .val { font-size: 18px; font-weight: 900; margin-top: 2px; color: #064e3b; }
    .card .sub { font-size: 11px; color: #57534e; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th, td { border: 1px solid #d6d3d1; padding: 7px 8px; vertical-align: top; }
    th { background: #f5f5f4; text-transform: uppercase; font-size: 10px; text-align: left; }
    tfoot td { background: #d1fae5; font-weight: 900; font-size: 12px; }
    .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 800; }
    .badge-ok { background: #059669; color: #fff; }
    .badge-warn { background: #e11d48; color: #fff; }
    .footer-note { margin-top: 14px; font-size: 10.5px; color: #78716c; text-align: right; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>Historial Completo de Ventas de Cacao</h1>
      <p>Productor: ${esc(currentUserName || 'Propietario')} · Fecha del reporte: ${esc(fechaReporte)}</p>
    </div>
    <div style="font-size:12px;font-weight:800;color:#065f46;">AppCacao · ${ventasActivas.length} venta(s)</div>
  </div>

  <div class="summary">
    <div class="card green">
      <div class="label">Total Vendido</div>
      <div class="val">${esc(formatCOP(totalVendido))}</div>
      <div class="sub">${esc(String(totalKilos))} Kg (${esc(String(kilosBuenos))} buenos · ${esc(String(kilosMalos))} malos)</div>
    </div>
    <div class="card">
      <div class="label">Cobrado (Pagadas)</div>
      <div class="val">${esc(formatCOP(totalPagado))}</div>
      <div class="sub">${ventasActivas.filter((v) => v.pagado).length} venta(s) ingresadas a caja</div>
    </div>
    <div class="card amber">
      <div class="label">Pendiente por Cobrar</div>
      <div class="val" style="color:#b45309;">${esc(formatCOP(totalPendiente))}</div>
      <div class="sub">${ventasActivas.filter((v) => !v.pagado).length} venta(s) fiadas/pendientes</div>
    </div>
    <div class="card">
      <div class="label">Precio Promedio / Kg</div>
      <div class="val">${esc(formatCOP(precioPromedioKg))}</div>
      <div class="sub">Promedio ponderado total</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Fecha</th>
        <th>Comprobante</th>
        <th>Comprador</th>
        <th>Finca</th>
        <th>Origen</th>
        <th>Calidad</th>
        <th style="text-align:right;">Kilos</th>
        <th style="text-align:right;">Precio/Kg</th>
        <th>Pago</th>
        <th style="text-align:right;">Total</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
    <tfoot>
      <tr>
        <td colspan="6">TOTAL GENERAL (${ventasActivas.length} ventas)</td>
        <td style="text-align:right;">${esc(String(totalKilos))} Kg</td>
        <td style="text-align:right;">${esc(formatCOP(precioPromedioKg))}</td>
        <td>—</td>
        <td style="text-align:right;color:#065f46;">${esc(formatCOP(totalVendido))}</td>
      </tr>
    </tfoot>
  </table>

  <div class="footer-note">Documento generado automáticamente por AppCacao.</div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  // Formatea un valor numérico como moneda colombiana (COP) sin decimales
  const formatCOP = (monto: number) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 0
    }).format(monto);
  };

  // Genera una ventana emergente con el HTML de la factura lista para imprimir o guardar como PDF
  const openInvoiceWindow = (venta: Venta) => {
    const cliente = clientes.find((c) => c.id === venta.clienteId);
    const clienteFactura = cliente?.nombre || venta.clienteNombre || 'Cliente';
    const finca = fincas.find((f) => f.id === venta.fincaId);
    const invoiceHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Factura ${venta.comprobanteNumero || venta.id}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 0; padding: 32px; color: #111827; background: #f7f3e8; }
    .sheet { max-width: 820px; margin: 0 auto; background: white; border: 2px solid #1f2937; border-radius: 18px; padding: 28px; }
    .top { display:flex; justify-content:space-between; gap:20px; align-items:flex-start; border-bottom: 2px solid #d6c7a1; padding-bottom: 16px; margin-bottom: 18px; }
    h1 { margin: 0; font-size: 28px; }
    .muted { color: #6b7280; font-size: 12px; }
    table { width:100%; border-collapse: collapse; margin-top: 14px; }
    td { padding: 10px 0; border-bottom: 1px solid #e5e7eb; }
    .right { text-align:right; }
    .total { font-size: 20px; font-weight: 800; border-top: 2px solid #111827; padding-top: 12px; margin-top: 12px; }
    .badge { display:inline-block; padding: 6px 10px; border-radius: 999px; background:#166534; color:white; font-weight:700; font-size:12px; }
    .footer { margin-top: 24px; font-size: 12px; color:#6b7280; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div>
        <div class="badge">FACTURA DE CACAO</div>
        <h1>ADSO Cacao</h1>
        <div class="muted">Sistema de Gestión de Cacao para productor rural</div>
      </div>
      <div class="right">
        <div><strong>No.:</strong> ${venta.comprobanteNumero || venta.id}</div>
        <div><strong>Fecha:</strong> ${venta.fecha}</div>
      </div>
    </div>
    <table>
      <tr><td>Comprador</td><td class="right">${clienteFactura}</td></tr>
      <tr><td>Documento</td><td class="right">${cliente?.documento || 'N/A'}</td></tr>
      <tr><td>Finca</td><td class="right">${finca?.nombre || 'General'}</td></tr>
      <tr><td>Producto</td><td class="right">${venta.estadoCalidad === 'mal_estado' ? 'Cacao en Mal Estado (Menor Calidad)' : 'Cacao en Buen Estado'}</td></tr>
      <tr><td>Kilos vendidos</td><td class="right">${venta.kilosVendidos} Kg</td></tr>
      <tr><td>Precio por Kg</td><td class="right">${formatCOP(venta.precioPorKg)}</td></tr>
      <tr><td>Método de pago</td><td class="right">${venta.metodoPago}</td></tr>
    </table>
    <div class="total">TOTAL A PAGAR: ${formatCOP(venta.totalVenta)}</div>
    <div class="footer">
      Factura generada por ADSO Cacao. Puedes guardarla como PDF desde la ventana de impresión.
    </div>
  </div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`;
    const win = window.open('', '_blank', 'width=900,height=900');
    if (!win) return;
    win.document.open();
    win.document.write(invoiceHtml);
    win.document.close();
  };

  // Valida y registra una nueva venta de cacao con comprobante generado y aviso por voz
  const handleRegisterSale = (e: React.FormEvent) => {
    e.preventDefault();
    setSaleError('');
    if (!fincaIdSale) {
      setSaleError('Selecciona una finca antes de registrar la venta.');
      return;
    }
    if (modoVenta === 'bodega' && disponibleSeleccionado <= 0) {
      setSaleError(`No tienes kilos en bodega en ${estadoCalidadSale === 'mal_estado' ? 'mal estado' : 'buen estado'}. Si lo llevaste directo de la elba, elige "Directo de la elba".`);
      return;
    }
    if (kilosNum <= 0 || precioNum <= 0) {
      setSaleError('Ingresa una cantidad de kilos y un precio por kilo mayores a 0.');
      return;
    }
    if (modoVenta === 'bodega' && kilosNum > disponibleSeleccionado) {
      setSaleError(`Solo tienes ${disponibleSeleccionado} Kg disponibles en bodega en ${estadoCalidadSale === 'mal_estado' ? 'mal estado' : 'buen estado'}.`);
      return;
    }

    const clienteNombre = clienteNombreSale.trim();
    const clienteObj = clientes.find(c => c.nombre.toLowerCase() === clienteNombre.toLowerCase());
    const tipoProductoVenta: TipoProductoCacao =
      estadoCalidadSale === 'mal_estado' ? 'cacao_seco_corriente' : 'cacao_seco_premium';
    const esDirecta = modoVenta === 'directa';
    const nuevaVenta: Omit<Venta, 'id'> = {
      clienteId: clienteObj?.id || `cli-venta-${Date.now()}`,
      clienteNombre,
      fincaId: fincaIdSale,
      fecha: new Date().toISOString().split('T')[0],
      tipoProducto: tipoProductoVenta,
      kilosVendidos: kilosNum,
      precioPorKg: precioNum,
      totalVenta: totalVentaCOP,
      estadoCalidad: estadoCalidadSale,
      estadoVenta: 'confirmada' as const,
      metodoPago: pagadoSale ? metodoPago : 'fiado_credito',
      pagado: pagadoSale,
      comprobanteNumero: `FAC-${Math.floor(1000 + Math.random() * 9000)}`,
      ventaDirecta: esDirecta,
      notas: esDirecta ? 'Venta directa (bajado de la elba, sin pasar por bodega)' : undefined
    };

    onAddVenta(nuevaVenta);

    voiceAssistant.speak(
      pagadoSale
        ? `¡Venta registrada con éxito! Vendiste ${kilosNum} kilos por un valor de ${totalVentaCOP} pesos a ${clienteObj?.nombre || clienteNombre || 'cliente'}. El dinero ingresó automáticamente a la caja diaria.`
        : `¡Venta registrada como pendiente por cobrar! Vendiste ${kilosNum} kilos por ${totalVentaCOP} pesos a ${clienteObj?.nombre || clienteNombre || 'cliente'}.`
    );

    setKilosVendidos('');
    setPagadoSale(true);
    setSaleError('');
    setShowSaleModal(false);
  };

  // Recolecciones con jornales registrados para seleccionar en "Pago de Jornales"
  const recoleccionesConJornales = useMemo(
    () =>
      recolecciones
        .filter((r) => (r.jornalesUtilizados || 0) > 0)
        .sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [recolecciones]
  );

  const selectedJornalRecoleccion = useMemo(
    () => recoleccionesConJornales.find((r) => r.id === selectedJornalRecoleccionId) || null,
    [recoleccionesConJornales, selectedJornalRecoleccionId]
  );

  // Valida y registra un egreso (gasto) en la caja diaria con confirmación por voz
  const handleRegisterExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const monto = parseFloat(montoGasto) || 0;
    if (monto <= 0) return;

    onAddGastoCaja({
      fecha: new Date().toISOString().split('T')[0],
      tipo: 'egreso',
      concepto: conceptoGasto.trim() || 'Gasto registrado',
      monto,
      categoria: categoriaGasto,
      registradoPor: currentUserName
    });

    voiceAssistant.speak(`Gasto registrado por ${monto} pesos en concepto de ${conceptoGasto}.`);

    setConceptoGasto('');
    setMontoGasto('');
    setSelectedJornalRecoleccionId('');
    setValorPorJornal('');
    setShowExpenseModal(false);
  };

  // Crea un nuevo cliente/comprador en el directorio y limpia el formulario
  const handleCreateCliente = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombreClienteNew.trim()) return;

    onAddCliente({
      nombre: nombreClienteNew,
      documento: docClienteNew || 'N/A',
      telefono: telClienteNew || 'Sin teléfono',
      tipoCliente: tipoClienteNew,
      municipio: 'San Vicente de Chucurí'
    });

    voiceAssistant.speak(`Cliente ${nombreClienteNew} guardado en el directorio.`);
    setShowAddClienteModal(false);
    setNombreClienteNew('');
  };

  // Texto descriptivo leído por el botón de ayuda por voz del módulo
  const cajaAudioReadout = `Módulo de ventas y caja diaria. El saldo actual de tu caja es de ${saldoNetoCaja} pesos, con un total de ingresos por ${ingresosCaja} pesos y egresos por ${egresosCaja} pesos. Al registrar una venta, el valor se suma automáticamente a la caja.`;

  return (
    <div className="space-y-8 pb-12 animate-fadeIn">
      
      {/* Top Header */}
      <div className="bg-gradient-to-r from-lime-950 via-emerald-950 to-stone-950 border-4 border-lime-700 text-white p-6 rounded-3xl shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="bg-lime-400 text-lime-950 font-black text-xs px-2.5 py-0.5 rounded-full uppercase">
              DINERO Y VENTAS
            </span>
            <span className="text-lime-200 text-xs font-bold">Tablas: Clientes, Ventas y Caja Diario</span>
          </div>
          <h2 className="text-3xl font-black font-serif text-lime-100 flex items-center gap-2">
            <Wallet className="w-8 h-8 text-lime-300" />
            Ventas y Caja Diaria
          </h2>
          <p className="text-lime-200 text-sm mt-1">
            Registra la venta a cooperativas o compradores y observa el reflejo automático inmediato en el dinero del día.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <VoiceHelpButton
            textToRead={cajaAudioReadout}
            size="md"
          />
          <button
            type="button"
            onClick={() => setShowSaleModal(true)}
            className="px-5 py-3 rounded-2xl bg-emerald-400 hover:bg-emerald-300 active:scale-95 text-emerald-950 font-black text-base flex items-center gap-2 shadow-xl border-2 border-emerald-200 cursor-pointer"
          >
            <TrendingUp className="w-6 h-6 stroke-[3]" />
            <span>+ Registrar Venta</span>
          </button>
        </div>
      </div>

      {/* METRICAS DE CAJA Y BALANCE DEL DÍA */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Ingresos Total */}
        <div className="bg-emerald-50 border-4 border-emerald-600 p-6 rounded-3xl shadow-md flex items-center justify-between">
          <div>
            <span className="text-xs font-black text-emerald-900 uppercase">Total Ingresos (+ Ventas)</span>
            <h3 className="text-3xl font-black text-emerald-950 mt-1">{formatCOP(ingresosCaja)}</h3>
            <span className="text-xs font-bold text-emerald-800">Entradas por ventas de cacao</span>
          </div>
          <div className="p-3 bg-emerald-200 rounded-2xl border-2 border-emerald-400 text-emerald-950">
            <ArrowUpRight className="w-8 h-8" />
          </div>
        </div>

        {/* Egresos Total */}
        <div className="bg-rose-50 border-4 border-rose-600 p-6 rounded-3xl shadow-md flex items-center justify-between">
          <div>
            <span className="text-xs font-black text-rose-900 uppercase">Total Egresos (- Gastos)</span>
            <h3 className="text-3xl font-black text-rose-950 mt-1">{formatCOP(egresosCaja)}</h3>
            <span className="text-xs font-bold text-rose-800">Pagos de jornales, abonos, fletes</span>
          </div>
          <div className="p-3 bg-rose-200 rounded-2xl border-2 border-rose-400 text-rose-950">
            <ArrowDownRight className="w-8 h-8" />
          </div>
        </div>

      </div>

      {/* SECTOR DE ACCIONES RÁPIDAS Y NAVEGACIÓN SECUNDARIA */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border-3 border-stone-300 p-4 rounded-2xl">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSubTab('ventas_caja')}
            className={`px-4 py-2 rounded-xl font-extrabold text-sm border-2 cursor-pointer transition-all ${
              subTab === 'ventas_caja'
                ? 'bg-lime-800 text-white border-lime-950 shadow-md'
                : 'bg-stone-100 text-stone-700 border-stone-300 hover:bg-stone-200'
            }`}
          >
            💰 Movimientos de Caja y Ventas
          </button>
          <button
            onClick={() => setSubTab('historial_ventas')}
            className={`px-4 py-2 rounded-xl font-extrabold text-sm border-2 cursor-pointer transition-all ${
              subTab === 'historial_ventas'
                ? 'bg-lime-800 text-white border-lime-950 shadow-md'
                : 'bg-stone-100 text-stone-700 border-stone-300 hover:bg-stone-200'
            }`}
          >
            📋 Historial de Ventas ({ventas.length})
          </button>
          <button
            onClick={() => setSubTab('historial_gastos')}
            className={`px-4 py-2 rounded-xl font-extrabold text-sm border-2 cursor-pointer transition-all ${
              subTab === 'historial_gastos'
                ? 'bg-rose-800 text-white border-rose-950 shadow-md'
                : 'bg-stone-100 text-stone-700 border-stone-300 hover:bg-stone-200'
            }`}
          >
            💸 Historial de Gastos ({gastosRegistrados.length})
          </button>
          <button
            onClick={() => setSubTab('clientes')}
            className={`px-4 py-2 rounded-xl font-extrabold text-sm border-2 cursor-pointer transition-all ${
              subTab === 'clientes'
                ? 'bg-lime-800 text-white border-lime-950 shadow-md'
                : 'bg-stone-100 text-stone-700 border-stone-300 hover:bg-stone-200'
            }`}
          >
            👥 Directorio de Clientes ({clientes.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowExpenseModal(true)}
          className="px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white font-black text-sm flex items-center gap-1.5 shadow-md border border-rose-900 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>- Registrar Gasto (Jornal/Insumos)</span>
        </button>
      </div>

      {/* CONTENIDO PRINCIPAL SEGÚN SUBTAB */}
      {subTab === 'ventas_caja' || subTab === 'historial_ventas' ? (
        <div className="grid grid-cols-1 gap-6">
          
          {/* TABLA DE VENTAS REALIZADAS */}
          <div className="bg-white border-3 border-stone-300 rounded-3xl p-6 shadow-md space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-stone-200 pb-3">
              <h3 className="text-xl font-black text-stone-900 flex items-center gap-2">
                <TrendingUp className="w-6 h-6 text-emerald-600" />
                {subTab === 'historial_ventas' ? 'Historial de Ventas' : 'Ventas de Cacao Registradas'}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openSalesHistoryPrintWindow}
                  disabled={ventas.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-stone-300 disabled:text-stone-500 text-white text-xs sm:text-sm font-black shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Printer className="w-4 h-4" />
                  <span>Descargar PDF</span>
                </button>
                <VoiceHelpButton
                  textToRead="Lista de ventas realizadas. Muestra a qué cliente se vendió, el valor recibido y permite descargar todo el historial en PDF."
                  size="sm"
                />
              </div>
            </div>

            <div className="space-y-3">
              {ventas.length === 0 && (
                <div className="p-4 rounded-2xl border-2 border-dashed border-stone-300 text-center text-sm text-stone-600 font-semibold bg-stone-50">
                  Todavía no hay ventas registradas. Usa “Registrar Venta” para empezar a sumar dinero a la caja.
                </div>
              )}
              {ventas.map((v) => {
                const cliente = clientes.find(c => c.id === v.clienteId);
                const clienteVisible = cliente?.nombre || v.clienteNombre || 'Cliente';
                const finca = fincas.find(f => f.id === v.fincaId);

                const esDirecta = Boolean(v.ventaDirecta) || Boolean(v.notas && /venta directa/i.test(v.notas));

                return (
                  <div key={v.id} className="p-4 bg-emerald-50/70 rounded-2xl border-2 border-emerald-300 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-black text-emerald-800 bg-emerald-200 px-2 py-0.5 rounded">
                            {v.comprobanteNumero || 'VENTA'}
                          </span>
                          <span
                            className={`text-[11px] font-black px-2 py-0.5 rounded ${
                              esDirecta
                                ? 'bg-amber-200 text-amber-950'
                                : 'bg-stone-200 text-stone-800'
                            }`}
                          >
                            {esDirecta ? 'Directo de la elba' : 'De bodega'}
                          </span>
                          <span
                            className={`text-[11px] font-black px-2 py-0.5 rounded ${
                              v.pagado
                                ? 'bg-emerald-600 text-white'
                                : 'bg-rose-600 text-white'
                            }`}
                          >
                            {v.pagado ? 'Pagada' : 'Pendiente (fiado)'}
                          </span>
                        </div>
                        <h4 className="text-lg font-black text-stone-900 mt-1">{clienteVisible}</h4>
                        <p className="text-xs font-bold text-stone-600">
                          Finca: {finca?.nombre || 'General'} | Fecha: {v.fecha}
                        </p>
                      </div>

                      <div className="text-right">
                        <span className="text-xl font-black text-emerald-950 block">{formatCOP(v.totalVenta)}</span>
                        <span className="text-xs font-bold text-emerald-800 bg-white px-2 py-0.5 rounded border border-emerald-300">
                          {v.kilosVendidos} Kg @ {formatCOP(v.precioPorKg)}/Kg · {v.estadoCalidad === 'mal_estado' ? 'Mal estado' : 'Buen estado'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-emerald-200 text-xs font-bold text-stone-700">
                      <span>Método: {v.metodoPago.toUpperCase()}</span>
                      <div className="flex gap-3">
                        <button
                          onClick={() => setPrintedVentaTicket(v)}
                          className="text-emerald-800 underline hover:text-emerald-950 flex items-center gap-1 cursor-pointer font-black"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Ver Ticket
                        </button>
                        <button
                          onClick={() => setInvoiceVenta(v)}
                          className="text-lime-800 underline hover:text-lime-950 flex items-center gap-1 cursor-pointer font-black"
                        >
                          <DollarSign className="w-3.5 h-3.5" />
                          Factura PDF
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      ) : subTab === 'historial_gastos' ? (
        /* HISTORIAL DE GASTOS / EGRESOS */
        <div className="bg-white border-3 border-stone-300 rounded-3xl p-6 shadow-md space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-stone-200 pb-3">
            <div>
              <h3 className="text-xl font-black text-stone-900 flex items-center gap-2">
                <ArrowDownRight className="w-6 h-6 text-rose-600" />
                Historial de Gastos ({gastosRegistrados.length})
              </h3>
              <p className="text-xs font-semibold text-stone-500">
                Detalle de pagos de jornales, insumos, fletes y otros egresos registrados.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openExpensesPrintWindow}
                className="px-4 py-2 rounded-xl bg-rose-800 hover:bg-rose-900 text-white text-xs sm:text-sm font-black flex items-center gap-2 shadow-sm cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Imprimir Gastos
              </button>
              <VoiceHelpButton
                textToRead={`Historial de gastos. Tienes ${gastosRegistrados.length} gastos registrados por un total de ${egresosCaja} pesos.`}
                size="sm"
              />
            </div>
          </div>

          {gastosRegistrados.length === 0 ? (
            <div className="p-5 rounded-2xl border-2 border-dashed border-stone-300 text-center text-sm text-stone-600 font-semibold bg-stone-50">
              Todavía no hay gastos registrados. Usa “- Registrar Gasto (Jornal/Insumos)” para agregar uno.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="bg-rose-50 border-b-2 border-rose-200 text-rose-900 text-xs font-black uppercase">
                    <th className="p-3">Fecha</th>
                    <th className="p-3">Categoría</th>
                    <th className="p-3">Concepto</th>
                    <th className="p-3">Registrado por</th>
                    <th className="p-3 text-right">Monto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 text-sm font-bold text-stone-900">
                  {gastosRegistrados.map((gasto) => (
                    <tr key={gasto.id} className="hover:bg-rose-50/40">
                      <td className="p-3 whitespace-nowrap">{gasto.fecha}</td>
                      <td className="p-3">
                        <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-rose-100 text-rose-900 border border-rose-300">
                          {categoriaGastoLabels[gasto.categoria] || gasto.categoria}
                        </span>
                      </td>
                      <td className="p-3">{gasto.concepto}</td>
                      <td className="p-3 text-stone-600">{gasto.registradoPor}</td>
                      <td className="p-3 text-right font-black text-rose-800 whitespace-nowrap">
                        -{formatCOP(gasto.monto)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-rose-50 border-t-2 border-rose-300 text-sm font-black">
                    <td colSpan={4} className="p-3 text-rose-950 uppercase">
                      Total Egresos ({gastosRegistrados.length} registro(s))
                    </td>
                    <td className="p-3 text-right text-rose-800 whitespace-nowrap">
                      -{formatCOP(egresosCaja)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* DIRECTORIO DE CLIENTES */
        <div className="bg-white border-3 border-stone-300 rounded-3xl p-6 shadow-md space-y-4">
          <div className="flex items-center justify-between border-b-2 border-stone-200 pb-3">
            <div>
              <h3 className="text-2xl font-black text-stone-900 flex items-center gap-2">
                <Users className="w-7 h-7 text-lime-800" />
                Clientes y Compradores de Cacao
              </h3>
              <p className="text-xs text-stone-600 font-bold">
                Cooperativas, intermediarios y compradores frecuentes.
              </p>
            </div>

            <button
              onClick={() => setShowAddClienteModal(true)}
              className="px-4 py-2.5 rounded-2xl bg-lime-700 hover:bg-lime-600 text-white font-black text-sm flex items-center gap-1.5 cursor-pointer shadow-md"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              + Agregar Cliente
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {clientes.map((c) => (
              <div key={c.id} className="p-4 rounded-2xl bg-stone-50 border-2 border-stone-300 space-y-2">
                <span className="bg-amber-100 text-amber-900 text-xs font-black px-2 py-0.5 rounded uppercase">
                  {c.tipoCliente}
                </span>
                <h4 className="text-lg font-black text-stone-900">{c.nombre}</h4>
                <p className="text-xs text-stone-600 font-semibold">NIT/CC: {c.documento}</p>
                <p className="text-xs text-stone-600 font-semibold">📞 Tel: {c.telefono}</p>
                <p className="text-xs text-stone-600 font-semibold">📍 {c.municipio}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL PARA REGISTRAR VENTA (REQUISITO CLAVE Y AUTOMATIZACIÓN DE CAJA) */}
      {showSaleModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border-4 border-emerald-800 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl animate-scaleUp">
            <div className="flex items-center justify-between border-b-2 border-emerald-100 pb-2">
              <h3 className="text-2xl font-black text-stone-900 flex items-center gap-2">
                <TrendingUp className="w-7 h-7 text-emerald-700" />
                Registrar Nueva Venta de Cacao
              </h3>
              <button
                type="button"
                onClick={() => setShowSaleModal(false)}
                className="p-1 rounded-lg bg-stone-100 text-stone-700 hover:bg-stone-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRegisterSale} className="space-y-4">
              {/* Modo de venta: De bodega vs Directo de la elba */}
              <div>
                <span className="block text-sm font-extrabold text-stone-800 mb-1.5">
                  ¿De dónde sale el cacao que vendiste?
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setModoVenta('bodega');
                      setSaleError('');
                    }}
                    className={`p-3 rounded-2xl border-2 text-left transition-colors cursor-pointer ${
                      modoVenta === 'bodega'
                        ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                        : 'bg-stone-50 border-stone-300 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    <span className="block text-sm font-black">De bodega</span>
                    <span className="block text-xs font-semibold opacity-75 mt-0.5">
                      Ya pesado ({disponibleBuenEstado + disponibleMalEstado} Kg disp.)
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setModoVenta('directa');
                      setSelectedRecoleccionId('');
                      setSaleError('');
                    }}
                    className={`p-3 rounded-2xl border-2 text-left transition-colors cursor-pointer ${
                      modoVenta === 'directa'
                        ? 'bg-amber-50 border-amber-600 text-amber-950'
                        : 'bg-stone-50 border-stone-300 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    <span className="block text-sm font-black">Directo de la elba</span>
                    <span className="block text-xs font-semibold opacity-75 mt-0.5">
                      Pesado donde el comprador
                    </span>
                  </button>
                </div>
              </div>

              {/* Cliente */}
              <div>
                <label className="block text-sm font-extrabold text-stone-800 mb-1">
                  1. ¿A quién le vendiste? (Escribe el nombre del comprador):
                </label>
                <input
                  list="clientes-venta"
                  value={clienteNombreSale}
                  onChange={(e) => setClienteNombreSale(e.target.value)}
                  placeholder="Ej: Cooperativa Cacaotera, Juan Pérez..."
                  className="w-full p-3 rounded-2xl border-2 border-stone-300 font-bold text-lg text-stone-900 bg-white"
                />
                <datalist id="clientes-venta">
                  {clientes.map((c) => (
                    <option key={c.id} value={c.nombre} />
                  ))}
                </datalist>
              </div>

              {/* Finca de Origen */}
              <div>
                <label className="block text-sm font-extrabold text-stone-800 mb-1">
                  2. ¿De qué finca proviene el cacao?:
                </label>
                <select
                  value={fincaIdSale}
                  onChange={(e) => {
                    setFincaIdSale(e.target.value);
                    setSelectedRecoleccionId('');
                    setKilosVendidos('');
                    setSaleError('');
                  }}
                  className="w-full p-3 rounded-2xl border-2 border-stone-300 font-bold text-base text-stone-900 bg-white"
                >
                  {fincas.map(f => (
                    <option key={f.id} value={f.id}>{f.nombre}</option>
                  ))}
                </select>
              </div>

              {/* Combo de Cosechas con saldo disponible (solo en modo bodega) */}
              {modoVenta === 'bodega' && (
                <div>
                  <label className="block text-sm font-extrabold text-stone-800 mb-1">
                    3. ¿Qué cosecha con saldo vas a vender?:
                  </label>
                  <select
                    value={selectedRecoleccionId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedRecoleccionId(nextId);
                      if (!nextId) setKilosVendidos('');
                      setSaleError('');
                    }}
                    className="w-full p-3 rounded-2xl border-2 border-amber-400 font-bold text-sm sm:text-base text-stone-900 bg-amber-50/40"
                  >
                    <option value="">
                      Todas las disponibles en bodega ({disponibleBuenEstado} Kg bueno / {disponibleMalEstado} Kg mal)
                    </option>
                    {cosechasDisponibles.map(({ rec, restanteBuen, restanteMal }) => (
                      <option key={rec.id} value={rec.id}>
                        {rec.fecha} — Quedan {restanteBuen} Kg bueno / {restanteMal} Kg mal ({rec.responsable})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Estado / Calidad del cacao */}
              <div>
                <span className="block text-sm font-extrabold text-stone-800 mb-2">
                  {modoVenta === 'bodega' ? '4. Tipo de cacao a vender:' : '3. Tipo de cacao vendido:'}
                </span>
                <div className="grid grid-cols-2 gap-3">
                  {([
                    ['buen_estado', 'Buen estado', kilosBuenParaVenta],
                    ['mal_estado', 'Mal estado (menor calidad)', kilosMalParaVenta]
                  ] as const).map(([value, label, disp]) => {
                    const disabled = modoVenta === 'bodega' && disp <= 0;
                    const active = estadoCalidadSale === value && !disabled;
                    return (
                      <label
                        key={value}
                        className={`p-3 rounded-2xl border-2 font-black transition-colors ${
                          disabled
                            ? 'bg-stone-100 border-stone-200 text-stone-400 cursor-not-allowed'
                            : active
                              ? value === 'mal_estado'
                                ? 'bg-rose-100 border-rose-600 text-rose-950 cursor-pointer'
                                : 'bg-emerald-100 border-emerald-600 text-emerald-950 cursor-pointer'
                              : 'bg-stone-50 border-stone-300 text-stone-700 cursor-pointer hover:bg-stone-100'
                        }`}
                      >
                        <div className="flex items-center">
                          <input
                            type="radio"
                            name="estado-calidad-venta"
                            value={value}
                            disabled={disabled}
                            checked={estadoCalidadSale === value}
                            onChange={() => {
                              setEstadoCalidadSale(value);
                              setSaleError('');
                            }}
                            className="mr-2"
                          />
                          <span className="text-sm">{label}</span>
                        </div>
                        {modoVenta === 'bodega' && (
                          <span className="block text-xs font-bold mt-1 ml-5">
                            {disp > 0 ? `${disp} Kg disponibles` : 'Sin kilos en bodega'}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              {(saleError || superaDisponible) && (
                <div className="p-3 rounded-2xl border-2 border-rose-300 bg-rose-50 text-rose-900 text-xs font-black">
                  {saleError || `Solo tienes ${disponibleSeleccionado} Kg disponibles en bodega en ${estadoCalidadSale === 'mal_estado' ? 'mal estado' : 'buen estado'}.`}
                </div>
              )}

              {/* Kilos y Precio por Kg */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-sm font-extrabold text-stone-800">
                      Kilos Vendidos (Kg):
                    </label>
                    {modoVenta === 'bodega' && disponibleSeleccionado > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setKilosVendidos(String(disponibleSeleccionado));
                          setSaleError('');
                        }}
                        className="text-[11px] font-black text-emerald-800 underline hover:text-emerald-950 cursor-pointer"
                      >
                        Todo ({disponibleSeleccionado} Kg)
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    required
                    min="0.1"
                    max={modoVenta === 'bodega' && disponibleSeleccionado > 0 ? disponibleSeleccionado : undefined}
                    step="0.1"
                    disabled={modoVenta === 'bodega' && disponibleSeleccionado <= 0}
                    placeholder={
                      modoVenta === 'directa'
                        ? 'Ej: 120'
                        : disponibleSeleccionado > 0
                          ? `Máx ${disponibleSeleccionado}`
                          : 'Sin kilos'
                    }
                    value={kilosVendidos}
                    onChange={(e) => {
                      setKilosVendidos(e.target.value);
                      setSaleError('');
                    }}
                    className={`w-full p-3 rounded-2xl border-2 font-black text-2xl ${
                      modoVenta === 'bodega' && disponibleSeleccionado <= 0
                        ? 'border-stone-300 bg-stone-100 text-stone-400 cursor-not-allowed'
                        : superaDisponible
                          ? 'border-rose-500 bg-rose-50 text-rose-950'
                          : 'border-emerald-500 text-emerald-950'
                    }`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-sm font-extrabold text-stone-800">
                      Precio por Kg ($ COP):
                    </label>
                    {precioReferenciaHoy !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setPrecioPorKg(String(precioReferenciaHoy));
                          setSaleError('');
                        }}
                        className="text-[11px] font-black text-emerald-800 underline hover:text-emerald-950 cursor-pointer"
                      >
                        Ref. hoy ({formatCOP(precioReferenciaHoy)})
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    required
                    min="1"
                    step="1"
                    placeholder={precioReferenciaHoy ? String(precioReferenciaHoy) : 'Ej: 15500'}
                    disabled={modoVenta === 'bodega' && disponibleSeleccionado <= 0}
                    value={precioPorKg}
                    onChange={(e) => {
                      setPrecioPorKg(e.target.value);
                      setSaleError('');
                    }}
                    className={`w-full p-3 rounded-2xl border-2 font-black text-2xl ${
                      modoVenta === 'bodega' && disponibleSeleccionado <= 0
                        ? 'border-stone-300 bg-stone-100 text-stone-400 cursor-not-allowed'
                        : 'border-emerald-500 text-emerald-950'
                    }`}
                  />
                </div>
              </div>

              {/* Estado del pago: Pagado vs Pendiente/Fiado */}
              <div>
                <span className="block text-sm font-extrabold text-stone-800 mb-1.5">
                  ¿Ya te pagaron esta venta?
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPagadoSale(true)}
                    className={`p-2.5 rounded-2xl border-2 text-xs sm:text-sm font-black transition-colors cursor-pointer ${
                      pagadoSale
                        ? 'bg-emerald-100 border-emerald-600 text-emerald-950'
                        : 'bg-stone-50 border-stone-300 text-stone-700'
                    }`}
                  >
                    Sí, ya me pagaron
                  </button>
                  <button
                    type="button"
                    onClick={() => setPagadoSale(false)}
                    className={`p-2.5 rounded-2xl border-2 text-xs sm:text-sm font-black transition-colors cursor-pointer ${
                      !pagadoSale
                        ? 'bg-amber-100 border-amber-600 text-amber-950'
                        : 'bg-stone-50 border-stone-300 text-stone-700'
                    }`}
                  >
                    No, quedó fiado (pendiente)
                  </button>
                </div>
              </div>

              {/* Total Calculado Automático */}
              <div className="bg-emerald-950 text-emerald-100 p-4 rounded-2xl border-2 border-emerald-500 text-center">
                <span className="block text-xs font-bold text-emerald-300 uppercase">VALOR TOTAL DE LA VENTA</span>
                <span className="text-3xl font-black text-emerald-200 block mt-1">{formatCOP(totalVentaCOP)}</span>
                <span className="text-xs text-emerald-300 font-semibold block mt-1">
                  {pagadoSale
                    ? '⚡ Se sumará automáticamente a la caja diaria de hoy.'
                    : '⏳ Quedará registrada como pendiente por cobrar (no entra a caja todavía).'}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSaleModal(false)}
                  className="px-4 py-3 rounded-2xl bg-stone-200 font-bold text-stone-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={(modoVenta === 'bodega' && disponibleSeleccionado <= 0) || superaDisponible || kilosNum <= 0 || precioNum <= 0}
                  className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-stone-300 disabled:text-stone-500 disabled:border-stone-400 disabled:cursor-not-allowed text-white font-black text-lg border-2 border-emerald-900 shadow-xl cursor-pointer"
                >
                  ¡Confirmar Venta!
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PARA REGISTRAR GASTO EN CAJA */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border-4 border-rose-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-xl font-black text-stone-900 flex items-center gap-2">
              <ArrowDownRight className="w-6 h-6 text-rose-600" />
              Registrar Salida de Dinero / Gasto
            </h3>

            <form onSubmit={handleRegisterExpense} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-stone-800 mb-1">Categoría:</label>
                <select
                  value={categoriaGasto}
                  onChange={(e) => {
                    const nextCat = e.target.value as CategoriaGasto;
                    setCategoriaGasto(nextCat);
                    if (nextCat !== 'pago_jornales') {
                      setSelectedJornalRecoleccionId('');
                      setValorPorJornal('');
                    }
                  }}
                  className="w-full p-2.5 rounded-xl border-2 border-stone-300 font-bold text-sm bg-white"
                >
                  <option value="pago_jornales">Pago de Jornales</option>
                  <option value="insumos_fertilizante">Insumos y Fertilizantes</option>
                  <option value="transporte_flete">Transporte y Fletes</option>
                  <option value="mantenimiento_herramientas">Herramientas y Mantenimiento</option>
                  <option value="alimentacion">Alimentación Trabajo</option>
                  <option value="otros_gastos">Otros Gastos</option>
                </select>
              </div>

              {categoriaGasto === 'pago_jornales' && (
                <div className="space-y-2.5 p-3 rounded-2xl bg-amber-50 border-2 border-amber-300">
                  <div>
                    <label className="block text-xs font-black text-amber-950 mb-1">
                      Jornales registrados en cosechas:
                    </label>
                    <select
                      value={selectedJornalRecoleccionId}
                      onChange={(e) => {
                        const recId = e.target.value;
                        setSelectedJornalRecoleccionId(recId);
                        const rec = recoleccionesConJornales.find((r) => r.id === recId);
                        if (rec) {
                          const fincaNombre = fincas.find((f) => f.id === rec.fincaId)?.nombre || 'Finca';
                          const etiquetaJornal = rec.jornalesUtilizados === 1 ? 'jornal' : 'jornales';
                          setConceptoGasto(`Pago ${rec.jornalesUtilizados} ${etiquetaJornal} - ${fincaNombre} (${rec.fecha})`);
                          const valorUnit = parseFloat(valorPorJornal) || 0;
                          if (valorUnit > 0) {
                            setMontoGasto(String(Math.round(rec.jornalesUtilizados * valorUnit)));
                          }
                        }
                      }}
                      className="w-full p-2.5 rounded-xl border-2 border-amber-400 font-bold text-sm bg-white text-stone-900"
                    >
                      <option value="">
                        {recoleccionesConJornales.length > 0
                          ? 'Selecciona una cosecha con jornales...'
                          : 'No hay jornales registrados en cosechas'}
                      </option>
                      {recoleccionesConJornales.map((rec) => {
                        const fincaNombre = fincas.find((f) => f.id === rec.fincaId)?.nombre || 'Finca';
                        const etiquetaJornal = rec.jornalesUtilizados === 1 ? 'jornal' : 'jornales';
                        return (
                          <option key={rec.id} value={rec.id}>
                            {rec.fecha} — {fincaNombre} — {rec.jornalesUtilizados} {etiquetaJornal} ({rec.responsable})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {selectedJornalRecoleccion && (
                    <div>
                      <label className="block text-xs font-bold text-amber-900 mb-1">
                        Valor por jornal ($ COP) — {selectedJornalRecoleccion.jornalesUtilizados}{' '}
                        {selectedJornalRecoleccion.jornalesUtilizados === 1 ? 'jornal' : 'jornales'}:
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        placeholder="Ej: 50000"
                        value={valorPorJornal}
                        onChange={(e) => {
                          const val = e.target.value;
                          setValorPorJornal(val);
                          const unit = parseFloat(val) || 0;
                          setMontoGasto(
                            unit > 0 ? String(Math.round(selectedJornalRecoleccion.jornalesUtilizados * unit)) : ''
                          );
                        }}
                        className="w-full p-2.5 rounded-xl border-2 border-amber-400 font-black text-base text-amber-950 bg-white"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-stone-800">Concepto del Gasto:</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Pago 2 Jornales de recolección"
                  value={conceptoGasto}
                  onChange={(e) => setConceptoGasto(e.target.value)}
                  className="w-full p-3 rounded-2xl border-2 border-stone-300 font-bold text-base text-stone-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-800">Monto pagado ($ COP):</label>
                <input
                  type="number"
                  required
                  min="1"
                  step="1"
                  placeholder="Ej: 160000"
                  value={montoGasto}
                  onChange={(e) => setMontoGasto(e.target.value)}
                  className="w-full p-3 rounded-2xl border-2 border-rose-400 font-black text-2xl text-rose-950 bg-rose-50"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="px-4 py-2 rounded-xl bg-stone-200 font-bold text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-rose-700 text-white font-bold text-sm"
                >
                  Guardar Gasto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PARA IMPRIMIR COMPROBANTE DE VENTA */}
      {printedVentaTicket && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border-4 border-stone-900 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl font-mono">
            <div className="text-center border-b-2 border-dashed border-stone-400 pb-3">
              <h4 className="text-xl font-black font-sans uppercase">ADSO CACAO</h4>
              <p className="text-xs">COMPROBANTE DE VENTA DE CACAO</p>
              <p className="text-xs">{printedVentaTicket.comprobanteNumero}</p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span>Fecha:</span>
                <span className="font-bold">{printedVentaTicket.fecha}</span>
              </div>
              <div className="flex justify-between">
                <span>Comprador:</span>
                <span className="font-bold">{clientes.find((c) => c.id === printedVentaTicket.clienteId)?.nombre || printedVentaTicket.clienteNombre || 'Cliente'}</span>
              </div>
              <div className="flex justify-between">
                <span>Kilos Vendidos:</span>
                <span className="font-bold">{printedVentaTicket.kilosVendidos} Kg</span>
              </div>
              <div className="flex justify-between">
                <span>Precio / Kg:</span>
                <span className="font-bold">{formatCOP(printedVentaTicket.precioPorKg)}</span>
              </div>
              <div className="flex justify-between text-sm font-black border-t border-b py-2 my-2">
                <span>TOTAL RECAUDADO:</span>
                <span>{formatCOP(printedVentaTicket.totalVenta)}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 font-sans">
              <button
                type="button"
                onClick={() => setPrintedVentaTicket(null)}
                className="px-4 py-2 rounded-xl bg-stone-200 font-bold text-xs"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => {
                  window.print();
                }}
                className="px-4 py-2 rounded-xl bg-stone-900 text-white font-bold text-xs flex items-center gap-1"
              >
                <Printer className="w-4 h-4" /> Imprimir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE VISTA PREVIA Y GENERACIÓN DE FACTURA PDF */}
      {invoiceVenta && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border-4 border-lime-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-lime-100 pb-2">
              <h3 className="text-xl font-black text-stone-900 flex items-center gap-2">
                <DollarSign className="w-6 h-6 text-lime-700" />
                Factura Lista
              </h3>
              <button
                type="button"
                onClick={() => setInvoiceVenta(null)}
                className="p-1 rounded-lg bg-stone-100 text-stone-700 hover:bg-stone-200 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="bg-lime-50 border-2 border-lime-200 rounded-2xl p-4 space-y-2 text-sm font-bold text-stone-800">
              <p><span className="text-stone-500">Comprador:</span> {clientes.find((c) => c.id === invoiceVenta.clienteId)?.nombre || invoiceVenta.clienteNombre || 'Cliente'}</p>
              <p><span className="text-stone-500">Factura:</span> {invoiceVenta.comprobanteNumero}</p>
              <p><span className="text-stone-500">Fecha:</span> {invoiceVenta.fecha}</p>
              <p><span className="text-stone-500">Kilos:</span> {invoiceVenta.kilosVendidos} Kg</p>
              <p><span className="text-stone-500">Total:</span> {formatCOP(invoiceVenta.totalVenta)}</p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInvoiceVenta(null)}
                className="px-4 py-2 rounded-xl bg-stone-200 font-bold text-xs"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => openInvoiceWindow(invoiceVenta)}
                className="px-5 py-2 rounded-xl bg-lime-700 text-white font-bold text-sm flex items-center gap-1"
              >
                <Printer className="w-4 h-4" />
                Generar PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL AGREGAR CLIENTE */}
      {showAddClienteModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border-4 border-stone-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-xl font-black text-stone-900">Agregar Nuevo Comprador/Cliente</h3>
            <form onSubmit={handleCreateCliente} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-stone-800">Nombre / Razón Social:</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Cooperativa Cacaotera"
                  value={nombreClienteNew}
                  onChange={(e) => setNombreClienteNew(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 font-bold text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-800">Cédula / NIT:</label>
                <input
                  type="text"
                  placeholder="Ej: 900.123.456-1"
                  value={docClienteNew}
                  onChange={(e) => setDocClienteNew(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 font-bold text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-800">Teléfono:</label>
                <input
                  type="text"
                  placeholder="Ej: 310 123 4567"
                  value={telClienteNew}
                  onChange={(e) => setTelClienteNew(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 font-bold text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddClienteModal(false)}
                  className="px-4 py-2 rounded-xl bg-stone-200 font-bold text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-stone-900 text-white font-bold text-sm"
                >
                  Guardar Cliente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
