/**
 * Vista de gestión de Fincas y Lotes de Cultivo.
 * Permite consultar, crear, editar y eliminar fincas cacaoteras, así como administrar
 * los lotes (zonas de cultivo) asociados a cada finca con soporte de lectura por voz.
 */
import React, { useState } from 'react';
import { Sprout, Plus, MapPin, User, Trees, Layers, X, Check, Edit, AlertCircle } from 'lucide-react';
import { Finca, ZonaCultivo } from '../types';
import { VoiceHelpButton } from './VoiceHelpButton';
import { voiceAssistant } from '../services/voiceAssistant';

// Catálogo de municipios disponibles en Santander para el registro de fincas
const MUNICIPIOS_SANTANDER = [
  'Bucaramanga',
  'Floridablanca',
  'Girón',
  'Piedecuesta',
  'Barrancabermeja',
  'San Vicente de Chucurí',
  'El Carmen de Chucurí',
  'Lebrija',
  'Rionegro',
  'San Gil',
  'Socorro',
  'Zapatoca',
  'Vélez',
  'Barbosa',
  'Málaga'
] as const;

// Mapa de veredas disponibles agrupadas por municipio
const VEREDAS_POR_MUNICIPIO: Record<string, string[]> = {
  Bucaramanga: ['La Malaña', 'Vijagual', 'El Pedregal', 'San Cayetano'],
  Floridablanca: ['Vericute', 'Ruitoque', 'Helechales', 'Casiano'],
  Girón: ['Chocoita', 'Bocas', 'Peñas', 'Acapulco', 'Marta'],
  Piedecuesta: ['Sevilla', 'La Mata', 'Ruitoque', 'Umpalá', 'Pescadero'],
  Barrancabermeja: ['La Fortuna', 'Ciénaga del Opón', 'San Rafael de Chucurí', 'El Llanito'],
  'San Vicente de Chucurí': ['La Lizama', 'Yarima', 'Albania', 'Mérida', 'El León', 'Campo 23'],
  'El Carmen de Chucurí': ['Santo Domingo', 'Centenario', 'El 27', 'La Bodega', 'Islanda'],
  Lebrija: ['Vanegas', 'Portugal', 'La Girona', 'La Renta', 'Santo Domingo'],
  Rionegro: ['Galápagos', 'Llano de Palmas', 'San Rafael', 'La Ceiba', 'La Tigra'],
  'San Gil': ['Guarigua', 'Ojo de Agua', 'Cañaveral', 'Montecitos', 'Volador'],
  Socorro: ['Baraya', 'La Honda', 'Chanchón', 'Buenavista', 'Hato Viejo'],
  Zapatoca: ['La Fuente', 'La Cacica', 'San Javier', 'Coscal', 'El Coscal'],
  Vélez: ['Peña Blanca', 'El Gaitán', 'Los Guayabos', 'La Esperanza'],
  Barbosa: ['Cite', 'Cristales', 'Santa Rosa', 'Pozo Negro'],
  Málaga: ['Calichal', 'Pantano Grande', 'Pescadero', 'El Término']
};

/** Propiedades que recibe la vista de fincas y lotes */
interface FincasViewProps {
  fincas: Finca[];
  zonas: ZonaCultivo[];
  onAddFinca: (finca: Omit<Finca, 'id' | 'fechaRegistro'>) => Promise<boolean>;
  onUpdateFinca: (id: string, finca: Omit<Finca, 'id' | 'fechaRegistro'>) => void;
  onAddZona: (zona: Omit<ZonaCultivo, 'id'>) => void;
  defaultPropietario?: string;
}

export const FincasView: React.FC<FincasViewProps> = ({
  fincas,
  zonas,
  onAddFinca,
  onUpdateFinca,
  defaultPropietario = '',
  onAddZona
}) => {
  // Estados de control de modales y despliegue de lotes por finca
  const [showAddFincaModal, setShowAddFincaModal] = useState(false);
  const [editingFinca, setEditingFinca] = useState<Finca | null>(null);
  const [hectareasEditTotal, setHectareasEditTotal] = useState('');
  const [hectareasEditCacao, setHectareasEditCacao] = useState('');
  const [showAddZonaModal, setShowAddZonaModal] = useState<string | null>(null);
  const [expandedZones, setExpandedZones] = useState<Record<string, boolean>>({});

  // Estados del formulario para registrar una nueva finca
  const [nombre, setNombre] = useState('');
  const [propietario, setPropietario] = useState(defaultPropietario);
  const [vereda, setVereda] = useState('');
  const [municipio, setMunicipio] = useState('');
  const [hectareasTotal, setHectareasTotal] = useState('5');
  const [hectareasCacao, setHectareasCacao] = useState('3.5');

  // Lista de veredas filtrada según el municipio seleccionado
  const veredasDisponibles = VEREDAS_POR_MUNICIPIO[municipio] || [];

  // Estados del formulario para agregar un nuevo lote de cultivo
  const [nombreZona, setNombreZona] = useState('');
  const [variedadCacao, setVariedadCacao] = useState('CCN-51');
  const [arbolesEstimados, setArbolesEstimados] = useState('1000');
  const [hectareasZona, setHectareasZona] = useState('2.0');

  // Errores integrados en los modales de creación y edición (sin usar alert del navegador)
  const [addFincaError, setAddFincaError] = useState('');
  const [editFincaError, setEditFincaError] = useState('');

  // Valida y guarda una nueva finca, anunciando el resultado por voz
  const handleCreateFinca = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddFincaError('');
    // Validación rigurosa de todos los campos
    const nombreLimpio = (nombre || '').trim();
    const propietarioLimpio = (propietario || '').trim();
    const municipioLimpio = (municipio || '').trim();
    const veredaLimpia = (vereda || '').trim();
    
    if (!nombreLimpio) {
      setAddFincaError('El nombre de la finca es obligatorio.');
      return;
    }
    if (!propietarioLimpio) {
      setAddFincaError('El propietario es obligatorio.');
      return;
    }
    if (!municipioLimpio) {
      setAddFincaError('El municipio es obligatorio.');
      return;
    }
    if (!veredaLimpia) {
      setAddFincaError('La vereda es obligatoria.');
      return;
    }
    if (hectareasTotal.trim() === '' || hectareasCacao.trim() === '') {
      setAddFincaError('Las hectáreas son obligatorias.');
      return;
    }

    const hectareasTotalNum = parseFloat(hectareasTotal);
    const hectareasCacaoNum = parseFloat(hectareasCacao);
    if (!Number.isFinite(hectareasTotalNum) || !Number.isFinite(hectareasCacaoNum)) {
      setAddFincaError('Las hectáreas deben ser números válidos.');
      return;
    }
    if (hectareasTotalNum < 0 || hectareasCacaoNum < 0) {
      setAddFincaError('Las hectáreas no pueden ser negativas.');
      return;
    }
    if (hectareasCacaoNum > hectareasTotalNum) {
      setAddFincaError('Las hectáreas de cacao no pueden ser mayores al total de hectáreas.');
      return;
    }

    const newFincaData = {
      nombre: nombre.trim(),
      propietario: propietario.trim(),
      vereda: vereda.trim(),
      municipio: municipio.trim(),
      hectareasTotal: hectareasTotalNum,
      hectareasCacao: hectareasCacaoNum
    };

    const creada = await onAddFinca(newFincaData);
    if (!creada) return;

    voiceAssistant.speak(`Finca ${nombreLimpio} guardada exitosamente.`);
    setAddFincaError('');
    setShowAddFincaModal(false);
    setNombre('');
    setPropietario(defaultPropietario);
    setVereda('');
    setMunicipio('');
    setHectareasTotal('5');
    setHectareasCacao('3.5');
  };

  // Crea un nuevo lote de cultivo asociado a la finca indicada y despliega su lista
  const handleCreateZona = (e: React.FormEvent, fincaId: string) => {
    e.preventDefault();
    if (!nombreZona.trim()) return;

    onAddZona({
      fincaId,
      nombreZona,
      variedadCacao,
      arbolesEstimados: parseInt(arbolesEstimados, 10) || 500,
      hectareas: parseFloat(hectareasZona) || 1.0
    });

    voiceAssistant.speak(`Lote de cultivo ${nombreZona} agregado a la finca.`);
    setExpandedZones((prev) => ({ ...prev, [fincaId]: true }));
    setShowAddZonaModal(null);
    setNombreZona('');
  };

  // Valida y guarda los cambios realizados en la finca en edición
  const handleUpdateFinca = (e: React.FormEvent) => {
    e.preventDefault();
    setEditFincaError('');
    const hectareasTotalEditadas = Number(hectareasEditTotal);
    const hectareasCacaoEditadas = Number(hectareasEditCacao);
    if (
      !editingFinca ||
      !(editingFinca.nombre || '').trim() ||
      !(editingFinca.propietario || '').trim() ||
      !(editingFinca.municipio || '').trim() ||
      !(editingFinca.vereda || '').trim() ||
      hectareasEditTotal.trim() === '' ||
      hectareasEditCacao.trim() === '' ||
      !Number.isFinite(hectareasTotalEditadas) ||
      !Number.isFinite(hectareasCacaoEditadas) ||
      hectareasTotalEditadas < 0 ||
      hectareasCacaoEditadas < 0 ||
      hectareasCacaoEditadas > hectareasTotalEditadas
    ) {
      setEditFincaError('Completa nombre, propietario, municipio, vereda y hectáreas válidas (cacao menor o igual al total) antes de guardar.');
      return;
    }

    onUpdateFinca(editingFinca.id, {
      nombre: editingFinca.nombre.trim(),
      propietario: editingFinca.propietario.trim(),
      vereda: editingFinca.vereda.trim(),
      municipio: editingFinca.municipio.trim(),
      hectareasTotal: hectareasTotalEditadas,
      hectareasCacao: hectareasCacaoEditadas,
      codigoPredial: editingFinca.codigoPredial,
      imagen: editingFinca.imagen
    });
    setEditFincaError('');
    setEditingFinca(null);
  };

  return (
    <div className="space-y-5 pb-12 animate-fadeIn">
      {/* Encabezado editorial del módulo de fincas y lotes */}
      <div className="rounded-2xl bg-[#FBF7F0]/96 border border-[#E5D7C3] px-5 py-4 sm:px-6 sm:py-5 shadow-[0_10px_28px_-12px_rgba(18,9,3,0.45)] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <span className="inline-flex items-center bg-[#EFE2C6] text-[#6B5024] font-bold text-[11px] px-3 py-0.5 rounded-full uppercase tracking-wider">
            Módulo de terrenos
          </span>
          <h2 className="text-2xl sm:text-[1.85rem] font-extrabold font-serif text-[#241208] flex items-center gap-2.5 leading-tight">
            <Sprout className="w-6 h-6 sm:w-7 sm:h-7 text-[#224A2C] shrink-0" />
            <span>Fincas y Lotes de Cultivo</span>
          </h2>
          <p className="text-[#634B37] text-sm font-medium">
            Consulta el nombre del propietario, la vereda y las hectáreas sembradas con variedades de cacao.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <VoiceHelpButton
            textToRead="Módulo de Fincas y Lotes de Cultivo. Aquí ves las tarjetas de tus fincas con el propietario, vereda y hectáreas. Más abajo está el botón para agregar una nueva finca."
            size="md"
            className="!rounded-xl !bg-white/85 hover:!bg-white !border !border-[#DFD2BE] !text-[#3B2616] !shadow-2xs"
          />
        </div>
      </div>

      {/* Cuadrícula de tarjetas con las fincas registradas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {fincas.map((finca) => {
          const zonasFinca = zonas.filter((z) => z.fincaId === finca.id);
          const isPendingVereda = !finca.vereda || finca.vereda.toLowerCase() === 'por completar';
          const fincaReadout = `Finca: ${finca.nombre}. Propietario: ${finca.propietario}. Vereda: ${finca.vereda}. Hectáreas de Cacao: ${finca.hectareasCacao} de un total de ${finca.hectareasTotal} hectáreas. Lotes registrados: ${zonasFinca.length}.`;

          return (
            <div
              key={finca.id}
              className="bg-[#FCF8F2]/96 border border-[#E6DAC8] rounded-2xl p-4 sm:p-6 shadow-[0_8px_22px_-10px_rgba(18,9,3,0.42)] hover:border-[#C9A875] transition-all flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-[#EDE2D0] pb-3">
                  <div className="min-w-0">
                    <span
                      className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wide ${
                        isPendingVereda
                          ? 'bg-[#EFE2C6] text-[#7A541C]'
                          : 'bg-[#DCECE1] text-[#1F5E3B]'
                      }`}
                    >
                      {finca.vereda}
                    </span>
                    <h3 className="text-xl sm:text-2xl font-extrabold text-[#241208] mt-1.5 break-words">{finca.nombre}</h3>
                  </div>
                  <VoiceHelpButton
                    textToRead={fincaReadout}
                    size="sm"
                    className="!rounded-lg !bg-white/85 hover:!bg-white !border !border-[#DFD2BE] !text-[#4D3624] !shadow-none shrink-0"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="bg-white/95 p-3 rounded-xl border border-[#ECE1CF] flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-[#E4F1E7] text-[#225E3B] rounded-lg shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] text-[#7A614A] font-bold uppercase tracking-wider">Propietario</span>
                      <span className="font-bold text-[#241208] block truncate">{finca.propietario}</span>
                    </div>
                  </div>

                  <div className="bg-white/95 p-3 rounded-xl border border-[#ECE1CF] flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-[#E4F1E7] text-[#225E3B] rounded-lg shrink-0">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] text-[#7A614A] font-bold uppercase tracking-wider">Ubicación</span>
                      <span className="font-bold text-[#241208] block truncate">{finca.vereda}</span>
                    </div>
                  </div>

                  <div className="bg-[#FBF3E2] p-3.5 rounded-xl border border-[#E8D5B0] flex items-center gap-3 sm:col-span-2">
                    <div className="p-2 bg-[#F1DFBA] text-[#785118] rounded-lg shrink-0">
                      <Trees className="w-5 h-5" />
                    </div>
                    <div className="flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
                      <div>
                        <span className="block text-[10px] text-[#7A541C] font-bold uppercase tracking-wider">Área Cacao Sembrado</span>
                        <span className="text-lg sm:text-xl font-extrabold text-[#241208]">{finca.hectareasCacao} Hectáreas</span>
                      </div>
                      <span className="self-start sm:self-auto text-xs font-semibold text-[#5E4735] bg-white/90 px-2.5 py-1 rounded-lg border border-[#E6D7BC] whitespace-nowrap">
                        Total finca: {finca.hectareasTotal} Ha
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedZones((prev) => ({ ...prev, [finca.id]: !prev[finca.id] }))}
                      className="font-bold text-[#241208] text-sm sm:text-base flex items-center gap-1.5 cursor-pointer"
                    >
                      <Layers className="w-4 h-4 text-[#224A2C]" />
                      <span>
                        Lotes de Cultivo ({zonasFinca.length})
                        <span className="ml-2 text-xs font-bold text-[#225E3B] underline-offset-2 hover:underline">
                          {expandedZones[finca.id] ? 'Ocultar' : 'Ver'}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddZonaModal(finca.id)}
                      className="text-xs font-bold text-[#1F5E3B] hover:bg-[#D5E9D9] bg-[#E4F1E7] px-3 py-1.5 rounded-lg border border-[#C5DEC9] cursor-pointer transition-colors"
                    >
                      + Agregar Lote
                    </button>
                  </div>

                  {expandedZones[finca.id] && (
                    zonasFinca.length === 0 ? (
                      <p className="text-xs text-[#7A614A] italic p-3 bg-white/80 rounded-xl border border-dashed border-[#DFCBB0]">
                        No hay lotes de cultivo agregados a esta finca.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {zonasFinca.map((zona) => (
                          <div
                            key={zona.id}
                            className="p-3 bg-white/95 rounded-xl border border-[#E6DAC8] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-bold text-[#241208] text-sm">{zona.nombreZona}</span>
                              <span className="block text-xs text-[#5E4735] font-medium mt-0.5">
                                Variedad: <span className="bg-[#E4F1E7] px-2 py-0.5 rounded-md text-[#1F5E3B] font-bold">{zona.variedadCacao}</span>
                              </span>
                            </div>
                            <div className="flex items-center gap-2 sm:gap-3 text-xs font-semibold text-[#5E4735] flex-wrap justify-end">
                              <span>{zona.arbolesEstimados} Árboles</span>
                              <span>•</span>
                              <span>{zona.hectareas} Ha</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )
                  )}
                </div>

                <div className="pt-3.5 mt-2 border-t border-[#EDE2D0] flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setEditFincaError('');
                      setEditingFinca({
                        ...finca,
                        vereda: finca.vereda === 'Por completar' ? '' : finca.vereda,
                        municipio: finca.municipio === 'Por completar' ? '' : finca.municipio
                      });
                      setHectareasEditTotal(String(Number(finca.hectareasTotal)));
                      setHectareasEditCacao(String(Number(finca.hectareasCacao)));
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#241208] hover:bg-[#3A2011] text-[#FAF2E6] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    Editar datos de finca
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Botón principal para abrir el modal de registro de nueva finca */}
      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={() => {
            setAddFincaError('');
            if (!propietario.trim() && defaultPropietario) setPropietario(defaultPropietario);
            setShowAddFincaModal(true);
          }}
          className="px-6 py-3 rounded-xl bg-[#224A2C] hover:bg-[#295A36] text-white font-bold text-sm sm:text-base flex items-center gap-2 shadow-[0_8px_20px_-6px_rgba(14,32,18,0.65)] border border-[#3C6C47]/70 cursor-pointer transition-colors"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
          <span>Agregar Finca</span>
        </button>
      </div>

      {/* Modal para editar los datos de una finca existente */}
      {editingFinca && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
          onClick={() => {
            setEditFincaError('');
            setEditingFinca(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-[#FCF8F2] border border-[#E5D7C3] rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4 animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#EDE2D0] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E4F1E7] text-[#224A2C] shrink-0">
                  <Edit className="w-4 h-4" />
                </span>
                <h3 className="text-xl font-bold font-serif text-[#241208]">Editar datos de la finca</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditFincaError('');
                  setEditingFinca(null);
                }}
                aria-label="Cerrar ventana"
                className="p-1.5 rounded-lg text-[#6A523D] hover:bg-[#EFE6D8] cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editFincaError && (
              <div role="alert" className="flex items-start gap-2.5 p-3 rounded-xl border border-[#E7B5B0] bg-[#FDF2F1] text-[#8A2922] text-xs font-bold">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{editFincaError}</span>
              </div>
            )}

            <form onSubmit={handleUpdateFinca} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">Nombre de la finca</label>
                <input
                  required
                  value={editingFinca.nombre}
                  onChange={(e) => {
                    setEditFincaError('');
                    setEditingFinca({ ...editingFinca, nombre: e.target.value });
                  }}
                  placeholder="Nombre de la finca"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-semibold text-sm outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">Propietario</label>
                <input
                  required
                  value={editingFinca.propietario}
                  onChange={(e) => {
                    setEditFincaError('');
                    setEditingFinca({ ...editingFinca, propietario: e.target.value });
                  }}
                  placeholder="Propietario"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-semibold text-sm outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#5E4735] mb-1">Municipio</label>
                  <select
                    required
                    value={editingFinca.municipio}
                    onChange={(e) => {
                      setEditFincaError('');
                      setEditingFinca({
                        ...editingFinca,
                        municipio: e.target.value,
                        vereda: ''
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-semibold text-sm outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                  >
                    <option value="">Selecciona un municipio</option>
                    {editingFinca.municipio &&
                      editingFinca.municipio !== 'Por completar' &&
                      !MUNICIPIOS_SANTANDER.includes(editingFinca.municipio as typeof MUNICIPIOS_SANTANDER[number]) && (
                        <option value={editingFinca.municipio}>{editingFinca.municipio}</option>
                      )}
                    {MUNICIPIOS_SANTANDER.map((nombreMunicipio) => (
                      <option key={nombreMunicipio} value={nombreMunicipio}>{nombreMunicipio}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5E4735] mb-1">Vereda</label>
                  <select
                    required
                    value={editingFinca.vereda}
                    disabled={!editingFinca.municipio}
                    onChange={(e) => {
                      setEditFincaError('');
                      setEditingFinca({ ...editingFinca, vereda: e.target.value });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-semibold text-sm outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15 disabled:bg-[#F3ECE2] disabled:text-[#8E7C6B]"
                  >
                    <option value="">Selecciona una vereda</option>
                    {editingFinca.vereda &&
                      editingFinca.vereda !== 'Por completar' &&
                      !(VEREDAS_POR_MUNICIPIO[editingFinca.municipio] || []).includes(editingFinca.vereda) && (
                        <option value={editingFinca.vereda}>{editingFinca.vereda}</option>
                      )}
                    {(VEREDAS_POR_MUNICIPIO[editingFinca.municipio] || []).map((nombreVereda) => (
                      <option key={nombreVereda} value={nombreVereda}>{nombreVereda}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#5E4735] mb-1">Hectáreas totales</label>
                  <input
                    required
                    min="0"
                    step="0.1"
                    type="text"
                    inputMode="decimal"
                    value={hectareasEditTotal}
                    onChange={(e) => {
                      setEditFincaError('');
                      setHectareasEditTotal(e.target.value.replace(/[^0-9.]/g, ''));
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-bold text-base outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5E4735] mb-1">Hectáreas en cacao</label>
                  <input
                    required
                    min="0"
                    step="0.1"
                    type="text"
                    inputMode="decimal"
                    value={hectareasEditCacao}
                    onChange={(e) => {
                      setEditFincaError('');
                      setHectareasEditCacao(e.target.value.replace(/[^0-9.]/g, ''));
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CFE3D4] bg-[#F2F7F3] text-[#163824] font-bold text-base outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                  />
                </div>
              </div>
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-[#EDE2D0]">
                <button
                  type="button"
                  onClick={() => {
                    setEditFincaError('');
                    setEditingFinca(null);
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#DFD2BE] bg-white hover:bg-[#F5EFE4] text-[#4D3624] font-bold text-sm cursor-pointer transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#224A2C] hover:bg-[#295A36] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
                >
                  <Check className="w-4 h-4" />
                  Guardar cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal para registrar una nueva finca */}
      {showAddFincaModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pointer-events-auto animate-fadeIn"
          onClick={() => {
            setAddFincaError('');
            setShowAddFincaModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 bg-[#FCF8F2] border border-[#E5D7C3] rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#EDE2D0] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E4F1E7] text-[#224A2C] shrink-0">
                  <Sprout className="w-5 h-5" />
                </span>
                <h3 className="text-xl font-bold font-serif text-[#241208]">
                  Registrar Nueva Finca
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddFincaError('');
                  setShowAddFincaModal(false);
                }}
                aria-label="Cerrar ventana"
                className="p-1.5 rounded-lg text-[#6A523D] hover:bg-[#EFE6D8] cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addFincaError && (
              <div role="alert" className="flex items-start gap-2.5 p-3 rounded-xl border border-[#E7B5B0] bg-[#FDF2F1] text-[#8A2922] text-xs font-bold">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{addFincaError}</span>
              </div>
            )}

            <form onSubmit={handleCreateFinca} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">Nombre de la finca</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Finca La Esperanza"
                  value={nombre}
                  onChange={(e) => {
                    setAddFincaError('');
                    setNombre(e.target.value);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-semibold text-sm sm:text-base outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">Nombre del propietario / productor</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Don José Ignacio Gómez"
                  value={propietario}
                  onChange={(e) => {
                    setAddFincaError('');
                    setPropietario(e.target.value);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-semibold text-sm sm:text-base outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#5E4735] mb-1">Municipio</label>
                  <select
                    required
                    value={municipio}
                    onChange={(e) => {
                      setAddFincaError('');
                      setMunicipio(e.target.value);
                      setVereda('');
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-semibold text-sm outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                  >
                    <option value="">Selecciona un municipio</option>
                    {MUNICIPIOS_SANTANDER.map((nombreMunicipio) => (
                      <option key={nombreMunicipio} value={nombreMunicipio}>{nombreMunicipio}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5E4735] mb-1">Vereda</label>
                  <select
                    required
                    value={vereda}
                    disabled={!municipio}
                    onChange={(e) => {
                      setAddFincaError('');
                      setVereda(e.target.value);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-semibold text-sm outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15 disabled:bg-[#F3ECE2] disabled:text-[#8E7C6B]"
                  >
                    <option value="">
                      {municipio ? 'Selecciona una vereda' : 'Primero selecciona un municipio'}
                    </option>
                    {veredasDisponibles.map((nombreVereda) => (
                      <option key={nombreVereda} value={nombreVereda}>{nombreVereda}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#5E4735] mb-1">Hectáreas totales</label>
                  <input
                    type="number"
                    step="0.1"
                    value={hectareasTotal}
                    onChange={(e) => {
                      setAddFincaError('');
                      setHectareasTotal(e.target.value);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-bold text-lg outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5E4735] mb-1">Hectáreas en cacao</label>
                  <input
                    type="number"
                    step="0.1"
                    value={hectareasCacao}
                    onChange={(e) => {
                      setAddFincaError('');
                      setHectareasCacao(e.target.value);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CFE3D4] bg-[#F2F7F3] text-[#163824] font-bold text-lg outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#EDE2D0] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAddFincaError('');
                    setShowAddFincaModal(false);
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#DFD2BE] bg-white hover:bg-[#F5EFE4] font-bold text-sm text-[#4D3624] cursor-pointer transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#224A2C] hover:bg-[#295A36] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
                >
                  <Check className="w-4 h-4 stroke-[2.5]" />
                  Guardar finca
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal para agregar un nuevo lote de cultivo a la finca seleccionada */}
      {showAddZonaModal && (
        <div
          className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 pointer-events-auto animate-fadeIn"
          onClick={() => setShowAddZonaModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 bg-[#FCF8F2] border border-[#E5D7C3] rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#EDE2D0] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E4F1E7] text-[#224A2C] shrink-0">
                  <Layers className="w-5 h-5" />
                </span>
                <h3 className="text-lg sm:text-xl font-bold font-serif text-[#241208]">
                  Agregar Lote de Cacao
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddZonaModal(null)}
                aria-label="Cerrar ventana"
                className="p-1.5 rounded-lg text-[#6A523D] hover:bg-[#EFE6D8] cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => handleCreateZona(e, showAddZonaModal)} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">Nombre del lote</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Lote El Mirador"
                  value={nombreZona}
                  onChange={(e) => setNombreZona(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-semibold text-sm sm:text-base outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">Variedad de cacao cultivado</label>
                <select
                  value={variedadCacao}
                  onChange={(e) => setVariedadCacao(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-semibold text-sm outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                >
                  <option value="CCN-51">CCN-51 (Alto Rendimiento)</option>
                  <option value="Cacao Fino de Aroma">Cacao Fino de Aroma Nativo</option>
                  <option value="ICS-39 y TSH-565">ICS-39 y TSH-565</option>
                  <option value="Clones Híbridos Seleccionados">Clones Híbridos Seleccionados</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#5E4735] mb-1">Árboles estimados</label>
                  <input
                    type="number"
                    value={arbolesEstimados}
                    onChange={(e) => setArbolesEstimados(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-bold text-base outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#5E4735] mb-1">Hectáreas</label>
                  <input
                    type="number"
                    step="0.1"
                    value={hectareasZona}
                    onChange={(e) => setHectareasZona(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-[#241208] font-bold text-base outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#EDE2D0] flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddZonaModal(null)}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#DFD2BE] bg-white hover:bg-[#F5EFE4] font-bold text-sm text-[#4D3624] cursor-pointer transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#224A2C] hover:bg-[#295A36] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  Agregar lote
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

