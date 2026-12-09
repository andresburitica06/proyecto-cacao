/**
 * Vista simplificada para registrar cosechas de cacao por pasos.
 * Permite navegar libremente entre los 4 pasos del formulario (finca/lote, kilos,
 * datos rápidos y confirmación) y guardar el registro con soporte de voz.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, CheckCircle2, Scale, ShoppingBag } from 'lucide-react';
import { Finca, Recoleccion, ZonaCultivo } from '../types';
import { VoiceHelpButton } from './VoiceHelpButton';
import { voiceAssistant } from '../services/voiceAssistant';

/** Propiedades esperadas por el componente RecoleccionViewClean. */
interface RecoleccionViewProps {
  fincas: Finca[];
  zonas: ZonaCultivo[];
  onAddRecoleccion: (rec: Omit<Recoleccion, 'id'>) => void;
  onGoToFincas?: () => void;
  defaultResponsable?: string;
}

/** Verifica qué datos obligatorios le faltan a una finca antes de registrar cosechas. */
const getMissingFincaFields = (finca?: Finca): string[] => {
  if (!finca) return ['Finca'];
  const isFilled = (value?: string) => {
    const normalized = String(value ?? '').trim().toLowerCase();
    return Boolean(normalized) && normalized !== 'por completar' && normalized !== 'sin propietario';
  };
  const missing: string[] = [];
  if (!isFilled(finca.nombre)) missing.push('Nombre');
  if (!isFilled(finca.propietario)) missing.push('Propietario');
  if (!isFilled(finca.municipio)) missing.push('Municipio');
  if (!isFilled(finca.vereda)) missing.push('Vereda');
  if (!Number.isFinite(finca.hectareasTotal) || finca.hectareasTotal <= 0) missing.push('Hectáreas totales');
  if (!Number.isFinite(finca.hectareasCacao) || finca.hectareasCacao <= 0) missing.push('Hectáreas de cacao');
  return missing;
};

export const RecoleccionViewClean: React.FC<RecoleccionViewProps> = ({
  fincas,
  zonas,
  onAddRecoleccion,
  onGoToFincas,
  defaultResponsable = ''
}) => {
  // Estados del asistente paso a paso y campos del formulario de cosecha
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedFincaId, setSelectedFincaId] = useState<string>(fincas[0]?.id || '');
  const [modoRegistro, setModoRegistro] = useState<'finca' | 'zona'>('zona');
  const [selectedZonaId, setSelectedZonaId] = useState<string>('');
  const [kilosBaba, setKilosBaba] = useState('');
  const [hayMalEstado, setHayMalEstado] = useState(false);
  const [kilosMalEstado, setKilosMalEstado] = useState('');
  const [jornalesUtilizados, setJornalesUtilizados] = useState('1');
  const [responsable, setResponsable] = useState(defaultResponsable);
  const [notas, setNotas] = useState('');
  // Estados de retroalimentación visual al guardar
  const [guardadoExitoso, setGuardadoExitoso] = useState('');
  const [guardadoError, setGuardadoError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [guardadosHoy, setGuardadosHoy] = useState(0);

  // Conversión numérica de kilos en baba y cálculo estimado de rendimiento seco (~38%)
  const kilosBabaNum = Number(kilosBaba) || 0;
  const kilosMalEstadoNum = hayMalEstado ? Math.max(0, Number(kilosMalEstado) || 0) : 0;
  const totalCosechadoKg = Math.round((kilosBabaNum + kilosMalEstadoNum) * 10) / 10;
  const rendimientoCalculado = kilosBabaNum;

  // Finca seleccionada y validaci?n de datos completos antes de registrar cosechas
  const selectedFinca = useMemo(
    () => fincas.find((f) => f.id === selectedFincaId),
    [fincas, selectedFincaId]
  );
  const missingFincaFields = useMemo(
    () => getMissingFincaFields(selectedFinca),
    [selectedFinca]
  );

  // Filtra los lotes/zonas pertenecientes a la finca seleccionada actualmente
  const zonasDisponibles = useMemo(
    () => zonas.filter((zona) => zona.fincaId === selectedFincaId),
    [zonas, selectedFincaId]
  );

  // Selecciona automáticamente la primera finca disponible si aún no hay ninguna seleccionada
  useEffect(() => {
    if (!selectedFincaId && fincas[0]?.id) {
      setSelectedFincaId(fincas[0].id);
    }
  }, [fincas, selectedFincaId]);

  // Sanitiza la entrada de kilos permitiendo únicamente dígitos y punto decimal
  const handleKilosChange = (value: string) => {
    setKilosBaba(value.replace(/[^\d.]/g, ''));
  };

  // Valida los datos, registra la nueva cosecha y reinicia el formulario con confirmación por voz
  const submitHarvest = (e?: React.FormEvent) => {
    e?.preventDefault();
    setGuardadoError('');

    if (!selectedFincaId || kilosBabaNum <= 0) {
      setGuardadoError('Selecciona una finca e ingresa kilos validos antes de guardar.');
      return;
    }
    if (missingFincaFields.length > 0) {
      setGuardadoError(`Debes completar todos los datos de la finca antes de registrar una cosecha. Falta: ${missingFincaFields.join(', ')}.`);
      setStep(1);
      return;
    }

    setGuardando(true);

    const nuevaRecoleccion: Recoleccion = {
      id: `rec-${Date.now()}`,
      fincaId: selectedFincaId,
      zonaId: modoRegistro === 'zona' ? (selectedZonaId || zonasDisponibles[0]?.id || 'zona-general') : 'finca-general',
      fecha: new Date().toISOString().split('T')[0],
      kilosBaba: kilosBabaNum,
      rendimientoEstimadoSeco: rendimientoCalculado,
      kilosSecoObtenidos: kilosBabaNum,
      kilosMalEstado: kilosMalEstadoNum,
      estadoProceso: 'seco_listo',
      jornalesUtilizados: Number(jornalesUtilizados) || 1,
      responsable: responsable.trim() || 'Propietario',
      notas
    };

    onAddRecoleccion({
      fincaId: nuevaRecoleccion.fincaId,
      zonaId: nuevaRecoleccion.zonaId,
      fecha: nuevaRecoleccion.fecha,
      kilosBaba: nuevaRecoleccion.kilosBaba,
      rendimientoEstimadoSeco: nuevaRecoleccion.rendimientoEstimadoSeco,
      kilosSecoObtenidos: nuevaRecoleccion.kilosSecoObtenidos,
      kilosMalEstado: nuevaRecoleccion.kilosMalEstado,
      estadoProceso: nuevaRecoleccion.estadoProceso,
      jornalesUtilizados: nuevaRecoleccion.jornalesUtilizados,
      responsable: nuevaRecoleccion.responsable,
      notas: nuevaRecoleccion.notas
    });

    setGuardadosHoy((prev) => prev + 1);
    setGuardadoExitoso('Cosecha guardada correctamente.');
    setStep(1);
    setKilosBaba('');
    setHayMalEstado(false);
    setKilosMalEstado('');
    setNotas('');
    voiceAssistant.speak(`Cosecha guardada. ${kilosBabaNum} kilos listos para la venta y ${kilosMalEstadoNum} kilos en mal estado registrados.`, true);
    window.setTimeout(() => setGuardadoExitoso(''), 4000);
    setGuardando(false);
  };

  return (
    <div className="space-y-4 sm:space-y-5 pb-12 animate-fadeIn">
      {/* Encabezado principal del módulo de recolección */}
      <div className="rounded-2xl bg-[#FBF7F0]/96 border border-[#E5D7C3] px-5 py-4 sm:px-6 sm:py-5 shadow-[0_8px_22px_-10px_rgba(18,9,3,0.4)]">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl sm:text-[1.7rem] font-extrabold font-serif text-[#241208] flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-[#C84E17] text-white shrink-0">
                <ShoppingBag className="w-5 h-5" />
              </span>
              <span>Registrar cosecha</span>
            </h2>
            <p className="text-sm text-[#634B37] font-medium mt-1">
              Llena el dato rápido. Si te equivocas, luego lo puedes editar aquí mismo.
            </p>
          </div>
          <VoiceHelpButton
            textToRead="Módulo de recolección. Registra la finca, kilos, estado y guarda. Luego puedes consultar el historial."
            size="sm"
            className="!rounded-lg !bg-white/85 hover:!bg-white !border !border-[#DFD2BE] !text-[#4D3624] !shadow-none shrink-0"
          />
        </div>
      </div>

      {/* Barra interactiva de navegación por pasos (1 a 3) */}
      <div className="grid grid-cols-3 gap-2 text-center">
        {['1. Finca', '2. Kilos', '3. Guardar'].map((label, index) => {
          const n = (index + 1) as 1 | 2 | 3;
          return (
            <button
              key={label}
              type="button"
              onClick={() => {
                if (n > 1 && missingFincaFields.length > 0) {
                  const msg = `Completa todos los datos de la finca antes de continuar. Falta: ${missingFincaFields.join(', ')}.`;
                  setGuardadoError(msg);
                  voiceAssistant.speak(msg, true);
                  return;
                }
                setGuardadoError('');
                setStep(n);
              }}
              className={`px-2 py-2.5 sm:p-2.5 rounded-xl border font-bold text-xs sm:text-sm md:text-base cursor-pointer transition-colors shadow-xs ${
                step === n
                  ? 'bg-[#C84E17] text-white border-[#B24212]'
                  : step > n
                    ? 'bg-[#E4F1E7] text-[#1F5E3B] border-[#C5DEC9] hover:bg-[#D5E9D9]'
                    : 'bg-[#FCF8F2]/96 text-[#5C4430] border-[#E6DAC8] hover:bg-white'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Contenedor del formulario multipaso */}
      <div className="bg-[#FCF8F2]/96 border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 shadow-[0_8px_22px_-10px_rgba(18,9,3,0.4)]">
        <form onSubmit={submitHarvest} className="space-y-5">
          {/* Mensajes de estado (error, éxito, guardando y contador de sesión) */}
          {guardadoError && (
            <div className="p-3 rounded-xl border border-[#E7B5B0] bg-[#FDF2F1] text-[#962F29] text-sm font-semibold">
              {guardadoError}
            </div>
          )}
          {guardadoExitoso && (
            <div className="p-3 rounded-xl border border-[#B5D9C1] bg-[#EEF7F1] text-[#1A5A35] text-sm font-semibold">
              {guardadoExitoso}
            </div>
          )}
          {guardando && (
            <div className="p-3 rounded-xl border border-[#E5C891] bg-[#FDF6E9] text-[#7A541C] text-sm font-semibold">
              Guardando cosecha...
            </div>
          )}
          <div className="text-xs font-semibold text-[#7A614A]">Guardados en esta sesión: {guardadosHoy}</div>

          {/* Paso 1: selección de finca, modo de registro y lote */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-[#F5EFE4] p-4 rounded-xl border border-[#E6DAC8]">
                <div>
                  <h3 className="font-extrabold text-[#241208]">Paso 1: finca y lote</h3>
                  <p className="text-sm text-[#634B37]">Elige dónde recogiste el cacao.</p>
                </div>
                <VoiceHelpButton
                  textToRead="Paso 1. Selecciona la finca y el lote."
                  size="sm"
                  className="!rounded-lg !bg-white/85 hover:!bg-white !border !border-[#DFD2BE] !text-[#4D3624] !shadow-none shrink-0"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {fincas.map((finca) => (
                  <button
                    key={finca.id}
                    type="button"
                    onClick={() => { setSelectedFincaId(finca.id); setSelectedZonaId(''); }}
                    className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                      selectedFincaId === finca.id
                        ? 'bg-[#FDF3EC] border-[#D97E4A] text-[#241208] shadow-2xs'
                        : 'bg-white border-[#E6DAC8] text-[#241208] hover:border-[#C9A875]'
                    }`}
                  >
                    <p className="font-extrabold">{finca.nombre}</p>
                    <p className="text-xs text-[#6E5640] mt-1">{finca.propietario}</p>
                    {getMissingFincaFields(finca).length > 0 && (
                      <span className="inline-block mt-2 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#EFE2C6] text-[#7A541C]">
                        Datos incompletos
                      </span>
                    )}
                  </button>
                ))}
              </div>
              {selectedFinca && missingFincaFields.length > 0 && (
                <div className="p-4 rounded-xl border border-[#E5C891] border-l-4 border-l-[#D99B38] bg-[#FDF6E9] text-[#4A2E14] space-y-2">
                  <p className="font-bold text-sm sm:text-base">
                    Completa todos los datos de la finca &ldquo;{selectedFinca.nombre}&rdquo; antes de registrar una cosecha.
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-[#7A541C]">
                    Datos pendientes: {missingFincaFields.join(', ')}.
                  </p>
                  {onGoToFincas && (
                    <button
                      type="button"
                      onClick={onGoToFincas}
                      className="mt-1 px-4 py-2 rounded-xl bg-[#224A2C] hover:bg-[#295A36] text-white font-bold text-xs sm:text-sm cursor-pointer transition-colors"
                    >
                      Ir a completar finca
                    </button>
                  )}
                </div>
              )}
              {selectedFincaId && missingFincaFields.length === 0 && (
                <div className="space-y-2.5">
                  <p className="font-bold text-[#241208] text-sm">¿Cómo quieres registrar la cosecha?</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => { setModoRegistro('finca'); setSelectedZonaId(''); }}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        modoRegistro === 'finca'
                          ? 'bg-[#FDF3EC] border-[#D97E4A] text-[#241208]'
                          : 'bg-white border-[#E6DAC8] text-[#241208] hover:border-[#C9A875]'
                      }`}
                    >
                      <p className="font-bold">Toda la finca</p>
                      <p className="text-xs text-[#6E5640] mt-0.5">No necesitas escoger lote.</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setModoRegistro('zona')}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        modoRegistro === 'zona'
                          ? 'bg-[#EEF6F0] border-[#6FA481] text-[#1D3525]'
                          : 'bg-white border-[#E6DAC8] text-[#241208] hover:border-[#C9A875]'
                      }`}
                    >
                      <p className="font-bold">Por lote</p>
                      <p className="text-xs text-[#6E5640] mt-0.5">Si eliges un lote específico.</p>
                    </button>
                  </div>
                  {modoRegistro === 'zona' && <p className="font-bold text-[#241208] text-sm pt-1">Lote</p>}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {zonasDisponibles.length === 0 ? (
                      <div className="p-3 rounded-xl bg-[#F5EFE4] border border-[#E6DAC8] text-sm text-[#634B37]">
                        No hay lotes específicos. Se guardará como lote general.
                      </div>
                    ) : (
                      zonasDisponibles.map((zona) => (
                        <button
                          key={zona.id}
                          type="button"
                          onClick={() => setSelectedZonaId(zona.id)}
                          className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            selectedZonaId === zona.id
                              ? 'bg-[#EEF6F0] border-[#6FA481] text-[#1D3525]'
                              : 'bg-white border-[#E6DAC8] text-[#241208] hover:border-[#C9A875]'
                          }`}
                        >
                          <p className="font-bold">{zona.nombreZona}</p>
                          <p className="text-xs text-[#6E5640] mt-0.5">{zona.variedadCacao}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Paso 2: ingreso de kilos en buen y mal estado */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
                <div className="bg-[#FAF3E4] p-5 rounded-2xl border border-[#E5D3B0] space-y-3 flex flex-col justify-between">
                  <div className="space-y-3">
                    <label className="text-base sm:text-lg font-extrabold text-[#241208] flex items-center gap-2">
                      <Scale className="w-5 h-5 text-[#8A6126] shrink-0" />
                      <span>Kilos en buen estado (listo para venta)</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="0.1"
                      placeholder="Ej: 120"
                      value={kilosBaba}
                      onChange={(e) => handleKilosChange(e.target.value)}
                      className="w-full p-3.5 rounded-xl border border-[#D8BE8F] bg-white text-3xl font-extrabold text-[#241208] focus:border-[#C84E17] focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-2">
                      {[50, 100, 200, 300, 500].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => handleKilosChange(String(num))}
                          className="px-3 py-1.5 rounded-lg bg-[#EFE2C6] hover:bg-[#E5D2AA] text-[#4A2E14] font-bold text-xs sm:text-sm border border-[#DFC798] cursor-pointer transition-colors"
                        >
                          {num} Kg
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => voiceAssistant.speak(`Tienes ${kilosBabaNum} kilos listos para la venta y ${kilosMalEstadoNum} kilos en mal estado.`, true)}
                    className="w-full px-4 py-2.5 rounded-xl bg-[#241208] hover:bg-[#3A2011] text-[#FAF2E6] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Calculator className="w-4 h-4 text-[#EAB964]" />
                    Escuchar cálculo
                  </button>
                </div>

                <div className="bg-[#223B2A] text-[#F2F7F3] p-5 rounded-2xl border border-[#3B5E46] flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="bg-[#F4DDD9] text-[#8E2D27] font-bold text-[11px] px-2.5 py-0.5 rounded-full uppercase">
                        Control de calidad
                      </span>
                      <span className="text-xs font-semibold text-[#C8DEC9]">Total: {totalCosechadoKg} Kg</span>
                    </div>
                    <p className="text-sm font-semibold text-[#E8F3EB] mt-3.5">
                      ¿Salió cacao en mal estado (menor calidad para venta)?
                    </p>
                    <div className="grid grid-cols-2 gap-2 mt-2.5">
                      <button
                        type="button"
                        onClick={() => { setHayMalEstado(false); setKilosMalEstado(''); }}
                        className={`py-2 px-3 rounded-xl font-bold text-xs sm:text-sm border transition-colors cursor-pointer ${
                          !hayMalEstado
                            ? 'bg-[#D7EFE0] text-[#1A4B2E] border-[#A5D1B3]'
                            : 'bg-white/8 text-[#DCECE1] border-white/15 hover:bg-white/14'
                        }`}
                      >
                        No hay mal estado
                      </button>
                      <button
                        type="button"
                        onClick={() => setHayMalEstado(true)}
                        className={`py-2 px-3 rounded-xl font-bold text-xs sm:text-sm border transition-colors cursor-pointer ${
                          hayMalEstado
                            ? 'bg-[#F4DDD9] text-[#8E2D27] border-[#E7B0AB]'
                            : 'bg-white/8 text-[#DCECE1] border-white/15 hover:bg-white/14'
                        }`}
                      >
                        Sí, registrar Kg
                      </button>
                    </div>
                    {hayMalEstado && (
                      <div className="mt-3">
                        <label className="block text-[11px] font-bold text-[#F4DDD9] uppercase">
                          Kilos en mal estado / menor calidad
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.1"
                          placeholder="Ej: 15"
                          value={kilosMalEstado}
                          onChange={(e) => setKilosMalEstado(e.target.value.replace(/[^\d.]/g, ''))}
                          className="w-full mt-1.5 p-3 rounded-xl border border-[#E7B0AB] bg-white text-2xl font-extrabold text-[#8E2D27]"
                        />
                      </div>
                    )}
                  </div>
                  <div className="bg-[#182B1E] mt-4 p-3.5 rounded-xl border border-[#3B5E46] text-center">
                    <div className="grid grid-cols-2 gap-2 text-center">
                      <div>
                        <span className="block text-[11px] text-[#B8D4C0] uppercase font-bold">Buen estado</span>
                        <span className="text-xl sm:text-2xl font-extrabold text-[#AEE3BE]">{kilosBabaNum} Kg</span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-[#F1C5C0] uppercase font-bold">Mal estado</span>
                        <span className="text-xl sm:text-2xl font-extrabold text-[#F5B4AE]">{kilosMalEstadoNum} Kg</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="bg-[#F5EFE4] p-4 rounded-xl border border-[#E6DAC8]">
                  <h3 className="font-extrabold text-[#241208]">Datos del registro</h3>
                  <p className="text-sm text-[#634B37]">
                    Ambos tipos de cacao quedan registrados en el historial como listos para la venta.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="block text-xs font-bold uppercase tracking-wide text-[#6E5640]">Cuántos jornales se usaron</span>
                    <input
                      type="number"
                      value={jornalesUtilizados}
                      onChange={(e) => setJornalesUtilizados(e.target.value)}
                      className="w-full p-3 rounded-xl border border-[#DFD2BE] bg-white font-bold text-[#241208]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="block text-xs font-bold uppercase tracking-wide text-[#6E5640]">Nombre del responsable</span>
                    <input
                      type="text"
                      value={responsable}
                      onChange={(e) => setResponsable(e.target.value)}
                      className="w-full p-3 rounded-xl border border-[#DFD2BE] bg-white font-bold text-[#241208]"
                    />
                  </label>
                </div>
                <textarea
                  value={notas}
                  onChange={(e) => setNotas(e.target.value)}
                  placeholder="Escribe aquí notas opcionales de la cosecha"
                  className="w-full p-3 rounded-xl border border-[#DFD2BE] bg-white font-medium text-[#241208]"
                  rows={3}
                />
              </div>
            </div>
          )}

          {/* Paso 3: resumen de confirmación antes de guardar */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="bg-[#F5EFE4] p-4 rounded-xl border border-[#E6DAC8]">
                <h3 className="font-extrabold text-[#241208]">Paso 3: confirma y guarda</h3>
                <p className="text-sm text-[#634B37]">Revisa que todo esté correcto antes de guardar.</p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white p-3.5 rounded-xl border border-[#E6DAC8]">
                  <span className="block text-[11px] font-bold text-[#7A614A] uppercase">Buen estado</span>
                  <span className="text-2xl font-extrabold text-[#1F5E3B]">{kilosBabaNum} Kg</span>
                </div>
                <div className="bg-white p-3.5 rounded-xl border border-[#E6DAC8]">
                  <span className="block text-[11px] font-bold text-[#7A614A] uppercase">Mal estado</span>
                  <span className="text-2xl font-extrabold text-[#982D26]">{kilosMalEstadoNum} Kg</span>
                </div>
                <div className="bg-white p-3.5 rounded-xl border border-[#E6DAC8]">
                  <span className="block text-[11px] font-bold text-[#7A614A] uppercase">Total listo venta</span>
                  <span className="text-2xl font-extrabold text-[#241208]">{totalCosechadoKg} Kg</span>
                </div>
                <div className="bg-white p-3.5 rounded-xl border border-[#E6DAC8]">
                  <span className="block text-[11px] font-bold text-[#7A614A] uppercase">Jornales</span>
                  <span className="text-2xl font-extrabold text-[#241208]">{jornalesUtilizados}</span>
                </div>
              </div>
              <textarea
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Notas opcionales"
                className="w-full p-3 rounded-xl border border-[#DFD2BE] bg-white font-medium text-[#241208]"
                rows={3}
              />
            </div>
          )}

          {/* Botón de envío del formulario */}
          {step === 3 && (
            <div className="flex justify-end pt-4 border-t border-[#EDE2D0]">
              <button
                type="submit"
                disabled={missingFincaFields.length > 0 || kilosBabaNum <= 0}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#224A2C] hover:bg-[#295A36] disabled:bg-stone-300 disabled:text-stone-500 disabled:cursor-not-allowed text-white font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-sm"
              >
                <CheckCircle2 className="w-5 h-5" />
                Guardar cosecha
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
