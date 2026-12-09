/**
 * Vista de Historial de Cacao Listo para la Venta.
 * Muestra el resumen de kilos disponibles en sus dos calidades (buen estado y
 * mal estado / menor calidad), una calculadora de valor con precio diferenciado
 * por calidad y el historial imprimible de cosechas listas para venta.
 */
import React, { useMemo, useState } from 'react';
import { Filter, Scale, Sparkles } from 'lucide-react';
import { Finca, Recoleccion, Venta, ZonaCultivo } from '../types';
import { formatCOP } from '../utils/format';
import { RecoleccionesHistory } from './RecoleccionesHistory';

/** Propiedades que recibe la vista de historial de cacao */
interface InventarioViewProps {
  fincas: Finca[];
  zonas: ZonaCultivo[];
  recolecciones: Recoleccion[];
  ventas?: Venta[];
}

export const InventarioViewClean: React.FC<InventarioViewProps> = ({
  fincas,
  zonas,
  recolecciones,
  ventas = []
}) => {
  const [selectedFincaFilter, setSelectedFincaFilter] = useState<string>('todas');
  const [precioBuenEstado, setPrecioBuenEstado] = useState('0');
  const [precioMalEstado, setPrecioMalEstado] = useState('0');
  const [selectedFinalizadoId, setSelectedFinalizadoId] = useState('todas');

  // Solo cosechas que ya salieron listas para la venta, filtradas por finca si aplica
  const finalizedHistory = useMemo(
    () =>
      recolecciones.filter(
        (rec) =>
          rec.estadoProceso === 'seco_listo' &&
          (selectedFincaFilter === 'todas' || rec.fincaId === selectedFincaFilter)
      ),
    [recolecciones, selectedFincaFilter]
  );

  // Totales cosechados en las dos calidades de cacao listo para la venta
  const cosechadoBuenEstado = useMemo(
    () =>
      Math.round(
        finalizedHistory.reduce(
          (acc, rec) => acc + (rec.kilosSecoObtenidos ?? rec.rendimientoEstimadoSeco ?? rec.kilosBaba ?? 0),
          0
        ) * 10
      ) / 10,
    [finalizedHistory]
  );

  const cosechadoMalEstado = useMemo(
    () =>
      Math.round(
        finalizedHistory.reduce((acc, rec) => acc + (rec.kilosMalEstado || 0), 0) * 10
      ) / 10,
    [finalizedHistory]
  );

  // Ventas de bodega confirmadas filtradas por finca (excluye ventas directas que no salieron de bodega)
  const ventasConfirmadas = useMemo(
    () =>
      ventas.filter(
        (v) =>
          v.estadoVenta !== 'anulada' &&
          !v.ventaDirecta &&
          (selectedFincaFilter === 'todas' || v.fincaId === selectedFincaFilter)
      ),
    [ventas, selectedFincaFilter]
  );

  const vendidoBuenEstado = useMemo(
    () =>
      Math.round(
        ventasConfirmadas
          .filter((v) => (v.estadoCalidad || 'buen_estado') === 'buen_estado')
          .reduce((acc, v) => acc + (v.kilosVendidos || 0), 0) * 10
      ) / 10,
    [ventasConfirmadas]
  );

  const vendidoMalEstado = useMemo(
    () =>
      Math.round(
        ventasConfirmadas
          .filter((v) => v.estadoCalidad === 'mal_estado')
          .reduce((acc, v) => acc + (v.kilosVendidos || 0), 0) * 10
      ) / 10,
    [ventasConfirmadas]
  );

  const totalVendido = Math.round((vendidoBuenEstado + vendidoMalEstado) * 10) / 10;

  // Totales disponibles por vender (cosechado - vendido)
  const totalBuenEstado = Math.max(0, Math.round((cosechadoBuenEstado - vendidoBuenEstado) * 10) / 10);
  const totalMalEstado = Math.max(0, Math.round((cosechadoMalEstado - vendidoMalEstado) * 10) / 10);
  const totalKilos = Math.round((totalBuenEstado + totalMalEstado) * 10) / 10;

  // Mantiene válida la cosecha seleccionada en la calculadora cuando cambia el filtro
  React.useEffect(() => {
    if (
      selectedFinalizadoId !== 'todas' &&
      !finalizedHistory.some((rec) => rec.id === selectedFinalizadoId)
    ) {
      setSelectedFinalizadoId('todas');
    }
  }, [finalizedHistory, selectedFinalizadoId]);

  const selectedFinalizado =
    selectedFinalizadoId === 'todas'
      ? null
      : finalizedHistory.find((rec) => rec.id === selectedFinalizadoId) || null;

  const kilosBuenCalculadora = selectedFinalizado
    ? (selectedFinalizado.kilosSecoObtenidos ?? selectedFinalizado.rendimientoEstimadoSeco ?? selectedFinalizado.kilosBaba ?? 0)
    : totalBuenEstado;
  const kilosMalCalculadora = selectedFinalizado
    ? (selectedFinalizado.kilosMalEstado || 0)
    : totalMalEstado;

  const hayBuenEstadoCalculadora = kilosBuenCalculadora > 0;
  const hayMalEstadoCalculadora = kilosMalCalculadora > 0;
  const precioBuenNum = hayBuenEstadoCalculadora ? Math.max(0, Number(precioBuenEstado) || 0) : 0;
  const precioMalNum = hayMalEstadoCalculadora ? Math.max(0, Number(precioMalEstado) || 0) : 0;
  const valorBuenEstado = kilosBuenCalculadora * precioBuenNum;
  const valorMalEstado = kilosMalCalculadora * precioMalNum;
  const valorCalculado = valorBuenEstado + valorMalEstado;

  const selectedFincaNombre =
    selectedFincaFilter === 'todas'
      ? 'Todas las fincas'
      : fincas.find((f) => f.id === selectedFincaFilter)?.nombre || 'Finca';

  return (
    <div className="space-y-5 pb-12 animate-fadeIn">
      {/* Tarjetas de métricas totales y calculadora de valor por calidad */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        <div className="bg-[#FCF8F2]/96 border border-[#E6DAC8] p-4 sm:p-5 rounded-2xl shadow-[0_8px_22px_-10px_rgba(18,9,3,0.42)] flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-[#7A5E44] uppercase tracking-wider">Total cacao listo para venta</span>
              <h3 className="text-3xl sm:text-4xl font-extrabold text-[#241208] mt-1">
                {totalKilos} <span className="text-lg font-bold text-[#6A523D]">Kg</span>
              </h3>
              <span className="text-xs font-medium text-[#6A523D] block mt-1">
                {totalVendido > 0
                  ? `Disponible por vender (${totalVendido} Kg ya vendidos)`
                  : 'Suma de buen estado y menor calidad'}
              </span>
            </div>
            <div className="p-2.5 bg-[#F2E6D0] rounded-xl text-[#8A6126] shrink-0">
              <Scale className="w-6 h-6" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-[#EFE5D5]">
            <div className="bg-[#EEF6F0] border border-[#CFE3D4] rounded-xl p-2.5 text-center">
              <span className="block text-[10px] font-bold text-[#1F5E3B] uppercase tracking-wider">Buen estado</span>
              <span className="text-lg sm:text-xl font-extrabold text-[#164A2C]">{totalBuenEstado} Kg</span>
            </div>
            <div className="bg-[#FDF3F2] border border-[#EDD0CE] rounded-xl p-2.5 text-center">
              <span className="block text-[10px] font-bold text-[#982D26] uppercase tracking-wider">Mal estado</span>
              <span className="text-lg sm:text-xl font-extrabold text-[#82251F]">{totalMalEstado} Kg</span>
            </div>
          </div>
        </div>

        <div className="bg-[#FCF8F2]/96 border border-[#E6DAC8] p-4 sm:p-5 rounded-2xl shadow-[0_8px_22px_-10px_rgba(18,9,3,0.42)] flex flex-col justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold text-[#7A5E44] uppercase tracking-wider">Calculadora de valor</span>
            <h3 className="text-base sm:text-lg font-extrabold text-[#241208] mt-1">Elige una cosecha o el total</h3>
            <select
              value={selectedFinalizadoId}
              onChange={(e) => setSelectedFinalizadoId(e.target.value)}
              className="mt-2 w-full px-3 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-semibold text-sm focus:border-[#C84E17] focus:outline-none"
            >
              <option value="todas">Disponible actual ({totalKilos} Kg)</option>
              {finalizedHistory.map((rec) => {
                const finca = fincas.find((f) => f.id === rec.fincaId);
                const buen = rec.kilosSecoObtenidos ?? rec.rendimientoEstimadoSeco ?? rec.kilosBaba ?? 0;
                const mal = rec.kilosMalEstado || 0;
                return (
                  <option key={rec.id} value={rec.id}>
                    {rec.fecha} - {finca?.nombre || 'Finca'} ({buen} Kg bueno / {mal} Kg mal)
                  </option>
                );
              })}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#1F5E3B] uppercase">Precio/Kg buen estado</label>
              <input
                type="number"
                min="0"
                disabled={!hayBuenEstadoCalculadora}
                value={hayBuenEstadoCalculadora ? precioBuenEstado : ''}
                onChange={(e) => setPrecioBuenEstado(e.target.value)}
                className={`mt-1.5 w-full px-3 py-2 rounded-xl border font-bold text-sm sm:text-base ${
                  hayBuenEstadoCalculadora
                    ? 'border-[#C5DEC9] bg-white text-[#241208] focus:border-[#224A2C] focus:outline-none'
                    : 'border-[#E6DAC8] bg-[#F3ECE2] text-[#9A8570] cursor-not-allowed'
                }`}
                placeholder={hayBuenEstadoCalculadora ? 'Ej: 22500' : 'Sin kilos'}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#982D26] uppercase">Precio/Kg mal estado</label>
              <input
                type="number"
                min="0"
                disabled={!hayMalEstadoCalculadora}
                value={hayMalEstadoCalculadora ? precioMalEstado : ''}
                onChange={(e) => setPrecioMalEstado(e.target.value)}
                className={`mt-1.5 w-full px-3 py-2 rounded-xl border font-bold text-sm sm:text-base ${
                  hayMalEstadoCalculadora
                    ? 'border-[#E7B5B0] bg-white text-[#241208] focus:border-[#9E4540] focus:outline-none'
                    : 'border-[#E6DAC8] bg-[#F3ECE2] text-[#9A8570] cursor-not-allowed'
                }`}
                placeholder={hayMalEstadoCalculadora ? 'Ej: 15000' : 'Sin kilos'}
              />
            </div>
          </div>
        </div>

        <div className="bg-[#F2F6F1]/96 border border-[#CBDCCB] p-4 sm:p-5 rounded-2xl shadow-[0_8px_22px_-10px_rgba(18,9,3,0.42)] flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold text-[#2E543D] uppercase tracking-wider">Valor estimado total</span>
              <h3 className="text-3xl font-extrabold text-[#163824] mt-1">{formatCOP(valorCalculado)}</h3>
            </div>
            <div className="p-2.5 bg-[#DCECE1] rounded-xl text-[#1F5E3B] shrink-0">
              <Sparkles className="w-6 h-6" />
            </div>
          </div>
          <div className="space-y-1.5 text-xs font-semibold pt-2.5 border-t border-[#D6E6D7]">
            <p className="text-[#1F5E3B] flex justify-between gap-2">
              <span>Buen estado ({kilosBuenCalculadora} Kg × {formatCOP(precioBuenNum)}):</span>
              <span className="font-bold">{formatCOP(valorBuenEstado)}</span>
            </p>
            <p className="text-[#982D26] flex justify-between gap-2">
              <span>Mal estado ({kilosMalCalculadora} Kg × {formatCOP(precioMalNum)}):</span>
              <span className="font-bold">{formatCOP(valorMalEstado)}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Selector de filtro por finca para el historial */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FCF8F2]/96 border border-[#E6DAC8] p-4 rounded-2xl shadow-[0_6px_18px_-8px_rgba(18,9,3,0.35)]">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-[#8A6126] shrink-0" />
          <span className="font-bold text-[#241208] text-sm sm:text-base">Filtrar por finca:</span>
        </div>
        <select
          value={selectedFincaFilter}
          onChange={(e) => setSelectedFincaFilter(e.target.value)}
          className="w-full sm:w-auto px-3.5 py-2 rounded-xl border border-[#DFD2BE] font-semibold text-sm text-[#241208] bg-white focus:border-[#C84E17] focus:outline-none"
        >
          <option value="todas">Todas las Fincas ({recolecciones.filter((r) => r.estadoProceso === 'seco_listo').length} registros)</option>
          {fincas.map((finca) => (
            <option key={finca.id} value={finca.id}>{finca.nombre}</option>
          ))}
        </select>
      </div>

      {/* Historial detallado e imprimible de cacao listo para la venta */}
      <RecoleccionesHistory
        fincas={fincas}
        zonas={zonas}
        recolecciones={finalizedHistory}
        fincaFilterLabel={selectedFincaNombre}
      />
    </div>
  );
};
