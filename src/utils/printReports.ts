/**
 * Generadores de ventanas imprimibles / PDF para reportes de ventas, gastos y facturas.
 * Extraídos de VentasCajaView para mantener el componente enfocado en la interfaz.
 */
import type { Cliente, Finca, MetodoPago, MovimientoCaja, Venta } from '../types';
import { escapeHtml, formatCOP } from './format';

export const CATEGORIA_GASTO_LABELS: Record<string, string> = {
  pago_jornales: 'Pago de Jornales',
  insumos_fertilizante: 'Insumos y Fertilizantes',
  transporte_flete: 'Transporte y Fletes',
  mantenimiento_herramientas: 'Herramientas y Mantenimiento',
  alimentacion: 'Alimentación Trabajo',
  otros_gastos: 'Otros Gastos'
};

/** Genera una ventana imprimible con el historial completo de gastos. */
export function openExpensesPrintWindow(gastosRegistrados: MovimientoCaja[], egresosCaja: number): void {
  const win = window.open('', '_blank', 'width=900,height=720');
  if (!win) {
    window.print();
    return;
  }
  const fechaReporte = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
  const rowsHtml =
    gastosRegistrados.length === 0
      ? `<tr><td colspan="5" style="text-align:center;padding:16px;color:#57534e;">No hay gastos registrados.</td></tr>`
      : gastosRegistrados
          .map(
            (g) => `
              <tr>
                <td>${escapeHtml(g.fecha)}</td>
                <td>${escapeHtml(CATEGORIA_GASTO_LABELS[g.categoria] || g.categoria)}</td>
                <td>${escapeHtml(g.concepto)}</td>
                <td>${escapeHtml(g.registradoPor || 'Propietario')}</td>
                <td style="text-align:right;font-weight:700;color:#be123c;">-${escapeHtml(formatCOP(g.monto))}</td>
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
      <p>Fecha de reporte: ${escapeHtml(fechaReporte)}</p>
    </div>
    <div style="font-size:12px;font-weight:700;color:#881337;">AppCacao</div>
  </div>
  <div class="total-box">
    <span style="font-size:12px;font-weight:800;text-transform:uppercase;color:#881337;">Total Gastos Registrados (${gastosRegistrados.length})</span>
    <span style="font-size:22px;font-weight:900;color:#be123c;">${escapeHtml(formatCOP(egresosCaja))}</span>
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
        <td style="text-align:right;color:#be123c;">${escapeHtml(formatCOP(egresosCaja))}</td>
      </tr>
    </tfoot>
  </table>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

/** Genera una ventana imprimible / PDF con todo el historial de ventas. */
export function openSalesHistoryPrintWindow(params: {
  ventas: Venta[];
  clientes: Cliente[];
  fincas: Finca[];
  currentUserName: string;
}): void {
  const { ventas, clientes, fincas, currentUserName } = params;
  const win = window.open('', '_blank', 'width=1050,height=760');
  if (!win) {
    window.print();
    return;
  }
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
                  <td>${escapeHtml(v.fecha)}</td>
                  <td style="font-weight:700;">${escapeHtml(v.comprobanteNumero || 'VENTA')}</td>
                  <td>${escapeHtml(clienteVisible)}</td>
                  <td>${escapeHtml(finca?.nombre || 'General')}</td>
                  <td>${escapeHtml(esDirecta ? 'Directo de la elba' : 'De bodega')}</td>
                  <td>${escapeHtml(calidadTxt)}</td>
                  <td style="text-align:right;font-weight:700;">${escapeHtml(String(v.kilosVendidos))} Kg</td>
                  <td style="text-align:right;">${escapeHtml(formatCOP(v.precioPorKg))}</td>
                  <td>
                    <span class="badge ${v.pagado ? 'badge-ok' : 'badge-warn'}">${escapeHtml(estadoPagoTxt)}</span>
                    <div style="font-size:10px;color:#57534e;margin-top:2px;">${escapeHtml(metodoPagoLabel(v.metodoPago))}</div>
                  </td>
                  <td style="text-align:right;font-weight:800;color:#065f46;">${escapeHtml(formatCOP(v.totalVenta))}</td>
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
      <p>Productor: ${escapeHtml(currentUserName || 'Propietario')} · Fecha del reporte: ${escapeHtml(fechaReporte)}</p>
    </div>
    <div style="font-size:12px;font-weight:800;color:#065f46;">AppCacao · ${ventasActivas.length} venta(s)</div>
  </div>

  <div class="summary">
    <div class="card green">
      <div class="label">Total Vendido</div>
      <div class="val">${escapeHtml(formatCOP(totalVendido))}</div>
      <div class="sub">${escapeHtml(String(totalKilos))} Kg (${escapeHtml(String(kilosBuenos))} buenos · ${escapeHtml(String(kilosMalos))} malos)</div>
    </div>
    <div class="card">
      <div class="label">Cobrado (Pagadas)</div>
      <div class="val">${escapeHtml(formatCOP(totalPagado))}</div>
      <div class="sub">${ventasActivas.filter((v) => v.pagado).length} venta(s) ingresadas a caja</div>
    </div>
    <div class="card amber">
      <div class="label">Pendiente por Cobrar</div>
      <div class="val" style="color:#b45309;">${escapeHtml(formatCOP(totalPendiente))}</div>
      <div class="sub">${ventasActivas.filter((v) => !v.pagado).length} venta(s) fiadas/pendientes</div>
    </div>
    <div class="card">
      <div class="label">Precio Promedio / Kg</div>
      <div class="val">${escapeHtml(formatCOP(precioPromedioKg))}</div>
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
        <td style="text-align:right;">${escapeHtml(String(totalKilos))} Kg</td>
        <td style="text-align:right;">${escapeHtml(formatCOP(precioPromedioKg))}</td>
        <td>—</td>
        <td style="text-align:right;color:#065f46;">${escapeHtml(formatCOP(totalVendido))}</td>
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
}

/** Genera una ventana emergente con el HTML de la factura lista para imprimir o guardar como PDF. */
export function openInvoiceWindow(venta: Venta, clientes: Cliente[], fincas: Finca[]): void {
  const cliente = clientes.find((c) => c.id === venta.clienteId);
  const clienteFactura = cliente?.nombre || venta.clienteNombre || 'Cliente';
  const finca = fincas.find((f) => f.id === venta.fincaId);
  const comprobante = venta.comprobanteNumero || venta.id;
  const invoiceHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Factura ${escapeHtml(comprobante)}</title>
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
        <div><strong>No.:</strong> ${escapeHtml(comprobante)}</div>
        <div><strong>Fecha:</strong> ${escapeHtml(venta.fecha)}</div>
      </div>
    </div>
    <table>
      <tr><td>Comprador</td><td class="right">${escapeHtml(clienteFactura)}</td></tr>
      <tr><td>Documento</td><td class="right">${escapeHtml(cliente?.documento || 'N/A')}</td></tr>
      <tr><td>Finca</td><td class="right">${escapeHtml(finca?.nombre || 'General')}</td></tr>
      <tr><td>Producto</td><td class="right">${venta.estadoCalidad === 'mal_estado' ? 'Cacao en Mal Estado (Menor Calidad)' : 'Cacao en Buen Estado'}</td></tr>
      <tr><td>Kilos vendidos</td><td class="right">${escapeHtml(String(venta.kilosVendidos))} Kg</td></tr>
      <tr><td>Precio por Kg</td><td class="right">${escapeHtml(formatCOP(venta.precioPorKg))}</td></tr>
      <tr><td>Método de pago</td><td class="right">${escapeHtml(venta.metodoPago)}</td></tr>
    </table>
    <div class="total">TOTAL A PAGAR: ${escapeHtml(formatCOP(venta.totalVenta))}</div>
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
}
