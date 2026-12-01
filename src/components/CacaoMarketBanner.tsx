/**
 * Letrero diario del mercado de cacao ("Semáforo de Ventana de Venta") para el panel de inicio.
 * Diseñado para leerse en 2 segundos: una sola señal clara (sube / baja / estable),
 * el precio aproximado por kilo hoy y un desplegable opcional para ver más detalles técnicos.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Minus,
  RefreshCw,
  WifiOff,
  ShoppingBag,
  ChevronDown,
  ChevronUp,
  ShieldAlert
} from 'lucide-react';
import {
  backendConfigured,
  fetchCacaoMarketForecast,
  type ApiCacaoMarketForecast
} from '../services/api';
import type { Venta } from '../types';
import { VoiceHelpButton } from './VoiceHelpButton';

interface CacaoMarketBannerProps {
  authToken?: string;
  kilosListos: number;
  ultimaVenta: Venta | null;
  onOpenQuickSaleModal: () => void;
}

const formatCOP = (monto: number) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0
  }).format(monto);

const formatSignedPct = (pct: number | null) => {
  if (pct === null || Number.isNaN(pct)) return '0.0%';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
};

const formatDateTimeCO = (iso: string | null) => {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
};

export const CacaoMarketBanner: React.FC<CacaoMarketBannerProps> = ({
  authToken,
  kilosListos,
  ultimaVenta,
  onOpenQuickSaleModal
}) => {
  const [forecast, setForecast] = useState<ApiCacaoMarketForecast | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  const loadForecast = useCallback(
    async (force = false) => {
      if (!authToken || !backendConfigured) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const data = await fetchCacaoMarketForecast(authToken, force);
        setForecast(data);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'No se pudo cargar el pronóstico.');
      } finally {
        setLoading(false);
      }
    },
    [authToken]
  );

  useEffect(() => {
    loadForecast(false);
  }, [loadForecast]);

  if (!authToken || !backendConfigured) {
    return null;
  }

  if (loading && !forecast) {
    return (
      <section className="bg-stone-100 border-2 border-stone-300 rounded-3xl p-5 animate-pulse">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-stone-300" />
          <div className="space-y-2 flex-1">
            <div className="h-3 w-36 bg-stone-300 rounded-full" />
            <div className="h-6 w-64 bg-stone-300 rounded-full" />
          </div>
        </div>
      </section>
    );
  }

  if (errorMsg && !forecast) {
    return (
      <section className="bg-stone-50 border-2 border-stone-300 rounded-3xl p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-stone-200 text-stone-700 shrink-0">
              <WifiOff className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-stone-500">
                Pronóstico del cacao hoy
              </p>
              <p className="text-sm font-semibold text-stone-800">{errorMsg}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadForecast(true)}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-stone-900 text-amber-50 text-sm font-bold hover:bg-stone-800 transition-colors shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Reintentar
          </button>
        </div>
      </section>
    );
  }

  if (!forecast) return null;

  const themeMap = {
    conviene_esperar: {
      container: 'bg-emerald-50 border-emerald-600 text-emerald-950',
      badge: 'bg-emerald-600 text-white',
      iconBox: 'bg-emerald-600 text-white',
      priceCard: 'bg-white border-emerald-200',
      deltaColor: 'text-emerald-700',
      Icon: TrendingUp
    },
    ventana_vender: {
      container: 'bg-orange-50 border-orange-600 text-orange-950',
      badge: 'bg-orange-600 text-white',
      iconBox: 'bg-orange-600 text-white',
      priceCard: 'bg-white border-orange-200',
      deltaColor: 'text-orange-700',
      Icon: AlertTriangle
    },
    mercado_estable: {
      container: 'bg-amber-50 border-amber-500 text-amber-950',
      badge: 'bg-amber-500 text-stone-950',
      iconBox: 'bg-amber-500 text-stone-950',
      priceCard: 'bg-white border-amber-200',
      deltaColor: 'text-amber-800',
      Icon: Minus
    },
    mercado_baja: {
      container: 'bg-rose-50 border-rose-600 text-rose-950',
      badge: 'bg-rose-600 text-white',
      iconBox: 'bg-rose-600 text-white',
      priceCard: 'bg-white border-rose-200',
      deltaColor: 'text-rose-700',
      Icon: TrendingDown
    },
    sin_datos: {
      container: 'bg-stone-50 border-stone-400 text-stone-900',
      badge: 'bg-stone-600 text-white',
      iconBox: 'bg-stone-600 text-white',
      priceCard: 'bg-white border-stone-200',
      deltaColor: 'text-stone-700',
      Icon: WifiOff
    }
  } as const;

  const theme = themeMap[forecast.estado];
  const StatusIcon = theme.Icon;
  const updatedLabel = formatDateTimeCO(forecast.ultimaActualizacion);

  const mensajePrincipal =
    forecast.estado === 'ventana_vender' && kilosListos > 0
      ? `Tienes ${kilosListos} Kg listos. Conviene vender pronto antes de que baje donde el comprador.`
      : forecast.estado === 'conviene_esperar' && kilosListos > 0
      ? `Tienes ${kilosListos} Kg listos. Si no necesitas el dinero hoy, puedes esperar un poco.`
      : forecast.recomendacion;

  const deltaArrow =
    forecast.variacionDiariaPct !== null && forecast.variacionDiariaPct > 0
      ? '▲'
      : forecast.variacionDiariaPct !== null && forecast.variacionDiariaPct < 0
      ? '▼'
      : '•';

  const voiceText = [
    `Pronóstico del cacao hoy: ${forecast.titulo}.`,
    forecast.precioReferenciaKgCop
      ? `Precio aproximado: ${forecast.precioReferenciaKgCop} pesos por kilo.`
      : '',
    mensajePrincipal
  ]
    .filter(Boolean)
    .join(' ');

  // Solo comparar última venta si fue de cacao seco (para no confundir con precio de cacao en baba)
  const ultimaVentaSeco =
    ultimaVenta &&
    (ultimaVenta.tipoProducto === 'cacao_seco_premium' ||
      ultimaVenta.tipoProducto === 'cacao_seco_corriente')
      ? ultimaVenta
      : null;

  return (
    <section
      aria-label="Pronóstico diario del precio del cacao"
      className={`rounded-3xl border-4 p-5 shadow-md transition-colors ${theme.container}`}
    >
      {/* Fila principal: señal clara a la izquierda, precio único a la derecha */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4 min-w-0">
          <div className={`p-3.5 rounded-2xl shadow-sm shrink-0 ${theme.iconBox}`}>
            <StatusIcon className="w-8 h-8" />
          </div>

          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center px-3 py-0.5 rounded-full text-xs font-black uppercase tracking-wider ${theme.badge}`}
              >
                {forecast.etiquetaAccion}
              </span>
              {forecast.modoRespaldo && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-stone-800 text-amber-100">
                  <WifiOff className="w-3 h-3" />
                  Guardado
                </span>
              )}
            </div>

            <h3 className="text-2xl sm:text-3xl font-black leading-tight">{forecast.titulo}</h3>
            <p className="text-sm sm:text-base font-semibold leading-snug opacity-90 max-w-2xl">
              {mensajePrincipal}
            </p>
          </div>
        </div>

        {/* Un solo bloque numérico limpio: precio por kilo hoy */}
        {forecast.precioReferenciaKgCop !== null && (
          <div
            className={`rounded-2xl border-2 px-5 py-3.5 shrink-0 md:text-right shadow-sm ${theme.priceCard}`}
          >
            <p className="text-[11px] font-black uppercase tracking-wider opacity-65">
              Precio aprox. hoy (seco)
            </p>
            <p className="text-2xl sm:text-3xl font-black mt-0.5">
              ~{formatCOP(forecast.precioReferenciaKgCop)}
              <span className="text-sm font-bold opacity-70"> / Kg</span>
            </p>
            <p className={`text-xs font-black mt-0.5 ${theme.deltaColor}`}>
              {deltaArrow} {formatSignedPct(forecast.variacionDiariaPct)} hoy
            </p>
          </div>
        )}
      </div>

      {/* Nota breve de calidad solo cuando conviene esperar o guardar */}
      {forecast.notaCalidad && (
        <p className="mt-3 inline-flex items-start gap-1.5 text-xs font-semibold opacity-85">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{forecast.notaCalidad}</span>
        </p>
      )}

      {/* Barra inferior compacta con controles y desplegable de detalles */}
      <div className="mt-4 pt-3 border-t border-black/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {forecast.estado === 'ventana_vender' && kilosListos > 0 && (
            <button
              type="button"
              onClick={onOpenQuickSaleModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-black text-xs sm:text-sm shadow-sm transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              Registrar venta
            </button>
          )}
          <VoiceHelpButton textToRead={voiceText} label="Escuchar" size="sm" />
          <button
            type="button"
            onClick={() => loadForecast(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 hover:bg-white border border-black/15 text-xs font-bold transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowDetails((prev) => !prev)}
          className="inline-flex items-center gap-1 text-xs font-bold opacity-80 hover:opacity-100 transition-opacity"
        >
          <span>{showDetails ? 'Ocultar datos técnicos' : 'Ver más datos'}</span>
          {showDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {/* Sección desplegable opcional (cerrada por defecto para no saturar al productor) */}
      {showDetails && forecast.precioReferenciaKgCop !== null && (
        <div className="mt-3 pt-3 border-t border-black/10 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-xl bg-white/75 border border-black/10 p-3">
            <p className="font-black uppercase opacity-65">Tonelada aprox.</p>
            <p className="text-sm font-black mt-0.5">
              {forecast.precioReferenciaTonCop ? `~${formatCOP(forecast.precioReferenciaTonCop)}` : '—'}
            </p>
            <p className="opacity-75 mt-0.5">
              Cambio semanal: {formatSignedPct(forecast.variacionSemanalPct)}
            </p>
          </div>

          <div className="rounded-xl bg-white/75 border border-black/10 p-3">
            <p className="font-black uppercase opacity-65">Mercado internacional</p>
            <p className="text-sm font-black mt-0.5">
              {forecast.precioBolsaUsdTon
                ? `Bolsa NY: US$${forecast.precioBolsaUsdTon.toLocaleString('es-CO')}/t`
                : '—'}
            </p>
            <p className="opacity-75 mt-0.5">
              Dólar (TRM): {forecast.trmCop ? formatCOP(forecast.trmCop) : '—'}
            </p>
          </div>

          <div className="rounded-xl bg-white/75 border border-black/10 p-3">
            <p className="font-black uppercase opacity-65">
              {ultimaVentaSeco ? 'Tu última venta (seco)' : 'Actualización'}
            </p>
            {ultimaVentaSeco ? (
              <>
                <p className="text-sm font-black mt-0.5">{formatCOP(ultimaVentaSeco.precioPorKg)} / Kg</p>
                <p className="opacity-75 mt-0.5">{updatedLabel ? `Dato: ${updatedLabel}` : ''}</p>
              </>
            ) : (
              <>
                <p className="text-sm font-black mt-0.5">{updatedLabel || 'Reciente'}</p>
                <p className="opacity-75 mt-0.5">Referencia orientativa · Verifica en plaza</p>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
