/**
 * Panel administrativo de gestión de productores registrados.
 * Permite buscar y filtrar productores, consultar indicadores consolidados por finca
 * y restablecer contraseñas de acceso.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  PackageCheck,
  ShoppingBag,
  Wallet,
  KeyRound,
  Search,
  Filter,
  ShieldCheck,
  Sprout,
  TrendingUp,
  Building2,
  X,
  Eye,
  EyeOff,
  AlertCircle
} from 'lucide-react';
import { Usuario, Finca, ProductoInventario, Recoleccion, MovimientoCaja } from '../types';
import { formatCOP } from '../utils/format';
import { evaluatePasswordStrength, WEAK_PASSWORD_MESSAGE } from '../utils/passwordStrength';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';

// Propiedades con los datos globales del sistema y el callback para restablecer contraseñas
interface AdminClientsViewProps {
  users: Usuario[];
  fincas: Finca[];
  inventario: ProductoInventario[];
  recolecciones: Recoleccion[];
  caja: MovimientoCaja[];
  onResetPassword: (userId: string, password: string) => Promise<boolean> | void;
}

export const AdminClientsView: React.FC<AdminClientsViewProps> = ({
  users,
  fincas,
  inventario,
  recolecciones,
  caja,
  onResetPassword
}) => {
  // Estados para búsqueda libre y filtro por asignación de finca
  const [search, setSearch] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'con-finca' | 'sin-finca'>('todos');

  // Estado del modal temático para restablecer contraseña (reemplaza window.prompt / window.alert)
  const [resetTarget, setResetTarget] = useState<Usuario | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSaving, setResetSaving] = useState(false);

  const closeResetModal = () => {
    setResetTarget(null);
    setNewPassword('');
    setConfirmNewPassword('');
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setResetError('');
    setResetSaving(false);
  };

  useEffect(() => {
    if (!resetTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeResetModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resetTarget]);

  const handleSubmitResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError('');
    const trimmed = newPassword.trim();
    if (!evaluatePasswordStrength(trimmed).isAcceptable) {
      setResetError(WEAK_PASSWORD_MESSAGE);
      return;
    }
    if (trimmed !== confirmNewPassword.trim()) {
      setResetError('Las contraseñas no coinciden.');
      return;
    }
    setResetSaving(true);
    const result = await onResetPassword(resetTarget.id, trimmed);
    setResetSaving(false);
    if (result !== false) {
      closeResetModal();
    }
  };

  // Excluye cuentas administradoras para listar únicamente a los productores
  const productores = useMemo(() => users.filter((user) => user.rol !== 'admin'), [users]);

  // Pre-indexa fincas, métricas por finca y saldo por usuario para evitar O(n*m) en cada tecla del buscador
  const fincaById = useMemo(() => new Map(fincas.map((f) => [f.id, f])), [fincas]);

  const kilosByFinca = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of inventario) {
      map.set(item.fincaId, (map.get(item.fincaId) || 0) + item.cantidadKg);
    }
    return map;
  }, [inventario]);

  const recoleccionesByFinca = useMemo(() => {
    const map = new Map<string, { count: number; ultima?: Recoleccion }>();
    for (const rec of recolecciones) {
      const entry = map.get(rec.fincaId) || { count: 0 };
      entry.count += 1;
      if (!entry.ultima || rec.fecha.localeCompare(entry.ultima.fecha) > 0) {
        entry.ultima = rec;
      }
      map.set(rec.fincaId, entry);
    }
    return map;
  }, [recolecciones]);

  const saldoByFinca = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of caja) {
      if (!item.fincaId) continue;
      const delta = item.tipo === 'ingreso' ? item.monto : -item.monto;
      map.set(item.fincaId, (map.get(item.fincaId) || 0) + delta);
    }
    return map;
  }, [caja]);

  // Indicadores globales mostrados en el encabezado y tarjetas de resumen
  const totalKilosInventario = useMemo(() => inventario.reduce((sum, item) => sum + item.cantidadKg, 0), [inventario]);
  const totalCosechas = recolecciones.length;
  const totalCaja = useMemo(
    () => caja.reduce((sum, item) => sum + (item.tipo === 'ingreso' ? item.monto : -item.monto), 0),
    [caja]
  );
  const productoresConFinca = useMemo(() => productores.filter((user) => Boolean(user.fincaId)).length, [productores]);

  // Aplica la búsqueda por texto y el filtro de finca asignada sobre la lista de productores
  const productoresFiltrados = useMemo(() => {
    const query = search.trim().toLowerCase();
    return productores.filter((user) => {
      const finca = user.fincaId ? fincaById.get(user.fincaId) : undefined;
      const texto = `${user.nombreCompleto} ${user.cedula} ${user.celularWhatsApp} ${user.nombreFincaVereda} ${finca?.nombre || ''}`.toLowerCase();
      const coincideBusqueda = texto.includes(query);
      const coincideEstado =
        filtroEstado === 'todos' ||
        (filtroEstado === 'con-finca' && Boolean(user.fincaId)) ||
        (filtroEstado === 'sin-finca' && !user.fincaId);

      return coincideBusqueda && coincideEstado;
    });
  }, [productores, fincaById, search, filtroEstado]);

  return (
    <div className="space-y-5 pb-12 animate-fadeIn">
      {/* Encabezado editorial del panel administrativo con métricas globales */}
      <div className="bg-gradient-to-br from-[#241208] via-[#2F180B] to-[#3B2010] text-[#FAF2E6] rounded-2xl p-5 sm:p-6 border border-[#C99546]/45 shadow-[0_12px_30px_-12px_rgba(18,9,3,0.6)]">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 bg-[#EAB964]/20 border border-[#EAB964]/45 text-[#F6CC78] font-bold text-[11px] px-3 py-0.5 rounded-full uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5" />
              Panel administrativo
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold font-serif text-[#FCF5EA]">
              Gestión de productores
            </h2>
            <p className="text-[#E2CEB3] text-sm max-w-2xl">
              Consulta quién está registrado, su finca vinculada, su actividad reciente y administra el acceso de cada productor.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full lg:w-auto">
            <div className="bg-white/8 border border-[#EAB964]/30 rounded-xl px-3.5 py-2.5 text-center">
              <p className="text-[10px] uppercase font-bold tracking-wider text-[#EAB964]">Productores</p>
              <p className="text-xl sm:text-2xl font-extrabold text-white mt-0.5 tabular-nums">{productores.length}</p>
            </div>
            <div className="bg-[#1F4B2E]/55 border border-[#72B087]/35 rounded-xl px-3.5 py-2.5 text-center">
              <p className="text-[10px] uppercase font-bold tracking-wider text-[#B7E1C4]">Con finca</p>
              <p className="text-xl sm:text-2xl font-extrabold text-white mt-0.5 tabular-nums">{productoresConFinca}</p>
            </div>
            <div className="bg-white/8 border border-white/15 rounded-xl px-3.5 py-2.5 text-center">
              <p className="text-[10px] uppercase font-bold tracking-wider text-[#E2CEB3]">Cosechas</p>
              <p className="text-xl sm:text-2xl font-extrabold text-white mt-0.5 tabular-nums">{totalCosechas}</p>
            </div>
            <div className="bg-white/8 border border-[#EAB964]/30 rounded-xl px-3.5 py-2.5 text-center">
              <p className="text-[10px] uppercase font-bold tracking-wider text-[#EAB964]">Caja total</p>
              <p className="text-base sm:text-lg font-extrabold text-white mt-1 tabular-nums">{formatCOP(totalCaja)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Barra de búsqueda, filtro rápido y resumen de inventario total */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#FCF8F2]/96 rounded-2xl p-4 border border-[#E6DAC8] shadow-[0_8px_22px_-12px_rgba(18,9,3,0.4)]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A614A] flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-[#8A5A1C]" />
            Buscar productor
          </p>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nombre, cédula, finca o vereda"
            className="mt-2 w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white font-semibold text-sm text-[#241208] outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
          />
        </div>

        <div className="bg-[#FCF8F2]/96 rounded-2xl p-4 border border-[#E6DAC8] shadow-[0_8px_22px_-12px_rgba(18,9,3,0.4)]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A614A] flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-[#8A5A1C]" />
            Filtro rápido
          </p>
          <select
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value as typeof filtroEstado)}
            className="mt-2 w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white font-semibold text-sm text-[#241208] outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
          >
            <option value="todos">Todos los productores</option>
            <option value="con-finca">Con finca asignada</option>
            <option value="sin-finca">Sin finca asignada</option>
          </select>
        </div>

        <div className="bg-[#FCF8F2]/96 rounded-2xl p-4 border border-[#E6DAC8] shadow-[0_8px_22px_-12px_rgba(18,9,3,0.4)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A614A] flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#224A2C]" />
              Inventario total
            </p>
            <p className="text-xl font-extrabold text-[#241208] mt-1 tabular-nums">{totalKilosInventario} Kg</p>
            <p className="text-xs font-medium text-[#6A523D]">Disponibles en bodega</p>
          </div>
          <div className="p-3 rounded-xl bg-[#E4F1E7] border border-[#CFE3D4] text-[#224A2C] shrink-0">
            <Sprout className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Listado de tarjetas por productor o mensaje vacío si no hay coincidencias */}
      {productoresFiltrados.length === 0 ? (
        <div className="bg-[#FCF8F2]/96 rounded-2xl p-6 border border-[#E6DAC8] text-center font-semibold text-[#6A523D]">
          No hay productores que coincidan con el filtro aplicado.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {productoresFiltrados.map((user) => {
            // Consulta O(1) en mapas pre-indexados por finca y usuario
            const fincaId = user.fincaId;
            const finca = fincaId ? fincaById.get(fincaId) : undefined;
            const kilos = fincaId ? (kilosByFinca.get(fincaId) || 0) : 0;
            const recInfo = fincaId ? recoleccionesByFinca.get(fincaId) : undefined;
            const cosechas = recInfo?.count || 0;
            const saldo = fincaId ? (saldoByFinca.get(fincaId) || 0) : 0;
            const ultimaRecoleccion = recInfo?.ultima;

            return (
              <article
                key={user.id}
                className="bg-[#FCF8F2]/96 rounded-2xl p-5 border border-[#E6DAC8] shadow-[0_8px_22px_-10px_rgba(18,9,3,0.4)] hover:border-[#C9A875] transition-colors space-y-4"
              >
                {/* Datos personales y rol del productor */}
                <div className="flex items-start justify-between gap-3 border-b border-[#EDE2D0] pb-3">
                  <div className="min-w-0">
                    <h3 className="text-lg sm:text-xl font-extrabold text-[#241208] truncate">{user.nombreCompleto}</h3>
                    <p className="text-xs sm:text-sm text-[#6A523D] font-medium mt-0.5">
                      Cédula: <strong className="text-[#241208]">{user.cedula}</strong> · WhatsApp: <strong className="text-[#241208]">{user.celularWhatsApp}</strong>
                    </p>
                  </div>
                  <span className="bg-[#EFE2C6] text-[#6B5024] text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wide shrink-0">
                    {user.rol || 'productor'}
                  </span>
                </div>

                <div className="bg-[#EEF6F0] border border-[#CFE3D4] rounded-xl p-3">
                  <p className="font-bold text-[#163824] flex gap-2 items-center text-sm">
                    <MapPin className="w-4 h-4 text-[#224A2C] shrink-0" />
                    <span className="truncate">{finca?.nombre || user.nombreFincaVereda}</span>
                  </p>
                  <p className="text-xs text-[#2E543D] mt-0.5 pl-6">
                    {finca ? `${finca.vereda}, ${finca.municipio}` : 'Finca pendiente de registrar'}
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs font-bold">
                  <div className="p-2.5 rounded-xl bg-[#FDF6E9] border border-[#E8D5B0] text-[#5D3B0B]">
                    <PackageCheck className="w-4 h-4 mx-auto mb-1 text-[#8A5A1C]" />
                    <span className="tabular-nums">{kilos} Kg</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-[#ECE1CF] text-[#241208]">
                    <ShoppingBag className="w-4 h-4 mx-auto mb-1 text-[#C84E17]" />
                    <span className="tabular-nums">{cosechas} cosechas</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#EEF6F0] border border-[#CFE3D4] text-[#163824]">
                    <Wallet className="w-4 h-4 mx-auto mb-1 text-[#224A2C]" />
                    <span className="tabular-nums">{formatCOP(saldo)}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-[#ECE1CF] text-[#4D3624]">
                    <TrendingUp className="w-4 h-4 mx-auto mb-1 text-[#6A523D]" />
                    <span>{ultimaRecoleccion ? ultimaRecoleccion.fecha : 'Sin actividad'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-white/95 border border-[#ECE1CF]">
                    <p className="text-[#7A614A] font-bold uppercase text-[10px] tracking-wider">Estado de la finca</p>
                    <p className="text-[#241208] font-bold mt-1">{finca ? 'Con finca asignada' : 'Sin finca asignada'}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white/95 border border-[#ECE1CF]">
                    <p className="text-[#7A614A] font-bold uppercase text-[10px] tracking-wider">Última referencia</p>
                    <p className="text-[#241208] font-bold mt-1">
                      {ultimaRecoleccion?.estadoProceso === 'seco_listo'
                        ? 'Proceso finalizado'
                        : ultimaRecoleccion
                          ? 'Proceso en curso'
                          : 'Sin registros'}
                    </p>
                  </div>
                </div>

                {/* Botón administrativo para abrir el modal de restablecimiento de contraseña */}
                <button
                  type="button"
                  onClick={() => {
                    setResetError('');
                    setNewPassword('');
                    setConfirmNewPassword('');
                    setShowNewPassword(false);
                    setShowConfirmPassword(false);
                    setResetTarget(user);
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#241208] hover:bg-[#3A2011] text-[#FAF2E6] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-2xs"
                >
                  <KeyRound className="w-4 h-4 text-[#EAB964]" />
                  Restablecer contraseña
                </button>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal temático para restablecer la contraseña del productor */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
          onClick={closeResetModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-password-title"
            className="bg-[#FCF8F2] border border-[#E5D7C3] rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#EDE2D0] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFE2C6] text-[#6B5024] shrink-0">
                  <KeyRound className="w-5 h-5" />
                </span>
                <div>
                  <h3 id="reset-password-title" className="text-lg font-bold font-serif text-[#241208] leading-snug">
                    Restablecer contraseña
                  </h3>
                  <p className="text-xs text-[#6A523D] font-medium">
                    Productor: <strong className="text-[#241208]">{resetTarget.nombreCompleto}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeResetModal}
                aria-label="Cerrar ventana"
                className="p-1.5 rounded-lg text-[#6A523D] hover:bg-[#EFE6D8] cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {resetError && (
              <div role="alert" className="flex items-start gap-2 p-3 rounded-xl border border-[#E7B5B0] bg-[#FDF2F1] text-[#8A2922] text-xs font-bold">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{resetError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitResetPassword} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">Nueva contraseña</label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => {
                      setResetError('');
                      setNewPassword(e.target.value);
                    }}
                    placeholder="Mínimo 8 caracteres y 1 mayúscula"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-sm font-semibold text-[#241208] outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={showNewPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6A523D] hover:text-[#241208] cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">Confirmar nueva contraseña</label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmNewPassword}
                    onChange={(e) => {
                      setResetError('');
                      setConfirmNewPassword(e.target.value);
                    }}
                    placeholder="Repite la nueva contraseña"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-[#DFD2BE] bg-white text-sm font-semibold text-[#241208] outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    aria-label={showConfirmPassword ? 'Ocultar confirmación' : 'Ver confirmación'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6A523D] hover:text-[#241208] cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmNewPassword.length > 0 && (
                  <p className={`mt-1 text-xs font-semibold ${newPassword.trim() === confirmNewPassword.trim() ? 'text-[#1F5E3B]' : 'text-[#982D26]'}`}>
                    {newPassword.trim() === confirmNewPassword.trim() ? 'Las contraseñas coinciden.' : 'Las contraseñas no coinciden.'}
                  </p>
                )}
              </div>

              <PasswordStrengthMeter password={newPassword} />

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-[#EDE2D0]">
                <button
                  type="button"
                  onClick={closeResetModal}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#DFD2BE] bg-white hover:bg-[#F5EFE4] text-[#4D3624] font-bold text-sm cursor-pointer transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={resetSaving}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#224A2C] hover:bg-[#295A36] disabled:bg-[#D8CFC2] disabled:text-[#7E7060] text-white font-bold text-sm cursor-pointer transition-colors shadow-2xs"
                >
                  {resetSaving ? 'Guardando...' : 'Actualizar contraseña'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
