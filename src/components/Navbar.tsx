/**
 * Panel lateral izquierdo de navegación de módulos (Sidebar).
 * Sigue la estética café cacao oscuro con cápsula dorada para el módulo activo,
 * manteniendo soporte móvil mediante cajón deslizable (drawer).
 */
import React from 'react';
import {
  Home,
  Sprout,
  ShoppingBag,
  History,
  Wallet,
  UserCheck,
  Database,
  LogOut,
  Scale,
  X
} from 'lucide-react';
import { voiceAssistant } from '../services/voiceAssistant';
import { formatCOP } from '../utils/format';
import { ActiveTab, Usuario } from '../types';

export type { ActiveTab };

interface NavbarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  totalKilosInventario: number;
  cajaSaldoDia: number;
  currentUser?: Usuario | null;
  isAdmin?: boolean;
  onLogout?: () => void;
  calendarAlertCount?: number;
  onOpenHarvest?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const CacaoBrandLogo: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <svg
    viewBox="0 0 80 80"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="cacaoLeafGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#82B85B" />
        <stop offset="100%" stopColor="#355B24" />
      </linearGradient>
      <linearGradient id="cacaoRedPodGrad" x1="15%" y1="0%" x2="85%" y2="100%">
        <stop offset="0%" stopColor="#E65728" />
        <stop offset="55%" stopColor="#B83214" />
        <stop offset="100%" stopColor="#7A1D0B" />
      </linearGradient>
      <linearGradient id="cacaoGoldRindGrad" x1="20%" y1="0%" x2="80%" y2="100%">
        <stop offset="0%" stopColor="#FAD165" />
        <stop offset="50%" stopColor="#E59A24" />
        <stop offset="100%" stopColor="#B56510" />
      </linearGradient>
      <linearGradient id="cacaoCavityGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#5C2810" />
        <stop offset="100%" stopColor="#3A1607" />
      </linearGradient>
      <linearGradient id="cacaoBeanGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFF9EE" />
        <stop offset="65%" stopColor="#EFE0C6" />
        <stop offset="100%" stopColor="#D7BE98" />
      </linearGradient>
    </defs>

    {/* Hojas superiores de cacao */}
    <path
      d="M39 14C32 7 22 6 17 11c3 6 11 9 20 7"
      fill="url(#cacaoLeafGrad)"
      stroke="#A4D17A"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path d="M20 11.5c6 1.5 12 3.5 17 5.5" stroke="#CBE8A8" strokeWidth="1" strokeLinecap="round" opacity="0.7" />
    <path
      d="M41 14c6-6 15-7 20-3-3 6-10 9-18 7"
      fill="url(#cacaoLeafGrad)"
      stroke="#A4D17A"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />

    {/* Mazorca cerrada rojiza detrás a la izquierda */}
    <g transform="rotate(-14 27 44)">
      <path d="M27 16v3" stroke="#8C5A32" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M27 19c-7.5 4.2-12 12.2-12 22.5 0 9.4 4.5 17 12 21.5 7.5-4.5 12-12.1 12-21.5 0-10.3-4.5-18.3-12-22.5Z"
        fill="url(#cacaoRedPodGrad)"
        stroke="#F08A5D"
        strokeWidth="1.4"
      />
      {/* Surcos longitudinales de la mazorca cerrada */}
      <path d="M27 20v41" stroke="#F4A261" strokeWidth="1.1" opacity="0.55" />
      <path d="M27 21c-4 5.5-6 12.5-6 20.5 0 7.2 2 13.8 6 19.2" stroke="#6E1808" strokeWidth="1.2" opacity="0.6" />
      <path d="M27 21c4 5.5 6 12.5 6 20.5 0 7.2-2 13.8-6 19.2" stroke="#F4A261" strokeWidth="1.1" opacity="0.45" />
    </g>

    {/* Mazorca abierta dorada al frente a la derecha */}
    <g transform="rotate(8 47 45)">
      {/* Tallo */}
      <path d="M47 13.5v4" stroke="#9C6635" strokeWidth="2.4" strokeLinecap="round" />
      {/* Borde exterior rojizo/tostado */}
      <path
        d="M47 17c-9.8 5.2-15.5 15-15.5 26.5 0 10.2 5.6 18.8 15.5 23.8 9.9-5 15.5-13.6 15.5-23.8C62.5 32 56.8 22.2 47 17Z"
        fill="url(#cacaoGoldRindGrad)"
        stroke="#FFE08A"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Cavidad interna profunda */}
      <path
        d="M47 22.2c-6.8 4-10.4 11.2-10.4 20.6 0 7.8 3.6 14.3 10.4 18.2 6.8-3.9 10.4-10.4 10.4-18.2 0-9.4-3.6-16.6-10.4-20.6Z"
        fill="url(#cacaoCavityGrad)"
        stroke="#B56510"
        strokeWidth="1.1"
      />
      {/* Eje central de la placenta */}
      <path d="M47 24v35" stroke="#8C4A27" strokeWidth="1.3" strokeLinecap="round" />

      {/* Granos de cacao en pulpa blanca cremosa */}
      <ellipse cx="42.4" cy="28.5" rx="3.5" ry="2.3" transform="rotate(-18 42.4 28.5)" fill="url(#cacaoBeanGrad)" stroke="#C8A97E" strokeWidth="0.8" />
      <ellipse cx="51.6" cy="29.5" rx="3.5" ry="2.3" transform="rotate(16 51.6 29.5)" fill="url(#cacaoBeanGrad)" stroke="#C8A97E" strokeWidth="0.8" />

      <ellipse cx="41.6" cy="34.8" rx="4.2" ry="2.6" transform="rotate(-12 41.6 34.8)" fill="url(#cacaoBeanGrad)" stroke="#C8A97E" strokeWidth="0.8" />
      <ellipse cx="52.4" cy="35.8" rx="4.2" ry="2.6" transform="rotate(10 52.4 35.8)" fill="url(#cacaoBeanGrad)" stroke="#C8A97E" strokeWidth="0.8" />

      <ellipse cx="41.5" cy="41.4" rx="4.3" ry="2.7" transform="rotate(-5 41.5 41.4)" fill="url(#cacaoBeanGrad)" stroke="#C8A97E" strokeWidth="0.8" />
      <ellipse cx="52.5" cy="42.2" rx="4.3" ry="2.7" transform="rotate(6 52.5 42.2)" fill="url(#cacaoBeanGrad)" stroke="#C8A97E" strokeWidth="0.8" />

      <ellipse cx="42.2" cy="47.8" rx="3.8" ry="2.5" transform="rotate(8 42.2 47.8)" fill="url(#cacaoBeanGrad)" stroke="#C8A97E" strokeWidth="0.8" />
      <ellipse cx="51.8" cy="48.5" rx="3.8" ry="2.5" transform="rotate(-8 51.8 48.5)" fill="url(#cacaoBeanGrad)" stroke="#C8A97E" strokeWidth="0.8" />

      <ellipse cx="46.8" cy="54" rx="3.4" ry="2.2" fill="url(#cacaoBeanGrad)" stroke="#C8A97E" strokeWidth="0.8" />
    </g>
  </svg>
);

const SidebarBotanicalAccent: React.FC = () => (
  <svg
    viewBox="0 0 220 150"
    fill="none"
    className="pointer-events-none select-none w-full h-auto opacity-85"
    aria-hidden="true"
  >
    {/* Hojas verdes cálidas */}
    <path d="M-8 145C8 102 36 80 74 72c-6 36-28 62-66 76Z" fill="#3B5D2A" />
    <path d="M-4 142C20 116 44 96 68 78" stroke="#6E9A4E" strokeWidth="2" strokeLinecap="round" />
    <path d="M98 148c14-28 40-44 74-42-12 24-34 40-66 44Z" fill="#2E4C21" />
    <path d="M104 144c18-16 38-28 62-34" stroke="#5E8742" strokeWidth="1.8" strokeLinecap="round" />
    {/* Mazorca amarilla-dorada */}
    <path
      d="M52 80c-14 8-22 23-20 39 2 13 11 23 24 27 12-5 20-16 19-30-1-16-10-30-23-36Z"
      fill="#D98B2B"
      stroke="#F5C96B"
      strokeWidth="1.8"
    />
    <path d="M52 80c1 22 2 44 4 66" stroke="#F8D88A" strokeWidth="1.5" />
    <path d="M52 84c-8 12-11 26-8 42" stroke="#F5C96B" strokeWidth="1.3" />
    <path d="M53 84c8 11 12 24 10 41" stroke="#A85E12" strokeWidth="1.3" />
    {/* Mazorca rojiza-cacao */}
    <path
      d="M96 90c-13 6-20 19-19 34 1 12 9 21 21 25 11-5 19-15 19-28 0-14-9-26-21-31Z"
      fill="#9A361E"
      stroke="#DF7E4E"
      strokeWidth="1.8"
    />
    <path d="M96 90c0 19 1 39 2 59" stroke="#EA9D6E" strokeWidth="1.4" />
    <path d="M96 94c-7 10-10 22-8 36" stroke="#DF7E4E" strokeWidth="1.2" />
    <path d="M97 94c7 10 10 22 8 36" stroke="#681E0E" strokeWidth="1.2" />
  </svg>
);

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  totalKilosInventario,
  cajaSaldoDia,
  currentUser,
  isAdmin = false,
  onLogout,
  calendarAlertCount = 0,
  onOpenHarvest,
  mobileOpen = false,
  onCloseMobile
}) => {
  const handleTabClick = (tab: ActiveTab, label: string) => {
    setActiveTab(tab);
    if (tab === 'recoleccion') onOpenHarvest?.();
    onCloseMobile?.();
    voiceAssistant.speak(`Abriendo pestaña: ${label}`, false);
  };

  const navItems = [
    {
      id: 'dashboard' as ActiveTab,
      label: 'Inicio',
      tooltip: 'Resumen diario',
      icon: Home
    },
    {
      id: 'fincas' as ActiveTab,
      label: 'Fincas',
      tooltip: 'Terrenos y lotes',
      icon: Sprout
    },
    {
      id: 'recoleccion' as ActiveTab,
      label: 'Cosecha',
      tooltip: 'Baba y calendario',
      icon: ShoppingBag
    },
    {
      id: 'inventario' as ActiveTab,
      label: 'Historial',
      tooltip: `${totalKilosInventario} Kg registrados`,
      icon: History
    },
    {
      id: 'ventas_caja' as ActiveTab,
      label: 'Ventas y caja',
      tooltip: `Saldo en caja: ${formatCOP(cajaSaldoDia)}`,
      icon: Wallet
    },
    ...(isAdmin
      ? [
          {
            id: 'clientes' as ActiveTab,
            label: 'Clientes',
            tooltip: 'Productores registrados',
            icon: UserCheck
          },
          {
            id: 'configuracion' as ActiveTab,
            label: 'Base de datos',
            tooltip: 'Conexión del sistema',
            icon: Database
          }
        ]
      : [])
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#2B160A] via-[#241208] to-[#1B0D05] text-[#F6EBDC] border-r border-[#C99546]/35 shadow-[4px_0_24px_rgba(18,8,2,0.45)] relative overflow-hidden">
      {/* Botón cerrar solo en móvil */}
      {onCloseMobile && (
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Cerrar menú lateral"
          className="lg:hidden absolute top-3.5 right-3.5 z-20 p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#F6EBDC] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      {/* Encabezado de marca con ícono de mazorca de cacao */}
      <div className="px-5 pt-5 pb-4 flex flex-col items-center text-center border-b border-[#C99546]/25 shrink-0">
        <CacaoBrandLogo className="w-15 h-15 text-[#F2BE5C] drop-shadow-[0_2px_8px_rgba(242,190,92,0.28)]" />
        <h1 className="mt-2 font-serif text-[17px] leading-snug font-bold text-[#FBF2E3] tracking-tight">
          Sistema de Gestión
          <span className="block text-[#F3CA7A]">de Cacao – ADSO</span>
        </h1>
        {currentUser?.nombreFincaVereda && (
          <span className="mt-2 inline-flex max-w-full items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/8 border border-[#C99546]/30 text-[11px] font-semibold text-[#EAD5B5] truncate">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
            <span className="truncate">{currentUser.nombreFincaVereda}</span>
          </span>
        )}
      </div>

      {/* Lista vertical de módulos */}
      <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto px-3 pt-4 pb-3 space-y-1.5 relative z-10">
        <p className="px-3 pb-1 text-[10px] font-black uppercase tracking-[0.14em] text-[#C99546]/80">
          Módulos
        </p>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              type="button"
              title={item.tooltip}
              onClick={() => handleTabClick(item.id, item.label)}
              className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl text-left transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-r from-[#F9D07C] via-[#F2B54C] to-[#E59633] text-[#1E0F05] font-extrabold shadow-[0_6px_18px_-4px_rgba(242,181,76,0.55)]'
                  : 'text-[#F3E5D0] hover:bg-white/10 hover:text-white font-semibold'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-5 h-5 shrink-0 ${
                    isActive ? 'text-[#1E0F05] stroke-[2.4]' : 'text-[#EAB964]'
                  }`}
                />
                <span className="text-[15px] leading-tight truncate">{item.label}</span>
              </span>

              {item.id === 'recoleccion' && calendarAlertCount > 0 && (
                <span
                  className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] font-black shrink-0 ${
                    isActive ? 'bg-[#2B160A] text-[#F9D07C]' : 'bg-rose-600 text-white'
                  }`}
                  aria-label={`${calendarAlertCount} alertas del calendario`}
                  title={`${calendarAlertCount} alertas del calendario`}
                >
                  {calendarAlertCount > 99 ? '99+' : calendarAlertCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bloque inferior anclado: tarjeta de estado rápido + Cerrar sesión + acento botánico */}
      <div className="mt-auto shrink-0 relative z-10">
        <div className="mx-3 mb-2.5 p-3 rounded-2xl bg-[#160A03]/75 border border-[#C99546]/30 shadow-inner space-y-2">
          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-[#D8A85B]">
            Estado rápido
          </p>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-[#E8D5B7] font-semibold">
              <Scale className="w-3.5 h-3.5 text-[#F2BE5C] shrink-0" />
              Bodega
            </span>
            <span className="font-extrabold text-[#FFF3DC]">{totalKilosInventario} Kg</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs pt-1.5 border-t border-white/10">
            <span className="flex items-center gap-1.5 text-[#E8D5B7] font-semibold">
              <Wallet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              En caja
            </span>
            <span className="font-extrabold text-emerald-300 truncate">{formatCOP(cajaSaldoDia)}</span>
          </div>
        </div>

        {onLogout && (
          <div className="px-3 pb-2 pt-1.5 border-t border-[#C99546]/20">
            <button
              type="button"
              onClick={() => {
                onCloseMobile?.();
                voiceAssistant.speak('Cerrando sesión. Volviendo a la pantalla de ingreso.', true);
                onLogout();
              }}
              title="Cerrar la sesión actual y salir al Login"
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-[#E9D7BE] hover:bg-rose-950/65 hover:text-rose-100 font-semibold text-sm transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-[#EAB964] shrink-0" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        )}

        <div className="max-h-20 overflow-hidden opacity-75">
          <SidebarBotanicalAccent />
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Sidebar fijo visible en pantallas grandes (escritorio); el fondo acompaña toda la altura y el menú queda sticky */}
      <aside className="hidden lg:block w-56 xl:w-60 shrink-0 bg-gradient-to-b from-[#2B160A] via-[#241208] to-[#1B0D05] border-r border-[#C99546]/35">
        <div className="sticky top-0 h-[calc(100vh-54px)]">
          {sidebarContent}
        </div>
      </aside>

      {/* Cajón deslizable para móvil y tablet */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex bg-black/60 backdrop-blur-xs animate-fadeIn"
          onClick={onCloseMobile}
        >
          <aside
            className="w-64 max-w-[82vw] h-full"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
