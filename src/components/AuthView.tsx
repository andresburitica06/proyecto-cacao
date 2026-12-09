/**
 * Vista de autenticación del sistema (inicio de sesión, registro y recuperación de contraseña).
 * Diseño Mockup a pantalla completa adaptado 100% a la lógica y validaciones reales de la API.
 */
import React, { useState } from 'react';
import {
  Accessibility,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Leaf,
  Lock,
  LogIn,
  Phone,
  Shield,
  User,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import cacaoHeroImg from '../assets/images/cacao_plantation_hero_hd.jpg';
import { voiceAssistant } from '../services/voiceAssistant';
import { Usuario } from '../types';
import {
  loginWithApi,
  registerWithApi,
  requestPasswordRecoveryApi,
  confirmPasswordRecoveryApi
} from '../services/api';
import { VoiceAssistantBar } from './VoiceAssistantBar';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';
import { evaluatePasswordStrength, WEAK_PASSWORD_MESSAGE } from '../utils/passwordStrength';

const CacaoPodOutlineIcon: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M24 5c-7.5 3.8-13 11.4-13 20.2 0 7.7 5.1 14.3 13 17.8 7.9-3.5 13-10.1 13-17.8C37 16.4 31.5 8.8 24 5Z" />
    <path d="M24 5v38" />
    <path d="M24 7c-4.2 5-6.6 11.4-6.6 18.2 0 6.5 2.4 12.6 6.6 17.5" />
    <path d="M24 7c4.2 5 6.6 11.4 6.6 18.2 0 6.5-2.4 12.6-6.6 17.5" />
    <path d="M24 2v3" />
  </svg>
);

const BotanicalBranchCorner: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 260 260"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {/* Rama principal */}
    <path d="M12 248C58 184 114 118 206 32" />
    {/* Hoja 1 */}
    <path d="M62 184C32 166 18 134 26 102c30 8 54 32 56 66" />
    <path d="M26 102c14 28 28 54 36 82" />
    <path d="M40 132c10-2 20-1 28 4" />
    <path d="M49 152c10-2 19-1 27 4" />
    {/* Hoja 2 */}
    <path d="M108 130C88 100 84 62 104 30c28 18 42 52 28 86" />
    <path d="M104 30c4 34 6 66 4 100" />
    <path d="M104 62c11 4 20 11 26 20" />
    <path d="M105 84c10 4 18 10 24 18" />
    {/* Hoja 3 */}
    <path d="M138 100C162 86 196 86 226 106c-18 26-50 38-82 24" />
    <path d="M226 106c-30 2-60 2-88-6" />
    <path d="M192 104c-8 7-18 12-28 15" />
    {/* Hoja 4 inferior */}
    <path d="M90 156c28-10 62-4 88 16-22 22-56 30-86 12" />
    <path d="M178 172c-28-4-56-8-88-16" />
  </svg>
);

interface AuthViewProps {
  currentUser: Usuario | null;
  onLoginSuccess: (user: Usuario, token: string) => void;
  onRegisterSuccess: (newUser: Usuario, token: string) => void;
  onLogout?: () => void;
  screenTitle?: string;
  screenTextToRead?: string;
}

export const AuthView: React.FC<AuthViewProps> = ({
  onLoginSuccess,
  onRegisterSuccess,
  screenTitle = 'Acceso al Sistema Cacaotero',
  screenTextToRead = 'Ingresa con tu cédula y contraseña, regístrate o recupera tu clave.',
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'recover'>('login');
  const [focusedCedulaField, setFocusedCedulaField] = useState<'login' | 'register' | 'recover' | null>(null);
  const [footerModal, setFooterModal] = useState<'ayuda' | 'seguridad' | 'accesibilidad' | null>(null);

  // --- Login ---
  const [loginCedula, setLoginCedula] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  // --- Register ---
  const [regNombre, setRegNombre] = useState('');
  const [regCedula, setRegCedula] = useState('');
  const [regCelular, setRegCelular] = useState('');
  const [regCorreo, setRegCorreo] = useState('');
  const [regNombreFinca, setRegNombreFinca] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);
  const [regError, setRegError] = useState('');
  const [regLoading, setRegLoading] = useState(false);

  // --- Recover (2 pasos con código OTP por correo) ---
  const [recStep, setRecStep] = useState<'request' | 'confirm'>('request');
  const [recCedula, setRecCedula] = useState('');
  const [recCorreo, setRecCorreo] = useState('');
  const [recCodigo, setRecCodigo] = useState('');
  const [recNewPassword, setRecNewPassword] = useState('');
  const [recConfirmPassword, setRecConfirmPassword] = useState('');
  const [showRecNewPassword, setShowRecNewPassword] = useState(false);
  const [showRecConfirmPassword, setShowRecConfirmPassword] = useState(false);
  const [recMessage, setRecMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [recLoading, setRecLoading] = useState(false);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!loginCedula.trim()) { setLoginError('Ingresa tu cédula.'); return; }
    if (!loginPassword.trim()) { setLoginError('Ingresa tu contraseña.'); return; }

    setLoginLoading(true);
    try {
      const response = await loginWithApi(loginCedula.trim(), loginPassword);
      const user: Usuario = {
        id: String(response.user.id),
        nombreCompleto: response.user.nombreCompleto,
        cedula: loginCedula.trim(),
        celularWhatsApp: '',
        nombreFincaVereda: response.user.rol === 'admin'
          ? 'Panel general'
          : response.user.fincaNombre
            ? response.user.fincaNombre
            : response.user.fincaId
              ? `Finca #${response.user.fincaId}`
              : 'Por completar',
        fincaId: response.user.fincaId ? String(response.user.fincaId) : undefined,
        rol: response.user.rol === 'admin' ? 'admin' : 'productor',
        fechaRegistro: new Date().toISOString().split('T')[0],
      };

      voiceAssistant.speak(`Bienvenido ${user.nombreCompleto}.`, true);
      onLoginSuccess(user, response.token);
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'No fue posible iniciar sesión.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');

    if (!regNombre.trim()) return setRegError('Ingresa tu nombre.');
    if (!regCedula.trim()) return setRegError('Ingresa tu cédula.');
    if (!regCelular.trim()) return setRegError('Ingresa tu celular.');
    if (!regCorreo.trim()) return setRegError('Ingresa tu correo electrónico.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regCorreo.trim())) return setRegError('Ingresa un correo electrónico válido.');
    if (!regNombreFinca.trim()) return setRegError('Ingresa el nombre de tu finca.');
    if (!evaluatePasswordStrength(regPassword).isAcceptable) return setRegError(WEAK_PASSWORD_MESSAGE);
    if (!regConfirmPassword) return setRegError('Confirma tu contraseña.');
    if (regPassword !== regConfirmPassword) return setRegError('Las contraseñas no coinciden. Verifica que ambas sean iguales.');

    setRegLoading(true);
    try {
      const response = await registerWithApi({
        cedula: regCedula.trim(),
        nombreCompleto: regNombre.trim(),
        telefono: regCelular.trim(),
        correo: regCorreo.trim().toLowerCase(),
        password: regPassword,
        nombreFinca: regNombreFinca.trim(),
        municipio: 'Por completar',
      });

      const newUser: Usuario = {
        id: String(response.user.id),
        nombreCompleto: regNombre.trim(),
        cedula: regCedula.trim(),
        celularWhatsApp: regCelular.trim(),
        correo: regCorreo.trim().toLowerCase(),
        nombreFincaVereda: regNombreFinca.trim(),
        fincaId: response.user.fincaId ? String(response.user.fincaId) : undefined,
        rol: 'productor',
        fechaRegistro: new Date().toISOString().split('T')[0],
      };

      voiceAssistant.speak(`Registro exitoso. Bienvenido ${newUser.nombreCompleto}.`, true);
      onRegisterSuccess(newUser, response.token);
    } catch (error) {
      setRegError(error instanceof Error ? error.message : 'No fue posible crear la cuenta.');
    } finally {
      setRegLoading(false);
    }
  };

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecMessage(null);

    if (!recCedula.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recCorreo.trim())) {
      setRecMessage({ type: 'err', text: 'Ingresa tu cédula y tu correo electrónico registrado.' });
      return;
    }

    if (recStep === 'request') {
      setRecLoading(true);
      try {
        const res = await requestPasswordRecoveryApi(recCedula.trim(), recCorreo.trim().toLowerCase());
        setRecStep('confirm');
        setRecMessage({ type: 'ok', text: res.message });
        voiceAssistant.speak('Código enviado. Revisa tu correo e ingresa los seis dígitos.', false);
      } catch (err: unknown) {
        setRecMessage({ type: 'err', text: err instanceof Error ? err.message : 'No fue posible enviar el código.' });
      } finally {
        setRecLoading(false);
      }
      return;
    }

    if (!/^\d{6}$/.test(recCodigo.trim())) {
      setRecMessage({ type: 'err', text: 'Ingresa el código de 6 dígitos enviado a tu correo.' });
      return;
    }
    if (!evaluatePasswordStrength(recNewPassword.trim()).isAcceptable) {
      setRecMessage({ type: 'err', text: WEAK_PASSWORD_MESSAGE });
      return;
    }
    if (!recConfirmPassword.trim()) {
      setRecMessage({ type: 'err', text: 'Confirma tu nueva contraseña.' });
      return;
    }
    if (recNewPassword.trim() !== recConfirmPassword.trim()) {
      setRecMessage({ type: 'err', text: 'Las contraseñas no coinciden. Verifica que ambas sean iguales.' });
      return;
    }

    setRecLoading(true);
    try {
      await confirmPasswordRecoveryApi(recCedula.trim(), recCorreo.trim().toLowerCase(), recCodigo.trim(), recNewPassword.trim());
      setRecMessage({ type: 'ok', text: 'Contraseña actualizada correctamente. Ya puedes ingresar con tu nueva clave.' });
      voiceAssistant.speak('Contraseña actualizada correctamente.', false);
      setRecCodigo('');
      setRecNewPassword('');
      setRecConfirmPassword('');
      setShowRecNewPassword(false);
      setShowRecConfirmPassword(false);
      setRecStep('request');
    } catch (err: unknown) {
      setRecMessage({ type: 'err', text: err instanceof Error ? err.message : 'El código es inválido o ya venció.' });
    } finally {
      setRecLoading(false);
    }
  };

  const loginInputClass =
    'w-full py-2.5 rounded-xl border border-[#E5D8C8] bg-[#F4ECE1] focus:bg-white focus:border-[#C46334] focus:ring-2 focus:ring-[#C46334]/15 focus:outline-none text-sm font-medium text-[#24150B] placeholder:text-[#8E7C6B] transition-colors';

  const registerInputClass =
    'w-full py-2.5 rounded-xl border border-[#E5D8C8] bg-[#F4ECE1] focus:bg-white focus:border-[#C46334] focus:ring-2 focus:ring-[#C46334]/15 focus:outline-none text-sm font-medium text-[#24150B] placeholder:text-[#8E7C6B] transition-colors';

  const footerModalContent = footerModal === 'ayuda'
    ? {
        title: 'Ayuda de acceso',
        body: 'Ingresa con tu número de cédula y tu contraseña. Si aún no tienes cuenta, selecciona la pestaña "Crear cuenta" y completa tus datos básicos. Si olvidaste tu contraseña, usa "¿Olvidó su contraseña?" para recibir un código de recuperación en tu correo.',
      }
    : footerModal === 'seguridad'
    ? {
        title: 'Seguridad de tu cuenta',
        body: 'Tus contraseñas se almacenan cifradas y tu sesión está protegida con tokens de acceso. Cada productor únicamente visualiza las fincas, cosechas, inventario y ventas que le pertenecen.',
      }
    : footerModal === 'accesibilidad'
    ? {
        title: 'Accesibilidad y guía por voz',
        body: 'En la parte superior derecha tienes los controles de lectura en voz alta: puedes escuchar la pantalla, cambiar entre voz lenta o normal, pausar la lectura o silenciar el sonido en cualquier momento.',
      }
    : null;

  return (
    <div className="flex-1 flex flex-col min-h-screen animate-fadeIn">
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0">
        {/* Columna Izquierda (en móvil debajo del formulario para acceso inmediato): Fotografía de plantación + bloques oscuros */}
        <section className="order-2 lg:order-1 relative min-h-[340px] lg:min-h-full overflow-hidden bg-gradient-to-br from-[#122616] via-[#26180F] to-[#1A0E06] flex flex-col justify-between p-5 sm:p-9 xl:p-11">
          <img
            src={cacaoHeroImg}
            alt="Mazorcas de cacao maduras en plantación tropical"
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover object-center contrast-[1.03] saturate-[1.05]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#0E1E11]/35 via-transparent to-[#180E07]/50"
          />

          {/* Bloque superior izquierdo: píldora verde flotante + tarjeta de título */}
          <div className="relative z-10 flex flex-col items-start gap-2.5 max-w-[460px]">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#8FA876]/60 bg-[#223C1E]/85 backdrop-blur-md px-4 py-1.5 text-xs sm:text-[13px] font-medium text-white shadow-lg">
              <Lock className="w-3.5 h-3.5 text-[#E5F0DC] shrink-0" />
              <span>Acceso seguro</span>
            </div>

            <div className="w-full rounded-2xl bg-[#2B1B0E]/78 backdrop-blur-sm border border-[#E5C185]/18 px-6 py-5 sm:px-7 sm:py-6 shadow-2xl">
              <h1 className="font-serif text-[2rem] sm:text-[2.4rem] xl:text-[2.65rem] leading-[1.1] tracking-tight">
                <span className="block font-bold text-[#F0C987]">Sistema de Gestión</span>
                <span className="inline-flex items-center gap-2.5 font-bold text-white mt-0.5">
                  <span>de Cacao – ADSO</span>
                  <CacaoPodOutlineIcon className="w-8 h-8 sm:w-9 sm:h-9 text-[#E2BC7D] shrink-0" />
                </span>
              </h1>

              <div className="w-16 h-[2.5px] rounded-full bg-[#E3AE67] my-4" aria-hidden="true" />

              <p className="text-sm sm:text-[15px] text-white/95 leading-snug font-normal max-w-sm">
                Gestiona, controla y da seguimiento
                <br className="hidden sm:inline" /> a tus cultivos de cacao.
              </p>
            </div>
          </div>

          {/* Tarjeta inferior glassmorphic "¿Cómo usarlo?" con 3 columnas */}
          <div className="relative z-10 mt-8 rounded-2xl bg-[#2F1E10]/84 backdrop-blur-md border border-[#E5C185]/35 px-5 py-4 sm:px-6 sm:py-5 shadow-2xl">
            <div className="flex items-center gap-2.5 mb-4">
              <BookOpen className="w-5 h-5 text-[#F2D194] shrink-0" />
              <h3 className="font-serif text-base sm:text-[17px] font-bold text-white whitespace-nowrap">
                ¿Cómo usarlo?
              </h3>
              <div className="h-px flex-1 bg-[#E5C185]/30 ml-1" aria-hidden="true" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-0 sm:divide-x sm:divide-[#E5C185]/25">
              <div className="sm:px-3 flex flex-col items-center text-center gap-2.5">
                <span className="w-10 h-10 rounded-full bg-[#F5D8A8] text-[#2F1E10] flex items-center justify-center shrink-0 shadow-xs">
                  <User className="w-5 h-5" />
                </span>
                <p className="text-xs text-white/95 leading-snug">
                  Ingresa con tu cédula
                  <br />
                  y contraseña.
                </p>
              </div>

              <div className="sm:px-3 flex flex-col items-center text-center gap-2.5">
                <span className="w-10 h-10 rounded-full bg-[#F5D8A8] text-[#2F1E10] flex items-center justify-center shrink-0 shadow-xs">
                  <Phone className="w-5 h-5" />
                </span>
                <p className="text-xs text-white/95 leading-snug">
                  Mantén tu número
                  <br />
                  actualizado.
                </p>
              </div>

              <div className="sm:px-3 flex flex-col items-center text-center gap-2.5">
                <span className="w-10 h-10 rounded-full bg-[#F5D8A8] text-[#2F1E10] flex items-center justify-center shrink-0 shadow-xs">
                  <Leaf className="w-5 h-5" />
                </span>
                <p className="text-xs text-white/95 leading-snug">
                  Consulta la trazabilidad
                  <br />
                  de tus cultivos y ventas.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Columna Derecha (primero en móvil): Fondo crema cálido con hojas botánicas + barra de voz + formulario */}
        <section className="order-1 lg:order-2 relative bg-[#FBF7F0] flex flex-col justify-between px-4 py-5 sm:px-10 sm:py-7 overflow-hidden">
          <BotanicalBranchCorner className="pointer-events-none select-none absolute -top-10 -left-10 w-40 h-40 sm:w-52 sm:h-52 text-[#DECDB5]/70" />
          <BotanicalBranchCorner className="pointer-events-none select-none absolute -top-10 -right-10 w-40 h-40 sm:w-52 sm:h-52 text-[#DECDB5]/70 -scale-x-100" />
          <BotanicalBranchCorner className="pointer-events-none select-none absolute -bottom-10 -left-10 w-40 h-40 sm:w-52 sm:h-52 text-[#DECDB5]/70 -scale-y-100" />
          <BotanicalBranchCorner className="pointer-events-none select-none absolute -bottom-10 -right-10 w-40 h-40 sm:w-52 sm:h-52 text-[#DECDB5]/70 rotate-180" />

          {/* Barra superior compacta de marca (solo visible en móvil/tablet antes del formulario) + voz */}
          <div className="relative z-20 flex flex-col items-center gap-3">
            <div className="lg:hidden inline-flex items-center gap-2 rounded-full bg-[#241208] text-[#F0C987] px-4 py-1.5 text-xs font-serif font-bold shadow-sm">
              <CacaoPodOutlineIcon className="w-4 h-4 text-[#F0C987] shrink-0" />
              <span>Sistema de Gestión de Cacao – ADSO</span>
            </div>
            <VoiceAssistantBar
              variant="inline-light"
              currentScreenTitle={screenTitle}
              screenTextToRead={screenTextToRead}
            />
          </div>

          {/* Contenedor central de autenticación */}
          <div className="relative z-10 flex-1 flex items-center justify-center py-4 sm:py-6">
            <div className="w-full max-w-[420px]">
              <div className="text-center mb-4 sm:mb-5">
                <h2 className="font-serif text-2xl sm:text-[2.45rem] font-bold text-[#23140A] leading-tight tracking-tight">
                  {authMode === 'login'
                    ? 'Ingresar al sistema'
                    : authMode === 'register'
                    ? 'Crear cuenta'
                    : 'Recuperar contraseña'}
                </h2>
                <p className="text-xs sm:text-sm text-[#574536] mt-2 leading-relaxed">
                  {authMode === 'login' ? (
                    <>
                      Accede con tu cédula y contraseña,
                      <br />
                      o regístrate si aún no tienes cuenta.
                    </>
                  ) : authMode === 'register' ? (
                    'Completa los datos básicos para crear tu cuenta.'
                  ) : (
                    'Restablece tu clave de acceso con un código enviado a tu correo.'
                  )}
                </p>
              </div>

              {/* Pestañas unificadas en cápsula: Iniciar sesión / Crear cuenta */}
              <div className="grid grid-cols-2 rounded-full border border-[#E5D7C6] bg-[#FCF8F2] p-0.5 mb-5 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className={`py-2.5 px-4 rounded-full font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                    authMode === 'login'
                      ? 'bg-[#C46334] hover:bg-[#B2562A] text-white shadow-xs'
                      : 'text-[#24150B] hover:bg-[#F4ECE1]/70'
                  }`}
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>Iniciar sesión</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className={`py-2.5 px-4 rounded-full font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                    authMode === 'register'
                      ? 'bg-[#C46334] hover:bg-[#B2562A] text-white shadow-xs'
                      : 'text-[#24150B] hover:bg-[#F4ECE1]/70'
                  }`}
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span>Crear cuenta</span>
                </button>
              </div>

              {/* Tarjeta blanca del formulario */}
              <div className="bg-white rounded-2xl border border-[#EFE6DA] p-6 sm:p-7 shadow-[0_14px_34px_-10px_rgba(44,26,17,0.12)]">
                {authMode === 'login' && (
                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div>
                      <h3 className="text-lg font-bold text-[#23140A] flex items-center gap-2 leading-snug">
                        <User className="w-5 h-5 text-[#2C1A11] shrink-0" />
                        <span>Ingreso</span>
                      </h3>
                      <p className="text-[#6B5A4C] text-xs mt-1 leading-normal">
                        Solo necesitas tu cédula y contraseña.
                      </p>
                    </div>

                    {loginError && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                        {loginError}
                      </div>
                    )}

                    <div>
                      <label htmlFor="login-cedula" className="block text-[13px] font-bold text-[#24150B] mb-1.5">
                        Cédula
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#7D6B5A]">
                          <User className="w-4 h-4" />
                        </div>
                        <input
                          id="login-cedula"
                          type="text"
                          value={loginCedula}
                          onChange={(e) => setLoginCedula(e.target.value)}
                          onFocus={() => setFocusedCedulaField('login')}
                          onBlur={() => setFocusedCedulaField((prev) => (prev === 'login' ? null : prev))}
                          aria-describedby={focusedCedulaField === 'login' ? 'login-cedula-hint' : undefined}
                          placeholder="Ej: 1098765432"
                          className={`${loginInputClass} pl-10 pr-4`}
                          disabled={loginLoading}
                        />
                      </div>
                      {focusedCedulaField === 'login' && (
                        <div
                          id="login-cedula-hint"
                          role="status"
                          className="mt-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-[#6B3E12] text-xs font-semibold flex items-center gap-2 animate-fadeIn"
                        >
                          <Info className="w-3.5 h-3.5 text-[#C46334] shrink-0" />
                          <span>Ingresa tu cédula sin puntos ni espacios.</span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label htmlFor="login-password" className="block text-[13px] font-bold text-[#24150B] mb-1.5">
                        Contraseña
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#7D6B5A]">
                          <Lock className="w-4 h-4" />
                        </div>
                        <input
                          id="login-password"
                          type={showLoginPassword ? 'text' : 'password'}
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="••••••••••"
                          className={`${loginInputClass} pl-10 pr-11`}
                          disabled={loginLoading}
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword(!showLoginPassword)}
                          aria-label={showLoginPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#6B5A4C] hover:text-[#23140A] cursor-pointer"
                        >
                          {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <div className="mt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setAuthMode('recover')}
                          className="text-xs font-semibold text-[#B34D22] hover:text-[#8E3814] underline underline-offset-2 cursor-pointer"
                        >
                          ¿Olvidó su contraseña?
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loginLoading}
                      className="w-full py-3 px-5 rounded-xl bg-[#253B1E] hover:bg-[#1C2F16] disabled:opacity-60 text-white font-semibold text-sm sm:text-[15px] flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                    >
                      {!loginLoading && <LogIn className="w-4 h-4 shrink-0" />}
                      <span>{loginLoading ? 'Verificando...' : 'Iniciar sesión'}</span>
                    </button>
                  </form>
                )}

                {authMode === 'register' && (
                  <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                    <div>
                      <h3 className="text-lg font-bold text-[#23140A] flex items-center gap-2 leading-snug">
                        <UserCheck className="w-5 h-5 text-[#253B1E] shrink-0" />
                        <span>Registro</span>
                      </h3>
                      <p className="text-[#6B5A4C] text-xs mt-1 leading-normal">
                        Completa los datos básicos para crear tu cuenta.
                      </p>
                    </div>

                    {regError && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                        {regError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-nombre" className="block text-xs font-bold text-[#24150B] mb-1">
                          Nombre completo
                        </label>
                        <input
                          id="reg-nombre"
                          type="text"
                          value={regNombre}
                          onChange={(e) => setRegNombre(e.target.value)}
                          placeholder="Ej: Carlos Alberto Restrepo"
                          className={`${registerInputClass} px-3.5`}
                          disabled={regLoading}
                        />
                      </div>
                      <div>
                        <label htmlFor="reg-cedula" className="block text-xs font-bold text-[#24150B] mb-1">
                          Cédula
                        </label>
                        <input
                          id="reg-cedula"
                          type="text"
                          value={regCedula}
                          onChange={(e) => setRegCedula(e.target.value)}
                          onFocus={() => setFocusedCedulaField('register')}
                          onBlur={() => setFocusedCedulaField((prev) => (prev === 'register' ? null : prev))}
                          aria-describedby={focusedCedulaField === 'register' ? 'reg-cedula-hint' : undefined}
                          placeholder="Ej: 91234567"
                          className={`${registerInputClass} px-3.5`}
                          disabled={regLoading}
                        />
                      </div>
                      {focusedCedulaField === 'register' && (
                        <div
                          id="reg-cedula-hint"
                          role="status"
                          className="sm:col-span-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-[#6B3E12] text-xs font-semibold flex items-center gap-2 animate-fadeIn"
                        >
                          <Info className="w-3.5 h-3.5 text-[#C46334] shrink-0" />
                          <span>Ingresa tu cédula sin puntos ni espacios.</span>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-celular" className="block text-xs font-bold text-[#24150B] mb-1">
                          Celular / WhatsApp
                        </label>
                        <input
                          id="reg-celular"
                          type="text"
                          value={regCelular}
                          onChange={(e) => setRegCelular(e.target.value)}
                          placeholder="Ej: 311 234 5678"
                          className={`${registerInputClass} px-3.5`}
                          disabled={regLoading}
                        />
                      </div>
                      <div>
                        <label htmlFor="reg-finca" className="block text-xs font-bold text-[#24150B] mb-1">
                          Nombre de la finca
                        </label>
                        <input
                          id="reg-finca"
                          type="text"
                          value={regNombreFinca}
                          onChange={(e) => setRegNombreFinca(e.target.value)}
                          placeholder="Ej: Finca San José"
                          className={`${registerInputClass} px-3.5`}
                          disabled={regLoading}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="reg-correo" className="block text-xs font-bold text-[#24150B] mb-1">
                        Correo electrónico
                      </label>
                      <input
                        id="reg-correo"
                        type="email"
                        value={regCorreo}
                        onChange={(e) => setRegCorreo(e.target.value)}
                        placeholder="Ej: productor@correo.com"
                        className={`${registerInputClass} px-3.5`}
                        disabled={regLoading}
                      />
                    </div>

                    <div>
                      <label htmlFor="reg-password" className="block text-xs font-bold text-[#24150B] mb-1">
                        Contraseña
                      </label>
                      <div className="relative">
                        <input
                          id="reg-password"
                          type={showRegPassword ? 'text' : 'password'}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Mínimo 8 caracteres y 1 mayúscula"
                          className={`${registerInputClass} pl-3.5 pr-11`}
                          disabled={regLoading}
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword(!showRegPassword)}
                          aria-label={showRegPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#6B5A4C] hover:text-[#23140A] cursor-pointer"
                        >
                          {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="reg-confirm-password" className="block text-xs font-bold text-[#24150B] mb-1">
                        Confirmar contraseña
                      </label>
                      <div className="relative">
                        <input
                          id="reg-confirm-password"
                          type={showRegConfirmPassword ? 'text' : 'password'}
                          value={regConfirmPassword}
                          onChange={(e) => setRegConfirmPassword(e.target.value)}
                          placeholder="Vuelve a escribir tu contraseña"
                          className={`${registerInputClass} pl-3.5 pr-11`}
                          disabled={regLoading}
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegConfirmPassword((prev) => !prev)}
                          aria-label={showRegConfirmPassword ? 'Ocultar confirmación de contraseña' : 'Mostrar confirmación de contraseña'}
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#6B5A4C] hover:text-[#23140A] cursor-pointer"
                        >
                          {showRegConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {regConfirmPassword.length > 0 && (
                        <p
                          className={`mt-1.5 text-xs font-semibold ${
                            regPassword === regConfirmPassword ? 'text-[#005F3C]' : 'text-rose-700'
                          }`}
                        >
                          {regPassword === regConfirmPassword
                            ? 'Las contraseñas coinciden.'
                            : 'Las contraseñas no coinciden.'}
                        </p>
                      )}
                      <PasswordStrengthMeter password={regPassword} />
                    </div>

                    <button
                      type="submit"
                      disabled={regLoading}
                      className="w-full py-3 px-5 rounded-xl bg-[#253B1E] hover:bg-[#1C2F16] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                    >
                      {!regLoading && <UserPlus className="w-4 h-4 shrink-0" />}
                      <span>{regLoading ? 'Creando cuenta...' : 'Crear cuenta'}</span>
                    </button>
                  </form>
                )}

                {authMode === 'recover' && (
                  <form onSubmit={handleRecoverSubmit} className="space-y-3.5">
                    <div>
                      <h3 className="text-lg font-bold text-[#23140A] flex items-center gap-2 leading-snug">
                        <KeyRound className="w-5 h-5 text-[#C46334] shrink-0" />
                        <span>Olvidó contraseña</span>
                      </h3>
                      <p className="text-[#6B5A4C] text-xs mt-1 leading-normal">
                        {recStep === 'request'
                          ? 'Te enviaremos un código temporal de 6 dígitos a tu correo registrado.'
                          : 'Ingresa el código recibido en tu correo y define tu nueva contraseña.'}
                      </p>
                    </div>

                    {recMessage && (
                      <div
                        className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                          recMessage.type === 'ok'
                            ? 'bg-emerald-50 border-emerald-300 text-[#005F3C]'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                        }`}
                      >
                        {recMessage.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                        <span>{recMessage.text}</span>
                      </div>
                    )}

                    <div>
                      <label htmlFor="rec-cedula" className="block text-xs font-bold text-[#24150B] mb-1">
                        Cédula registrada
                      </label>
                      <input
                        id="rec-cedula"
                        type="text"
                        value={recCedula}
                        onChange={(e) => setRecCedula(e.target.value)}
                        onFocus={() => setFocusedCedulaField('recover')}
                        onBlur={() => setFocusedCedulaField((prev) => (prev === 'recover' ? null : prev))}
                        aria-describedby={focusedCedulaField === 'recover' && recStep === 'request' ? 'rec-cedula-hint' : undefined}
                        placeholder="Ej: 1098765432"
                        className={`${loginInputClass} px-3.5`}
                        disabled={recLoading || recStep === 'confirm'}
                      />
                      {focusedCedulaField === 'recover' && recStep === 'request' && (
                        <div
                          id="rec-cedula-hint"
                          role="status"
                          className="mt-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-[#6B3E12] text-xs font-semibold flex items-center gap-2 animate-fadeIn"
                        >
                          <Info className="w-3.5 h-3.5 text-[#C46334] shrink-0" />
                          <span>Ingresa tu cédula sin puntos ni espacios.</span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#24150B] mb-1">
                        Correo electrónico registrado
                      </label>
                      <input
                        type="email"
                        value={recCorreo}
                        onChange={(e) => setRecCorreo(e.target.value)}
                        placeholder="Ej: productor@correo.com"
                        className={`${loginInputClass} px-3.5`}
                        disabled={recLoading || recStep === 'confirm'}
                      />
                    </div>

                    {recStep === 'confirm' && (
                      <>
                        <div>
                          <label className="block text-xs font-bold text-[#24150B] mb-1">
                            Código de verificación (6 dígitos)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={recCodigo}
                            onChange={(e) => setRecCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="Ej: 482910"
                            className={`${loginInputClass} px-3.5 tracking-widest`}
                            disabled={recLoading}
                          />
                        </div>

                        <div>
                          <label htmlFor="rec-new-password" className="block text-xs font-bold text-[#24150B] mb-1">
                            Nueva contraseña
                          </label>
                          <div className="relative">
                            <input
                              id="rec-new-password"
                              type={showRecNewPassword ? 'text' : 'password'}
                              value={recNewPassword}
                              onChange={(e) => setRecNewPassword(e.target.value)}
                              placeholder="Mínimo 8 caracteres y 1 mayúscula"
                              className={`${loginInputClass} pl-3.5 pr-11`}
                              disabled={recLoading}
                            />
                            <button
                              type="button"
                              onClick={() => setShowRecNewPassword((prev) => !prev)}
                              aria-label={showRecNewPassword ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'}
                              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#6B5A4C] hover:text-[#23140A] cursor-pointer"
                            >
                              {showRecNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label htmlFor="rec-confirm-password" className="block text-xs font-bold text-[#24150B] mb-1">
                            Confirmar nueva contraseña
                          </label>
                          <div className="relative">
                            <input
                              id="rec-confirm-password"
                              type={showRecConfirmPassword ? 'text' : 'password'}
                              value={recConfirmPassword}
                              onChange={(e) => setRecConfirmPassword(e.target.value)}
                              placeholder="Vuelve a escribir tu nueva contraseña"
                              className={`${loginInputClass} pl-3.5 pr-11`}
                              disabled={recLoading}
                            />
                            <button
                              type="button"
                              onClick={() => setShowRecConfirmPassword((prev) => !prev)}
                              aria-label={showRecConfirmPassword ? 'Ocultar confirmación de contraseña' : 'Mostrar confirmación de contraseña'}
                              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#6B5A4C] hover:text-[#23140A] cursor-pointer"
                            >
                              {showRecConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                          {recConfirmPassword.length > 0 && (
                            <p
                              className={`mt-1.5 text-xs font-semibold ${
                                recNewPassword.trim() === recConfirmPassword.trim()
                                  ? 'text-[#005F3C]'
                                  : 'text-rose-700'
                              }`}
                            >
                              {recNewPassword.trim() === recConfirmPassword.trim()
                                ? 'Las contraseñas coinciden.'
                                : 'Las contraseñas no coinciden.'}
                            </p>
                          )}
                          <PasswordStrengthMeter password={recNewPassword} />
                        </div>
                      </>
                    )}

                    <div className="flex items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (recStep === 'confirm') {
                            setRecStep('request');
                            setRecCodigo('');
                            setRecNewPassword('');
                            setRecConfirmPassword('');
                            setShowRecNewPassword(false);
                            setShowRecConfirmPassword(false);
                            setRecMessage(null);
                          } else {
                            setAuthMode('login');
                          }
                        }}
                        className="px-4 py-2.5 rounded-xl bg-[#FAF6F0] hover:bg-[#EFE6D8] border border-[#E6DDD0] text-[#24150B] font-bold text-xs cursor-pointer transition-colors"
                      >
                        {recStep === 'confirm' ? 'Cambiar datos' : 'Volver'}
                      </button>
                      <button
                        type="submit"
                        disabled={recLoading}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-[#253B1E] hover:bg-[#1C2F16] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                      >
                        <span>
                          {recLoading
                            ? 'Procesando...'
                            : recStep === 'request'
                              ? 'Enviar código al correo'
                              : 'Restablecer contraseña'}
                        </span>
                        {!recLoading && <ArrowRight className="w-4 h-4" />}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>

          <div className="h-2 shrink-0" aria-hidden="true" />
        </section>
      </div>

      {/* Pie de página oscuro con marca ADSO y accesos informativos */}
      <footer className="bg-[#2D1A0E] text-[#E8DAC8] py-3.5 px-5 sm:px-8 shrink-0">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 text-center sm:text-left">
            <CacaoPodOutlineIcon className="w-6 h-6 text-[#E6C386] shrink-0" />
            <span className="hidden sm:inline-block h-4 w-px bg-white/20" aria-hidden="true" />
            <span className="text-[#E8DAC8]/95">
              Sistema de Gestión de Cacao ADSO © 2026 - Diseñado para Pequeños y Medianos Cacaoteros
            </span>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 text-[#E8DAC8]/95">
            <button
              type="button"
              onClick={() => setFooterModal('ayuda')}
              className="inline-flex items-center gap-1.5 hover:text-[#F0C987] transition-colors cursor-pointer"
            >
              <Info className="w-4 h-4 shrink-0" />
              <span>Ayuda</span>
            </button>
            <span className="h-3.5 w-px bg-white/20" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setFooterModal('seguridad')}
              className="inline-flex items-center gap-1.5 hover:text-[#F0C987] transition-colors cursor-pointer"
            >
              <Shield className="w-4 h-4 shrink-0" />
              <span>Seguridad</span>
            </button>
            <span className="h-3.5 w-px bg-white/20" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setFooterModal('accesibilidad')}
              className="inline-flex items-center gap-1.5 hover:text-[#F0C987] transition-colors cursor-pointer"
            >
              <Accessibility className="w-4 h-4 shrink-0" />
              <span>Accesibilidad</span>
            </button>
          </div>
        </div>
      </footer>

      {footerModalContent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-fadeIn"
          onClick={() => setFooterModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={footerModalContent.title}
            className="w-full max-w-md rounded-2xl border border-[#E5D7C6] bg-[#FBF7F0] p-6 text-[#24150B] shadow-2xl animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 mb-3">
              <h3 className="font-serif text-xl font-bold text-[#24150B]">{footerModalContent.title}</h3>
              <button
                type="button"
                onClick={() => setFooterModal(null)}
                aria-label="Cerrar ventana"
                className="rounded-lg p-1.5 text-[#574536] hover:bg-[#EFE6D8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#574536] leading-relaxed">{footerModalContent.body}</p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setFooterModal(null)}
                className="px-4 py-2 rounded-xl bg-[#253B1E] hover:bg-[#1C2F16] text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
