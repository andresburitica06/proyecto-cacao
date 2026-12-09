/**
 * Vista de perfil del usuario autenticado.
 * Muestra la identidad de la cuenta, foto de perfil, datos personales en cuadrícula 2x2
 * con cambio limpio entre modo lectura y edición, fincas vinculadas y estado de seguridad.
 */
import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  CreditCard,
  Info,
  Mail,
  Pencil,
  Phone,
  ShieldCheck,
  Sprout,
  User
} from 'lucide-react';
import { fetchUserProfile, updateUserProfile } from '../services/api';
import type { ApiUserProfile, UpdateApiUserProfileInput } from '../services/api';
import type { Finca } from '../types';
import { VoiceHelpButton } from './VoiceHelpButton';

interface ProfileViewProps {
  token: string;
  userId: string;
  fincas?: Finca[];
  onUserUpdated: (profile: ApiUserProfile) => void;
  photoUrl?: string;
  onPhotoUpdated: (photoUrl: string) => void;
  onPhotoRemoved?: () => void;
  onBack: () => void;
}

type EditableProfile = UpdateApiUserProfileInput;

const emptyProfile: EditableProfile = {
  cedula: '',
  nombre_completo: '',
  telefono: '',
  correo: ''
};

const formatRolLabel = (rol: string): string => {
  switch (rol) {
    case 'admin':
      return 'Administrador';
    case 'administrador_finca':
      return 'Admin. de finca';
    case 'operario':
      return 'Operario';
    default:
      return 'Productor';
  }
};

export const ProfileView: React.FC<ProfileViewProps> = ({
  token,
  userId,
  fincas = [],
  onUserUpdated,
  photoUrl,
  onPhotoUpdated,
  onPhotoRemoved,
  onBack
}) => {
  const [profile, setProfile] = useState<ApiUserProfile | null>(null);
  const [form, setForm] = useState<EditableProfile>(emptyProfile);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [editing, setEditing] = useState(false);
  const [cedulaFocused, setCedulaFocused] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    setProfile(null);
    fetchUserProfile(token, userId)
      .then((userProfile) => {
        if (cancelled) return;
        setProfile(userProfile);
        setForm({
          cedula: userProfile.cedula,
          nombre_completo: userProfile.nombre_completo,
          telefono: userProfile.telefono || '',
          correo: userProfile.correo || ''
        });
      })
      .catch((loadError: unknown) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'No fue posible cargar el perfil.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, userId]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.currentTarget;
    if (name === 'cedula' || name === 'nombre_completo' || name === 'telefono' || name === 'correo') {
      setForm((current) => ({ ...current, [name]: value }));
    }
    setSuccess('');
  };

  const handlePhotoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Selecciona una imagen JPG, PNG o WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('La imagen debe pesar menos de 5 MB.');
      return;
    }

    setError('');
    setSuccess('');
    setUploadingPhoto(true);
    try {
      const photoDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('No fue posible leer la imagen.'));
        reader.onload = () => {
          if (typeof reader.result !== 'string') {
            reject(new Error('No fue posible leer la imagen.'));
            return;
          }
          const image = new Image();
          image.onerror = () => reject(new Error('El archivo seleccionado no es una imagen válida.'));
          image.onload = () => {
            const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
            const context = canvas.getContext('2d');
            if (!context) {
              reject(new Error('El navegador no pudo procesar la imagen.'));
              return;
            }
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          };
          image.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
      onPhotoUpdated(photoDataUrl);
      setSuccess('La foto de perfil se actualizó correctamente.');
    } catch (photoError: unknown) {
      setError(photoError instanceof Error ? photoError.message : 'No fue posible actualizar la foto.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    if (!onPhotoRemoved) return;
    setError('');
    onPhotoRemoved();
    setSuccess('Se quitó la foto de perfil.');
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const updatedProfile = await updateUserProfile(token, userId, form);
      setProfile(updatedProfile);
      setForm({
        cedula: updatedProfile.cedula,
        nombre_completo: updatedProfile.nombre_completo,
        telefono: updatedProfile.telefono || '',
        correo: updatedProfile.correo || ''
      });
      onUserUpdated(updatedProfile);
      setEditing(false);
      setSuccess('Tus datos se actualizaron correctamente.');
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : 'No fue posible actualizar tus datos.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    if (!profile) return;
    setForm({
      cedula: profile.cedula,
      nombre_completo: profile.nombre_completo,
      telefono: profile.telefono || '',
      correo: profile.correo || ''
    });
    setError('');
    setSuccess('');
    setEditing(false);
  };

  const rolLabel = profile ? formatRolLabel(profile.rol) : 'Productor';
  const hasRecoveryEmail = Boolean(profile?.correo && profile.correo.trim().length > 0);
  const voiceSummary = profile
    ? `Perfil de ${profile.nombre_completo}. Rol ${rolLabel}, cuenta ${profile.activo ? 'activa' : 'inactiva'}. Cédula ${profile.cedula}. Tienes ${fincas.length} fincas vinculadas. Usa el botón Editar datos si deseas actualizar tu información.`
    : 'Cargando perfil de usuario.';

  const inputClassName =
    'w-full rounded-xl border border-[#DFD2BE] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#241208] placeholder:text-[#9A8570] focus:border-[#C84E17] focus:outline-none focus:ring-2 focus:ring-[#C84E17]/15 disabled:bg-[#F3ECE2] transition-colors';

  return (
    <section className="mx-auto max-w-3xl pb-8 animate-fadeIn">
      {loading ? (
        <div
          className="rounded-2xl border border-[#E5D7C3] bg-[#FCF8F2]/96 p-6 text-sm font-semibold text-[#5C4430] shadow-lg"
          role="status"
        >
          Cargando datos del perfil…
        </div>
      ) : error && !profile ? (
        <div
          className="space-y-4 rounded-2xl border border-[#E8C5C2] bg-[#FCF8F2]/96 p-6 text-[#8F2D27] shadow-lg"
          role="alert"
        >
          <p className="font-semibold">{error}</p>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-xl bg-[#241208] px-4 py-2 text-sm font-bold text-[#FAF2E6] hover:bg-[#3A2011] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver al inicio
          </button>
        </div>
      ) : profile ? (
        <div className="overflow-hidden rounded-2xl border border-[#E5D7C3] bg-[#FCF8F2]/98 shadow-[0_16px_40px_-14px_rgba(14,7,2,0.58)]">
          {/* 1. CABECERA DE IDENTIDAD EN CAFÉ CACAO CON ALTO CONTRASTE */}
          <header className="bg-gradient-to-br from-[#241208] via-[#2F180B] to-[#3A1E0F] px-5 py-5 sm:px-7 sm:py-6 border-b-2 border-[#D9A75A] text-[#FAF2E6]">
            {/* Fila superior: etiqueta MI CUENTA + Escuchar perfil + Volver al inicio */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pb-4 border-b border-[#C99546]/20">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#EAB964]">
                Mi cuenta
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <VoiceHelpButton
                  textToRead={voiceSummary}
                  label="Escuchar perfil"
                  size="sm"
                  className="!rounded-lg !px-3 !py-1.5 !bg-white/10 hover:!bg-white/18 !border !border-[#C99546]/30 !text-[#FAF2E6] !shadow-none"
                />
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FAF6F0] hover:bg-white px-3.5 py-1.5 text-xs font-bold text-[#241208] shadow-xs transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>Volver al inicio</span>
                </button>
              </div>
            </div>

            {/* Fila de identidad: avatar con cámara + nombre + badges + controles de foto */}
            <div className="mt-5 flex flex-col sm:flex-row items-center sm:items-center gap-5">
              <div className="relative shrink-0">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt="Foto de perfil"
                    className="h-24 w-24 rounded-full border-[3px] border-[#E5B869] object-cover shadow-md"
                  />
                ) : (
                  <div
                    className="flex h-24 w-24 items-center justify-center rounded-full border-[3px] border-[#E5B869] bg-[#F5E6CE] text-[#2B160A] shadow-md"
                    aria-label="Sin foto de perfil"
                  >
                    <User className="h-11 w-11" />
                  </div>
                )}

                <label
                  title="Cambiar foto de perfil"
                  className="absolute -bottom-1 -right-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-[#241208] bg-[#FAF6F0] text-[#241208] shadow-sm hover:bg-white transition-colors"
                >
                  <Camera className="h-4 w-4" />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoChange}
                    disabled={uploadingPhoto}
                    className="sr-only"
                    aria-label="Seleccionar foto de perfil"
                  />
                </label>
              </div>

              <div className="flex-1 min-w-0 text-center sm:text-left">
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#FFF9F0] leading-tight truncate">
                  {profile.nombre_completo}
                </h2>

                <div className="mt-2 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <span className="inline-flex items-center rounded-full bg-[#EFE1C2] px-3 py-0.5 text-xs font-bold text-[#5B3E16]">
                    {rolLabel}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-bold ${
                      profile.activo
                        ? 'bg-[#D7EFE0] text-[#1A5A35]'
                        : 'bg-[#F8DBD8] text-[#8E2D27]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        profile.activo ? 'bg-[#21874B]' : 'bg-[#C4453E]'
                      }`}
                    />
                    {profile.activo ? 'Cuenta activa' : 'Cuenta inactiva'}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#FAF6F0] hover:bg-white px-3.5 py-1.5 text-xs font-bold text-[#241208] shadow-xs transition-colors">
                    {uploadingPhoto ? 'Procesando foto…' : photoUrl ? 'Cambiar foto' : 'Agregar foto'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoChange}
                      disabled={uploadingPhoto}
                      className="sr-only"
                      aria-label="Cambiar foto de perfil"
                    />
                  </label>
                  {photoUrl && onPhotoRemoved && (
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      disabled={uploadingPhoto}
                      className="text-xs font-semibold text-[#DFCBB0] hover:text-white underline-offset-2 hover:underline cursor-pointer disabled:opacity-50"
                    >
                      Quitar foto
                    </button>
                  )}
                </div>
                <p className="mt-1.5 text-[11px] text-[#CBB599]">
                  JPG, PNG o WebP · máx. 5 MB
                </p>
              </div>
            </div>
          </header>

          {/* 2. CUERPO DE DATOS PERSONALES (2x2 SIMÉTRICO) + BLOQUES DE CONTEXTO */}
          <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-[#241208]">Datos personales</h3>
                <p className="text-xs text-[#6E5640]">
                  {editing
                    ? 'Modifica tus datos y guarda los cambios cuando termines.'
                    : 'Información principal vinculada a tu cuenta de productor.'}
                </p>
              </div>

              {!editing ? (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setSuccess('');
                    setEditing(true);
                  }}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C84E17] hover:bg-[#B24212] px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Editar datos</span>
                </button>
              ) : (
                <span className="inline-flex items-center rounded-full bg-[#EFE1C2] px-3 py-1 text-xs font-bold text-[#6B5024]">
                  Editando perfil
                </span>
              )}
            </div>

            {error && (
              <p className="rounded-xl border border-[#E7B5B0] bg-[#FDF2F1] px-4 py-2.5 text-sm font-semibold text-[#962F29]" role="alert">
                {error}
              </p>
            )}
            {success && (
              <p className="rounded-xl border border-[#B5D9C1] bg-[#EEF7F1] px-4 py-2.5 text-sm font-semibold text-[#1A5A35]" role="status">
                {success}
              </p>
            )}

            {/* Rejilla simétrica 2x2: modo lectura limpio vs modo edición */}
            {!editing ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex items-center gap-3 rounded-xl border border-[#E8DDCC] bg-white px-4 py-3.5 shadow-2xs">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F5ECDC] text-[#8A6126]">
                    <User className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A614A]">Nombre completo</p>
                    <p className="mt-0.5 text-sm font-bold text-[#241208] truncate">{profile.nombre_completo}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-[#E8DDCC] bg-white px-4 py-3.5 shadow-2xs">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F5ECDC] text-[#8A6126]">
                    <CreditCard className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A614A]">Cédula</p>
                    <p className="mt-0.5 text-sm font-bold text-[#241208] truncate">{profile.cedula}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-[#E8DDCC] bg-white px-4 py-3.5 shadow-2xs">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F5ECDC] text-[#8A6126]">
                    <Phone className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A614A]">Teléfono / WhatsApp</p>
                    <p className="mt-0.5 text-sm font-bold text-[#241208] truncate">
                      {profile.telefono || <span className="font-medium italic text-[#9A8570]">Sin registrar</span>}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-[#E8DDCC] bg-white px-4 py-3.5 shadow-2xs">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F5ECDC] text-[#8A6126]">
                    <Mail className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A614A]">Correo electrónico</p>
                    <p className="mt-0.5 text-sm font-bold text-[#241208] truncate">
                      {profile.correo || <span className="font-medium italic text-[#9A8570]">Sin registrar</span>}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="profile-name" className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#5E4735]">
                      Nombre completo
                    </label>
                    <input
                      id="profile-name"
                      name="nombre_completo"
                      value={form.nombre_completo}
                      onChange={handleChange}
                      className={inputClassName}
                      maxLength={150}
                      required
                      disabled={saving}
                    />
                  </div>

                  <div>
                    <label htmlFor="profile-cedula" className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#5E4735]">
                      Cédula
                    </label>
                    <input
                      id="profile-cedula"
                      name="cedula"
                      value={form.cedula}
                      onChange={handleChange}
                      onFocus={() => setCedulaFocused(true)}
                      onBlur={() => setCedulaFocused(false)}
                      aria-describedby={cedulaFocused ? 'profile-cedula-hint' : undefined}
                      className={inputClassName}
                      maxLength={20}
                      required
                      disabled={saving}
                    />
                    {cedulaFocused && (
                      <div
                        id="profile-cedula-hint"
                        role="status"
                        className="mt-1.5 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 animate-fadeIn"
                      >
                        <Info className="h-3.5 w-3.5 shrink-0 text-[#C46334]" />
                        <span>Ingresa tu cédula sin puntos ni espacios.</span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="profile-phone" className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#5E4735]">
                      Teléfono / WhatsApp
                    </label>
                    <input
                      id="profile-phone"
                      name="telefono"
                      value={form.telefono}
                      onChange={handleChange}
                      placeholder="Ej: 3207335583"
                      className={inputClassName}
                      maxLength={20}
                      disabled={saving}
                    />
                  </div>

                  <div>
                    <label htmlFor="profile-email" className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#5E4735]">
                      Correo electrónico
                    </label>
                    <input
                      id="profile-email"
                      name="correo"
                      type="email"
                      value={form.correo}
                      onChange={handleChange}
                      placeholder="Ej: productor@correo.com"
                      className={inputClassName}
                      maxLength={150}
                      disabled={saving}
                    />
                  </div>
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    disabled={saving}
                    className="w-full sm:w-auto rounded-xl border border-[#DFD2BE] bg-white px-5 py-2.5 text-sm font-bold text-[#4D3624] hover:bg-[#F5EFE4] disabled:opacity-60 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving || loading}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#224A2C] hover:bg-[#295A36] px-5 py-2.5 text-sm font-bold text-white shadow-xs disabled:opacity-60 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{saving ? 'Guardando…' : 'Guardar cambios'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* 3. BLOQUES INFERIORES DE CONTEXTO: FINCAS VINCULADAS + SEGURIDAD */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              <div className="rounded-xl border border-[#E6DAC7] bg-[#F5EFE4] p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAE0CE] text-[#6B4E24]">
                    <Sprout className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#241208]">Fincas vinculadas</p>
                    <p className="text-xs font-medium text-[#6A523D]">
                      {fincas.length === 1
                        ? '1 finca registrada'
                        : `${fincas.length} fincas registradas`}
                    </p>
                    {fincas.length > 0 ? (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {fincas.slice(0, 4).map((finca) => (
                          <span
                            key={finca.id}
                            className="inline-flex max-w-full items-center rounded-full border border-[#DFD1BA] bg-[#FCF8F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#4D3624] truncate"
                          >
                            {finca.nombre}
                          </span>
                        ))}
                        {fincas.length > 4 && (
                          <span className="inline-flex items-center rounded-full bg-[#E8DCC8] px-2.5 py-0.5 text-[11px] font-semibold text-[#5C4430]">
                            +{fincas.length - 4} más
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-[#7A614A]">
                        Aún no tienes fincas asociadas.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div
                className={`rounded-xl border p-4 ${
                  hasRecoveryEmail
                    ? 'border-[#CFE2D3] bg-[#F0F6F1]'
                    : 'border-[#E8D2B0] bg-[#FDF6EB]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      hasRecoveryEmail
                        ? 'bg-[#DCECE1] text-[#1F5E3B]'
                        : 'bg-[#F4E3C5] text-[#8A5A17]'
                    }`}
                  >
                    {hasRecoveryEmail ? (
                      <ShieldCheck className="h-4 w-4" />
                    ) : (
                      <AlertCircle className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#241208]">Seguridad de tu cuenta</p>
                    <p
                      className={`mt-1 text-xs font-medium leading-relaxed ${
                        hasRecoveryEmail ? 'text-[#2E543D]' : 'text-[#754D19]'
                      }`}
                    >
                      {hasRecoveryEmail
                        ? 'Tu correo está registrado para recuperación segura por código OTP.'
                        : 'Agrega un correo electrónico para poder recuperar tu contraseña con código OTP si la olvidas.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </form>
        </div>
      ) : null}
    </section>
  );
};
