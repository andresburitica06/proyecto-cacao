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
  fincasCount?: number;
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

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  totalKilosInventario,
  cajaSaldoDia,
  currentUser,
  fincasCount = 0,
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
    <div className="flex flex-col h-full bg-gradient-to-b from-[#231309] via-[#1D0F07] to-[#170C05] text-[#F6EBDC] border-r border-[#C99546]/20 shadow-[4px_0_24px_rgba(14,6,2,0.45)] relative overflow-hidden">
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
      <div className="px-5 pt-5 pb-4 flex flex-col items-center text-center border-b border-[#C99546]/18 shrink-0">
        <CacaoBrandLogo className="w-14 h-14 text-[#EAB964] drop-shadow-[0_2px_8px_rgba(234,185,100,0.22)]" />
        <h1 className="mt-2 font-serif text-[17px] leading-snug font-bold text-[#FBF2E3] tracking-tight">
          Sistema de Gestión
          <span className="block text-[#EFC676]">de Cacao – ADSO</span>
        </h1>
        {(fincasCount > 1 && !isAdmin ? `${fincasCount} fincas activas` : currentUser?.nombreFincaVereda) && (
          <span className="mt-2.5 inline-flex max-w-full items-center gap-1.5 px-3 py-1 rounded-full bg-white/7 border border-[#C99546]/22 text-xs font-semibold text-[#EAD5B5] truncate">
            <span className="w-1.5 h-1.5 rounded-full bg-[#6DB884] shrink-0" />
            <span className="truncate">
              {fincasCount > 1 && !isAdmin ? `${fincasCount} fincas activas` : currentUser?.nombreFincaVereda}
            </span>
          </span>
        )}
      </div>

      {/* Lista vertical de módulos */}
      <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto px-3 pt-4 pb-3 space-y-1 relative z-10">
        <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#B89362]/85">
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
              className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-left transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-r from-[#E38929] to-[#D4731A] text-[#FFF9F0] font-bold shadow-[0_6px_18px_-6px_rgba(227,137,41,0.55)]'
                  : 'text-[#EADAC4] hover:bg-white/8 hover:text-white font-medium'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    isActive ? 'text-[#FFF9F0] stroke-[2.2]' : 'text-[#CFA264]'
                  }`}
                />
                <span className="text-[14px] leading-tight truncate">{item.label}</span>
              </span>

              {item.id === 'recoleccion' && calendarAlertCount > 0 && (
                <span
                  className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold shrink-0 ${
                    isActive ? 'bg-[#2B160A]/85 text-[#FBE0A8]' : 'bg-[#B4534D] text-white'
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

      {/* Bloque inferior anclado: estado rápido + Cerrar sesión */}
      <div className="mt-auto shrink-0 relative z-10 border-t border-[#C99546]/18 bg-[#160B04]/60">
        <div className="px-4 py-3 space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#B89362]/85">
            Estado rápido
          </p>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-[#D8C3A5] font-medium">
              <Scale className="w-3.5 h-3.5 text-[#CFA264] shrink-0" />
              Bodega
            </span>
            <span className="font-bold text-[#FAF2E6]">{totalKilosInventario} Kg</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs pt-1.5 border-t border-white/8">
            <span className="flex items-center gap-1.5 text-[#D8C3A5] font-medium">
              <Wallet className="w-3.5 h-3.5 text-[#6DB884] shrink-0" />
              En caja
            </span>
            <span className="font-bold text-[#7FD199] truncate">{formatCOP(cajaSaldoDia)}</span>
          </div>
        </div>

        {onLogout && (
          <div className="px-3 pb-3 pt-1.5 border-t border-[#C99546]/15">
            <button
              type="button"
              onClick={() => {
                onCloseMobile?.();
                onLogout();
              }}
              title="Cerrar la sesión actual y salir al Login"
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#D8C3A5] hover:bg-white/8 hover:text-[#FFF3E0] font-medium text-[13px] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-[#CFA264] shrink-0" />
              <span>Cerrar sesión</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Sidebar fijo visible en pantallas grandes (escritorio); el fondo acompaña toda la altura y el menú queda sticky */}
      <aside className="hidden lg:block w-56 xl:w-60 shrink-0 bg-gradient-to-b from-[#231309] via-[#1D0F07] to-[#170C05] border-r border-[#C99546]/20">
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
