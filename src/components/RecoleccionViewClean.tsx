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
    <div className="space-y-6 pb-12 animate-fadeIn">
      {/* Encabezado principal del módulo de recolección */}
      <div className="bg-white border-2 border-stone-200 rounded-3xl p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-black text-stone-900 flex items-center gap-2">
              <ShoppingBag className="w-7 h-7 text-orange-600" />
              Registrar cosecha
            </h2>
            <p className="text-sm text-stone-600 mt-1">Llena el dato rapido. Si te equivocas, luego lo puedes editar aqui mismo.</p>
          </div>
          <VoiceHelpButton textToRead="Modulo de recoleccion. Registra la finca, kilos, estado y guarda. Luego puedes editar el historial." size="sm" />
        </div>
      </div>

      {/* Barra interactiva de navegación por pasos (1 a 4) */}
      <div className="grid grid-cols-3 gap-2 text-center">
        {['1. Finca', '2. Kilos y Estado', '3. Guardar'].map((label, index) => {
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
              className={`p-2.5 rounded-2xl border-2 font-black text-xs sm:text-base cursor-pointer transition-colors ${step === n ? 'bg-orange-600 text-white border-orange-900' : step > n ? 'bg-emerald-100 text-emerald-900 border-emerald-400 hover:bg-emerald-200' : 'bg-stone-100 text-stone-500 border-stone-300 hover:bg-stone-200'}`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Contenedor del formulario multipaso */}
      <div className="bg-white border-2 border-stone-200 rounded-3xl p-5 sm:p-6 shadow-sm">
        <form onSubmit={submitHarvest} className="space-y-6">
          {/* Mensajes de estado (error, éxito, guardando y contador de sesión) */}
          {guardadoError && <div className="p-3 rounded-2xl border border-red-300 bg-red-50 text-red-900 font-bold">{guardadoError}</div>}
          {guardadoExitoso && <div className="p-3 rounded-2xl border border-emerald-300 bg-emerald-50 text-emerald-900 font-bold">{guardadoExitoso}</div>}
          {guardando && <div className="p-3 rounded-2xl border border-amber-300 bg-amber-50 text-amber-900 font-bold">Guardando cosecha...</div>}
          <div className="text-xs font-bold text-stone-500">Guardados en esta sesion: {guardadosHoy}</div>

          {/* Paso 1: selección de finca, modo de registro y lote */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-stone-50 p-4 rounded-2xl border border-stone-200">
                <div>
                  <h3 className="font-black text-stone-900">Paso 1: finca y lote</h3>
                  <p className="text-sm text-stone-600">Elige donde recogiste el cacao.</p>
                </div>
                <VoiceHelpButton textToRead="Paso 1. Selecciona la finca y el lote." size="sm" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {fincas.map((finca) => (
                  <button key={finca.id} type="button" onClick={() => { setSelectedFincaId(finca.id); setSelectedZonaId(''); }} className={`p-4 rounded-2xl border-2 text-left ${selectedFincaId === finca.id ? 'bg-orange-100 border-orange-500 text-orange-950' : 'bg-white border-stone-200 text-stone-800'}`}>
                    <p className="font-black">{finca.nombre}</p>
                    <p className="text-xs text-stone-600 mt-1">{finca.propietario}</p>
                    {getMissingFincaFields(finca).length > 0 && (
                      <span className="inline-block mt-2 text-[11px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                        Datos incompletos
                      </span>
                    )}
                  </button>
                ))}
              </div>
              {selectedFinca && missingFincaFields.length > 0 && (
                <div className="p-4 rounded-2xl border-2 border-amber-400 bg-amber-50 text-amber-950 space-y-2">
                  <p className="font-black text-sm sm:text-base">
                    Completa todos los datos de la finca "{selectedFinca.nombre}" antes de registrar una cosecha.
                  </p>
                  <p className="text-xs sm:text-sm font-bold text-amber-900">
                    Datos pendientes: {missingFincaFields.join(', ')}.
                  </p>
                  {onGoToFincas && (
                    <button
                      type="button"
                      onClick={onGoToFincas}
                      className="mt-1 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-sm"
                    >
                      Ir a completar finca
                    </button>
                  )}
                </div>
              )}
              {selectedFincaId && missingFincaFields.length === 0 && (
                <div className="space-y-2">
                  <p className="font-black text-stone-900">Como quieres registrar la cosecha?</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button type="button" onClick={() => { setModoRegistro('finca'); setSelectedZonaId(''); }} className={`p-3 rounded-2xl border-2 text-left ${modoRegistro === 'finca' ? 'bg-orange-100 border-orange-500 text-orange-950' : 'bg-white border-stone-200 text-stone-800'}`}>
                      <p className="font-black">Toda la finca</p>
                      <p className="text-xs text-stone-600 mt-1">No necesitas escoger lote.</p>
                    </button>
                    <button type="button" onClick={() => setModoRegistro('zona')} className={`p-3 rounded-2xl border-2 text-left ${modoRegistro === 'zona' ? 'bg-emerald-100 border-emerald-500 text-emerald-950' : 'bg-white border-stone-200 text-stone-800'}`}>
                      <p className="font-black">Por lote</p>
                      <p className="text-xs text-stone-600 mt-1">Si eliges un lote especifico.</p>
                    </button>
                  </div>
                  {modoRegistro === 'zona' && <p className="font-black text-stone-900">Lote</p>}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {zonasDisponibles.length === 0 ? (
                      <div className="p-3 rounded-2xl bg-stone-50 border border-stone-200 text-sm text-stone-600">                      No hay lotes especificos. Se guardara como lote general.</div>
                    ) : (
                      zonasDisponibles.map((zona) => (
                        <button key={zona.id} type="button" onClick={() => setSelectedZonaId(zona.id)} className={`p-3 rounded-2xl border-2 text-left ${selectedZonaId === zona.id ? 'bg-emerald-100 border-emerald-500 text-emerald-950' : 'bg-white border-stone-200 text-stone-800'}`}>
                          <p className="font-bold">{zona.nombreZona}</p>
                          <p className="text-xs text-stone-600 mt-1">{zona.variedadCacao}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Paso 2: ingreso de kilos en baba y calculadora de rendimiento en seco */}
          {step === 2 && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              <div className="bg-amber-50 p-5 rounded-3xl border-2 border-amber-300 space-y-3">
                <label className="block text-lg font-black text-amber-950 flex items-center gap-2">
                  <Scale className="w-6 h-6 text-amber-800" />
                  Kilos de cacao en buen estado (listo para venta)
                </label>
                <input type="number" min="1" step="0.1" placeholder="Ej: 120" value={kilosBaba} onChange={(e) => handleKilosChange(e.target.value)} className="w-full p-4 rounded-2xl border-2 border-amber-600 bg-white text-3xl font-black text-amber-950" />
                <div className="flex flex-wrap gap-2">
                  {[50, 100, 200, 300, 500].map((num) => (
                    <button key={num} type="button" onClick={() => handleKilosChange(String(num))} className="px-3 py-1.5 rounded-xl bg-amber-200 hover:bg-amber-300 text-amber-950 font-black text-sm border border-amber-400">
                      {num} Kg
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => voiceAssistant.speak(`Tienes ${kilosBabaNum} kilos listos para la venta y ${kilosMalEstadoNum} kilos en mal estado.`, true)} className="w-full px-4 py-3 rounded-2xl bg-amber-700 hover:bg-amber-600 text-white font-black text-base flex items-center justify-center gap-2">
                  <Calculator className="w-5 h-5" />
                  Calcular
                </button>
              </div>
              <div className="bg-emerald-900 text-emerald-50 p-5 rounded-3xl border-4 border-emerald-600">
                <div className="flex items-center justify-between">
                  <span className="bg-rose-200 text-rose-950 font-black text-xs px-2.5 py-1 rounded-full uppercase">Control de calidad</span>
                  <span className="text-xs text-emerald-200">Total: {totalCosechadoKg} Kg</span>
                </div>
                <p className="text-sm font-bold text-emerald-100 mt-4">¿Salió cacao en mal estado (menor calidad para venta)?</p>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <button
                    type="button"
                    onClick={() => { setHayMalEstado(false); setKilosMalEstado(''); }}
                    className={`py-2.5 px-3 rounded-xl font-black text-sm border-2 transition-colors ${!hayMalEstado ? 'bg-emerald-400 text-emerald-950 border-white' : 'bg-emerald-950/60 text-emerald-100 border-emerald-700 hover:bg-emerald-800'}`}
                  >
                    No hay mal estado
                  </button>
                  <button
                    type="button"
                    onClick={() => setHayMalEstado(true)}
                    className={`py-2.5 px-3 rounded-xl font-black text-sm border-2 transition-colors ${hayMalEstado ? 'bg-rose-400 text-rose-950 border-white' : 'bg-emerald-950/60 text-emerald-100 border-emerald-700 hover:bg-emerald-800'}`}
                  >
                    Sí, registrar Kg
                  </button>
                </div>
                {hayMalEstado && (
                  <div className="mt-3">
                    <label className="block text-xs font-bold text-rose-200 uppercase">Kilos en mal estado / menor calidad (listo para venta)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      placeholder="Ej: 15"
                      value={kilosMalEstado}
                      onChange={(e) => setKilosMalEstado(e.target.value.replace(/[^\d.]/g, ''))}
                      className="w-full mt-1.5 p-3 rounded-2xl border-2 border-rose-400 bg-white text-2xl font-black text-rose-950"
                    />
                  </div>
                )}
                <div className="bg-emerald-950 mt-3 p-4 rounded-2xl border-2 border-emerald-500 text-center">
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div><span className="block text-xs text-emerald-200 uppercase font-bold">Buen estado</span><span className="text-2xl font-black text-emerald-200">{kilosBabaNum} Kg</span></div>
                    <div><span className="block text-xs text-rose-200 uppercase font-bold">Mal estado (menor calidad)</span><span className="text-2xl font-black text-rose-300">{kilosMalEstadoNum} Kg</span></div>
                  </div>
                </div>
              </div>
              </div>
              <div className="space-y-4">
                <div className="bg-stone-50 p-4 rounded-2xl border border-stone-200">
                  <h3 className="font-black text-stone-900">Datos del estado y registro</h3>
                <p className="text-sm text-stone-600">Ambos tipos de cacao quedan registrados en el historial como listos para la venta (buen estado y mal estado de menor calidad).</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-2">
                  <span className="block text-xs font-black uppercase tracking-wide text-stone-500">Cuantos jornales se usaron</span>
                  <input type="number" value={jornalesUtilizados} onChange={(e) => setJornalesUtilizados(e.target.value)} className="w-full p-3 rounded-2xl border-2 border-stone-200 font-bold" />
                </label>
                <label className="block space-y-2">
                  <span className="block text-xs font-black uppercase tracking-wide text-stone-500">Nombre del responsable</span>
                  <input type="text" value={responsable} onChange={(e) => setResponsable(e.target.value)} className="w-full p-3 rounded-2xl border-2 border-stone-200 font-bold" />
                </label>
              </div>
              <textarea value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Escribe aqui notas opcionales de la cosecha" className="w-full p-3 rounded-2xl border-2 border-stone-200 font-semibold" rows={3} />
              </div>
            </div>
          )}

          {/* Paso 3: resumen de confirmación antes de guardar */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="bg-stone-50 p-4 rounded-2xl border border-stone-200">
                <h3 className="font-black text-stone-900">Paso 3: confirma y guarda</h3>
                <p className="text-sm text-stone-600">Revisa que todo este correcto antes de guardar.</p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white p-3 rounded-2xl border border-stone-200"><span className="block text-xs font-bold text-stone-500 uppercase">Buen estado</span><span className="text-2xl font-black text-emerald-800">{kilosBabaNum} Kg</span></div>
                <div className="bg-white p-3 rounded-2xl border border-stone-200"><span className="block text-xs font-bold text-stone-500 uppercase">Mal estado (menor calidad)</span><span className="text-2xl font-black text-rose-700">{kilosMalEstadoNum} Kg</span></div>
                <div className="bg-white p-3 rounded-2xl border border-stone-200"><span className="block text-xs font-bold text-stone-500 uppercase">Total listo venta</span><span className="text-2xl font-black text-amber-950">{totalCosechadoKg} Kg</span></div>
                <div className="bg-white p-3 rounded-2xl border border-stone-200"><span className="block text-xs font-bold text-stone-500 uppercase">Jornales</span><span className="text-2xl font-black text-stone-900">{jornalesUtilizados}</span></div>
              </div>
              <textarea value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Notas opcionales" className="w-full p-3 rounded-2xl border-2 border-stone-200 font-semibold" rows={3} />
            </div>
          )}

          {/* Botón de envío del formulario */}
          {step === 3 && (
            <div className="flex justify-end pt-4 border-t border-stone-200">
              <button type="submit" disabled={missingFincaFields.length > 0 || kilosBabaNum <= 0} className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-stone-300 disabled:text-stone-500 disabled:cursor-not-allowed text-white font-black flex items-center gap-2">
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
