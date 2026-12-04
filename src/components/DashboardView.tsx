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
import cacaoThumbImg from '../assets/images/bg_inicio_cacao_1795612273947.jpg';
import { Finca, ProductoInventario, MovimientoCaja, Recoleccion, Venta } from '../types';
import { formatCOP } from '../utils/format';
import { VoiceHelpButton } from './VoiceHelpButton';
import { CacaoMarketBanner } from './CacaoMarketBanner';
import { ActiveTab } from './Navbar';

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
      iconBg: 'bg-amber-500/20 text-amber-900 border-amber-400/70',
      onClick: () => setActiveTab('inventario')
    },
    {
      title: 'Fincas registradas',
      value: `${fincas.length}`,
      subtitle: `Cosechado: ${kilosBaba} Kg buenos · ${kilosMalEstado} Kg malos`,
      icon: Sprout,
      iconBg: 'bg-emerald-600/15 text-emerald-900 border-emerald-500/50',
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
      iconBg: 'bg-[#F2B54C]/30 text-[#5C3004] border-[#D99A36]/60',
      onClick: () => setActiveTab('ventas_caja')
    }
  ] as const;

  const actionCards = [
    {
      title: 'Registrar cosecha',
      hint: 'Anotar kilos recogidos',
      icon: ShoppingBag,
      onClick: onOpenQuickHarvestModal,
      gradient: 'from-[#1D5B2A] to-[#267336] border-[#143F1D] hover:from-[#236B32] hover:to-[#2D853F]'
    },
    {
      title: 'Registrar venta',
      hint: 'Vender cacao y cobrar',
      icon: TrendingUp,
      onClick: onOpenQuickSaleModal,
      gradient: 'from-[#C44D08] to-[#DC6116] border-[#8A3404] hover:from-[#D4560C] hover:to-[#EA6D20]'
    },
    {
      title: 'Ver historial',
      hint: 'Kilos y calculadora',
      icon: History,
      onClick: () => setActiveTab('inventario'),
      gradient: 'from-[#4E2812] to-[#68371A] border-[#33190A] hover:from-[#5D3016] hover:to-[#784020]'
    },
    {
      title: 'Caja diaria',
      hint: 'Anotar gasto o ver saldo',
      icon: Wallet,
      onClick: onOpenQuickExpenseModal,
      gradient: 'from-[#1A4D36] to-[#236647] border-[#103323] hover:from-[#205E42] hover:to-[#2B7854]'
    }
  ] as const;

  return (
    <div className="space-y-5 pb-10 animate-fadeIn">
      {/* 1. ENCABEZADO CÁLIDO DE BIENVENIDA EN ARMONÍA CON EL MARCO */}
      <section className="rounded-3xl bg-gradient-to-r from-[#FFF7E8]/95 via-[#FFF2DB]/95 to-[#FBEAD0]/95 border-2 border-[#E3C28C] px-5 py-4 sm:px-6 sm:py-5 shadow-[0_12px_30px_-12px_rgba(28,13,2,0.45)] backdrop-blur-xs">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src={cacaoThumbImg}
              alt="Mazorcas de cacao"
              className="hidden sm:block w-20 h-20 rounded-2xl object-cover border-2 border-[#D9A75A] shadow-sm shrink-0"
            />
            <div className="space-y-1 min-w-0">
              <span className="inline-flex items-center bg-[#F3B749] text-[#241208] font-black text-[11px] px-3 py-0.5 rounded-full uppercase tracking-wider shadow-2xs">
                Panel principal
              </span>
              <h2 className="text-2xl sm:text-3xl font-black font-serif text-[#241208] leading-tight">
                Resumen de la finca
              </h2>
              <p className="text-[#5C412B] text-sm sm:text-[15px] font-medium max-w-xl">
                Mira lo importante primero y entra a la acción que necesites sin perder tiempo.
              </p>
            </div>
          </div>

          <VoiceHelpButton
            textToRead={summaryText}
            label="Escuchar resumen"
            size="md"
            className="shrink-0 bg-[#FBE2B0] border-[#D69B42] text-[#241208] hover:bg-[#F7D38C]"
          />
        </div>
      </section>

      {/* 2. INDICADORES CLAVE DE LA FINCA (3 TARJETAS CLICABLES EN CREMA CÁLIDO) */}
      <section aria-label="Indicadores principales" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              onClick={card.onClick}
              className="group text-left p-5 rounded-3xl bg-[#FFF9EE]/95 hover:bg-white border-2 border-[#E4C590] hover:border-[#C98B2E] shadow-[0_8px_22px_-10px_rgba(28,13,2,0.4)] transition-all cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-black uppercase tracking-wider text-[#6E4D32]">
                    {card.title}
                  </p>
                  <h3 className="text-2xl sm:text-3xl font-black text-[#241208] mt-1 break-words leading-tight">
                    {card.value}
                  </h3>
                </div>
                <div className={`p-3 rounded-2xl border shrink-0 ${card.iconBg}`}>
                  <Icon className="w-6 h-6" />
                </div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-[#EFE1C6] flex items-center justify-between gap-2">
                <p className="text-xs sm:text-sm font-semibold text-[#5C4430] truncate">
                  {card.subtitle}
                </p>
                <ChevronRight className="w-4 h-4 text-[#9C6B2E] group-hover:translate-x-0.5 transition-transform shrink-0" />
              </div>
            </button>
          );
        })}
      </section>

      {/* 3. ACCIONES RÁPIDAS (BOTONES HORIZONTALES TÁCTILES CON ENCABEZADO DE ALTO CONTRASTE) */}
      <section aria-label="Acciones rápidas" className="space-y-3">
        <div className="inline-flex items-center gap-2.5 rounded-full bg-[#241208]/85 border border-[#C99546]/45 px-4 py-1.5 shadow-md">
          <h3 className="text-sm sm:text-base font-extrabold text-[#FFF3DC] tracking-wide">
            ¿Qué quieres hacer hoy?
          </h3>
          <VoiceHelpButton
            textToRead="Usa estos cuatro botones para registrar una cosecha, registrar una venta, ver tu historial o abrir la caja diaria."
            size="sm"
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
                className={`group p-4 rounded-2xl border-2 text-left shadow-[0_8px_20px_-8px_rgba(20,10,2,0.55)] text-white bg-gradient-to-r ${action.gradient} transition-all hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer flex items-center justify-between gap-3`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <Icon className="w-6 h-6 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-base sm:text-lg font-black leading-tight truncate">
                      {action.title}
                    </h4>
                    <p className="text-xs text-white/85 font-medium mt-0.5 truncate">
                      {action.hint}
                    </p>
                  </div>
                </div>
                <span className="w-8 h-8 rounded-full bg-white/15 group-hover:bg-white/25 flex items-center justify-center shrink-0 transition-colors">
                  <ArrowRight className="w-4 h-4 text-white" />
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
        <div className="bg-[#FFF9EE]/95 border-2 border-[#E4C590] rounded-3xl p-5 shadow-[0_8px_22px_-10px_rgba(28,13,2,0.35)] flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-[#EAD7B7]">
            <h3 className="text-lg font-black text-[#241208] flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-[#C44D08]" />
              Últimas recolecciones
            </h3>
            <button
              type="button"
              onClick={() => setActiveTab('inventario')}
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-extrabold text-[#9A420A] hover:text-[#6E2D05] cursor-pointer"
            >
              <span>Ver todo</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {recolecciones.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4 rounded-2xl border-2 border-dashed border-[#E4CFAF] bg-white/70 space-y-2">
              <p className="text-sm font-bold text-[#5C4430]">Todavía no hay recolecciones registradas.</p>
              <button
                type="button"
                onClick={onOpenQuickHarvestModal}
                className="px-4 py-2 rounded-xl bg-[#1D5B2A] hover:bg-[#236B32] text-white text-xs font-black cursor-pointer"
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
                    className="p-3.5 rounded-2xl border border-[#EADBC2] bg-white/90 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-black text-[#241208] truncate">{finca?.nombre || 'Finca'}</p>
                      <p className="text-xs font-semibold text-[#6E543E] mt-0.5 truncate">
                        {rec.fecha} · {rec.responsable}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-black text-base text-emerald-900">{kilosBuenos} Kg</p>
                      <p className="text-xs font-bold text-[#7A5E46]">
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
        <div className="bg-[#FFF9EE]/95 border-2 border-[#E4C590] rounded-3xl p-5 shadow-[0_8px_22px_-10px_rgba(28,13,2,0.35)] flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-[#EAD7B7]">
            <h3 className="text-lg font-black text-[#241208] flex items-center gap-2">
              <Wallet className="w-5 h-5 text-emerald-700" />
              Movimientos recientes
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenQuickExpenseModal}
                className="px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-black text-xs cursor-pointer shadow-2xs"
              >
                + Anotar gasto
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ventas_caja')}
                className="inline-flex items-center gap-0.5 text-xs sm:text-sm font-extrabold text-[#005F3C] hover:text-[#00442B] cursor-pointer"
              >
                <span>Ver todo</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {caja.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4 rounded-2xl border-2 border-dashed border-[#E4CFAF] bg-white/70 space-y-2">
              <p className="text-sm font-bold text-[#5C4430]">Aún no hay movimientos en caja.</p>
              <button
                type="button"
                onClick={onOpenQuickSaleModal}
                className="px-4 py-2 rounded-xl bg-[#005F3C] hover:bg-[#004D31] text-white text-xs font-black cursor-pointer"
              >
                Registrar primera venta
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {caja.slice(0, 4).map((mov) => (
                <div
                  key={mov.id}
                  className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                    mov.tipo === 'ingreso'
                      ? 'bg-emerald-50/90 border-emerald-200'
                      : 'bg-rose-50/90 border-rose-200'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#241208] truncate">{mov.concepto}</p>
                    <p className="text-xs font-semibold text-[#6E543E] mt-0.5">{mov.fecha}</p>
                  </div>
                  <div
                    className={`font-black text-base whitespace-nowrap shrink-0 ${
                      mov.tipo === 'ingreso' ? 'text-emerald-800' : 'text-rose-800'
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
      <section className="bg-[#FFF9EE]/95 border-2 border-[#E4C590] rounded-3xl p-5 shadow-[0_8px_22px_-10px_rgba(28,13,2,0.35)]">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 mb-4 border-b border-[#EAD7B7]">
          <div>
            <h3 className="text-lg font-black text-[#241208] flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#9A420A]" />
              Historial por mes
            </h3>
            <p className="text-xs sm:text-sm font-medium text-[#5C4430] mt-0.5">
              Resumen de kilos cosechados, ventas y gastos en cada mes.
            </p>
          </div>
          <VoiceHelpButton
            textToRead="Historial mensual. Aquí ves el resumen de kilos cosechados, ventas, gastos y balance por cada mes."
            size="sm"
          />
        </div>

        <div className="overflow-x-auto rounded-2xl border border-[#EADBC2] bg-white/90">
          <table className="w-full min-w-[640px] text-left border-collapse">
            <thead>
              <tr className="bg-[#F4E6CE] border-b border-[#DFC79F] text-[#3B2110] text-xs font-black uppercase">
                <th className="p-3.5">Mes</th>
                <th className="p-3.5">Kilos cosechados</th>
                <th className="p-3.5">Ventas</th>
                <th className="p-3.5">Gastos</th>
                <th className="p-3.5 text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE3CE] text-sm font-bold text-[#241208]">
              {monthlySummary.length === 0 ? (
                <tr>
                  <td className="p-5 text-center text-[#7A5E46]" colSpan={5}>
                    Aún no hay datos mensuales para mostrar.
                  </td>
                </tr>
              ) : (
                monthlySummary.map((month) => {
                  const balance = month.ventas - month.gastos;
                  return (
                    <tr key={month.key} className="hover:bg-[#FFF9EE]">
                      <td className="p-3.5">{month.label}</td>
                      <td className="p-3.5 text-[#8A3B08]">{month.kilosBaba} Kg</td>
                      <td className="p-3.5 text-emerald-800">{formatCOP(month.ventas)}</td>
                      <td className="p-3.5 text-rose-800">{formatCOP(month.gastos)}</td>
                      <td className={`p-3.5 text-right font-black ${balance >= 0 ? 'text-emerald-800' : 'text-rose-800'}`}>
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
