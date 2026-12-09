/**
 * Vista principal del panel de control (Inicio / Dashboard).
 * Organiza la información en orden de prioridad para el productor:
 * 1. Encabezado cálido de bienvenida con lectura por voz.
 * 2. Tres indicadores clave clicables (Bodega, Fincas y Saldo en caja).
 * 3. Cuatro accesos rápidos táctiles de alto contraste.
 * 4. Semáforo diario del precio del cacao.
 * 5. Listados recientes (recolecciones y movimientos) e historial mensual.
 */
import React, { useMemo } from 'react';
import {
  ShoppingBag,
  History,
  Wallet,
  Sprout,
  Scale,
  TrendingUp,
  ArrowRight,
  ChevronRight,
  Calendar
} from 'lucide-react';
import { Finca, ProductoInventario, MovimientoCaja, Recoleccion, Venta } from '../types';
import { formatCOP } from '../utils/format';
import { VoiceHelpButton } from './VoiceHelpButton';
import { CacaoMarketBanner } from './CacaoMarketBanner';
import { ActiveTab } from './Navbar';

const CacaoMinimalBadgeIcon: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M31 7C19 7 10 15.5 8.5 31c15.5-1.5 22.5-10.5 22.5-24Z" />
    <path d="M8.5 31C16 23.5 23.5 15.5 31 7" />
    <path d="M15.5 24c1.2-4.2 4.2-7.2 8.2-8.2" />
    <path d="M20.5 19c3.2.2 6.2 2.2 7.5 5.5" />
  </svg>
);

interface DashboardViewProps {
  authToken?: string;
  fincas: Finca[];
  inventario: ProductoInventario[];
  caja: MovimientoCaja[];
  recolecciones: Recoleccion[];
  ventas: Venta[];
  totalKilosInventario: number;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenQuickHarvestModal: () => void;
  onOpenQuickSaleModal: () => void;
  onOpenQuickExpenseModal: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  authToken,
  fincas,
  inventario,
  caja,
  recolecciones,
  ventas,
  totalKilosInventario,
  setActiveTab,
  onOpenQuickHarvestModal,
  onOpenQuickSaleModal,
  onOpenQuickExpenseModal
}) => {
  // Cálculo memoizado de totales generales y resumen mensual
  const {
    kilosSecoPremium,
    kilosBaba,
    kilosMalEstado,
    ultimaVenta,
    ingresosTotal,
    egresosTotal,
    saldoCaja,
    monthlySummary
  } = useMemo(() => {
    const secoPremium = inventario
      .filter((i) => i.tipoProducto === 'cacao_seco_premium')
      .reduce((acc, curr) => acc + curr.cantidadKg, 0);
    const baba = recolecciones.reduce((acc, curr) => acc + (curr.kilosSecoObtenidos ?? curr.kilosBaba), 0);
    const malEstado = recolecciones.reduce((acc, curr) => acc + (curr.kilosMalEstado || 0), 0);
    const lastSale =
      ventas
        .filter((v) => v.estadoVenta !== 'anulada' && v.precioPorKg > 0)
        .slice()
        .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())[0] ?? null;

    let ingresos = 0;
    let egresos = 0;
    for (const m of caja) {
      if (m.tipo === 'ingreso') ingresos += m.monto;
      else egresos += m.monto;
    }

    const monthNameFormatter = new Intl.DateTimeFormat('es-CO', { month: 'long' });
    const monthlyMap = new Map<string, { kilosBaba: number; ventas: number; gastos: number }>();

    const addMonthlyValue = (dateStr: string, key: 'kilosBaba' | 'ventas' | 'gastos', value: number) => {
      const date = new Date(dateStr);
      if (Number.isNaN(date.getTime())) return;
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const current = monthlyMap.get(monthKey) || { kilosBaba: 0, ventas: 0, gastos: 0 };
      current[key] += value;
      monthlyMap.set(monthKey, current);
    };

    recolecciones.forEach((rec) => addMonthlyValue(rec.fecha, 'kilosBaba', rec.kilosBaba));
    ventas.forEach((venta) => addMonthlyValue(venta.fecha, 'ventas', venta.totalVenta));
    caja
      .filter((mov) => mov.tipo === 'egreso')
      .forEach((mov) => addMonthlyValue(mov.fecha, 'gastos', mov.monto));

    const summary = Array.from(monthlyMap.entries())
      .map(([key, value]) => {
        const [year, month] = key.split('-').map(Number);
        const monthRaw = monthNameFormatter.format(new Date(year, month - 1, 1));
        const monthCap = monthRaw.charAt(0).toUpperCase() + monthRaw.slice(1);
        return {
          key,
          label: `${monthCap} ${year}`,
          ...value
        };
      })
      .sort((a, b) => b.key.localeCompare(a.key));

    return {
      kilosSecoPremium: secoPremium,
      kilosBaba: baba,
      kilosMalEstado: malEstado,
      ultimaVenta: lastSale,
      ingresosTotal: ingresos,
      egresosTotal: egresos,
      saldoCaja: ingresos - egresos,
      monthlySummary: summary
    };
  }, [inventario, recolecciones, ventas, caja]);

  const summaryText = `Tienes ${fincas.length} fincas, ${totalKilosInventario} kilos en bodega disponibles, ${kilosBaba} kilos cosechados en buen estado y un saldo en caja de ${saldoCaja} pesos.`;

  const kpiCards = [
    {
      title: 'Bodega disponible hoy',
      value: `${totalKilosInventario} Kg`,
      subtitle: totalKilosInventario > 0 ? 'Cacao guardado sin vender' : 'Sin kilos guardados en bodega',
      icon: Scale,
      iconBg: 'bg-[#F2E6D0] text-[#8A6126]',
      onClick: () => setActiveTab('inventario')
    },
    {
      title: 'Fincas registradas',
      value: `${fincas.length}`,
      subtitle: `Cosechado: ${kilosBaba} Kg buenos · ${kilosMalEstado} Kg malos`,
      icon: Sprout,
      iconBg: 'bg-[#DCECE1] text-[#2B6644]',
      onClick: () => setActiveTab('fincas')
    },
    {
      title: 'Saldo en caja',
      value: formatCOP(saldoCaja),
      subtitle:
        egresosTotal > 0
          ? `Entró ${formatCOP(ingresosTotal)} · Salió ${formatCOP(egresosTotal)}`
          : `Ventas cobradas: ${formatCOP(ingresosTotal)}`,
      icon: Wallet,
      iconBg: 'bg-[#F2E6D0] text-[#8A6126]',
      onClick: () => setActiveTab('ventas_caja')
    }
  ] as const;

  const actionCards = [
    {
      title: 'Registrar cosecha',
      hint: 'Anotar kilos recogidos',
      icon: ShoppingBag,
      onClick: onOpenQuickHarvestModal,
      surface: 'bg-[#224A2C] hover:bg-[#295A36] border-[#3C6C47]/65 text-white',
      hintColor: 'text-[#CBE0CE]',
      iconBox: 'bg-white/12 border-white/18 text-white',
      arrowBox: 'bg-white/12 group-hover:bg-white/22 text-white'
    },
    {
      title: 'Registrar venta',
      hint: 'Vender cacao y cobrar',
      icon: TrendingUp,
      onClick: onOpenQuickSaleModal,
      surface: 'bg-gradient-to-r from-[#C84E17] to-[#B54111] hover:from-[#D7571E] hover:to-[#C54A16] border-[#E07948]/45 text-white',
      hintColor: 'text-[#FDE1D2]',
      iconBox: 'bg-white/15 border-white/22 text-white',
      arrowBox: 'bg-white/15 group-hover:bg-white/25 text-white'
    },
    {
      title: 'Ver historial',
      hint: 'Kilos y calculadora',
      icon: History,
      onClick: () => setActiveTab('inventario'),
      surface: 'bg-[#F7EFE1] hover:bg-white border-[#E0D2BC] text-[#241309]',
      hintColor: 'text-[#6E5640]',
      iconBox: 'bg-[#EAE0CE] border-[#DDD0B8] text-[#4A2E1A]',
      arrowBox: 'bg-[#EAE0CE] group-hover:bg-[#DFD0B8] text-[#3B2414]'
    },
    {
      title: 'Caja diaria',
      hint: 'Anotar gasto o ver saldo',
      icon: Wallet,
      onClick: onOpenQuickExpenseModal,
      surface: 'bg-[#2B3D32] hover:bg-[#354B3E] border-[#4A6153]/65 text-white',
      hintColor: 'text-[#C8D8CE]',
      iconBox: 'bg-white/12 border-white/18 text-white',
      arrowBox: 'bg-white/12 group-hover:bg-white/22 text-white'
    }
  ] as const;

  return (
    <div className="space-y-4 sm:space-y-5 pb-10 animate-fadeIn">
      {/* 1. ENCABEZADO CÁLIDO DE BIENVENIDA REFINADO */}
      <section className="rounded-2xl bg-[#FBF7F0]/96 border border-[#E5D7C3] px-5 py-4 sm:px-6 sm:py-5 shadow-[0_10px_28px_-12px_rgba(18,9,3,0.48)] backdrop-blur-xs">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="hidden sm:flex w-16 h-16 rounded-full bg-[#EFE7D4] border border-[#E0D3B7] text-[#7D6C34] items-center justify-center shrink-0">
              <CacaoMinimalBadgeIcon className="w-10 h-10" />
            </div>
            <div className="space-y-1 min-w-0">
              <span className="inline-flex items-center bg-[#EFE2C6] text-[#6B5024] font-bold text-[11px] px-3 py-0.5 rounded-full uppercase tracking-wider">
                Panel principal
              </span>
              <h2 className="text-2xl sm:text-[1.85rem] font-extrabold font-serif text-[#241208] leading-tight">
                Resumen de la finca
              </h2>
              <p className="text-[#634B37] text-sm font-medium max-w-xl">
                Mira lo importante primero y entra a la acción que necesites sin perder tiempo.
              </p>
            </div>
          </div>

          <VoiceHelpButton
            textToRead={summaryText}
            label="Escuchar resumen"
            size="md"
            className="shrink-0 !rounded-xl !bg-white/85 hover:!bg-white !border !border-[#DFD2BE] !text-[#3B2616] !shadow-2xs"
          />
        </div>
      </section>

      {/* 2. INDICADORES CLAVE DE LA FINCA (3 TARJETAS CLICABLES CON BORDES FINOS) */}
      <section aria-label="Indicadores principales" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              onClick={card.onClick}
              className="group text-left p-5 rounded-2xl bg-[#FCF8F2]/96 hover:bg-white border border-[#E6DAC8] hover:border-[#C9A875] shadow-[0_8px_22px_-10px_rgba(18,9,3,0.42)] transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A5E44]">
                    {card.title}
                  </p>
                  <h3 className="text-2xl sm:text-[1.8rem] font-extrabold text-[#241208] mt-1.5 break-words leading-tight">
                    {card.value}
                  </h3>
                </div>
                <div className={`p-2.5 rounded-xl shrink-0 ${card.iconBg}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 pt-2.5 border-t border-[#EFE5D5] flex items-center justify-between gap-2">
                <p className="text-xs sm:text-[13px] font-medium text-[#6A523D] truncate">
                  {card.subtitle}
                </p>
                <ChevronRight className="w-4 h-4 text-[#A48358] group-hover:translate-x-0.5 transition-transform shrink-0" />
              </div>
            </button>
          );
        })}
      </section>

      {/* 3. ACCIONES RÁPIDAS (BOTONES ARMONIZADOS Y DIFERENCIADOS) */}
      <section aria-label="Acciones rápidas" className="space-y-3">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#26160C]/90 border border-[#C99546]/25 px-3.5 py-1.5 shadow-sm">
          <h3 className="text-xs sm:text-sm font-bold text-[#FAF0DF] tracking-wide">
            ¿Qué quieres hacer hoy?
          </h3>
          <VoiceHelpButton
            textToRead="Usa estos cuatro botones para registrar una cosecha, registrar una venta, ver tu historial o abrir la caja diaria."
            size="sm"
            className="!rounded-full !p-1.5 !bg-[#EAB964] hover:!bg-[#F2CA7E] !border !border-[#F6D89B]/60 !text-[#241208] !shadow-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {actionCards.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.title}
                type="button"
                onClick={action.onClick}
                className={`group p-4 rounded-2xl border text-left shadow-[0_8px_20px_-8px_rgba(14,7,2,0.55)] ${action.surface} transition-all hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer flex items-center justify-between gap-2.5`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${action.iconBox}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-[15px] font-bold leading-snug">
                      {action.title}
                    </h4>
                    <p className={`text-xs font-medium mt-0.5 ${action.hintColor}`}>
                      {action.hint}
                    </p>
                  </div>
                </div>
                <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${action.arrowBox}`}>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. SEMÁFORO DIARIO DEL MERCADO DE CACAO */}
      <CacaoMarketBanner
        authToken={authToken}
        kilosListos={kilosSecoPremium || totalKilosInventario}
        ultimaVenta={ultimaVenta}
        onOpenQuickSaleModal={onOpenQuickSaleModal}
      />

      {/* 5. ACTIVIDAD RECIENTE: ÚLTIMAS RECOLECCIONES Y MOVIMIENTOS DE CAJA */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Tarjeta de últimas recolecciones */}
        <div className="bg-[#FCF8F2]/96 border border-[#E6DAC8] rounded-2xl p-5 shadow-[0_8px_22px_-10px_rgba(18,9,3,0.4)] flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-[#EDE2D0]">
            <h3 className="text-base sm:text-lg font-extrabold text-[#241208] flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-[#B55422]" />
              Últimas recolecciones
            </h3>
            <button
              type="button"
              onClick={() => setActiveTab('inventario')}
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#9A4B1B] hover:text-[#6E320F] cursor-pointer"
            >
              <span>Ver todo</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {recolecciones.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4 rounded-xl border border-dashed border-[#DFCBB0] bg-white/75 space-y-2">
              <p className="text-sm font-semibold text-[#634B37]">Todavía no hay recolecciones registradas.</p>
              <button
                type="button"
                onClick={onOpenQuickHarvestModal}
                className="px-4 py-2 rounded-xl bg-[#224A2C] hover:bg-[#295A36] text-white text-xs font-bold cursor-pointer"
              >
                Registrar primera cosecha
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {recolecciones.slice(0, 3).map((rec) => {
                const finca = fincas.find((f) => f.id === rec.fincaId);
                const kilosBuenos = rec.kilosSecoObtenidos ?? rec.kilosBaba;
                const kilosMalos = rec.kilosMalEstado || 0;
                return (
                  <div
                    key={rec.id}
                    className="p-3.5 rounded-xl border border-[#EFE5D6] bg-white/90 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#241208] truncate">{finca?.nombre || 'Finca'}</p>
                      <p className="text-xs font-medium text-[#7A614A] mt-0.5 truncate">
                        {rec.fecha} · {rec.responsable}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-extrabold text-base text-[#1F5E3B]">{kilosBuenos} Kg</p>
                      <p className="text-xs font-medium text-[#7A614A]">
                        {kilosMalos > 0 ? `+ ${kilosMalos} Kg mal estado` : 'Buen estado'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Tarjeta de movimientos recientes de caja */}
        <div className="bg-[#FCF8F2]/96 border border-[#E6DAC8] rounded-2xl p-5 shadow-[0_8px_22px_-10px_rgba(18,9,3,0.4)] flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-[#EDE2D0]">
            <h3 className="text-base sm:text-lg font-extrabold text-[#241208] flex items-center gap-2">
              <Wallet className="w-5 h-5 text-[#2B6644]" />
              Movimientos recientes
            </h3>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenQuickExpenseModal}
                className="px-3 py-1.5 rounded-lg bg-[#B4534D] hover:bg-[#9E4540] text-white font-bold text-xs cursor-pointer shadow-2xs transition-colors"
              >
                + Anotar gasto
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ventas_caja')}
                className="inline-flex items-center gap-0.5 text-xs sm:text-sm font-bold text-[#245C3C] hover:text-[#19442B] cursor-pointer"
              >
                <span>Ver todo</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {caja.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4 rounded-xl border border-dashed border-[#DFCBB0] bg-white/75 space-y-2">
              <p className="text-sm font-semibold text-[#634B37]">Aún no hay movimientos en caja.</p>
              <button
                type="button"
                onClick={onOpenQuickSaleModal}
                className="px-4 py-2 rounded-xl bg-[#224A2C] hover:bg-[#295A36] text-white text-xs font-bold cursor-pointer"
              >
                Registrar primera venta
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {caja.slice(0, 4).map((mov) => (
                <div
                  key={mov.id}
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                    mov.tipo === 'ingreso'
                      ? 'bg-[#F2F8F3] border-[#D5E6D8]'
                      : 'bg-[#FDF4F3] border-[#F0D7D4]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#241208] truncate">{mov.concepto}</p>
                    <p className="text-xs font-medium text-[#7A614A] mt-0.5">{mov.fecha}</p>
                  </div>
                  <div
                    className={`font-extrabold text-base whitespace-nowrap shrink-0 ${
                      mov.tipo === 'ingreso' ? 'text-[#1F5E3B]' : 'text-[#A63F3B]'
                    }`}
                  >
                    {mov.tipo === 'ingreso' ? '+' : '-'}{formatCOP(mov.monto)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 6. HISTORIAL Y BALANCE MENSUAL */}
      <section className="bg-[#FCF8F2]/96 border border-[#E6DAC8] rounded-2xl p-5 shadow-[0_8px_22px_-10px_rgba(18,9,3,0.4)]">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 mb-4 border-b border-[#EDE2D0]">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#241208] flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#9A4B1B]" />
              Historial por mes
            </h3>
            <p className="text-xs sm:text-sm font-medium text-[#6A523D] mt-0.5">
              Resumen de kilos cosechados, ventas y gastos en cada mes.
            </p>
          </div>
          <VoiceHelpButton
            textToRead="Historial mensual. Aquí ves el resumen de kilos cosechados, ventas, gastos y balance por cada mes."
            size="sm"
            className="!rounded-lg !bg-white/85 hover:!bg-white !border !border-[#DFD2BE] !text-[#3B2616] !shadow-none"
          />
        </div>

        {/* Vista en tarjetas para móvil */}
        <div className="md:hidden space-y-2.5">
          {monthlySummary.length === 0 ? (
            <p className="p-4 text-center text-sm font-semibold text-[#7A614A] rounded-xl border border-dashed border-[#DFCBB0] bg-white/75">
              Aún no hay datos mensuales para mostrar.
            </p>
          ) : (
            monthlySummary.map((month) => {
              const balance = month.ventas - month.gastos;
              return (
                <div key={month.key} className="p-3.5 rounded-xl border border-[#ECE1CF] bg-white/95 space-y-2">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F0E6D7]">
                    <span className="font-extrabold text-[#241208]">{month.label}</span>
                    <span className={`font-extrabold text-sm ${balance >= 0 ? 'text-[#1F5E3B]' : 'text-[#A63F3B]'}`}>
                      Balance: {formatCOP(balance)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-[#7A614A]">Cosecha</span>
                      <span className="font-bold text-[#8A4416]">{month.kilosBaba} Kg</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-[#7A614A]">Ventas</span>
                      <span className="font-bold text-[#1F5E3B]">{formatCOP(month.ventas)}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-[#7A614A]">Gastos</span>
                      <span className="font-bold text-[#A63F3B]">{formatCOP(month.gastos)}</span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Tabla completa en tablet y escritorio */}
        <div className="hidden md:block overflow-x-auto rounded-xl border border-[#ECE1CF] bg-white/90">
          <table className="w-full min-w-[640px] text-left border-collapse">
            <thead>
              <tr className="bg-[#F4ECDF] border-b border-[#E5D7C2] text-[#4A2E1A] text-xs font-bold uppercase">
                <th className="p-3.5">Mes</th>
                <th className="p-3.5">Kilos cosechados</th>
                <th className="p-3.5">Ventas</th>
                <th className="p-3.5">Gastos</th>
                <th className="p-3.5 text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E6D7] text-sm font-semibold text-[#241208]">
              {monthlySummary.length === 0 ? (
                <tr>
                  <td className="p-5 text-center text-[#7A614A]" colSpan={5}>
                    Aún no hay datos mensuales para mostrar.
                  </td>
                </tr>
              ) : (
                monthlySummary.map((month) => {
                  const balance = month.ventas - month.gastos;
                  return (
                    <tr key={month.key} className="hover:bg-[#FAF5EC]">
                      <td className="p-3.5">{month.label}</td>
                      <td className="p-3.5 text-[#8A4416]">{month.kilosBaba} Kg</td>
                      <td className="p-3.5 text-[#1F5E3B]">{formatCOP(month.ventas)}</td>
                      <td className="p-3.5 text-[#A63F3B]">{formatCOP(month.gastos)}</td>
                      <td className={`p-3.5 text-right font-extrabold ${balance >= 0 ? 'text-[#1F5E3B]' : 'text-[#A63F3B]'}`}>
                        {formatCOP(balance)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
