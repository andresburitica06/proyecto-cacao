/**
 * Componente raíz de la aplicación: Sistema de Gestión de Cacao - ADSO.
 * Centraliza el estado global de sesión, carga de datos desde la API MySQL,
 * navegación entre módulos, asistente de voz y operaciones CRUD del sistema.
 */

import { useState, useEffect, useMemo, useCallback } from 'react';
import { Accessibility, AlertCircle, CheckCircle2, ChevronDown, Info, LogOut, Menu, Shield, User, X } from 'lucide-react';
import { ActiveTab, Navbar } from './components/Navbar';
import { VoiceAssistantBar } from './components/VoiceAssistantBar';
import { voiceAssistant } from './services/voiceAssistant';
import { AuthView } from './components/AuthView';
import { DashboardView } from './components/DashboardView';
import { FincasView } from './components/FincasView';
import { RecoleccionViewClean as RecoleccionView } from './components/RecoleccionViewClean';
import { InventarioViewClean as InventarioView } from './components/InventarioViewClean';
import { VentasCajaView } from './components/VentasCajaView';
import { AdminClientsView } from './components/AdminClientsView';
import { DatabaseSetupView } from './components/DatabaseSetupView';
import { ProfileView } from './components/ProfileView';
import { CultivationCalendarView } from './components/CultivationCalendarView';
import { AsistenteCacaoChat } from './components/AsistenteCacaoChat';
import {
  createClienteComprador, createFinca, createMovimientoCaja, createRecoleccion,
  createVenta, createZona, fetchAdminClients, fetchFincas,
  fetchTodasCalendarioAlertas, fetchInventario, fetchMovimientosCaja, fetchRecolecciones, fetchVentas, fetchZonas,
  fetchClientesCompradores, resetUserPassword, updateFinca
} from './services/api';
import type { ApiUserProfile } from './services/api';
import {
  mapAdminClientRow, mapApiCaja, mapApiCliente, mapApiFinca,
  mapApiInventario, mapApiRecoleccion, mapApiVenta, mapApiZona, toApiFinca
} from './utils/mappers';

// Imágenes de fondo por módulo (Mockup)
import bgInicioImg from './assets/images/bg_inicio_cacao_1795612273947.jpg';
import bgFincasImg from './assets/images/bg_fincas_paisaje_1795612274632.jpg';
import bgCosechaImg from './assets/images/bg_cosecha_secado_1795612274971.jpg';
import bgHistorialesImg from './assets/images/bg_historiales_trabajo_1795612275384.jpg';
import bgVentasImg from './assets/images/bg_ventas_mula_1795612276046.jpg';

const MODULE_BACKGROUNDS: Record<string, { src: string; alt: string; position?: string }> = {
  dashboard:     { src: bgInicioImg,      alt: 'Mazorcas de cacao',         position: 'object-center' },
  fincas:        { src: bgFincasImg,      alt: 'Paisaje finca cacaotera',   position: 'object-[50%_35%]' },
  recoleccion:   { src: bgCosechaImg,     alt: 'Cosecha de cacao',          position: 'object-[50%_40%]' },
  inventario:    { src: bgHistorialesImg, alt: 'Trabajo en finca',          position: 'object-[50%_22%]' },
  ventas_caja:   { src: bgVentasImg,      alt: 'Venta de cacao',            position: 'object-[50%_28%]' },
  clientes:      { src: bgInicioImg,      alt: 'Panel administrativo',      position: 'object-center' },
  configuracion: { src: bgInicioImg,      alt: 'Base de datos',             position: 'object-center' },
  perfil:        { src: bgFincasImg,      alt: 'Perfil de usuario',         position: 'object-[50%_35%]' },
};

import { 
  Finca, 
  CalendarioCultivoAlerta,
  ZonaCultivo, 
  Recoleccion, 
  ProductoInventario, 
  Cliente, 
  Venta, 
  MovimientoCaja,
  Usuario
} from './types';

const profilePhotoStorageKey = (userId: string) => `cacao_profile_photo:${encodeURIComponent(userId)}`;

export default function App() {
  // La sesión dura mientras la pestaña esté abierta; sessionStorage se limpia al cerrarla
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    const token = sessionStorage.getItem('cacao_token');
    const saved = sessionStorage.getItem('cacao_user');
    return token && saved ? 'dashboard' : 'auth';
  });

  // Estado del usuario autenticado recuperado de sessionStorage
  const [currentUser, setCurrentUser] = useState<Usuario | null>(() => {
    const token = sessionStorage.getItem('cacao_token');
    const saved = sessionStorage.getItem('cacao_user');
    if (!saved || !token) return null;
    try {
      return JSON.parse(saved) as Usuario;
    } catch {
      sessionStorage.removeItem('cacao_user');
      sessionStorage.removeItem('cacao_token');
      return null;
    }
  });

  // Token JWT de autenticación y lista de usuarios para el panel admin
  const [authToken, setAuthToken] = useState(() => sessionStorage.getItem('cacao_token') || '');
  const [adminUsers, setAdminUsers] = useState<Usuario[]>([]);
  const [calendarAlerts, setCalendarAlerts] = useState<CalendarioCultivoAlerta[]>([]);
  const [calendarAlertsError, setCalendarAlertsError] = useState('');
  const [calendarRefreshKey, setCalendarRefreshKey] = useState(0);
  const [tomorrowNoticeDismissed, setTomorrowNoticeDismissed] = useState(false);
  const [footerModal, setFooterModal] = useState<'ayuda' | 'seguridad' | 'accesibilidad' | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [toastNotice, setToastNotice] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const showToast = useCallback((message: string, type: 'error' | 'success' = 'error') => {
    setToastNotice({ type, message });
  }, []);

  useEffect(() => {
    if (!toastNotice) return;
    const timer = window.setTimeout(() => setToastNotice(null), 5500);
    return () => window.clearTimeout(timer);
  }, [toastNotice]);

  // Estados principales del dominio cacaotero sincronizados con el backend
  const [fincas, setFincas] = useState<Finca[]>([]);
  const [zonas, setZonas] = useState<ZonaCultivo[]>([]);
  const [recolecciones, setRecolecciones] = useState<Recoleccion[]>([]);
  const [inventario, setInventario] = useState<ProductoInventario[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [caja, setCaja] = useState<MovimientoCaja[]>([]);

  // Banderas para abrir modales de acceso rápido directamente desde el Dashboard
  const [quickOpenSale, setQuickOpenSale] = useState(false);
  const [quickOpenExpense, setQuickOpenExpense] = useState(false);
  const [harvestView, setHarvestView] = useState<'registro' | 'calendario'>('registro');

  const currentUserId = currentUser?.id ?? null;
  const currentUserRole = currentUser?.rol ?? null;
  const currentUserName = currentUser?.nombreCompleto ?? '';

  // Persiste o elimina la información del usuario activo en la sesión de esta pestaña
  useEffect(() => {
    if (currentUser) {
      sessionStorage.setItem('cacao_user', JSON.stringify(currentUser));
    } else {
      sessionStorage.removeItem('cacao_user');
    }
  }, [currentUser]);

  // Persiste o elimina el token JWT en la sesión de esta pestaña
  useEffect(() => {
    if (authToken) {
      sessionStorage.setItem('cacao_token', authToken);
    } else {
      sessionStorage.removeItem('cacao_token');
    }
  }, [authToken]);

  // Escucha el evento global de sesión expirada/inválida para cerrar sesión automáticamente
  useEffect(() => {
    const handleInvalidSession = () => {
      setAuthToken('');
      setCurrentUser(null);
      setActiveTab('auth');
      sessionStorage.removeItem('cacao_token');
      sessionStorage.removeItem('cacao_user');
    };

    window.addEventListener('cacao-session-invalid', handleInvalidSession);
    return () => window.removeEventListener('cacao-session-invalid', handleInvalidSession);
  }, []);

  // Limpia claves antiguas de almacenamiento local al montar la aplicación
  useEffect(() => {
    localStorage.removeItem('cacao_token');
    localStorage.removeItem('cacao_user');
    localStorage.removeItem('cacao_recolecciones');
    Object.keys(localStorage)
      .filter((key) => key.startsWith('cacao_workspace:'))
      .forEach((key) => localStorage.removeItem(key));
  }, []);

  // Carga en paralelo fincas, zonas, recolecciones, inventario, clientes, ventas y caja desde MySQL.
  // Depende solo de authToken y currentUserId para no recargar todo al editar foto o perfil.
  useEffect(() => {
    if (!currentUserId || !authToken) {
      setFincas([]);
      return;
    }

    let cancelled = false;
    Promise.all([
      fetchFincas(authToken),
      fetchZonas(authToken),
      fetchRecolecciones(authToken),
      fetchInventario(authToken),
      fetchClientesCompradores(authToken),
      fetchVentas(authToken),
      fetchMovimientosCaja(authToken)
    ]).then(([fincasRows, zonasRows, recoleccionesRows, inventarioRows, clientesRows, ventasRows, cajaRows]) => {
      if (cancelled) return;
      setFincas(fincasRows.map((row) => mapApiFinca(row, currentUserName)));
      setZonas(zonasRows.map(mapApiZona));
      setRecolecciones(recoleccionesRows.map(mapApiRecoleccion));
      setInventario(inventarioRows.map(mapApiInventario));
      setClientes(clientesRows.map(mapApiCliente));
      setVentas(ventasRows.map((row) => mapApiVenta(row)));
      setCaja(cajaRows.map((row) => mapApiCaja(row)));
    }).catch((error) => {
      if (!cancelled && !(error instanceof Error && error.message.toLowerCase().includes('sesión inválida'))) {
        showToast(error instanceof Error ? error.message : 'No fue posible cargar los datos desde MySQL.');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [authToken, currentUserId]);

  // Carga en una sola petición todas las alertas del calendario para las fincas accesibles.
  useEffect(() => {
    if (!authToken || !currentUserId) {
      setCalendarAlerts([]);
      setCalendarAlertsError('');
      return;
    }

    let cancelled = false;
    fetchTodasCalendarioAlertas(authToken)
      .then((alerts) => {
        if (cancelled) return;
        setCalendarAlerts(alerts);
        setCalendarAlertsError('');
        setTomorrowNoticeDismissed(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setCalendarAlerts([]);
        setCalendarAlertsError(error instanceof Error ? error.message : 'No fue posible cargar las alertas del calendario.');
      });

    return () => { cancelled = true; };
  }, [authToken, calendarRefreshKey, currentUserId]);

  // Carga el directorio de productores únicamente cuando el usuario tiene rol de administrador
  useEffect(() => {
    if (!currentUserId || currentUserRole !== 'admin' || !authToken) {
      setAdminUsers([]);
      return;
    }

    let cancelled = false;
    fetchAdminClients(authToken)
      .then((rows) => {
        if (!cancelled) setAdminUsers(rows.map(mapAdminClientRow));
      })
      .catch(() => {
        if (!cancelled) setAdminUsers([]);
      });

    return () => {
      cancelled = true;
    };
  }, [authToken, currentUserId, currentUserRole]);

  // Manejadores de autenticación (inicio de sesión, registro y cierre de sesión)
  const handleLoginSuccess = (user: Usuario, token: string) => {
    setCurrentUser({
      ...user,
      fotoPerfil: localStorage.getItem(profilePhotoStorageKey(user.id)) || user.fotoPerfil
    });
    setAuthToken(token);
    setActiveTab('dashboard');
  };

  const handleRegisterSuccess = (newUser: Usuario, token: string) => {
    const fincaId = newUser.fincaId || `finca-${newUser.id}`;
    const userWithFinca = {
      ...newUser,
      fincaId,
      fotoPerfil: localStorage.getItem(profilePhotoStorageKey(newUser.id)) || newUser.fotoPerfil
    };
    setCurrentUser(userWithFinca);
    setAuthToken(token);
    setActiveTab('dashboard');
  };

  const handleLogout = () => {
    setShowLogoutConfirm(false);
    setCurrentUser(null);
    setAuthToken('');
    setFincas([]);
    setZonas([]);
    setRecolecciones([]);
    setInventario([]);
    setClientes([]);
    setVentas([]);
    setCaja([]);
    setActiveTab('auth');
  };

  const handleRequestLogout = () => {
    setUserMenuOpen(false);
    setShowLogoutConfirm(true);
  };

  const handleConfirmLogout = () => {
    voiceAssistant.speak('Cerrando sesión. Volviendo a la pantalla de ingreso.', true);
    handleLogout();
  };

  useEffect(() => {
    if (!showLogoutConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowLogoutConfirm(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showLogoutConfirm]);

  const handleProfileUpdated = (profile: ApiUserProfile) => {
    if (!currentUser) return;
    const updatedUser: Usuario = {
      ...currentUser,
      cedula: profile.cedula,
      nombreCompleto: profile.nombre_completo,
      celularWhatsApp: profile.telefono || '',
      correo: profile.correo || '',
      rol: profile.rol === 'admin' ? 'admin' : currentUser.rol,
      activo: profile.activo
    };
    setCurrentUser(updatedUser);
    sessionStorage.setItem('cacao_user', JSON.stringify(updatedUser));
  };

  const handleProfilePhotoUpdated = (photoUrl: string) => {
    if (!currentUser) return;
    const updatedUser: Usuario = { ...currentUser, fotoPerfil: photoUrl };
    setCurrentUser(updatedUser);
    localStorage.setItem(profilePhotoStorageKey(currentUser.id), photoUrl);
    sessionStorage.setItem('cacao_user', JSON.stringify(updatedUser));
  };

  const handleProfilePhotoRemoved = () => {
    if (!currentUser) return;
    const updatedUser: Usuario = { ...currentUser, fotoPerfil: undefined };
    setCurrentUser(updatedUser);
    localStorage.removeItem(profilePhotoStorageKey(currentUser.id));
    sessionStorage.setItem('cacao_user', JSON.stringify(updatedUser));
  };

  // Crea una nueva finca en la API y la agrega al inicio del estado local
  const handleAddFinca = async (newFincaData: Omit<Finca, 'id' | 'fechaRegistro'>) => {
    if (!authToken) return false;
    try {
      const row = await createFinca(authToken, toApiFinca(newFincaData));
      setFincas(prev => [mapApiFinca(row, currentUserName), ...prev]);
      return true;
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No fue posible guardar la finca.');
      return false;
    }
  };

  // Registra un nuevo lote o zona de cultivo en una finca
  const handleAddZona = async (newZonaData: Omit<ZonaCultivo, 'id'>) => {
    if (!authToken) return;
    try {
      const row = await createZona(authToken, newZonaData);
      setZonas(prev => [...prev, mapApiZona(row)]);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No fue posible guardar el lote.');
    }
  };

  // Registra una nueva recolección de cosecha en la API y actualiza el listado local
  const handleAddRecoleccion = async (newRecData: Omit<Recoleccion, 'id'>) => {
    if (!authToken) return;
    try {
      const row = await createRecoleccion(authToken, {
        fincaId: Number(newRecData.fincaId),
        zonaId: Number.isInteger(Number(newRecData.zonaId)) ? Number(newRecData.zonaId) : null,
        fecha: newRecData.fecha,
        kilosBaba: newRecData.kilosBaba,
        rendimientoEstimadoSeco: newRecData.rendimientoEstimadoSeco,
        kilosSecoObtenidos: newRecData.kilosSecoObtenidos,
        kilosMalEstado: newRecData.kilosMalEstado || 0,
        estadoProceso: newRecData.estadoProceso,
        tecnificada: false,
        jornalesUtilizados: newRecData.jornalesUtilizados,
        responsable: newRecData.responsable,
        notas: newRecData.notas
      });
      setRecolecciones(prev => [mapApiRecoleccion(row), ...(Array.isArray(prev) ? prev : [])]);
      const invRows = await fetchInventario(authToken);
      setInventario(invRows.map(mapApiInventario));
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No fue posible guardar la cosecha.');
    }
  };

  // Edita una finca en la API y actualiza el estado local con la respuesta
  const handleUpdateFinca = async (id: string, cambios: Omit<Finca, 'id' | 'fechaRegistro'>) => {
    if (!authToken) return;
    try {
      const row = await updateFinca(authToken, id, toApiFinca(cambios));
      setFincas(prev => prev.map(finca => finca.id === id ? mapApiFinca(row, cambios.propietario || currentUserName) : finca));
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No fue posible actualizar la finca.');
    }
  };

  // Permite al administrador restablecer la contraseña de un productor
  const handleResetUserPassword = async (userId: string, password: string): Promise<boolean> => {
    if (!authToken) return false;

    try {
      await resetUserPassword(authToken, userId, password);
      const rows = await fetchAdminClients(authToken);
      setAdminUsers(rows.map(mapAdminClientRow));
      showToast('Contraseña actualizada correctamente.', 'success');
      return true;
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No fue posible actualizar la contraseña.');
      return false;
    }
  };

  // Registra una venta, descuenta los kilos vendidos del inventario y genera el ingreso en caja si está pagada
  const handleAddVenta = async (ventaData: Omit<Venta, 'id'>) => {
    if (!authToken) return;
    try {
      const row = await createVenta(authToken, {
        fincaId: Number(ventaData.fincaId),
        clienteId: ventaData.clienteId.startsWith('cli-') ? null : Number(ventaData.clienteId),
        clienteNombre: ventaData.clienteNombre,
        tipoProducto: ventaData.tipoProducto,
        estadoCalidad: ventaData.estadoCalidad || 'buen_estado',
        kilosVendidos: ventaData.kilosVendidos,
        precioPorKg: ventaData.precioPorKg,
        metodoPago: ventaData.metodoPago,
        pagado: ventaData.pagado,
        fecha: ventaData.fecha,
        comprobanteNumero: ventaData.comprobanteNumero,
        ventaDirecta: Boolean(ventaData.ventaDirecta),
        notas: ventaData.notas
      });
      const newVenta = mapApiVenta(row, ventaData.ventaDirecta);
      setVentas(prev => [newVenta, ...prev]);
      if (!ventaData.ventaDirecta) {
        setInventario(prev => prev.map(item =>
          item.fincaId === ventaData.fincaId &&
          item.tipoProducto === ventaData.tipoProducto &&
          (item.estadoCalidad || 'buen_estado') === (ventaData.estadoCalidad || 'buen_estado')
            ? {
                ...item,
                cantidadKg: Math.max(0, item.cantidadKg - ventaData.kilosVendidos),
                cantidadVendidaKg: (item.cantidadVendidaKg || 0) + ventaData.kilosVendidos
              }
            : item
        ));
      }
      if (ventaData.pagado) {
        setCaja(prev => [{
          id: `caja-${row.id_venta}`,
          fincaId: ventaData.fincaId,
          fecha: ventaData.fecha,
          tipo: 'ingreso',
          concepto: ventaData.ventaDirecta
            ? `Venta directa ${ventaData.kilosVendidos} Kg Cacao`
            : `Venta ${ventaData.kilosVendidos} Kg Cacao`,
          monto: ventaData.totalVenta,
          categoria: 'venta_cacao',
          referenciaId: String(row.id_venta),
          registradoPor: currentUser?.nombreCompleto || 'Sistema'
        }, ...prev]);
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No fue posible registrar la venta.');
    }
  };

  // Registra un movimiento de ingreso o egreso en caja asociado a la finca activa
  const handleAddGastoCaja = async (movData: Omit<MovimientoCaja, 'id'>) => {
    if (!authToken) return;
    try {
      const fincaId = fincas[0]?.id;
      if (!fincaId) return;
      const row = await createMovimientoCaja(authToken, {
        fincaId: Number(fincaId),
        fecha: movData.fecha,
        tipo: movData.tipo,
        categoria: movData.categoria,
        concepto: movData.concepto,
        monto: movData.monto,
        referencia: movData.referenciaId
      });
      setCaja(prev => [mapApiCaja(row, movData.registradoPor), ...prev]);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No fue posible guardar el movimiento.');
    }
  };

  // Crea un nuevo cliente comprador en la API y lo añade al estado local
  const handleAddCliente = async (clienteData: Omit<Cliente, 'id'>) => {
    if (!authToken) return;
    try {
      const row = await createClienteComprador(authToken, {
        documento: clienteData.documento,
        nombre: clienteData.nombre,
        telefono: clienteData.telefono,
        tipoCliente: clienteData.tipoCliente,
        municipio: clienteData.municipio
      });
      setClientes(prev => [...prev, mapApiCliente(row)]);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'No fue posible guardar el cliente.');
    }
  };

  // Cada productor trabaja únicamente con su finca. El administrador conserva la vista global.
  const isAdmin = currentUserRole === 'admin';

  // Totales globales memoizados para evitar recálculos al cambiar de pestaña o abrir modales
  const totalKilosInventario = useMemo(() => {
    const kilosCosechasListas = recolecciones
      .filter((rec) => rec.estadoProceso === 'seco_listo')
      .reduce(
        (acc, curr) =>
          acc +
          (curr.kilosSecoObtenidos ?? curr.rendimientoEstimadoSeco ?? curr.kilosBaba ?? 0) +
          (curr.kilosMalEstado || 0),
        0
      );
    const kilosVendidosConfirmados = ventas
      .filter((v) => v.estadoVenta !== 'anulada' && !v.ventaDirecta)
      .reduce((acc, v) => acc + (v.kilosVendidos || 0), 0);
    return Math.max(0, Math.round((kilosCosechasListas - kilosVendidosConfirmados) * 10) / 10);
  }, [recolecciones, ventas]);

  const cajaSaldoDia = useMemo(() => {
    let saldo = 0;
    for (const mov of caja) {
      saldo += mov.tipo === 'ingreso' ? mov.monto : -mov.monto;
    }
    return saldo;
  }, [caja]);

  const tomorrowAlerts = useMemo(
    () =>
      calendarAlerts.filter(
        (alert) => alert.prioridad_alerta === 'manana' || Number(alert.dias_restantes) === 1
      ),
    [calendarAlerts]
  );

  // Textos para el asistente de voz por pestaña
  const screenTitles: Record<ActiveTab, { title: string; speech: string }> = {
    auth: {
      title: 'Pantalla de Autenticación (Login y Registro)',
      speech: 'Pantalla de ingreso y registro. Escribe tu número de cédula y tu contraseña para ingresar a administrar tu finca cacaotera, o selecciona registrarme para crear una cuenta nueva.'
    },
    dashboard: {
      title: 'Pantalla de Inicio / Dashboard Principal',
      speech: 'Página de inicio. Aquí ves los tres recuadros de kilos registrados, fincas y caja del día, más los cuatro botones grandes para registrar cosecha, ver el historial, registrar venta o caja diaria.'
    },
    perfil: {
      title: 'Perfil de usuario',
      speech: 'Consulta y actualiza tus datos personales, correo y teléfono. El rol y estado de la cuenta son de solo lectura.'
    },
    fincas: {
      title: 'Módulo de Fincas y Lotes de Cultivo',
      speech: 'Módulo de Fincas y Lotes. Muestra las tarjetas con el nombre del propietario, vereda y hectáreas de cacao. Puedes agregar nuevas fincas o lotes.'
    },
    recoleccion: {
      title: 'Módulo de Producción y Recolección Cosecha',
      speech: 'Módulo de Recolección. Formulario de cuatro pasos sencillos para ingresar los kilos cosechados en baba y calcular cuánto cacao seco obtendrás.'
    },
    inventario: {
      title: 'Módulo de Historial Cacaotero',
      speech: 'Módulo de Historial. Consulta los registros de cacao por finca y usa la calculadora para saber su valor total.'
    },
    ventas_caja: {
      title: 'Módulo de Ventas y Caja Diaria',
      speech: 'Módulo de Ventas y Caja Diaria. Registra a quién le vendiste cacao y el monto ingresará inmediatamente a tu caja del día.'
    },
    clientes: {
      title: 'Panel de Clientes Registrados',
      speech: 'Panel exclusivo del administrador. Aquí puedes consultar los datos y la actividad de cada productor registrado.'
    },
    configuracion: {
      title: 'Preparar Conexión de Base de Datos',
      speech: 'Panel exclusivo del administrador para preparar la conexión segura entre la aplicación y la base de datos.'
    }
  };

  const activeModuleLabels: Record<ActiveTab, string> = {
    auth: 'Acceso',
    dashboard: 'Inicio',
    perfil: 'Mi perfil',
    fincas: 'Fincas y lotes',
    recoleccion: 'Cosecha y calendario',
    inventario: 'Historial cacaotero',
    ventas_caja: 'Ventas y caja diaria',
    clientes: 'Productores',
    configuracion: 'Base de datos'
  };

  const todayFormatted = useMemo(() => {
    const raw = new Intl.DateTimeFormat('es-CO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    }).format(new Date());
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, []);

  // Renderizado Aislado e Independiente para Autenticación (Login / Registro)
  if (activeTab === 'auth' || !currentUser) {
    return (
      <div className="min-h-screen bg-[#FBF7F0] text-[#24150B] flex flex-col font-sans selection:bg-amber-200 selection:text-[#1C0D02]">
        <main className="flex-1 flex flex-col min-h-0">
          <AuthView
            currentUser={currentUser}
            onLoginSuccess={handleLoginSuccess}
            onRegisterSuccess={handleRegisterSuccess}
            onLogout={handleLogout}
            screenTitle={screenTitles.auth.title}
            screenTextToRead={screenTitles.auth.speech}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#1C0D02] text-stone-900 flex flex-col font-sans selection:bg-amber-300 selection:text-amber-950">
      {/* Cuadrícula principal: Panel lateral izquierdo + Área principal con fondo, cabecera flotante y contenido */}
      <div className="flex-1 flex min-w-0">
        {/* 1. Panel Lateral Izquierdo de Módulos */}
        <Navbar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          totalKilosInventario={totalKilosInventario}
          cajaSaldoDia={cajaSaldoDia}
          currentUser={currentUser}
          fincasCount={fincas.length}
          isAdmin={isAdmin}
          onLogout={handleRequestLogout}
          calendarAlertCount={calendarAlerts.length}
          onOpenHarvest={() => setHarvestView('registro')}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        {/* 2. Columna Derecha: Fondo fotográfico nítido (sin estiramiento ni blur) + Cabecera flotante + Contenido */}
        <div className="flex-1 min-w-0 relative overflow-x-clip flex flex-col bg-[#1C0D02]">
          <div aria-hidden="true" className="pointer-events-none select-none absolute inset-0 overflow-clip">
            <div className="sticky top-0 h-screen w-full overflow-hidden">
              <img
                src={MODULE_BACKGROUNDS[activeTab]?.src || bgInicioImg}
                alt={MODULE_BACKGROUNDS[activeTab]?.alt || ''}
                decoding="async"
                fetchPriority="high"
                className={`w-full h-full object-cover ${MODULE_BACKGROUNDS[activeTab]?.position || 'object-center'} scale-[1.03] blur-[2px] contrast-[1.02] saturate-[0.76] brightness-[0.72]`}
              />
              {/* Velo espresso cálido y uniforme: reduce el ruido visual del fondo para que las tarjetas respiren */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(22, 12, 5, 0.56) 0%, rgba(24, 13, 6, 0.48) 50%, rgba(18, 9, 4, 0.64) 100%)'
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 80% 74% at 50% 48%, rgba(22, 12, 5, 0.28) 0%, rgba(16, 8, 3, 0.24) 70%, rgba(14, 7, 2, 0.52) 100%)'
                }}
              />
            </div>
          </div>

          {/* Cabecera superior equilibrada: barra oscura refinada con contexto/fecha a la izquierda + voz unificada y usuario a la derecha */}
          <header className="relative z-30 w-full bg-[#221208]/95 backdrop-blur-md border-b border-[#C99546]/20 shadow-[0_4px_20px_-8px_rgba(12,5,1,0.7)]">
            <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Abrir menú de módulos"
                  className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#2F1A0E] hover:bg-[#3B2212] text-[#FAF2E6] border border-[#C99546]/30 text-xs sm:text-sm font-semibold shadow-sm cursor-pointer shrink-0"
                >
                  <Menu className="w-4 h-4 text-[#EAB964]" />
                  <span>Menú</span>
                </button>

                {/* Etiqueta compacta del módulo actual en móvil */}
                <span className="sm:hidden text-xs font-bold text-[#FFF4E0] truncate max-w-[120px]">
                  {activeModuleLabels[activeTab]}
                </span>

                {/* Píldora de contexto actual + fecha */}
                <div className="hidden sm:inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#2E1A0E]/90 border border-[#C99546]/25 text-[#F6EBDC]">
                  <span className="w-2 h-2 rounded-full bg-[#E59B3E] shrink-0" />
                  <span className="text-xs sm:text-[13px] font-bold text-[#FFF4E0] whitespace-nowrap">
                    {activeModuleLabels[activeTab]}
                  </span>
                  <span className="h-3.5 w-px bg-[#C99546]/30 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-medium text-[#DCC6A8] whitespace-nowrap">
                    {todayFormatted}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-1.5 sm:gap-2.5 ml-auto max-w-full">
                <VoiceAssistantBar
                  variant="floating-pills"
                  currentScreenTitle={screenTitles[activeTab].title}
                  screenTextToRead={screenTitles[activeTab].speech}
                />

                {/* Píldora limpia de usuario con desplegable a Perfil y Cerrar sesión */}
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen((open) => !open)}
                    aria-expanded={userMenuOpen}
                    aria-haspopup="menu"
                    title="Ver perfil u opciones de cuenta"
                    className="inline-flex items-center gap-1.5 sm:gap-2 pl-1.5 pr-2.5 sm:pr-3 py-1 rounded-full bg-[#2E1A0E]/95 hover:bg-[#3B2213] text-[#FAF2E6] border border-[#C99546]/25 text-xs sm:text-[13px] font-semibold transition-colors cursor-pointer"
                  >
                    {currentUser.fotoPerfil ? (
                      <img
                        src={currentUser.fotoPerfil}
                        alt=""
                        className="w-6 h-6 sm:w-7 sm:h-7 rounded-full border border-[#EAB964]/60 object-cover shrink-0"
                      />
                    ) : (
                      <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#F5E6CE] text-[#2B160A] flex items-center justify-center shrink-0">
                        <User className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </span>
                    )}
                    <span className="hidden xs:inline sm:inline max-w-[95px] sm:max-w-[180px] truncate">
                      {currentUser.nombreCompleto}
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 text-[#D8B27A] transition-transform shrink-0 ${userMenuOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {userMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-30"
                        onClick={() => setUserMenuOpen(false)}
                        aria-hidden="true"
                      />
                      <div
                        role="menu"
                        className="absolute right-0 mt-2 w-60 rounded-2xl bg-[#2B160A] border border-[#C99546]/50 text-[#FAF2E6] shadow-2xl py-2 z-40 animate-fadeIn"
                      >
                        <div className="px-4 py-2 border-b border-[#C99546]/25">
                          <p className="text-sm font-extrabold text-[#FFF3DC] truncate">
                            {currentUser.nombreCompleto}
                          </p>
                          {currentUser.nombreFincaVereda && (
                            <p className="text-xs text-[#E4CFAF] truncate mt-0.5">
                              {currentUser.nombreFincaVereda}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setUserMenuOpen(false);
                            setActiveTab('perfil');
                          }}
                          className="w-full px-4 py-2.5 text-left text-sm font-semibold hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                        >
                          <User className="w-4 h-4 text-[#F2BE5C]" />
                          <span>Mi perfil</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleRequestLogout}
                          className="w-full px-4 py-2.5 text-left text-sm font-semibold text-rose-200 hover:bg-rose-950/60 flex items-center gap-2.5 cursor-pointer"
                        >
                          <LogOut className="w-4 h-4 text-rose-300" />
                          <span>Cerrar sesión</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </header>

          {/* 3. Área Principal de Contenido del Módulo */}
          <main className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 lg:px-8 pt-4 pb-20 sm:pb-12">

        {calendarAlertsError && (
          <div className="mb-4 rounded-xl border border-rose-300/80 bg-rose-50/95 px-4 py-3 text-sm font-medium text-rose-800 shadow-lg backdrop-blur-sm" role="alert">
            No se pudieron consultar las alertas del calendario: {calendarAlertsError}
          </div>
        )}
        {!tomorrowNoticeDismissed && tomorrowAlerts.length > 0 && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-2xl border border-amber-300 bg-[#FFF9E8]/95 px-4 py-3 text-amber-950 shadow-lg backdrop-blur-sm sm:px-5" role="status">
            <div className="min-w-0">
              <p className="font-black">Aviso de labores para mañana</p>
              <ul className="mt-1 space-y-1 text-sm">
                {tomorrowAlerts.slice(0, 3).map((alert) => (
                  <li key={`${alert.id_finca}-${alert.id_evento}`} className="break-words">
                    {alert.titulo}{alert.nombre_zona ? ` · ${alert.nombre_zona}` : ''} · {alert.finca_nombre}
                  </li>
                ))}
              </ul>
              {tomorrowAlerts.length > 3 && <p className="mt-1 text-sm">Y {tomorrowAlerts.length - 3} labor(es) más.</p>}
              <button
                type="button"
                onClick={() => {
                  setHarvestView('calendario');
                  setActiveTab('recoleccion');
                }}
                className="mt-2 inline-flex rounded font-bold underline decoration-amber-700 underline-offset-2 hover:text-amber-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-700"
              >
                Abrir calendario
              </button>
            </div>
            <button
              type="button"
              onClick={() => setTomorrowNoticeDismissed(true)}
              aria-label="Cerrar aviso"
              className="shrink-0 rounded-lg p-1 hover:bg-amber-200/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* Perfil del usuario autenticado */}
        {activeTab === 'perfil' && (
          <ProfileView
            token={authToken}
            userId={currentUser.id}
            fincas={fincas}
            onBack={() => setActiveTab('dashboard')}
            onUserUpdated={handleProfileUpdated}
            photoUrl={currentUser.fotoPerfil}
            onPhotoUpdated={handleProfilePhotoUpdated}
            onPhotoRemoved={handleProfilePhotoRemoved}
          />
        )}

        {activeTab === 'recoleccion' && (
          <div className="mb-4 flex flex-wrap gap-2 rounded-2xl border border-[#E5D7C3] bg-[#FBF7F0]/96 p-2 shadow-[0_6px_18px_-8px_rgba(18,9,3,0.35)]" role="tablist" aria-label="Secciones de cosecha">
            <button
              type="button"
              role="tab"
              aria-selected={harvestView === 'registro'}
              onClick={() => setHarvestView('registro')}
              className={`rounded-xl px-4 py-2 text-sm font-bold transition-colors cursor-pointer ${
                harvestView === 'registro' ? 'bg-[#224A2C] text-white shadow-2xs' : 'text-[#5C4430] hover:bg-[#F0E6D6]'
              }`}
            >
              Registrar cosecha
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={harvestView === 'calendario'}
              onClick={() => setHarvestView('calendario')}
              className={`rounded-xl px-4 py-2 text-sm font-bold transition-colors cursor-pointer ${
                harvestView === 'calendario' ? 'bg-[#224A2C] text-white shadow-2xs' : 'text-[#5C4430] hover:bg-[#F0E6D6]'
              }`}
            >
              Calendario Cultivo
              {calendarAlerts.length > 0 && (
                <span className="ml-2 inline-flex min-w-5 justify-center rounded-full bg-[#B4534D] px-1.5 py-0.5 text-[11px] font-bold text-white">
                  {calendarAlerts.length > 99 ? '99+' : calendarAlerts.length}
                </span>
              )}
            </button>
          </div>
        )}

        {activeTab === 'recoleccion' && harvestView === 'calendario' && (
          <CultivationCalendarView
            token={authToken}
            fincas={fincas}
            zonas={zonas}
            defaultFincaId={currentUser.fincaId}
            onCalendarChanged={() => setCalendarRefreshKey((key) => key + 1)}
          />
        )}

        {/* Módulo de inicio / resumen general */}
        {activeTab === 'dashboard' && (
          <DashboardView
            authToken={authToken}
            fincas={fincas}
            inventario={inventario}
            caja={caja}
            recolecciones={recolecciones}
            ventas={ventas}
            totalKilosInventario={totalKilosInventario}
            setActiveTab={setActiveTab}
            onOpenQuickHarvestModal={() => {
              setActiveTab('recoleccion');
            }}
            onOpenQuickSaleModal={() => {
              setActiveTab('ventas_caja');
              setQuickOpenSale(false);
              requestAnimationFrame(() => setQuickOpenSale(true));
            }}
            onOpenQuickExpenseModal={() => {
              setActiveTab('ventas_caja');
              setQuickOpenExpense(false);
              requestAnimationFrame(() => setQuickOpenExpense(true));
            }}
          />
        )}

        {/* Módulo de gestión de fincas y lotes de cultivo */}
        {activeTab === 'fincas' && (
          <FincasView
            fincas={fincas}
            zonas={zonas}
            onAddFinca={handleAddFinca}
            onUpdateFinca={handleUpdateFinca}
            defaultPropietario={currentUser?.nombreCompleto || ''}
            onAddZona={handleAddZona}
          />
        )}

        {/* Módulo de registro y seguimiento de recolecciones */}
        {activeTab === 'recoleccion' && harvestView === 'registro' && (
          <RecoleccionView
            fincas={fincas}
            zonas={zonas}
            onAddRecoleccion={handleAddRecoleccion}
            onGoToFincas={() => setActiveTab('fincas')}
            defaultResponsable={currentUser?.nombreCompleto || ''}
          />
        )}

        {/* Módulo de historial e inventario de cacao */}
        {activeTab === 'inventario' && (
          <InventarioView
            fincas={fincas}
            zonas={zonas}
            recolecciones={recolecciones}
            ventas={ventas}
          />
        )}

        {/* Módulo de ventas, compradores y movimientos de caja */}
        {activeTab === 'ventas_caja' && (
          <VentasCajaView
            authToken={authToken}
            fincas={fincas}
            clientes={clientes}
            ventas={ventas}
            recolecciones={recolecciones}
            caja={caja}
            onAddVenta={handleAddVenta}
            onAddGastoCaja={handleAddGastoCaja}
            onAddCliente={handleAddCliente}
            currentUserName={currentUser?.nombreCompleto || 'Propietario'}
            quickOpenSaleModal={quickOpenSale}
            quickOpenExpenseModal={quickOpenExpense}
          />
        )}

        {/* Paneles exclusivos para el rol administrador */}
        {activeTab === 'clientes' && isAdmin && (
          <AdminClientsView users={adminUsers} fincas={fincas} inventario={inventario} recolecciones={recolecciones} caja={caja} onResetPassword={handleResetUserPassword} />
        )}

        {activeTab === 'configuracion' && isAdmin && <DatabaseSetupView />}

          </main>
        </div>
      </div>

      {/* 4. Pie de página inferior de ancho completo acorde al diseño de referencia */}
      <footer className="relative z-20 bg-[#241208] text-[#EFE2CF] border-t border-[#C99546]/35 pt-3 pb-16 sm:py-3 px-4 sm:px-6 lg:pr-36 mt-auto shadow-[0_-4px_18px_rgba(18,8,2,0.35)]">
        <div className="w-full flex flex-col md:flex-row items-center justify-between gap-3 text-xs sm:text-[13px]">
          <div className="flex items-center gap-3 text-center md:text-left">
            <svg
              viewBox="0 0 48 48"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-7 h-7 text-[#F2BE5C] shrink-0"
              aria-hidden="true"
            >
              <path d="M20 7c-6.5 3.6-11 10.6-11 18.4 0 6.8 4.4 12.6 11 15.6 6.6-3 11-8.8 11-15.6C31 17.6 26.5 10.6 20 7Z" />
              <path d="M20 7v34" />
              <path d="M20 9.5c-3.5 4.4-5.5 10-5.5 16 0 5.6 2 10.9 5.5 15" />
              <path d="M20 9.5c3.5 4.4 5.5 10 5.5 16 0 5.6-2 10.9-5.5 15" />
              <path d="M28.5 15.5c5 2.5 8.5 7.4 8.5 13 0 4.6-2.7 8.8-7 11.2" />
              <path d="M31.5 17.5c1.8 3.2 2.7 7 2.4 11-0.2 3.3-1.2 6.3-2.9 8.8" />
              <path d="M20 4v3" />
              <path d="M20 6c2.5-2.5 6-3 9-1.5-1.5 2.8-4.8 4.2-8.2 3.4" />
            </svg>
            <span className="text-[#F5E9D6] font-medium">
              Sistema de Gestión de Cacao ADSO © 2026
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-[#EADAC2]">
            <button
              type="button"
              onClick={() => setFooterModal('ayuda')}
              className="inline-flex items-center gap-2 hover:text-[#F6CC78] transition-colors cursor-pointer"
            >
              <Info className="w-4 h-4 text-[#F2BE5C] shrink-0" />
              <span className="font-medium">Ayuda</span>
            </button>

            <span className="h-4 w-px bg-[#C99546]/35 shrink-0" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setFooterModal('seguridad')}
              className="inline-flex items-center gap-2 hover:text-[#F6CC78] transition-colors cursor-pointer"
            >
              <Shield className="w-4 h-4 text-[#F2BE5C] shrink-0" />
              <span className="font-medium">Seguridad</span>
            </button>

            <span className="h-4 w-px bg-[#C99546]/35 shrink-0" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setFooterModal('accesibilidad')}
              className="inline-flex items-center gap-2 hover:text-[#F6CC78] transition-colors cursor-pointer"
            >
              <Accessibility className="w-4 h-4 text-[#F2BE5C] shrink-0" />
              <span className="font-medium">Accesibilidad</span>
            </button>
          </div>
        </div>
      </footer>

      {footerModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 animate-fadeIn"
          onClick={() => setFooterModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-[#E6DDD0] bg-[#FAF6F0] p-6 text-[#2C1A11] shadow-2xl animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 mb-3">
              <h3 className="font-serif text-xl font-bold text-[#1C0D02]">
                {footerModal === 'ayuda'
                  ? 'Ayuda del sistema'
                  : footerModal === 'seguridad'
                  ? 'Seguridad de tus datos'
                  : 'Accesibilidad y ayuda por voz'}
              </h3>
              <button
                type="button"
                onClick={() => setFooterModal(null)}
                aria-label="Cerrar ventana"
                className="rounded-lg p-1.5 text-[#5C4A38] hover:bg-[#EFE6D8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#5C4A38] leading-relaxed">
              {footerModal === 'ayuda'
                ? 'Usa el panel lateral izquierdo para gestionar tus fincas, registrar cosechas, revisar el historial y llevar el control de ventas y caja. También puedes consultarle al Asistente de Cacao en el botón verde de la esquina inferior derecha.'
                : footerModal === 'seguridad'
                ? 'Tu sesión está protegida con acceso cifrado y solo tú puedes ver la información de tus fincas, cosechas, inventario y caja. Recuerda cerrar sesión si usas un equipo compartido.'
                : 'En la parte superior derecha tienes el botón "Escuchar pantalla" para oír en voz alta las instrucciones de cada módulo, cambiar entre voz lenta o normal y silenciar el audio cuando lo necesites.'}
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setFooterModal(null)}
                className="px-4 py-2 rounded-xl bg-[#224A2C] hover:bg-[#295A36] text-white text-xs font-bold cursor-pointer transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {toastNotice && (
        <div
          role={toastNotice.type === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className="fixed top-4 right-4 left-4 sm:left-auto z-[85] sm:max-w-md animate-scaleUp pointer-events-auto"
        >
          <div
            className={`flex items-start gap-3 rounded-2xl border px-4 py-3.5 shadow-[0_14px_34px_-10px_rgba(18,9,3,0.55)] backdrop-blur-md ${
              toastNotice.type === 'error'
                ? 'bg-[#FDF2F1]/98 border-[#E4A9A3] text-[#7A231D]'
                : 'bg-[#EEF6F0]/98 border-[#B5D4BE] text-[#184429]'
            }`}
          >
            {toastNotice.type === 'error' ? (
              <AlertCircle className="w-5 h-5 text-[#9E4540] shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-[#224A2C] shrink-0 mt-0.5" />
            )}
            <p className="text-xs sm:text-sm font-bold leading-snug flex-1">
              {toastNotice.message}
            </p>
            <button
              type="button"
              onClick={() => setToastNotice(null)}
              aria-label="Cerrar notificación"
              className="rounded-lg p-1 opacity-70 hover:opacity-100 hover:bg-black/5 cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {showLogoutConfirm && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn"
          onClick={() => setShowLogoutConfirm(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            className="w-full max-w-sm rounded-2xl border border-[#E5D7C3] bg-[#FCF8F2] p-6 text-[#241208] shadow-2xl animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5DFDD] text-[#9E4540]">
                  <LogOut className="w-5 h-5" />
                </span>
                <h3 id="logout-confirm-title" className="font-serif text-lg sm:text-xl font-bold text-[#241208] leading-snug">
                  ¿Seguro que quieres cerrar sesión?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                aria-label="Cancelar cierre de sesión"
                className="rounded-lg p-1.5 text-[#6A523D] hover:bg-[#EFE6D8] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-[#634B37] leading-relaxed">
              Saldrás de tu cuenta actual y tendrás que volver a ingresar con tu cédula y contraseña.
            </p>
            <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#DFD2BE] bg-white hover:bg-[#F5EFE4] text-[#4D3624] text-sm font-bold cursor-pointer transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#9E4540] hover:bg-[#B2504A] text-white text-sm font-bold cursor-pointer transition-colors shadow-2xs"
              >
                Sí, cerrar sesión
              </button>
            </div>
          </div>
        </div>
      )}

      <AsistenteCacaoChat
        token={authToken}
        fincas={fincas}
        defaultFincaId={currentUser.fincaId ? String(currentUser.fincaId) : null}
      />
    </div>
  );
}
