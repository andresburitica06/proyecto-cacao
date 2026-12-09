/**
 * Componente de historial de cacao listo para la venta.
 * Muestra únicamente las cosechas que salieron listas para venta en sus dos calidades
 * (buen estado y mal estado / menor calidad) y permite generar un reporte imprimible
 * con los totales consolidados.
 */
import React, { useMemo } from 'react';
import { Printer } from 'lucide-react';
import { Finca, Recoleccion, ZonaCultivo } from '../types';
import { openHarvestHistoryPrintWindow } from '../utils/printReports';
import { VoiceHelpButton } from './VoiceHelpButton';

/** Propiedades esperadas por el componente RecoleccionesHistory. */
interface RecoleccionesHistoryProps {
  fincas: Finca[];
  zonas: ZonaCultivo[];
  recolecciones: Recoleccion[];
  fincaFilterLabel?: string;
}

export const RecoleccionesHistory: React.FC<RecoleccionesHistoryProps> = ({
  fincas,
  zonas,
  recolecciones,
  fincaFilterLabel = 'Todas las fincas'
}) => {

  // Solo registros listos para la venta, ordenados del más reciente al más antiguo
  const visibleHistory = useMemo(
    () =>
      recolecciones
        .filter((rec) => rec.estadoProceso === 'seco_listo')
        .sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [recolecciones]
  );

  const getKilosBuenEstado = (rec: Recoleccion) =>
    rec.kilosSecoObtenidos ?? rec.rendimientoEstimadoSeco ?? rec.kilosBaba ?? 0;

  const getKilosMalEstado = (rec: Recoleccion) => rec.kilosMalEstado || 0;

  // Totales consolidados del historial visible
  const totalBuenEstado = useMemo(
    () => Math.round(visibleHistory.reduce((acc, rec) => acc + getKilosBuenEstado(rec), 0) * 10) / 10,
    [visibleHistory]
  );
  const totalMalEstado = useMemo(
    () => Math.round(visibleHistory.reduce((acc, rec) => acc + getKilosMalEstado(rec), 0) * 10) / 10,
    [visibleHistory]
  );
  const totalGeneral = Math.round((totalBuenEstado + totalMalEstado) * 10) / 10;

  // Abre una ventana limpia lista para imprimir o guardar como PDF el historial y sus totales
  const handlePrintHistory = () => {
    openHarvestHistoryPrintWindow({
      visibleHistory,
      fincas,
      zonas,
      fincaFilterLabel,
      totalBuenEstado,
      totalMalEstado,
      totalGeneral
    });
  };

  return (
    <div id="historial-recolecciones" className="bg-[#FCF8F2]/96 border border-[#E6DAC8] rounded-2xl p-5 shadow-[0_8px_22px_-10px_rgba(18,9,3,0.4)] space-y-4">
      {/* Encabezado del historial con botón de impresión y ayuda por voz */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EDE2D0]">
        <div>
          <h3 className="text-lg sm:text-xl font-extrabold text-[#241208]">Historial de cacao listo para la venta</h3>
          <p className="text-xs font-medium text-[#6A523D] mt-0.5">
            Registro de cacao en buen estado y cacao en mal estado (menor calidad) que salió para venta.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrintHistory}
            className="px-4 py-2 rounded-xl bg-[#241208] hover:bg-[#3A2011] text-[#FAF2E6] text-xs sm:text-sm font-bold flex items-center gap-2 shadow-2xs cursor-pointer transition-colors"
          >
            <Printer className="w-4 h-4 text-[#EAB964]" />
            Imprimir Historial
          </button>
          <VoiceHelpButton
            textToRead={`Historial de cacao listo para la venta. Total general: ${totalGeneral} kilos. Buen estado: ${totalBuenEstado} kilos. Mal estado o menor calidad: ${totalMalEstado} kilos.`}
            size="sm"
            className="!rounded-lg !bg-white/85 hover:!bg-white !border !border-[#DFD2BE] !text-[#4D3624] !shadow-none"
          />
        </div>
      </div>

      {/* Vista en tarjetas para móvil */}
      <div className="md:hidden space-y-3">
        {visibleHistory.length === 0 ? (
          <div className="p-5 text-center text-[#7A614A] font-medium rounded-xl border border-dashed border-[#DFCBB0] bg-white/80">
            Todavía no hay cosechas listas para la venta.
          </div>
        ) : (
          <>
            {visibleHistory.map((rec) => {
              const finca = fincas.find((f) => f.id === rec.fincaId);
              const zona = zonas.find((z) => z.id === rec.zonaId);
              const kilosBuen = getKilosBuenEstado(rec);
              const kilosMal = getKilosMalEstado(rec);
              const totalFila = Math.round((kilosBuen + kilosMal) * 10) / 10;

              return (
                <div key={rec.id} className="p-4 rounded-xl border border-[#ECE1CF] bg-white/95 space-y-2.5">
                  <div className="flex items-start justify-between gap-2 border-b border-[#F0E6D7] pb-2">
                    <div className="min-w-0">
                      <p className="font-bold text-[#241208] truncate">{finca?.nombre || 'Finca'}</p>
                      <p className="text-xs font-medium text-[#7A614A] truncate">
                        {zona?.nombreZona || 'General'} · {rec.fecha}
                      </p>
                    </div>
                    <span className="shrink-0 px-2.5 py-1 rounded-lg bg-[#F5ECDC] border border-[#E5D3B0] text-[#241208] font-extrabold text-sm">
                      {totalFila} Kg
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                    <div className="p-2 rounded-lg bg-[#EEF6F0] border border-[#CFE3D4]">
                      <span className="block text-[10px] uppercase text-[#1F5E3B]">Buen estado</span>
                      <span className="text-sm font-extrabold text-[#164A2C]">{kilosBuen} Kg</span>
                    </div>
                    <div className="p-2 rounded-lg bg-[#FDF3F2] border border-[#EDD0CE]">
                      <span className="block text-[10px] uppercase text-[#982D26]">Mal estado</span>
                      <span className="text-sm font-extrabold text-[#82251F]">{kilosMal} Kg</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs font-medium text-[#6A523D] pt-1">
                    <span>Jornales: <strong className="text-[#241208]">{rec.jornalesUtilizados}</strong></span>
                    <span className="truncate ml-2">Resp: <strong className="text-[#241208]">{rec.responsable}</strong></span>
                  </div>
                </div>
              );
            })}

            <div className="p-4 rounded-xl bg-[#FBF3E2] border border-[#E6D3AE] space-y-1.5 text-xs font-bold">
              <div className="flex items-center justify-between text-[#241208] uppercase">
                <span>Totales ({visibleHistory.length})</span>
                <span className="text-base font-extrabold">{totalGeneral} Kg</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#1F5E3B]">Buen estado: {totalBuenEstado} Kg</span>
                <span className="text-[#982D26]">Mal estado: {totalMalEstado} Kg</span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Tabla principal de registros listos para la venta (tablet y escritorio) */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-[#ECE1CF] bg-white/95">
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="bg-[#F4ECDF] border-b border-[#E5D7C2] text-[#4A2E1A] text-xs font-bold uppercase">
              <th className="p-3">Fecha</th>
              <th className="p-3">Finca / Lote</th>
              <th className="p-3">Buen estado (Listo venta)</th>
              <th className="p-3">Mal estado (Menor calidad)</th>
              <th className="p-3">Total venta</th>
              <th className="p-3">Jornales</th>
              <th className="p-3">Responsable</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0E6D7] text-sm font-semibold text-[#241208]">
            {visibleHistory.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-5 text-center text-[#7A614A] font-medium">
                  Todavía no hay cosechas listas para la venta.
                </td>
              </tr>
            ) : (
              visibleHistory.map((rec) => {
                const finca = fincas.find((f) => f.id === rec.fincaId);
                const zona = zonas.find((z) => z.id === rec.zonaId);
                const kilosBuen = getKilosBuenEstado(rec);
                const kilosMal = getKilosMalEstado(rec);
                const totalFila = Math.round((kilosBuen + kilosMal) * 10) / 10;

                return (
                  <tr key={rec.id} className="hover:bg-[#FAF5EC] align-top">
                    <td className="p-3 whitespace-nowrap text-[#5E4735]">{rec.fecha}</td>
                    <td className="p-3">
                      <span className="block font-bold text-[#241208]">{finca?.nombre || 'Finca'}</span>
                      <span className="text-xs font-normal text-[#7A614A]">{zona?.nombreZona || 'General'}</span>
                    </td>
                    <td className="p-3 font-bold text-[#1F5E3B]">{kilosBuen} Kg</td>
                    <td className="p-3 font-bold text-[#982D26]">{kilosMal} Kg</td>
                    <td className="p-3 font-extrabold text-[#241208]">{totalFila} Kg</td>
                    <td className="p-3">{rec.jornalesUtilizados}</td>
                    <td className="p-3 text-[#4D3624]">{rec.responsable}</td>
                  </tr>
                );
              })
            )}
          </tbody>
          {visibleHistory.length > 0 && (
            <tfoot>
              <tr className="bg-[#FBF3E2] border-t border-[#E6D3AE] text-sm font-extrabold">
                <td colSpan={2} className="p-3 text-[#241208] uppercase">Totales</td>
                <td className="p-3 text-[#1F5E3B]">{totalBuenEstado} Kg</td>
                <td className="p-3 text-[#982D26]">{totalMalEstado} Kg</td>
                <td className="p-3 text-[#241208]">{totalGeneral} Kg</td>
                <td colSpan={2} className="p-3 text-xs font-semibold text-[#6A523D]">
                  {visibleHistory.length} registro(s) listos para venta
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};
