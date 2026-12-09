/**
 * Generadores de ventanas imprimibles / PDF para reportes de ventas, gastos y facturas.
 * Diseño editorial alineado con la identidad visual de AppCacao (café cacao, crema cálido,
 * verde bosque y terracota) con soporte estricto de impresión (`print-color-adjust: exact`).
 */
import type { Cliente, Finca, MetodoPago, MovimientoCaja, Recoleccion, Venta, ZonaCultivo } from '../types';
import { escapeHtml, formatCOP } from './format';

export const CATEGORIA_GASTO_LABELS: Record<string, string> = {
  pago_jornales: 'Pago de Jornales',
  insumos_fertilizante: 'Insumos y Fertilizantes',
  transporte_flete: 'Transporte y Fletes',
  mantenimiento_herramientas: 'Herramientas y Mantenimiento',
  alimentacion: 'Alimentación Trabajo',
  otros_gastos: 'Otros Gastos'
};

const CACAO_SVG_MARK = `<svg viewBox="0 0 48 48" width="34" height="34" fill="none" stroke="#F0C987" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M24 6c-7.5 3.8-13 11.4-13 20.2 0 7.7 5.1 14.3 13 17.8 7.9-3.5 13-10.1 13-17.8C37 17.4 31.5 9.8 24 6Z"/>
  <path d="M24 6v38"/>
  <path d="M24 8.5c-4.2 5-6.6 11.4-6.6 18.2 0 6.5 2.4 12.6 6.6 17.3"/>
  <path d="M24 8.5c4.2 5 6.6 11.4 6.6 18.2 0 6.5-2.4 12.6-6.6 17.3"/>
  <path d="M24 3v3"/>
</svg>`;

const SHARED_PRINT_STYLES = `
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  body {
    margin: 0;
    padding: 24px;
    background: #F4EDE3;
    color: #241208;
    font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
    font-size: 12px;
    line-height: 1.45;
  }
  .toolbar {
    max-width: 1080px;
    margin: 0 auto 14px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 10px 16px;
    background: #241208;
    color: #FAF2E6;
    border-radius: 12px;
  }
  .toolbar-note {
    font-size: 12px;
    color: #E3D1B7;
  }
  .toolbar-actions {
    display: flex;
    gap: 8px;
  }
  .btn {
    border: none;
    border-radius: 8px;
    padding: 7px 14px;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }
  .btn-primary {
    background: #E38929;
    color: #FFFFFF;
  }
  .btn-ghost {
    background: rgba(255, 255, 255, 0.12);
    color: #FAF2E6;
  }
  .sheet {
    max-width: 1080px;
    margin: 0 auto;
    background: #FFFFFF;
    border: 1px solid #E5D7C3;
    border-radius: 18px;
    overflow: hidden;
    box-shadow: 0 12px 32px -12px rgba(36, 18, 8, 0.18);
  }
  .banner {
    background: linear-gradient(135deg, #241208 0%, #3A2011 100%);
    color: #FAF2E6;
    padding: 22px 26px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 20px;
    border-bottom: 4px solid #E38929;
  }
  .brand-row {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .brand-icon {
    width: 48px;
    height: 48px;
    border-radius: 12px;
    background: rgba(240, 201, 135, 0.12);
    border: 1px solid rgba(240, 201, 135, 0.35);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .eyebrow {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #F0C987;
    margin-bottom: 3px;
  }
  .banner h1 {
    margin: 0;
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 22px;
    font-weight: 700;
    color: #FFF9F0;
    line-height: 1.15;
  }
  .banner-sub {
    margin: 4px 0 0;
    font-size: 12px;
    color: #DFCBB0;
  }
  .meta-box {
    text-align: right;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(240, 201, 135, 0.25);
    border-radius: 12px;
    padding: 10px 14px;
    min-width: 175px;
  }
  .meta-box .meta-brand {
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #F0C987;
  }
  .meta-box .meta-count {
    font-size: 15px;
    font-weight: 800;
    color: #FFFFFF;
    margin-top: 2px;
  }
  .meta-box .meta-date {
    font-size: 11px;
    color: #DFCBB0;
    margin-top: 2px;
  }
  .content {
    padding: 22px 26px 20px;
  }
  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .badge {
    display: inline-block;
    padding: 3px 8px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 700;
    line-height: 1.2;
    border: 1px solid transparent;
    white-space: nowrap;
  }
  .badge-ok {
    background: #E4F3E9;
    border-color: #A5D1B3;
    color: #165130;
  }
  .badge-warn {
    background: #FDECEB;
    border-color: #E7B0AB;
    color: #982D26;
  }
  .badge-neutral {
    background: #F3ECE2;
    border-color: #DDD0BE;
    color: #4D3624;
  }
  .badge-amber {
    background: #FDF3DF;
    border-color: #E6C88F;
    color: #7A4C0E;
  }
  .table-wrap {
    border: 1px solid #E6DAC8;
    border-radius: 12px;
    overflow: hidden;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 11.5px;
  }
  thead th {
    background: #2C190E;
    color: #FFF6E8;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    font-size: 10px;
    font-weight: 700;
    text-align: left;
    padding: 10px 10px;
  }
  tbody td {
    padding: 9px 10px;
    border-bottom: 1px solid #EFE5D6;
    vertical-align: middle;
    color: #2B1A10;
  }
  tbody tr:nth-child(even) {
    background: #FCF9F4;
  }
  tbody tr:last-child td {
    border-bottom: none;
  }
  tfoot td {
    background: #F5ECD9;
    border-top: 2px solid #241208;
    padding: 11px 10px;
    font-weight: 800;
    font-size: 12px;
    color: #241208;
  }
  .footer {
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid #ECE1D1;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    font-size: 10.5px;
    color: #7A634E;
  }
  @media print {
    body {
      background: #FFFFFF;
      padding: 0;
    }
    .no-print {
      display: none !important;
    }
    .sheet {
      max-width: none;
      border: none;
      border-radius: 0;
      box-shadow: none;
    }
    tr, .kpi-card {
      break-inside: avoid;
      page-break-inside: avoid;
    }
  }
`;

let activePrintFrame: HTMLIFrameElement | null = null;
let activeTitleRestore: (() => void) | null = null;

/**
 * Imprime un documento HTML usando un iframe oculto en el DOM.
 * Abre únicamente el cuadro de impresión / "Guardar como PDF" del navegador
 * sin generar ventanas emergentes `about:blank` duplicadas detrás.
 */
function printHtmlViaHiddenIframe(html: string, reportTitle: string): void {
  if (activeTitleRestore) {
    activeTitleRestore();
    activeTitleRestore = null;
  }
  if (activePrintFrame && activePrintFrame.parentNode) {
    activePrintFrame.parentNode.removeChild(activePrintFrame);
    activePrintFrame = null;
  }

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.tabIndex = -1;
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);
  activePrintFrame = iframe;

  const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
  const frameWin = iframe.contentWindow;
  if (!frameDoc || !frameWin) {
    iframe.remove();
    activePrintFrame = null;
    window.print();
    return;
  }

  frameDoc.open();
  frameDoc.write(html);
  frameDoc.close();

  const previousTitle = document.title;
  let cleanedUp = false;
  let fallbackTimer = 0;

  const restoreTitle = () => {
    if (document.title === reportTitle) {
      document.title = previousTitle;
    }
  };
  activeTitleRestore = restoreTitle;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    window.clearTimeout(fallbackTimer);
    frameWin.removeEventListener('afterprint', cleanup);
    window.removeEventListener('afterprint', cleanup);
    restoreTitle();
    if (activeTitleRestore === restoreTitle) activeTitleRestore = null;
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    if (activePrintFrame === iframe) activePrintFrame = null;
  };

  frameWin.addEventListener('afterprint', cleanup);
  window.addEventListener('afterprint', cleanup);
  fallbackTimer = window.setTimeout(cleanup, 60000);

  window.requestAnimationFrame(() => {
    window.setTimeout(() => {
      if (cleanedUp) return;
      document.title = reportTitle;
      frameWin.focus();
      frameWin.print();
    }, 80);
  });
}

/** Genera el reporte imprimible / PDF con el historial completo de gastos. */
export function openExpensesPrintWindow(gastosRegistrados: MovimientoCaja[], egresosCaja: number): void {
  const fechaReporte = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
  const promedioGasto = gastosRegistrados.length > 0 ? Math.round(egresosCaja / gastosRegistrados.length) : 0;

  const rowsHtml =
    gastosRegistrados.length === 0
      ? `<tr><td colspan="5" style="text-align:center;padding:20px;color:#7A634E;">No hay gastos registrados.</td></tr>`
      : gastosRegistrados
          .map(
            (g) => `
              <tr>
                <td style="white-space:nowrap;font-weight:600;">${escapeHtml(g.fecha)}</td>
                <td><span class="badge badge-warn">${escapeHtml(CATEGORIA_GASTO_LABELS[g.categoria] || g.categoria)}</span></td>
                <td style="font-weight:600;">${escapeHtml(g.concepto)}</td>
                <td style="color:#6A523D;">${escapeHtml(g.registradoPor || 'Propietario')}</td>
                <td class="num" style="font-weight:800;color:#982D26;">-${escapeHtml(formatCOP(g.monto))}</td>
              </tr>`
          )
          .join('');

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Historial de Gastos - AppCacao</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    ${SHARED_PRINT_STYLES}
    .banner { border-bottom-color: #B4534D; }
    .summary { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 18px; }
    .kpi-card {
      background: #FAF6F0;
      border: 1px solid #E5D7C3;
      border-top: 3px solid #B4534D;
      border-radius: 12px;
      padding: 12px 15px;
    }
    .kpi-card.neutral { border-top-color: #C99546; }
    .kpi-label { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #7A5E44; }
    .kpi-val { font-size: 20px; font-weight: 800; color: #982D26; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .kpi-card.neutral .kpi-val { color: #241208; }
    .kpi-sub { font-size: 11px; color: #6A523D; margin-top: 2px; }
  </style>
</head>
<body>
  <div class="sheet">
    <header class="banner">
      <div class="brand-row">
        <div class="brand-icon">${CACAO_SVG_MARK}</div>
        <div>
          <div class="eyebrow">Sistema de Gestión de Cacao · ADSO</div>
          <h1>Historial de Gastos y Egresos</h1>
          <p class="banner-sub">Control de salidas de caja de la finca</p>
        </div>
      </div>
      <div class="meta-box">
        <div class="meta-brand">AppCacao</div>
        <div class="meta-count">${gastosRegistrados.length} gasto(s)</div>
        <div class="meta-date">${escapeHtml(fechaReporte)}</div>
      </div>
    </header>

    <div class="content">
      <section class="summary">
        <div class="kpi-card">
          <div class="kpi-label">Total Egresos Registrados</div>
          <div class="kpi-val">-${escapeHtml(formatCOP(egresosCaja))}</div>
          <div class="kpi-sub">Consolidado de ${gastosRegistrados.length} movimiento(s) de salida</div>
        </div>
        <div class="kpi-card neutral">
          <div class="kpi-label">Gasto Promedio por Registro</div>
          <div class="kpi-val">${escapeHtml(formatCOP(promedioGasto))}</div>
          <div class="kpi-sub">Referencia operativa de costos</div>
        </div>
      </section>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Categoría</th>
              <th>Concepto</th>
              <th>Registrado por</th>
              <th class="num">Monto</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            <tr>
              <td colspan="4">TOTAL EGRESOS (${gastosRegistrados.length} registros)</td>
              <td class="num" style="color:#982D26;">-${escapeHtml(formatCOP(egresosCaja))}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <footer class="footer">
        <span>Sistema de Gestión de Cacao ADSO · Reporte de Caja Diaria</span>
        <span>Generado el ${escapeHtml(fechaReporte)}</span>
      </footer>
    </div>
  </div>
</body>
</html>`;
  printHtmlViaHiddenIframe(html, 'Historial de Gastos - AppCacao');
}

/** Genera el reporte imprimible / PDF con todo el historial de ventas. */
export function openSalesHistoryPrintWindow(params: {
  ventas: Venta[];
  clientes: Cliente[];
  fincas: Finca[];
  currentUserName: string;
}): void {
  const { ventas, clientes, fincas, currentUserName } = params;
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
      ? `<tr><td colspan="10" style="text-align:center;padding:22px;color:#7A634E;">No hay ventas registradas.</td></tr>`
      : ventasActivas
          .map((v) => {
            const cliente = clientes.find((c) => c.id === v.clienteId);
            const clienteVisible = cliente?.nombre || v.clienteNombre || 'Cliente';
            const finca = fincas.find((f) => f.id === v.fincaId);
            const esDirecta = Boolean(v.ventaDirecta) || Boolean(v.notas && /venta directa/i.test(v.notas));
            const esMalEstado = v.estadoCalidad === 'mal_estado';
            const calidadTxt = esMalEstado ? 'Mal estado' : 'Buen estado';
            const estadoPagoTxt = v.pagado ? 'Pagada' : 'Pendiente';
            return `
                <tr>
                  <td style="white-space:nowrap;font-weight:600;color:#4D3624;">${escapeHtml(v.fecha)}</td>
                  <td style="white-space:nowrap;font-weight:700;font-family:Consolas,'Courier New',monospace;font-size:11px;">${escapeHtml(v.comprobanteNumero || 'VENTA')}</td>
                  <td style="font-weight:700;">${escapeHtml(clienteVisible)}</td>
                  <td style="color:#4D3624;">${escapeHtml(finca?.nombre || 'General')}</td>
                  <td><span class="badge ${esDirecta ? 'badge-amber' : 'badge-neutral'}">${escapeHtml(esDirecta ? 'Directo de la elba' : 'De bodega')}</span></td>
                  <td><span class="badge ${esMalEstado ? 'badge-warn' : 'badge-ok'}">${escapeHtml(calidadTxt)}</span></td>
                  <td class="num" style="font-weight:700;">${escapeHtml(String(v.kilosVendidos))} Kg</td>
                  <td class="num" style="color:#4D3624;">${escapeHtml(formatCOP(v.precioPorKg))}</td>
                  <td>
                    <span class="badge ${v.pagado ? 'badge-ok' : 'badge-warn'}">${escapeHtml(estadoPagoTxt)}</span>
                    <div style="font-size:10px;color:#7A634E;margin-top:3px;">${escapeHtml(metodoPagoLabel(v.metodoPago))}</div>
                  </td>
                  <td class="num" style="font-weight:800;color:#165130;font-size:12px;">${escapeHtml(formatCOP(v.totalVenta))}</td>
                </tr>`;
          })
          .join('');

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Historial Completo de Ventas - AppCacao</title>
  <style>
    @page { size: landscape; margin: 11mm; }
    ${SHARED_PRINT_STYLES}
    .summary {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin-bottom: 18px;
    }
    .kpi-card {
      background: #FAF6F0;
      border: 1px solid #E5D7C3;
      border-top: 3px solid #241208;
      border-radius: 12px;
      padding: 12px 14px;
    }
    .kpi-card.green { background: #F2F7F3; border-color: #CFE2D3; border-top-color: #1F5E3B; }
    .kpi-card.amber { background: #FDF8EE; border-color: #E8D5B0; border-top-color: #C84E17; }
    .kpi-card.gold  { background: #FAF6F0; border-color: #E5D7C3; border-top-color: #C99546; }
    .kpi-label {
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #6B533D;
    }
    .kpi-val {
      font-size: 19px;
      font-weight: 800;
      margin-top: 4px;
      color: #241208;
      font-variant-numeric: tabular-nums;
      line-height: 1.15;
    }
    .kpi-card.green .kpi-val { color: #165130; }
    .kpi-card.amber .kpi-val { color: #A63B14; }
    .kpi-sub {
      font-size: 10.5px;
      color: #6A523D;
      margin-top: 4px;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <header class="banner">
      <div class="brand-row">
        <div class="brand-icon">${CACAO_SVG_MARK}</div>
        <div>
          <div class="eyebrow">Sistema de Gestión de Cacao · ADSO</div>
          <h1>Historial Completo de Ventas de Cacao</h1>
          <p class="banner-sub">Productor: <strong style="color:#FFF9F0;">${escapeHtml(currentUserName || 'Propietario')}</strong></p>
        </div>
      </div>
      <div class="meta-box">
        <div class="meta-brand">Resumen Comercial</div>
        <div class="meta-count">${ventasActivas.length} venta(s)</div>
        <div class="meta-date">${escapeHtml(fechaReporte)}</div>
      </div>
    </header>

    <div class="content">
      <section class="summary">
        <div class="kpi-card green">
          <div class="kpi-label">Total Vendido</div>
          <div class="kpi-val">${escapeHtml(formatCOP(totalVendido))}</div>
          <div class="kpi-sub">${escapeHtml(String(totalKilos))} Kg (${escapeHtml(String(kilosBuenos))} buenos · ${escapeHtml(String(kilosMalos))} malos)</div>
        </div>
        <div class="kpi-card gold">
          <div class="kpi-label">Cobrado (Pagadas)</div>
          <div class="kpi-val" style="color:#1F5E3B;">${escapeHtml(formatCOP(totalPagado))}</div>
          <div class="kpi-sub">${ventasActivas.filter((v) => v.pagado).length} venta(s) ingresadas a caja</div>
        </div>
        <div class="kpi-card amber">
          <div class="kpi-label">Pendiente por Cobrar</div>
          <div class="kpi-val">${escapeHtml(formatCOP(totalPendiente))}</div>
          <div class="kpi-sub">${ventasActivas.filter((v) => !v.pagado).length} venta(s) fiadas / pendientes</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Precio Promedio / Kg</div>
          <div class="kpi-val">${escapeHtml(formatCOP(precioPromedioKg))}</div>
          <div class="kpi-sub">Promedio ponderado total</div>
        </div>
      </section>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Comprobante</th>
              <th>Comprador</th>
              <th>Finca</th>
              <th>Origen</th>
              <th>Calidad</th>
              <th class="num">Kilos</th>
              <th class="num">Precio/Kg</th>
              <th>Pago</th>
              <th class="num">Total</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            <tr>
              <td colspan="6">TOTAL GENERAL (${ventasActivas.length} ventas)</td>
              <td class="num">${escapeHtml(String(totalKilos))} Kg</td>
              <td class="num">${escapeHtml(formatCOP(precioPromedioKg))}</td>
              <td>—</td>
              <td class="num" style="color:#165130;font-size:13px;">${escapeHtml(formatCOP(totalVendido))}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <footer class="footer">
        <span>Sistema de Gestión de Cacao ADSO · Documento comercial generado automáticamente</span>
        <span>Fecha de emisión: ${escapeHtml(fechaReporte)}</span>
      </footer>
    </div>
  </div>
</body>
</html>`;
  printHtmlViaHiddenIframe(html, 'Historial Completo de Ventas - AppCacao');
}

/** Genera la factura lista para imprimir o guardar como PDF. */
export function openInvoiceWindow(venta: Venta, clientes: Cliente[], fincas: Finca[]): void {
  const cliente = clientes.find((c) => c.id === venta.clienteId);
  const clienteFactura = cliente?.nombre || venta.clienteNombre || 'Cliente';
  const finca = fincas.find((f) => f.id === venta.fincaId);
  const comprobante = venta.comprobanteNumero || venta.id;
  const metodoTxt =
    venta.metodoPago === 'transferencia'
      ? 'Transferencia'
      : venta.metodoPago === 'fiado_credito'
        ? 'Fiado / Crédito'
        : 'Efectivo';
  const esMalEstado = venta.estadoCalidad === 'mal_estado';

  const invoiceHtml = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Factura ${escapeHtml(comprobante)} - AppCacao</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    ${SHARED_PRINT_STYLES}
    .sheet, .toolbar { max-width: 780px; }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
      margin-bottom: 18px;
    }
    .info-box {
      background: #FAF6F0;
      border: 1px solid #E5D7C3;
      border-radius: 12px;
      padding: 12px 15px;
    }
    .info-title {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #8A6126;
      margin-bottom: 6px;
    }
    .info-main {
      font-size: 15px;
      font-weight: 800;
      color: #241208;
    }
    .info-line {
      font-size: 11.5px;
      color: #5E4735;
      margin-top: 3px;
    }
    .total-panel {
      margin-top: 16px;
      background: #241208;
      color: #FFF9F0;
      border-radius: 14px;
      padding: 16px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
    }
    .total-label {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #F0C987;
    }
    .total-sub {
      font-size: 11.5px;
      color: #DFCBB0;
      margin-top: 2px;
    }
    .total-amount {
      font-size: 26px;
      font-weight: 800;
      color: #FFFFFF;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <header class="banner">
      <div class="brand-row">
        <div class="brand-icon">${CACAO_SVG_MARK}</div>
        <div>
          <div class="eyebrow">Comprobante de Venta de Cacao</div>
          <h1>AppCacao · ADSO</h1>
          <p class="banner-sub">Sistema de Gestión de Cacao para productor rural</p>
        </div>
      </div>
      <div class="meta-box">
        <div class="meta-brand">Comprobante N.º</div>
        <div class="meta-count" style="font-family:Consolas,'Courier New',monospace;font-size:13px;">${escapeHtml(comprobante)}</div>
        <div class="meta-date">Fecha: ${escapeHtml(venta.fecha)}</div>
      </div>
    </header>

    <div class="content">
      <section class="info-grid">
        <div class="info-box">
          <div class="info-title">Datos del Comprador</div>
          <div class="info-main">${escapeHtml(clienteFactura)}</div>
          <div class="info-line">Documento: <strong>${escapeHtml(cliente?.documento || 'N/A')}</strong></div>
        </div>
        <div class="info-box">
          <div class="info-title">Origen y Estado de Pago</div>
          <div class="info-main">${escapeHtml(finca?.nombre || 'General')}</div>
          <div class="info-line">
            Pago: <span class="badge ${venta.pagado ? 'badge-ok' : 'badge-warn'}">${venta.pagado ? 'Pagada' : 'Pendiente (Fiado)'}</span>
            · ${escapeHtml(metodoTxt)}
          </div>
        </div>
      </section>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Producto / Calidad</th>
              <th class="num">Cantidad</th>
              <th class="num">Precio / Kg</th>
              <th class="num">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <div style="font-weight:700;">${esMalEstado ? 'Cacao en Mal Estado (Menor Calidad)' : 'Cacao Seco en Buen Estado'}</div>
                <div style="font-size:10.5px;color:#7A634E;margin-top:2px;">
                  ${venta.ventaDirecta ? 'Venta directa (bajado de la elba)' : 'Despachado desde bodega'}
                </div>
              </td>
              <td class="num" style="font-weight:700;">${escapeHtml(String(venta.kilosVendidos))} Kg</td>
              <td class="num">${escapeHtml(formatCOP(venta.precioPorKg))}</td>
              <td class="num" style="font-weight:800;color:#165130;">${escapeHtml(formatCOP(venta.totalVenta))}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="total-panel">
        <div>
          <div class="total-label">${venta.pagado ? 'Total Pagado' : 'Total por Cobrar'}</div>
          <div class="total-sub">Método de pago: ${escapeHtml(metodoTxt)}</div>
        </div>
        <div class="total-amount">${escapeHtml(formatCOP(venta.totalVenta))}</div>
      </div>

      <footer class="footer">
        <span>Factura generada por Sistema de Gestión de Cacao ADSO</span>
        <span>Puedes guardarla como PDF desde la ventana de impresión</span>
      </footer>
    </div>
  </div>
</body>
</html>`;
  printHtmlViaHiddenIframe(invoiceHtml, `Factura ${comprobante} - AppCacao`);
}

/** Genera el reporte imprimible / PDF con el historial de cacao listo para la venta. */
export function openHarvestHistoryPrintWindow(params: {
  visibleHistory: Recoleccion[];
  fincas: Finca[];
  zonas: ZonaCultivo[];
  fincaFilterLabel: string;
  totalBuenEstado: number;
  totalMalEstado: number;
  totalGeneral: number;
}): void {
  const {
    visibleHistory,
    fincas,
    zonas,
    fincaFilterLabel,
    totalBuenEstado,
    totalMalEstado,
    totalGeneral
  } = params;

  const fechaImpresion = new Date().toLocaleDateString('es-CO', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const pctBueno = totalGeneral > 0 ? Math.round((totalBuenEstado / totalGeneral) * 100) : 0;
  const pctMalo = totalGeneral > 0 ? Math.round((totalMalEstado / totalGeneral) * 100) : 0;
  const totalJornales = Math.round(
    visibleHistory.reduce((acc, rec) => acc + (rec.jornalesUtilizados || 0), 0) * 10
  ) / 10;

  const getKilosBuen = (rec: Recoleccion) =>
    rec.kilosSecoObtenidos ?? rec.rendimientoEstimadoSeco ?? rec.kilosBaba ?? 0;

  const rowsHtml =
    visibleHistory.length === 0
      ? `<tr><td colspan="7" style="text-align:center;padding:22px;color:#7A634E;">No hay registros de cacao listo para la venta.</td></tr>`
      : visibleHistory
          .map((rec) => {
            const finca = fincas.find((f) => f.id === rec.fincaId);
            const zona = zonas.find((z) => z.id === rec.zonaId);
            const buen = getKilosBuen(rec);
            const mal = rec.kilosMalEstado || 0;
            const totalFila = Math.round((buen + mal) * 10) / 10;
            return `
              <tr>
                <td style="white-space:nowrap;font-weight:600;color:#4D3624;">${escapeHtml(rec.fecha)}</td>
                <td>
                  <div style="font-weight:700;color:#241208;">${escapeHtml(finca?.nombre || 'Finca')}</div>
                  <div style="font-size:10.5px;color:#7A634E;margin-top:2px;">${escapeHtml(zona?.nombreZona || 'General')}</div>
                </td>
                <td class="num" style="font-weight:700;color:#165130;">${escapeHtml(String(buen))} Kg</td>
                <td class="num" style="font-weight:700;color:${mal > 0 ? '#982D26' : '#7A634E'};">${escapeHtml(String(mal))} Kg</td>
                <td class="num" style="font-weight:800;color:#241208;">${escapeHtml(String(totalFila))} Kg</td>
                <td style="text-align:center;font-weight:600;font-variant-numeric:tabular-nums;">${escapeHtml(String(rec.jornalesUtilizados))}</td>
                <td style="color:#4D3624;font-weight:600;">${escapeHtml(rec.responsable || 'Propietario')}</td>
              </tr>`;
          })
          .join('');

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Historial de Cacao Listo para Venta - AppCacao</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    ${SHARED_PRINT_STYLES}
    .sheet, .toolbar { max-width: 960px; }
    .summary {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 18px;
    }
    .kpi-card {
      background: #FAF6F0;
      border: 1px solid #E5D7C3;
      border-top: 3px solid #C99546;
      border-radius: 12px;
      padding: 12px 14px;
    }
    .kpi-card.bueno { background: #F2F7F3; border-color: #CFE2D3; border-top-color: #1F5E3B; }
    .kpi-card.malo  { background: #FBF3F2; border-color: #EBCFCF; border-top-color: #B4534D; }
    .kpi-label {
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #6B533D;
    }
    .kpi-val {
      font-size: 20px;
      font-weight: 800;
      margin-top: 4px;
      color: #241208;
      font-variant-numeric: tabular-nums;
      line-height: 1.15;
    }
    .kpi-card.bueno .kpi-val { color: #165130; }
    .kpi-card.malo  .kpi-val { color: #982D26; }
    .kpi-sub {
      font-size: 10.5px;
      color: #6A523D;
      margin-top: 4px;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <header class="banner">
      <div class="brand-row">
        <div class="brand-icon">${CACAO_SVG_MARK}</div>
        <div>
          <div class="eyebrow">Sistema de Gestión de Cacao · ADSO</div>
          <h1>Historial de Cacao Listo para Venta</h1>
          <p class="banner-sub">Filtro: <strong style="color:#FFF9F0;">${escapeHtml(fincaFilterLabel)}</strong></p>
        </div>
      </div>
      <div class="meta-box">
        <div class="meta-brand">Producción Cosechada</div>
        <div class="meta-count">${visibleHistory.length} registro(s)</div>
        <div class="meta-date">${escapeHtml(fechaImpresion)}</div>
      </div>
    </header>

    <div class="content">
      <section class="summary">
        <div class="kpi-card">
          <div class="kpi-label">Total Cacao para Venta</div>
          <div class="kpi-val">${escapeHtml(String(totalGeneral))} Kg</div>
          <div class="kpi-sub">${visibleHistory.length} cosecha(s) · ${escapeHtml(String(totalJornales))} jornales</div>
        </div>
        <div class="kpi-card bueno">
          <div class="kpi-label">Total en Buen Estado</div>
          <div class="kpi-val">${escapeHtml(String(totalBuenEstado))} Kg</div>
          <div class="kpi-sub">${pctBueno}% del total listo para venta</div>
        </div>
        <div class="kpi-card malo">
          <div class="kpi-label">Mal Estado (Menor Calidad)</div>
          <div class="kpi-val">${escapeHtml(String(totalMalEstado))} Kg</div>
          <div class="kpi-sub">${pctMalo}% del total listo para venta</div>
        </div>
      </section>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Finca / Lote</th>
              <th class="num">Buen Estado</th>
              <th class="num">Mal Estado</th>
              <th class="num">Total Venta</th>
              <th style="text-align:center;">Jornales</th>
              <th>Responsable</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            <tr>
              <td colspan="2">TOTALES CONSOLIDADOS</td>
              <td class="num" style="color:#165130;">${escapeHtml(String(totalBuenEstado))} Kg</td>
              <td class="num" style="color:#982D26;">${escapeHtml(String(totalMalEstado))} Kg</td>
              <td class="num" style="font-size:13px;">${escapeHtml(String(totalGeneral))} Kg</td>
              <td style="text-align:center;">${escapeHtml(String(totalJornales))}</td>
              <td style="font-size:11px;color:#5E4735;">${visibleHistory.length} registro(s)</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <footer class="footer">
        <span>Sistema de Gestión de Cacao ADSO · Historial de Producción</span>
        <span>Fecha de emisión: ${escapeHtml(fechaImpresion)}</span>
      </footer>
    </div>
  </div>
</body>
</html>`;

  printHtmlViaHiddenIframe(html, 'Historial de Cacao Listo para Venta - AppCacao');
}

/** Imprime un recibo rápido y limpio de una venta sin arrastrar la interfaz principal. */
export function openSaleReceiptPrintWindow(venta: Venta, clientes: Cliente[], fincas: Finca[]): void {
  const cliente = clientes.find((c) => c.id === venta.clienteId);
  const comprador = cliente?.nombre || venta.clienteNombre || 'Cliente';
  const finca = fincas.find((f) => f.id === venta.fincaId);
  const comprobante = venta.comprobanteNumero || venta.id;
  const metodoTxt =
    venta.metodoPago === 'transferencia'
      ? 'Transferencia'
      : venta.metodoPago === 'fiado_credito'
        ? 'Fiado / Crédito'
        : 'Efectivo';
  const calidadTxt = venta.estadoCalidad === 'mal_estado' ? 'Mal estado (menor calidad)' : 'Buen estado';

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Recibo ${escapeHtml(comprobante)} - AppCacao</title>
  <style>
    @page { size: 95mm auto; margin: 8mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      margin: 0;
      padding: 0;
      background: #FFFFFF;
      color: #241208;
      font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
      font-size: 12px;
      line-height: 1.45;
    }
    .ticket {
      max-width: 340px;
      margin: 0 auto;
      background: #FCF8F2;
      border: 1px solid #DFD2BE;
      border-radius: 14px;
      overflow: hidden;
    }
    .head {
      background: #241208;
      color: #FAF2E6;
      text-align: center;
      padding: 16px 14px 14px;
      border-bottom: 3px solid #E38929;
    }
    .pill {
      display: inline-block;
      background: rgba(234, 185, 100, 0.18);
      border: 1px solid rgba(234, 185, 100, 0.45);
      color: #F6CC78;
      font-size: 9.5px;
      font-weight: 800;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      padding: 2px 9px;
      border-radius: 999px;
      margin-bottom: 6px;
    }
    .head h1 {
      margin: 0;
      font-family: Georgia, 'Times New Roman', serif;
      font-size: 18px;
      color: #FFF9F0;
    }
    .head p {
      margin: 3px 0 0;
      font-size: 11px;
      color: #DFCBB0;
    }
    .code {
      margin-top: 6px;
      font-family: Consolas, 'Courier New', monospace;
      font-size: 11.5px;
      font-weight: 700;
      color: #F6CC78;
    }
    .body {
      padding: 14px 16px;
    }
    .box {
      background: #FFFFFF;
      border: 1px solid #ECE1CF;
      border-radius: 10px;
      padding: 10px 12px;
    }
    .row {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      padding: 4px 0;
      font-size: 11.5px;
    }
    .label { color: #7A614A; }
    .val { font-weight: 700; color: #241208; text-align: right; }
    .total {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 10px;
      margin-top: 8px;
      padding-top: 9px;
      border-top: 1px dashed #CDBCA5;
      font-size: 14px;
      font-weight: 800;
      color: #163824;
      font-variant-numeric: tabular-nums;
    }
    .foot {
      text-align: center;
      font-size: 10px;
      color: #7A634E;
      margin-top: 10px;
    }
  </style>
</head>
<body>
  <div class="ticket">
    <div class="head">
      <div class="pill">Comprobante</div>
      <h1>AppCacao · ADSO</h1>
      <p>Comprobante de venta de cacao</p>
      <div class="code">${escapeHtml(comprobante)}</div>
    </div>
    <div class="body">
      <div class="box">
        <div class="row"><span class="label">Fecha:</span><span class="val">${escapeHtml(venta.fecha)}</span></div>
        <div class="row"><span class="label">Comprador:</span><span class="val">${escapeHtml(comprador)}</span></div>
        <div class="row"><span class="label">Finca:</span><span class="val">${escapeHtml(finca?.nombre || 'General')}</span></div>
        <div class="row"><span class="label">Calidad:</span><span class="val">${escapeHtml(calidadTxt)}</span></div>
        <div class="row"><span class="label">Kilos vendidos:</span><span class="val">${escapeHtml(String(venta.kilosVendidos))} Kg</span></div>
        <div class="row"><span class="label">Precio / Kg:</span><span class="val">${escapeHtml(formatCOP(venta.precioPorKg))}</span></div>
        <div class="row"><span class="label">Pago:</span><span class="val">${escapeHtml(metodoTxt)} (${venta.pagado ? 'Pagada' : 'Fiado'})</span></div>
        <div class="total"><span>TOTAL</span><span>${escapeHtml(formatCOP(venta.totalVenta))}</span></div>
      </div>
      <div class="foot">Sistema de Gestión de Cacao ADSO</div>
    </div>
  </div>
</body>
</html>`;

  printHtmlViaHiddenIframe(html, `Recibo ${comprobante} - AppCacao`);
}
