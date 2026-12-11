/**
 * Motor de pronóstico de mercado para el cacao en Colombia ("Semáforo de Ventana de Venta").
 *
 * Combina:
 * 1. Cotización internacional del futuro de cacao en Nueva York (ICE `CC=F`, USD/tonelada).
 * 2. Tasa Representativa del Mercado oficial en Colombia (TRM `USD/COP`, Datos Abiertos).
 * 3. Factor de conversión local (~0.85 por defecto) para estimar el valor referencial en COP/kg.
 *
 * Aplica una lógica asimétrica:
 * - Exige confirmación de varios días para recomendar "Conviene esperar".
 * - Reacciona rápido ante una caída internacional para disparar "Ventana para vender hoy"
 *   antes de que los compradores locales ajusten su tabla de precios.
 *
 * Persiste el histórico en MySQL (`mercado_cacao_historico`) para operar con caché y
 * seguir funcionando como respaldo si se interrumpe la conexión externa.
 */
import type { Pool } from 'pg';

export type MarketSignalState =
  | 'conviene_esperar'
  | 'ventana_vender'
  | 'mercado_estable'
  | 'mercado_baja'
  | 'sin_datos';

export interface MarketHistoryPoint {
  fecha: string;
  precioBolsaUsdTon: number;
  trmCop: number;
  precioReferenciaKgCop: number;
}

export interface CacaoMarketForecast {
  estado: MarketSignalState;
  titulo: string;
  etiquetaAccion: string;
  recomendacion: string;
  explicacionCorta: string;
  notaCalidad: string | null;
  precioReferenciaKgCop: number | null;
  precioReferenciaTonCop: number | null;
  precioBolsaUsdTon: number | null;
  trmCop: number | null;
  factorLocal: number;
  variacionDiariaPct: number | null;
  variacionSemanalPct: number | null;
  promedio5dKgCop: number | null;
  promedio15dKgCop: number | null;
  ultimaActualizacion: string | null;
  fechaDatos: string | null;
  fuente: string;
  modoRespaldo: boolean;
  historialReciente: MarketHistoryPoint[];
}

const DEFAULT_LOCAL_FACTOR = Number(process.env.CACAO_LOCAL_FACTOR || 0.85);
const CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 horas
const FETCH_TIMEOUT_MS = 7000;
const NOISE_THRESHOLD_PCT = 1.5;

let lastSyncAttemptAt = 0;

/** Crea la tabla histórica de mercado si aún no existe. */
export async function ensureMarketHistoryTable(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS mercado_cacao_historico (
      fecha DATE PRIMARY KEY,
      precio_bolsa_usd_ton DECIMAL(12,2) NOT NULL,
      trm_cop DECIMAL(12,2) NOT NULL,
      factor_local DECIMAL(6,4) NOT NULL DEFAULT 0.8500,
      precio_referencia_kg_cop DECIMAL(12,2) NOT NULL,
      fuente VARCHAR(80) NOT NULL,
      actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function fetchJsonWithTimeout<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'AppCacao/1.0 (+https://localhost)',
        Accept: 'application/json'
      }
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} al consultar ${url}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

interface TrmRecord {
  fecha: string; // YYYY-MM-DD
  valor: number;
}

/** Obtiene los últimos 35 registros oficiales de TRM desde Datos Abiertos Colombia (con respaldo). */
async function fetchColombiaTrmHistory(): Promise<TrmRecord[]> {
  try {
    const rows = await fetchJsonWithTimeout<Array<{ valor?: string; vigenciadesde?: string }>>(
      'https://www.datos.gov.co/resource/32sa-8pi3.json?$order=vigenciadesde%20DESC&$limit=35'
    );
    const parsed: TrmRecord[] = [];
    for (const row of rows) {
      const valor = Number(row.valor);
      const fecha = typeof row.vigenciadesde === 'string' ? row.vigenciadesde.slice(0, 10) : '';
      if (Number.isFinite(valor) && valor > 1000 && /^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
        parsed.push({ fecha, valor });
      }
    }
    if (parsed.length > 0) {
      return parsed.sort((a, b) => a.fecha.localeCompare(b.fecha));
    }
  } catch {
    // Continúa al proveedor de respaldo
  }

  // Respaldo gratuito de tasa USD/COP
  const fallback = await fetchJsonWithTimeout<{ rates?: { COP?: number } }>(
    'https://open.er-api.com/v6/latest/USD'
  );
  const cop = Number(fallback?.rates?.COP);
  if (!Number.isFinite(cop) || cop <= 1000) {
    throw new Error('No se pudo obtener la TRM de Colombia.');
  }
  const today = new Date().toISOString().slice(0, 10);
  return [{ fecha: today, valor: cop }];
}

interface CocoaFuturePoint {
  fecha: string; // YYYY-MM-DD
  precioUsdTon: number;
}

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      timestamp?: number[];
      meta?: { regularMarketPrice?: number; regularMarketTime?: number };
      indicators?: {
        quote?: Array<{
          close?: Array<number | null>;
        }>;
      };
    }>;
  };
}

/** Obtiene el histórico reciente (~1 mes) del futuro de cacao en Nueva York (ICE CC=F). */
async function fetchNyCocoaHistory(): Promise<CocoaFuturePoint[]> {
  const data = await fetchJsonWithTimeout<YahooChartResponse>(
    'https://query1.finance.yahoo.com/v8/finance/chart/CC=F?range=1mo&interval=1d'
  );
  const result = data?.chart?.result?.[0];
  const timestamps = result?.timestamp || [];
  const closes = result?.indicators?.quote?.[0]?.close || [];

  const byDate = new Map<string, number>();
  for (let i = 0; i < timestamps.length; i += 1) {
    const ts = timestamps[i];
    const close = closes[i];
    if (typeof ts !== 'number' || typeof close !== 'number' || !Number.isFinite(close) || close <= 0) {
      continue;
    }
    const fecha = new Date(ts * 1000).toISOString().slice(0, 10);
    byDate.set(fecha, Math.round(close * 100) / 100);
  }

  // Si hay precio intradía actual más reciente en meta, actualizar ese día
  const livePrice = result?.meta?.regularMarketPrice;
  const liveTime = result?.meta?.regularMarketTime;
  if (typeof livePrice === 'number' && Number.isFinite(livePrice) && livePrice > 0 && typeof liveTime === 'number') {
    const liveDate = new Date(liveTime * 1000).toISOString().slice(0, 10);
    byDate.set(liveDate, Math.round(livePrice * 100) / 100);
  }

  const points = Array.from(byDate.entries())
    .map(([fecha, precioUsdTon]) => ({ fecha, precioUsdTon }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  if (points.length === 0) {
    throw new Error('No se recibieron cotizaciones válidas de cacao NY (CC=F).');
  }
  return points;
}

/** Empareja una fecha con la TRM vigente más cercana anterior o igual. */
function findTrmForDate(trmHistory: TrmRecord[], fecha: string): number {
  let matched = trmHistory[0].valor;
  for (const item of trmHistory) {
    if (item.fecha <= fecha) {
      matched = item.valor;
    } else {
      break;
    }
  }
  return matched;
}

/** Lee el factor local configurable (por defecto 0.85) desde `estado_aplicacion`. */
async function getConfiguredLocalFactor(pool: Pool): Promise<number> {
  try {
    const result = await pool.query<{ payload: unknown }>(
      'SELECT payload FROM estado_aplicacion WHERE clave = $1 LIMIT 1',
      ['mercado_cacao_config']
    );
    if (result.rows.length > 0) {
      const raw = result.rows[0].payload;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const factor = Number((parsed as { factorLocal?: unknown })?.factorLocal);
      if (Number.isFinite(factor) && factor >= 0.5 && factor <= 1.15) {
        return factor;
      }
    }
  } catch {
    // Usa el valor por defecto
  }
  return Number.isFinite(DEFAULT_LOCAL_FACTOR) ? DEFAULT_LOCAL_FACTOR : 0.85;
}

/** Sincroniza datos externos y los guarda en `mercado_cacao_historico`. */
async function syncMarketHistoryFromExternal(pool: Pool, factorLocal: number): Promise<boolean> {
  lastSyncAttemptAt = Date.now();
  try {
    const [trmHistory, nyHistory] = await Promise.all([
      fetchColombiaTrmHistory(),
      fetchNyCocoaHistory()
    ]);

    const placeholders: string[] = [];
    const params: Array<string | number> = [];
    let paramIndex = 1;
    for (const point of nyHistory) {
      const trm = findTrmForDate(trmHistory, point.fecha);
      const precioRefKg = Math.round(((point.precioUsdTon * trm) / 1000) * factorLocal * 100) / 100;
      placeholders.push(
        `($${paramIndex}, $${paramIndex + 1}, $${paramIndex + 2}, $${paramIndex + 3}, $${paramIndex + 4}, $${paramIndex + 5})`
      );
      params.push(
        point.fecha,
        point.precioUsdTon,
        trm,
        factorLocal,
        precioRefKg,
        'Bolsa NY (CC=F) + TRM Colombia'
      );
      paramIndex += 6;
    }
    if (placeholders.length > 0) {
      await pool.query(
        `INSERT INTO mercado_cacao_historico
          (fecha, precio_bolsa_usd_ton, trm_cop, factor_local, precio_referencia_kg_cop, fuente)
         VALUES ${placeholders.join(', ')}
         ON CONFLICT (fecha) DO UPDATE SET
          precio_bolsa_usd_ton = EXCLUDED.precio_bolsa_usd_ton,
          trm_cop = EXCLUDED.trm_cop,
          factor_local = EXCLUDED.factor_local,
          precio_referencia_kg_cop = EXCLUDED.precio_referencia_kg_cop,
          fuente = EXCLUDED.fuente,
          actualizado_en = CURRENT_TIMESTAMP`,
        params
      );
    }
    return true;
  } catch (error) {
    console.warn('[mercado-cacao] No se pudo actualizar desde fuentes externas, usando respaldo local:', (error as Error).message);
    return false;
  }
}

interface MarketHistoryRow {
  fecha: Date | string;
  precio_bolsa_usd_ton: number | string;
  trm_cop: number | string;
  factor_local: number | string;
  precio_referencia_kg_cop: number | string;
  fuente: string;
  actualizado_en: Date | string;
}

function formatDateOnly(val: Date | string): string {
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

/** Construye la explicación en lenguaje claro según cómo se movieron la bolsa NY y el dólar. */
function buildShortExplanation(
  hoy: MarketHistoryPoint,
  ayer: MarketHistoryPoint | null,
  variacionDiariaPct: number | null
): string {
  if (!ayer || variacionDiariaPct === null) {
    return 'Referencia calculada con la cotización internacional de cacao y la TRM oficial.';
  }
  const deltaBolsa = ((hoy.precioBolsaUsdTon - ayer.precioBolsaUsdTon) / ayer.precioBolsaUsdTon) * 100;
  const deltaTrm = ((hoy.trmCop - ayer.trmCop) / ayer.trmCop) * 100;

  const bolsaTexto =
    deltaBolsa >= 0.8
      ? 'subió el cacao en bolsa internacional'
      : deltaBolsa <= -0.8
      ? 'bajó el cacao en bolsa internacional'
      : 'el cacao internacional estuvo quieto';

  const trmTexto =
    deltaTrm >= 0.4
      ? 'y el dólar subió en Colombia'
      : deltaTrm <= -0.4
      ? 'y el dólar bajó en Colombia'
      : 'y el dólar se mantuvo estable';

  return `Hoy ${bolsaTexto} ${trmTexto}.`;
}

/** Calcula el pronóstico asimétrico de 4 estados a partir del histórico en BD. */
export function evaluateMarketSignal(
  history: MarketHistoryPoint[],
  meta: { factorLocal: number; fuente: string; ultimaActualizacion: string | null; modoRespaldo: boolean }
): CacaoMarketForecast {
  if (history.length === 0) {
    return {
      estado: 'sin_datos',
      titulo: 'Sin conexión con el mercado',
      etiquetaAccion: 'Pronóstico no disponible',
      recomendacion: 'No fue posible consultar la bolsa de cacao ni la TRM. Verifica tu conexión a internet e intenta actualizar.',
      explicacionCorta: 'Cuando el servidor vuelva a conectarse, guardará el histórico automáticamente.',
      notaCalidad: null,
      precioReferenciaKgCop: null,
      precioReferenciaTonCop: null,
      precioBolsaUsdTon: null,
      trmCop: null,
      factorLocal: meta.factorLocal,
      variacionDiariaPct: null,
      variacionSemanalPct: null,
      promedio5dKgCop: null,
      promedio15dKgCop: null,
      ultimaActualizacion: meta.ultimaActualizacion,
      fechaDatos: null,
      fuente: meta.fuente,
      modoRespaldo: true,
      historialReciente: []
    };
  }

  const hoy = history[history.length - 1];
  const ayer = history.length >= 2 ? history[history.length - 2] : null;
  const prices = history.map((p) => p.precioReferenciaKgCop);

  const variacionDiariaPct = ayer
    ? roundOneDecimal(((hoy.precioReferenciaKgCop - ayer.precioReferenciaKgCop) / ayer.precioReferenciaKgCop) * 100)
    : 0;

  const last5 = prices.slice(-5);
  const last15 = prices.slice(-15);
  const promedio5d = Math.round(mean(last5));
  const promedio15d = Math.round(mean(last15));

  const variacion5vs15Pct =
    promedio15d > 0 ? roundOneDecimal(((promedio5d - promedio15d) / promedio15d) * 100) : 0;

  const baseSemanal = history.length >= 6 ? history[history.length - 6].precioReferenciaKgCop : history[0].precioReferenciaKgCop;
  const variacionSemanalPct =
    baseSemanal > 0 ? roundOneDecimal(((hoy.precioReferenciaKgCop - baseSemanal) / baseSemanal) * 100) : 0;

  // Contar racha consecutiva de subidas o bajadas recientes
  let diasConsecutivosBaja = 0;
  for (let i = prices.length - 1; i > 0; i -= 1) {
    if (prices[i] < prices[i - 1]) diasConsecutivosBaja += 1;
    else break;
  }
  let diasConsecutivosAlza = 0;
  for (let i = prices.length - 1; i > 0; i -= 1) {
    if (prices[i] > prices[i - 1]) diasConsecutivosAlza += 1;
    else break;
  }

  const veniaAltoOEstable =
    promedio5d >= promedio15d * 0.995 || (ayer !== null && ayer.precioReferenciaKgCop >= promedio15d * 0.99);

  let estado: MarketSignalState;
  let titulo: string;
  let etiquetaAccion: string;
  let recomendacion: string;
  let notaCalidad: string | null = null;

  // 1. Prioridad máxima: alerta temprana de giro a la baja (ventana para vender antes del ajuste local)
  if (
    variacionDiariaPct <= -2.0 ||
    (veniaAltoOEstable &&
      (variacionDiariaPct <= -NOISE_THRESHOLD_PCT ||
        (diasConsecutivosBaja >= 2 && variacionDiariaPct <= -0.5)))
  ) {
    estado = 'ventana_vender';
    titulo = 'Tiende a bajar · Buen momento para vender';
    etiquetaAccion = 'Alerta de baja';
    recomendacion =
      'El precio empezó a bajar hoy. Si tienes cacao seco listo, conviene vender pronto antes de que baje donde el comprador.';
  }
  // 2. Tendencia al alza (subida clara hoy sin caída consolidada, o tendencia positiva confirmada)
  else if (
    (variacionDiariaPct >= NOISE_THRESHOLD_PCT && variacion5vs15Pct > -NOISE_THRESHOLD_PCT) ||
    (variacion5vs15Pct >= NOISE_THRESHOLD_PCT &&
      variacionDiariaPct >= -0.5 &&
      (diasConsecutivosAlza >= 2 || hoy.precioReferenciaKgCop >= promedio5d))
  ) {
    estado = 'conviene_esperar';
    titulo = 'Tiende a subir · Conviene esperar';
    etiquetaAccion = 'Precio subiendo';
    recomendacion =
      'El precio del cacao está subiendo. Si no necesitas el dinero hoy y tu cacao está bien seco, puedes esperar un poco antes de vender.';
    notaCalidad =
      'Cuida que el grano siga bien seco (~7%) y sin humedad para no perder precio por calidad.';
  }
  // 3. Tendencia bajista ya consolidada
  else if (variacion5vs15Pct <= -NOISE_THRESHOLD_PCT) {
    estado = 'mercado_baja';
    titulo = 'Precio a la baja · Vende con cuidado';
    etiquetaAccion = 'Precio bajando';
    recomendacion =
      'El precio lleva varios días bajando. Vende solo lo que necesites para gastos o espera a que vuelva a subir si puedes guardarlo bien.';
    notaCalidad = 'Si decides guardar el cacao, mantenlo en un lugar seco y ventilado.';
  }
  // 4. Mercado estable (sin cambios fuertes hoy ni en la semana)
  else {
    estado = 'mercado_estable';
    titulo = 'Precio estable hoy';
    etiquetaAccion = 'Sin cambios fuertes';
    recomendacion =
      'El precio está quieto hoy. Puedes vender si necesitas el dinero o si te ofrecen un buen precio en tu zona.';
  }

  const precioReferenciaKgCop = Math.round(hoy.precioReferenciaKgCop);

  return {
    estado,
    titulo,
    etiquetaAccion,
    recomendacion,
    explicacionCorta: buildShortExplanation(hoy, ayer, variacionDiariaPct),
    notaCalidad,
    precioReferenciaKgCop,
    precioReferenciaTonCop: precioReferenciaKgCop * 1000,
    precioBolsaUsdTon: Math.round(hoy.precioBolsaUsdTon),
    trmCop: Math.round(hoy.trmCop),
    factorLocal: meta.factorLocal,
    variacionDiariaPct,
    variacionSemanalPct,
    promedio5dKgCop: promedio5d,
    promedio15dKgCop: promedio15d,
    ultimaActualizacion: meta.ultimaActualizacion,
    fechaDatos: hoy.fecha,
    fuente: meta.fuente,
    modoRespaldo: meta.modoRespaldo,
    historialReciente: history.slice(-7)
  };
}

/** Obtiene el pronóstico diario, actualizando desde APIs externas si el caché venció o `force=true`. */
export async function getCacaoMarketForecast(
  pool: Pool,
  options?: { force?: boolean }
): Promise<CacaoMarketForecast> {
  const factorLocal = await getConfiguredLocalFactor(pool);

  // Revisar qué tan fresco está el dato más reciente en BD
  const latestMeta = await pool.query<{ actualizado_en: Date | string }>(
    'SELECT actualizado_en FROM mercado_cacao_historico ORDER BY actualizado_en DESC LIMIT 1'
  );
  const latestUpdatedAt = latestMeta.rows.length > 0 ? new Date(latestMeta.rows[0].actualizado_en).getTime() : 0;
  const cacheExpired = !latestUpdatedAt || Date.now() - latestUpdatedAt > CACHE_TTL_MS;
  const retryCooldownPassed = Date.now() - lastSyncAttemptAt > 60_000;

  let modoRespaldo = false;
  if (options?.force || (cacheExpired && retryCooldownPassed)) {
    const synced = await syncMarketHistoryFromExternal(pool, factorLocal);
    modoRespaldo = !synced;
  }

  const result = await pool.query<MarketHistoryRow>(
    `SELECT fecha, precio_bolsa_usd_ton, trm_cop, factor_local, precio_referencia_kg_cop, fuente, actualizado_en
     FROM mercado_cacao_historico
     ORDER BY fecha DESC
     LIMIT 20`
  );

  const rows = result.rows;
  const ordered = rows
    .map((row) => ({
      fecha: formatDateOnly(row.fecha),
      precioBolsaUsdTon: Number(row.precio_bolsa_usd_ton),
      trmCop: Number(row.trm_cop),
      precioReferenciaKgCop: Number(row.precio_referencia_kg_cop)
    }))
    .reverse();

  const newestRow = rows[0];
  return evaluateMarketSignal(ordered, {
    factorLocal,
    fuente: newestRow?.fuente || 'Bolsa NY (CC=F) + TRM Colombia',
    ultimaActualizacion: newestRow ? new Date(newestRow.actualizado_en).toISOString() : null,
    modoRespaldo
  });
}

