/**
 * Vista de ventas de cacao, caja diaria y directorio de clientes.
 * Permite registrar ventas (con ingreso automático a caja), registrar egresos/gastos,
 * administrar clientes compradores y generar tickets o facturas imprimibles en PDF.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Wallet, TrendingUp, Users, ArrowUpRight, ArrowDownRight, Plus, Printer, DollarSign, X, AlertCircle } from 'lucide-react';
import { Finca, Cliente, Venta, MovimientoCaja, TipoProductoCacao, MetodoPago, CategoriaGasto, EstadoCalidad, Recoleccion } from '../types';
import { formatCOP } from '../utils/format';
import {
  CATEGORIA_GASTO_LABELS,
  openExpensesPrintWindow,
  openInvoiceWindow,
  openSaleReceiptPrintWindow,
  openSalesHistoryPrintWindow
} from '../utils/printReports';
import { VoiceHelpButton } from './VoiceHelpButton';
import { voiceAssistant } from '../services/voiceAssistant';
import { backendConfigured, fetchCacaoMarketForecast } from '../services/api';

/** Propiedades esperadas por el componente VentasCajaView. */
interface VentasCajaViewProps {
  authToken?: string;
  fincas: Finca[];
  clientes: Cliente[];
  ventas: Venta[];
  recolecciones?: Recoleccion[];
  caja: MovimientoCaja[];
  onAddVenta: (venta: Omit<Venta, 'id'>) => void;
  onAddGastoCaja: (movimiento: Omit<MovimientoCaja, 'id'>) => void;
  onAddCliente: (cliente: Omit<Cliente, 'id'>) => void;
  currentUserName: string;
  quickOpenSaleModal?: boolean;
  quickOpenExpenseModal?: boolean;
}

export const VentasCajaView: React.FC<VentasCajaViewProps> = ({
  authToken,
  fincas,
  clientes,
  ventas,
  recolecciones = [],
  caja,
  onAddVenta,
  onAddGastoCaja,
  onAddCliente,
  currentUserName,
  quickOpenSaleModal = false,
  quickOpenExpenseModal = false
}) => {
  // Estados de navegación interna (3 secciones claras sin redundancia) y visibilidad de modales
  const [subTab, setSubTab] = useState<'ventas' | 'gastos' | 'clientes'>('ventas');
  const [showSaleModal, setShowSaleModal] = useState(quickOpenSaleModal);
  const [showExpenseModal, setShowExpenseModal] = useState(quickOpenExpenseModal);
  const [showAddClienteModal, setShowAddClienteModal] = useState(false);
  const [printedVentaTicket, setPrintedVentaTicket] = useState<Venta | null>(null);
  const [invoiceVenta, setInvoiceVenta] = useState<Venta | null>(null);

  // Estados del formulario de registro de venta
  const [modoVenta, setModoVenta] = useState<'bodega' | 'directa'>('bodega');
  const [clienteNombreSale, setClienteNombreSale] = useState<string>(clientes[0]?.nombre || '');
  const [fincaIdSale, setFincaIdSale] = useState<string>(fincas[0]?.id || '');
  const [selectedRecoleccionId, setSelectedRecoleccionId] = useState<string>('');
  const [kilosVendidos, setKilosVendidos] = useState<string>('');
  const [precioReferenciaHoy, setPrecioReferenciaHoy] = useState<number | null>(null);
  const [precioPorKg, setPrecioPorKg] = useState<string>('');
  const [estadoCalidadSale, setEstadoCalidadSale] = useState<EstadoCalidad>('buen_estado');
  const metodoPago: MetodoPago = 'efectivo';
  const [pagadoSale, setPagadoSale] = useState<boolean>(true);
  const [saleError, setSaleError] = useState<string>('');

  // Estados del formulario de registro de gasto/egreso en caja
  const [conceptoGasto, setConceptoGasto] = useState<string>('');
  const [montoGasto, setMontoGasto] = useState<string>('');
  const [categoriaGasto, setCategoriaGasto] = useState<CategoriaGasto>('pago_jornales');
  const [selectedJornalRecoleccionId, setSelectedJornalRecoleccionId] = useState<string>('');
  const [valorPorJornal, setValorPorJornal] = useState<string>('');

  // Estados del formulario para agregar un nuevo cliente/comprador
  const [nombreClienteNew, setNombreClienteNew] = useState('');
  const [docClienteNew, setDocClienteNew] = useState('');
  const [telClienteNew, setTelClienteNew] = useState('');
  const tipoClienteNew = 'cooperativa' as const;

  // Consulta el precio de referencia de hoy para sugerirlo en el formulario de venta
  useEffect(() => {
    if (!authToken || !backendConfigured) return;
    let cancelled = false;
    fetchCacaoMarketForecast(authToken, false)
      .then((data) => {
        if (cancelled || !data.precioReferenciaKgCop) return;
        const ref = Math.round(data.precioReferenciaKgCop);
        setPrecioReferenciaHoy(ref);
        setPrecioPorKg((prev) => (prev ? prev : String(ref)));
      })
      .catch(() => {
        // Si no hay conexión al mercado, el usuario puede escribir el precio manualmente
      });
    return () => {
      cancelled = true;
    };
  }, [authToken]);

  // Abre automáticamente el modal de venta cuando se solicita desde un acceso rápido externo
  useEffect(() => {
    if (quickOpenSaleModal) {
      setShowSaleModal(true);
    }
  }, [quickOpenSaleModal]);

  // Abre automáticamente el modal de gasto cuando se solicita desde un acceso rápido externo
  useEffect(() => {
    if (quickOpenExpenseModal) {
      setShowExpenseModal(true);
    }
  }, [quickOpenExpenseModal]);

  // Mantiene sincronizada la finca seleccionada cuando cargan las fincas
  useEffect(() => {
    if (!fincaIdSale && fincas[0]?.id) {
      setFincaIdSale(fincas[0].id);
    }
  }, [fincas, fincaIdSale]);

  // Cosechas registradas listas para venta de la finca elegida (más antiguas primero para descontar FIFO)
  const cosechasFincaListas = useMemo(
    () =>
      recolecciones
        .filter((r) => r.estadoProceso === 'seco_listo' && (!fincaIdSale || r.fincaId === fincaIdSale))
        .sort((a, b) => a.fecha.localeCompare(b.fecha) || Number(a.id) - Number(b.id)),
    [recolecciones, fincaIdSale]
  );

  // Disponibilidad por calidad y saldo restante por cada cosecha (descontando solo ventas de bodega)
  const { disponibleBuenEstado, disponibleMalEstado, cosechasDisponibles } = useMemo(() => {
    const ventasBodegaFinca = ventas.filter(
      (v) =>
        v.estadoVenta !== 'anulada' &&
        !v.ventaDirecta &&
        !(v.notas && /venta directa/i.test(v.notas)) &&
        (!fincaIdSale || v.fincaId === fincaIdSale)
    );
    let porDescontarBuen = ventasBodegaFinca
      .filter((v) => (v.estadoCalidad || 'buen_estado') === 'buen_estado')
      .reduce((acc, v) => acc + (v.kilosVendidos || 0), 0);
    let porDescontarMal = ventasBodegaFinca
      .filter((v) => v.estadoCalidad === 'mal_estado')
      .reduce((acc, v) => acc + (v.kilosVendidos || 0), 0);

    const conSaldo = cosechasFincaListas.map((r) => {
      const totalBuen = r.kilosSecoObtenidos ?? r.rendimientoEstimadoSeco ?? r.kilosBaba ?? 0;
      const totalMal = r.kilosMalEstado || 0;

      const usadoBuen = Math.min(totalBuen, porDescontarBuen);
      porDescontarBuen = Math.max(0, porDescontarBuen - usadoBuen);
      const restanteBuen = Math.max(0, Math.round((totalBuen - usadoBuen) * 10) / 10);

      const usadoMal = Math.min(totalMal, porDescontarMal);
      porDescontarMal = Math.max(0, porDescontarMal - usadoMal);
      const restanteMal = Math.max(0, Math.round((totalMal - usadoMal) * 10) / 10);

      return { rec: r, restanteBuen, restanteMal };
    });

    const soloPendientes = conSaldo
      .filter((item) => item.restanteBuen > 0 || item.restanteMal > 0)
      .reverse(); // Más recientes primero para el selector

    const dispBuen = Math.round(soloPendientes.reduce((acc, i) => acc + i.restanteBuen, 0) * 10) / 10;
    const dispMal = Math.round(soloPendientes.reduce((acc, i) => acc + i.restanteMal, 0) * 10) / 10;

    return {
      disponibleBuenEstado: dispBuen,
      disponibleMalEstado: dispMal,
      cosechasDisponibles: soloPendientes
    };
  }, [cosechasFincaListas, ventas, fincaIdSale]);

  // Cosecha elegida en el combo (si se eligió una específica con saldo pendiente)
  const selectedCosechaItem = useMemo(
    () => cosechasDisponibles.find((item) => item.rec.id === selectedRecoleccionId) || null,
    [cosechasDisponibles, selectedRecoleccionId]
  );

  // Mantiene válida la cosecha seleccionada cuando cambia la finca o las cosechas disponibles
  useEffect(() => {
    if (selectedRecoleccionId && !cosechasDisponibles.some((item) => item.rec.id === selectedRecoleccionId)) {
      setSelectedRecoleccionId('');
    }
  }, [cosechasDisponibles, selectedRecoleccionId]);

  // Si abre el modal y no hay kilos en bodega, cambia automáticamente a "Directo de la elba"
  useEffect(() => {
    if (showSaleModal && disponibleBuenEstado <= 0 && disponibleMalEstado <= 0) {
      setModoVenta('directa');
    }
  }, [showSaleModal, disponibleBuenEstado, disponibleMalEstado]);

  // Kilos máximos vendibles según la cosecha elegida (solo aplica en modo bodega)
  const kilosBuenParaVenta = selectedCosechaItem ? selectedCosechaItem.restanteBuen : disponibleBuenEstado;
  const kilosMalParaVenta = selectedCosechaItem ? selectedCosechaItem.restanteMal : disponibleMalEstado;

  const disponibleSeleccionado =
    estadoCalidadSale === 'mal_estado' ? kilosMalParaVenta : kilosBuenParaVenta;

  // En modo bodega, si la calidad elegida no tiene kilos pero la otra sí, cambia automáticamente
  useEffect(() => {
    if (modoVenta !== 'bodega') return;
    if (estadoCalidadSale === 'buen_estado' && kilosBuenParaVenta <= 0 && kilosMalParaVenta > 0) {
      setEstadoCalidadSale('mal_estado');
    } else if (estadoCalidadSale === 'mal_estado' && kilosMalParaVenta <= 0 && kilosBuenParaVenta > 0) {
      setEstadoCalidadSale('buen_estado');
    }
  }, [modoVenta, kilosBuenParaVenta, kilosMalParaVenta, estadoCalidadSale]);

  // Al elegir una cosecha específica o cambiar su calidad en modo bodega, prellena los kilos restantes
  useEffect(() => {
    if (modoVenta === 'bodega' && selectedCosechaItem) {
      setKilosVendidos(disponibleSeleccionado > 0 ? String(disponibleSeleccionado) : '');
    }
  }, [modoVenta, selectedCosechaItem, estadoCalidadSale, disponibleSeleccionado]);

  // Cálculo automático del total de la venta en pesos colombianos (COP)
  const kilosNum = parseFloat(kilosVendidos) || 0;
  const precioNum = parseFloat(precioPorKg) || 0;
  const totalVentaCOP = kilosNum * precioNum;
  const superaDisponible = modoVenta === 'bodega' && kilosNum > disponibleSeleccionado;

  // Totales acumulados de la caja diaria (ingresos, egresos y saldo neto)
  const ingresosCaja = caja.filter(c => c.tipo === 'ingreso').reduce((a, b) => a + b.monto, 0);
  const gastosRegistrados = useMemo(
    () => caja.filter(c => c.tipo === 'egreso').sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [caja]
  );
  const egresosCaja = gastosRegistrados.reduce((a, b) => a + b.monto, 0);
  const saldoNetoCaja = ingresosCaja - egresosCaja;

  // Valida y registra una nueva venta de cacao con comprobante generado y aviso por voz
  const handleRegisterSale = (e: React.FormEvent) => {
    e.preventDefault();
    setSaleError('');
    if (!fincaIdSale) {
      setSaleError('Selecciona una finca antes de registrar la venta.');
      return;
    }
    if (modoVenta === 'bodega' && disponibleSeleccionado <= 0) {
      setSaleError(`No tienes kilos en bodega en ${estadoCalidadSale === 'mal_estado' ? 'mal estado' : 'buen estado'}. Si lo llevaste directo de la elba, elige "Directo de la elba".`);
      return;
    }
    if (kilosNum <= 0 || precioNum <= 0) {
      setSaleError('Ingresa una cantidad de kilos y un precio por kilo mayores a 0.');
      return;
    }
    if (modoVenta === 'bodega' && kilosNum > disponibleSeleccionado) {
      setSaleError(`Solo tienes ${disponibleSeleccionado} Kg disponibles en bodega en ${estadoCalidadSale === 'mal_estado' ? 'mal estado' : 'buen estado'}.`);
      return;
    }

    const clienteNombre = clienteNombreSale.trim();
    const clienteObj = clientes.find(c => c.nombre.toLowerCase() === clienteNombre.toLowerCase());
    const tipoProductoVenta: TipoProductoCacao =
      estadoCalidadSale === 'mal_estado' ? 'cacao_seco_corriente' : 'cacao_seco_premium';
    const esDirecta = modoVenta === 'directa';
    const nuevaVenta: Omit<Venta, 'id'> = {
      clienteId: clienteObj?.id || `cli-venta-${Date.now()}`,
      clienteNombre,
      fincaId: fincaIdSale,
      fecha: new Date().toISOString().split('T')[0],
      tipoProducto: tipoProductoVenta,
      kilosVendidos: kilosNum,
      precioPorKg: precioNum,
      totalVenta: totalVentaCOP,
      estadoCalidad: estadoCalidadSale,
      estadoVenta: 'confirmada' as const,
      metodoPago: pagadoSale ? metodoPago : 'fiado_credito',
      pagado: pagadoSale,
      comprobanteNumero: `FAC-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`,
      ventaDirecta: esDirecta,
      notas: esDirecta ? 'Venta directa (bajado de la elba, sin pasar por bodega)' : undefined
    };

    onAddVenta(nuevaVenta);

    voiceAssistant.speak(
      pagadoSale
        ? `¡Venta registrada con éxito! Vendiste ${kilosNum} kilos por un valor de ${totalVentaCOP} pesos a ${clienteObj?.nombre || clienteNombre || 'cliente'}. El dinero ingresó automáticamente a la caja diaria.`
        : `¡Venta registrada como pendiente por cobrar! Vendiste ${kilosNum} kilos por ${totalVentaCOP} pesos a ${clienteObj?.nombre || clienteNombre || 'cliente'}.`
    );

    setKilosVendidos('');
    setPagadoSale(true);
    setSaleError('');
    setShowSaleModal(false);
  };

  // Recolecciones con jornales registrados para seleccionar en "Pago de Jornales"
  const recoleccionesConJornales = useMemo(
    () =>
      recolecciones
        .filter((r) => (r.jornalesUtilizados || 0) > 0)
        .sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [recolecciones]
  );

  const selectedJornalRecoleccion = useMemo(
    () => recoleccionesConJornales.find((r) => r.id === selectedJornalRecoleccionId) || null,
    [recoleccionesConJornales, selectedJornalRecoleccionId]
  );

  // Valida y registra un egreso (gasto) en la caja diaria con confirmación por voz
  const handleRegisterExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const monto = parseFloat(montoGasto) || 0;
    if (monto <= 0) return;

    onAddGastoCaja({
      fecha: new Date().toISOString().split('T')[0],
      tipo: 'egreso',
      concepto: conceptoGasto.trim() || 'Gasto registrado',
      monto,
      categoria: categoriaGasto,
      registradoPor: currentUserName
    });

    voiceAssistant.speak(`Gasto registrado por ${monto} pesos en concepto de ${conceptoGasto}.`);

    setConceptoGasto('');
    setMontoGasto('');
    setSelectedJornalRecoleccionId('');
    setValorPorJornal('');
    setShowExpenseModal(false);
  };

  // Crea un nuevo cliente/comprador en el directorio y limpia el formulario
  const handleCreateCliente = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombreClienteNew.trim()) return;

    onAddCliente({
      nombre: nombreClienteNew,
      documento: docClienteNew || 'N/A',
      telefono: telClienteNew || 'Sin teléfono',
      tipoCliente: tipoClienteNew,
      municipio: 'San Vicente de Chucurí'
    });

    voiceAssistant.speak(`Cliente ${nombreClienteNew} guardado en el directorio.`);
    setShowAddClienteModal(false);
    setNombreClienteNew('');
    setDocClienteNew('');
    setTelClienteNew('');
  };

  const totalPendienteCobro = useMemo(
    () =>
      ventas
        .filter((v) => v.estadoVenta !== 'anulada' && !v.pagado)
        .reduce((acc, v) => acc + (v.totalVenta || 0), 0),
    [ventas]
  );

  const metodoPagoLabel = (metodo: MetodoPago) =>
    metodo === 'transferencia'
      ? 'Transferencia'
      : metodo === 'fiado_credito'
        ? 'Fiado (por cobrar)'
        : 'Efectivo';

  const tipoClienteLabel = (tipo: Cliente['tipoCliente']) =>
    tipo === 'cooperativa'
      ? 'Cooperativa'
      : tipo === 'intermediario'
        ? 'Intermediario'
        : tipo === 'empresa_chocolate'
          ? 'Empresa chocolatera'
          : 'Particular';

  // Texto descriptivo leído por el botón de ayuda por voz del módulo
  const cajaAudioReadout = `Módulo de ventas y caja diaria. Te queda libre en caja ${saldoNetoCaja} pesos. Han entrado ${ingresosCaja} pesos por ventas y han salido ${egresosCaja} pesos en gastos. Usa el botón verde grande para registrar una venta o el botón rojo grande para anotar un gasto.`;

  return (
    <div className="space-y-4 sm:space-y-5 pb-12 animate-fadeIn">
      
      {/* 1. ENCABEZADO EDITORIAL CÁLIDO (ARMONIZADO CON INICIO Y PERFIL) */}
      <div className="rounded-2xl bg-[#FBF7F0]/96 border border-[#E5D7C3] px-5 py-4 sm:px-6 sm:py-5 shadow-[0_10px_28px_-12px_rgba(18,9,3,0.45)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <span className="inline-flex items-center bg-[#EFE2C6] text-[#6B5024] font-bold text-[11px] px-3 py-0.5 rounded-full uppercase tracking-wider">
            Tu dinero y ventas
          </span>
          <h2 className="text-2xl sm:text-[1.85rem] font-extrabold font-serif text-[#241208] flex items-center gap-2.5 leading-tight">
            <Wallet className="w-6 h-6 sm:w-7 sm:h-7 text-[#224A2C] shrink-0" />
            <span>Ventas y Caja Diaria</span>
          </h2>
          <p className="text-[#634B37] text-sm font-medium max-w-2xl">
            Anota tus ventas de cacao y los gastos de la finca para saber cuánta plata te queda libre.
          </p>
        </div>

        <VoiceHelpButton
          textToRead={cajaAudioReadout}
          label="Escuchar ayuda"
          size="md"
          className="shrink-0 !rounded-xl !bg-white/85 hover:!bg-white !border !border-[#DFD2BE] !text-[#3B2616] !shadow-2xs"
        />
      </div>

      {/* 2. DOS ACCIONES PRINCIPALES REFINADAS */}
      <section aria-label="Acciones principales de ventas y gastos" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => setShowSaleModal(true)}
          className="w-full p-4 sm:p-5 rounded-2xl bg-[#224A2C] hover:bg-[#295A36] active:scale-[0.99] text-white border border-[#3C6C47]/65 shadow-[0_8px_22px_-8px_rgba(14,32,18,0.65)] transition-all cursor-pointer text-left flex items-center gap-4"
        >
          <div className="w-12 h-12 rounded-xl bg-white/12 border border-white/18 flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6 text-white stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <span className="block text-lg sm:text-xl font-extrabold leading-tight">
              Registrar venta de cacao
            </span>
            <span className="block text-xs sm:text-sm text-[#CBE0CE] font-medium mt-0.5">
              Anota kilos vendidos y suma la plata a tu caja
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setShowExpenseModal(true)}
          className="w-full p-4 sm:p-5 rounded-2xl bg-[#9E4540] hover:bg-[#B2504A] active:scale-[0.99] text-white border border-[#BC6862]/60 shadow-[0_8px_22px_-8px_rgba(40,14,12,0.6)] transition-all cursor-pointer text-left flex items-center gap-4"
        >
          <div className="w-12 h-12 rounded-xl bg-white/12 border border-white/18 flex items-center justify-center shrink-0">
            <ArrowDownRight className="w-6 h-6 text-white stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <span className="block text-lg sm:text-xl font-extrabold leading-tight">
              Anotar un gasto
            </span>
            <span className="block text-xs sm:text-sm text-[#F4D5D3] font-medium mt-0.5">
              Pago de jornales, abonos, transporte o herramientas
            </span>
          </div>
        </button>
      </section>

      {/* 3. RESUMEN CLARO DEL DINERO EN 3 TARJETAS KPI (IDÉNTICAS AL DASHBOARD) */}
      <section aria-label="Resumen de tu dinero" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#FCF8F2]/96 border border-[#E6DAC8] p-5 rounded-2xl shadow-[0_8px_22px_-10px_rgba(18,9,3,0.42)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-[#7A5E44] uppercase tracking-wider">
              Te queda en caja
            </span>
            <h3 className={`text-2xl sm:text-[1.75rem] font-extrabold mt-1.5 break-words leading-tight ${saldoNetoCaja >= 0 ? 'text-[#241208]' : 'text-[#A63F3B]'}`}>
              {formatCOP(saldoNetoCaja)}
            </h3>
            <span className="block text-xs font-medium text-[#6A523D] mt-1.5">
              {totalPendienteCobro > 0
                ? `Además te deben ${formatCOP(totalPendienteCobro)} fiado`
                : 'Dinero libre después de gastos'}
            </span>
          </div>
          <div className="p-2.5 bg-[#F2E6D0] rounded-xl text-[#8A6126] shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#FCF8F2]/96 border border-[#E6DAC8] p-5 rounded-2xl shadow-[0_8px_22px_-10px_rgba(18,9,3,0.42)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-[#2E543D] uppercase tracking-wider">
              Plata que entró
            </span>
            <h3 className="text-2xl sm:text-[1.75rem] font-extrabold text-[#163824] mt-1.5 break-words leading-tight">
              {formatCOP(ingresosCaja)}
            </h3>
            <span className="block text-xs font-medium text-[#3B664C] mt-1.5">
              Ventas cobradas de cacao
            </span>
          </div>
          <div className="p-2.5 bg-[#DCECE1] rounded-xl text-[#1F5E3B] shrink-0">
            <ArrowUpRight className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#FCF8F2]/96 border border-[#E6DAC8] p-5 rounded-2xl shadow-[0_8px_22px_-10px_rgba(18,9,3,0.42)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-[#8E3530] uppercase tracking-wider">
              Plata que salió
            </span>
            <h3 className="text-2xl sm:text-[1.75rem] font-extrabold text-[#6E221D] mt-1.5 break-words leading-tight">
              {formatCOP(egresosCaja)}
            </h3>
            <span className="block text-xs font-medium text-[#8C4D49] mt-1.5">
              Jornales, abonos y fletes
            </span>
          </div>
          <div className="p-2.5 bg-[#F5DFDD] rounded-xl text-[#9E4540] shrink-0">
            <ArrowDownRight className="w-5 h-5" />
          </div>
        </div>
      </section>

      {/* 4. NAVEGACIÓN DE CONSULTA EN 3 PESTAÑAS LIMPIAS */}
      <div
        role="tablist"
        aria-label="Listas de ventas, gastos y compradores"
        className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-[#FBF7F0]/96 border border-[#E5D7C3] p-2 rounded-2xl shadow-[0_6px_18px_-8px_rgba(18,9,3,0.35)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'ventas'}
          onClick={() => setSubTab('ventas')}
          className={`px-4 py-2.5 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 border cursor-pointer transition-all ${
            subTab === 'ventas'
              ? 'bg-[#224A2C] text-white border-[#1C3D24] shadow-2xs'
              : 'bg-white text-[#4D3624] border-[#E6DAC8] hover:bg-[#F5EFE4]'
          }`}
        >
          <TrendingUp className="w-4 h-4 shrink-0" />
          <span>Ventas realizadas</span>
          <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${subTab === 'ventas' ? 'bg-white/20 text-white' : 'bg-[#E4F1E7] text-[#1F5E3B]'}`}>
            {ventas.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'gastos'}
          onClick={() => setSubTab('gastos')}
          className={`px-4 py-2.5 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 border cursor-pointer transition-all ${
            subTab === 'gastos'
              ? 'bg-[#9E4540] text-white border-[#863834] shadow-2xs'
              : 'bg-white text-[#4D3624] border-[#E6DAC8] hover:bg-[#F5EFE4]'
          }`}
        >
          <ArrowDownRight className="w-4 h-4 shrink-0" />
          <span>Gastos anotados</span>
          <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${subTab === 'gastos' ? 'bg-white/20 text-white' : 'bg-[#F5DFDD] text-[#982D26]'}`}>
            {gastosRegistrados.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'clientes'}
          onClick={() => setSubTab('clientes')}
          className={`px-4 py-2.5 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 border cursor-pointer transition-all ${
            subTab === 'clientes'
              ? 'bg-[#241208] text-[#FAF2E6] border-[#1A0C05] shadow-2xs'
              : 'bg-white text-[#4D3624] border-[#E6DAC8] hover:bg-[#F5EFE4]'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>Mis compradores</span>
          <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${subTab === 'clientes' ? 'bg-[#EAB964] text-[#241208]' : 'bg-[#EFE2C6] text-[#6B5024]'}`}>
            {clientes.length}
          </span>
        </button>
      </div>

      {/* 5. CONTENIDO PRINCIPAL SEGÚN LA PESTAÑA ACTIVA */}
      {subTab === 'ventas' ? (
        <div className="bg-[#FCF8F2]/96 border border-[#E6DAC8] rounded-2xl p-5 sm:p-6 shadow-[0_8px_22px_-10px_rgba(18,9,3,0.4)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDE2D0] pb-4">
            <div>
              <h3 className="text-lg sm:text-xl font-extrabold text-[#241208] flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-[#224A2C]" />
                Ventas de Cacao Registradas
              </h3>
              <p className="text-xs sm:text-sm text-[#6A523D] font-medium mt-0.5">
                Toca &ldquo;Ver recibo&rdquo; o &ldquo;Factura PDF&rdquo; en cualquier venta para imprimirla o guardarla.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openSalesHistoryPrintWindow({ ventas, clientes, fincas, currentUserName })}
                disabled={ventas.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#224A2C] hover:bg-[#295A36] disabled:bg-stone-300 disabled:text-stone-500 text-white text-xs sm:text-sm font-bold shadow-2xs transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Printer className="w-4 h-4" />
                <span>Descargar PDF</span>
              </button>
              <VoiceHelpButton
                textToRead="Lista de ventas realizadas. Muestra a quién vendiste, cuánto te pagaron y botones para ver el recibo o descargar el historial en PDF."
                size="sm"
                className="!rounded-lg !bg-white/85 hover:!bg-white !border !border-[#DFD2BE] !text-[#4D3624] !shadow-none"
              />
            </div>
          </div>

          <div className="space-y-3">
            {ventas.length === 0 && (
              <div className="p-6 rounded-xl border border-dashed border-[#DFCBB0] text-center space-y-3 bg-white/80">
                <p className="text-sm sm:text-base text-[#5E4735] font-semibold">
                  Todavía no has anotado ninguna venta.
                </p>
                <button
                  type="button"
                  onClick={() => setShowSaleModal(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#224A2C] hover:bg-[#295A36] text-white font-bold text-sm cursor-pointer shadow-2xs"
                >
                  <TrendingUp className="w-4 h-4" />
                  Registrar mi primera venta
                </button>
              </div>
            )}
            {ventas.map((v) => {
              const cliente = clientes.find(c => c.id === v.clienteId);
              const clienteVisible = cliente?.nombre || v.clienteNombre || 'Cliente';
              const finca = fincas.find(f => f.id === v.fincaId);
              const esDirecta = Boolean(v.ventaDirecta) || Boolean(v.notas && /venta directa/i.test(v.notas));

              return (
                <article
                  key={v.id}
                  className={`p-4 sm:p-5 rounded-xl bg-white/95 border border-[#E6DAC8] border-l-4 space-y-3 transition-colors ${
                    v.pagado ? 'border-l-[#224A2C]' : 'border-l-[#B4534D]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                            v.pagado
                              ? 'bg-[#E4F3E9] text-[#165130] border-[#A5D1B3]'
                              : 'bg-[#FDECEB] text-[#982D26] border-[#E7B0AB]'
                          }`}
                        >
                          {v.pagado ? 'Pagada' : 'Fiado · Por cobrar'}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                            esDirecta
                              ? 'bg-[#FDF3DF] text-[#7A4C0E] border-[#E6C88F]'
                              : 'bg-[#F3ECE2] text-[#4D3624] border-[#DDD0BE]'
                          }`}
                        >
                          {esDirecta ? 'Directo de la elba' : 'De bodega'}
                        </span>
                        <span className="text-[11px] font-semibold text-[#6A523D] bg-[#FAF6F0] px-2.5 py-0.5 rounded-full border border-[#E6DAC8] font-mono">
                          {v.comprobanteNumero || 'VENTA'}
                        </span>
                      </div>
                      <h4 className="text-lg sm:text-xl font-extrabold text-[#241208] break-words">{clienteVisible}</h4>
                      <p className="text-xs sm:text-sm font-medium text-[#6A523D]">
                        Finca: <strong className="text-[#241208]">{finca?.nombre || 'General'}</strong> · Fecha: <strong className="text-[#241208]">{v.fecha}</strong>
                      </p>
                    </div>

                    <div className="sm:text-right shrink-0">
                      <span className="text-2xl sm:text-[1.75rem] font-extrabold text-[#163824] block leading-tight">
                        {formatCOP(v.totalVenta)}
                      </span>
                      <span className="inline-block mt-1 text-xs font-semibold text-[#2E543D] bg-[#F2F7F3] px-2.5 py-1 rounded-lg border border-[#D4E6D8]">
                        {v.kilosVendidos} Kg × {formatCOP(v.precioPorKg)}/Kg · {v.estadoCalidad === 'mal_estado' ? 'Mal estado' : 'Buen estado'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-[#EFE5D6]">
                    <span className="text-xs sm:text-sm font-medium text-[#6A523D]">
                      Forma de pago: <strong className="text-[#241208]">{metodoPagoLabel(v.metodoPago)}</strong>
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPrintedVentaTicket(v)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#FAF6F0] hover:bg-[#F1E8DA] text-[#3B2616] border border-[#DFD2BE] text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Ver recibo
                      </button>
                      <button
                        type="button"
                        onClick={() => setInvoiceVenta(v)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#241208] hover:bg-[#3A2011] text-[#FAF2E6] text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <DollarSign className="w-3.5 h-3.5 text-[#EAB964]" />
                        Factura PDF
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : subTab === 'gastos' ? (
        /* GASTOS ANOTADOS */
        <div className="bg-[#FCF8F2]/96 border border-[#E6DAC8] rounded-2xl p-5 sm:p-6 shadow-[0_8px_22px_-10px_rgba(18,9,3,0.4)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDE2D0] pb-4">
            <div>
              <h3 className="text-lg sm:text-xl font-extrabold text-[#241208] flex items-center gap-2">
                <ArrowDownRight className="w-5 h-5 text-[#9E4540]" />
                Gastos Anotados ({gastosRegistrados.length})
              </h3>
              <p className="text-xs sm:text-sm font-medium text-[#6A523D] mt-0.5">
                Pagos de jornales, abonos, transporte y herramientas de tu finca.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openExpensesPrintWindow(gastosRegistrados, egresosCaja)}
                disabled={gastosRegistrados.length === 0}
                className="px-4 py-2 rounded-xl bg-[#9E4540] hover:bg-[#B2504A] disabled:bg-stone-300 disabled:text-stone-500 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-2xs cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                <Printer className="w-4 h-4" />
                Imprimir gastos
              </button>
              <VoiceHelpButton
                textToRead={`Gastos anotados. Tienes ${gastosRegistrados.length} gastos registrados por un total de ${egresosCaja} pesos.`}
                size="sm"
                className="!rounded-lg !bg-white/85 hover:!bg-white !border !border-[#DFD2BE] !text-[#4D3624] !shadow-none"
              />
            </div>
          </div>

          {gastosRegistrados.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-[#DFCBB0] text-center space-y-3 bg-white/80">
              <p className="text-sm sm:text-base text-[#5E4735] font-semibold">
                Todavía no tienes gastos anotados.
              </p>
              <button
                type="button"
                onClick={() => setShowExpenseModal(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9E4540] hover:bg-[#B2504A] text-white font-bold text-sm cursor-pointer shadow-2xs"
              >
                <ArrowDownRight className="w-4 h-4" />
                Anotar mi primer gasto
              </button>
            </div>
          ) : (
            <>
              {/* Vista en tarjetas para móvil */}
              <div className="md:hidden space-y-3">
                {gastosRegistrados.map((gasto) => (
                  <div key={gasto.id} className="p-4 rounded-xl border border-[#ECD4D1] bg-white/95 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FDECEB] text-[#982D26] border border-[#E7B0AB]">
                        {CATEGORIA_GASTO_LABELS[gasto.categoria] || gasto.categoria}
                      </span>
                      <span className="text-xs font-medium text-[#7A614A] whitespace-nowrap">{gasto.fecha}</span>
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm font-bold text-[#241208] break-words">{gasto.concepto}</p>
                      <span className="text-base font-extrabold text-[#982D26] whitespace-nowrap shrink-0">
                        -{formatCOP(gasto.monto)}
                      </span>
                    </div>
                  </div>
                ))}
                <div className="p-4 rounded-xl bg-[#FDF2F1] border border-[#E7B5B0] flex items-center justify-between text-sm font-extrabold text-[#6E221D]">
                  <span className="uppercase">Total gastos ({gastosRegistrados.length})</span>
                  <span>-{formatCOP(egresosCaja)}</span>
                </div>
              </div>

              {/* Tabla en tablet y escritorio */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-[#ECE1CF] bg-white/95">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead>
                    <tr className="bg-[#F4ECDF] border-b border-[#E5D7C2] text-[#4A2E1A] text-xs font-bold uppercase">
                      <th className="p-3.5">Fecha</th>
                      <th className="p-3.5">Tipo de gasto</th>
                      <th className="p-3.5">Detalle</th>
                      <th className="p-3.5 text-right">Valor pagado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0E6D7] text-sm font-semibold text-[#241208]">
                    {gastosRegistrados.map((gasto) => (
                      <tr key={gasto.id} className="hover:bg-[#FAF5EC]">
                        <td className="p-3.5 whitespace-nowrap text-[#5E4735]">{gasto.fecha}</td>
                        <td className="p-3.5">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FDECEB] text-[#982D26] border border-[#E7B0AB]">
                            {CATEGORIA_GASTO_LABELS[gasto.categoria] || gasto.categoria}
                          </span>
                        </td>
                        <td className="p-3.5">{gasto.concepto}</td>
                        <td className="p-3.5 text-right font-extrabold text-[#982D26] whitespace-nowrap">
                          -{formatCOP(gasto.monto)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#FDF2F1] border-t border-[#E7B5B0] text-sm font-extrabold">
                      <td colSpan={3} className="p-3.5 text-[#6E221D] uppercase">
                        Total gastos ({gastosRegistrados.length})
                      </td>
                      <td className="p-3.5 text-right text-[#982D26] whitespace-nowrap">
                        -{formatCOP(egresosCaja)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
        </div>
      ) : (
        /* MIS COMPRADORES */
        <div className="bg-[#FCF8F2]/96 border border-[#E6DAC8] rounded-2xl p-5 sm:p-6 shadow-[0_8px_22px_-10px_rgba(18,9,3,0.4)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDE2D0] pb-4">
            <div>
              <h3 className="text-lg sm:text-xl font-extrabold text-[#241208] flex items-center gap-2">
                <Users className="w-5 h-5 text-[#241208]" />
                Mis Compradores de Cacao
              </h3>
              <p className="text-xs sm:text-sm text-[#6A523D] font-medium mt-0.5">
                Guarda aquí cooperativas o compradores frecuentes para elegirlos rápido al vender.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowAddClienteModal(true)}
              className="px-4 py-2 rounded-xl bg-[#224A2C] hover:bg-[#295A36] text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Agregar comprador</span>
            </button>
          </div>

          {clientes.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-[#DFCBB0] text-center space-y-3 bg-white/80">
              <p className="text-sm sm:text-base text-[#5E4735] font-semibold">
                Todavía no tienes compradores guardados.
              </p>
              <p className="text-xs sm:text-sm text-[#7A614A]">
                Agrégales su nombre y teléfono para no tener que escribirlos cada vez que vendas cacao.
              </p>
              <button
                type="button"
                onClick={() => setShowAddClienteModal(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#224A2C] hover:bg-[#295A36] text-white font-bold text-sm cursor-pointer shadow-2xs"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                Agregar primer comprador
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {clientes.map((c) => (
                <div key={c.id} className="p-4 rounded-xl bg-white/95 border border-[#E6DAC8] space-y-1.5">
                  <span className="inline-block bg-[#EFE2C6] text-[#6B5024] text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    {tipoClienteLabel(c.tipoCliente)}
                  </span>
                  <h4 className="text-base font-extrabold text-[#241208]">{c.nombre}</h4>
                  <p className="text-xs text-[#6A523D] font-medium">Documento: <strong className="text-[#241208]">{c.documento}</strong></p>
                  <p className="text-xs text-[#6A523D] font-medium">Teléfono: <strong className="text-[#241208]">{c.telefono}</strong></p>
                  <p className="text-xs text-[#6A523D] font-medium">Lugar: <strong className="text-[#241208]">{c.municipio}</strong></p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL PARA REGISTRAR VENTA (REQUISITO CLAVE Y AUTOMATIZACIÓN DE CAJA) */}
      {showSaleModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
          onClick={() => setShowSaleModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-[#FCF8F2] border border-[#E5D7C3] rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#EDE2D0] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E4F1E7] text-[#224A2C] shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </span>
                <h3 className="text-lg sm:text-xl font-bold font-serif text-[#241208]">
                  Registrar Nueva Venta de Cacao
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSaleModal(false)}
                aria-label="Cerrar ventana"
                className="p-1.5 rounded-lg text-[#6A523D] hover:bg-[#EFE6D8] cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRegisterSale} className="space-y-4">
              {/* Modo de venta: De bodega vs Directo de la elba */}
              <div>
                <span className="block text-xs font-bold text-[#5E4735] mb-1.5">
                  ¿De dónde sale el cacao que vendiste?
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setModoVenta('bodega');
                      setSaleError('');
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      modoVenta === 'bodega'
                        ? 'bg-[#EEF6F0] border-[#224A2C] text-[#163824] ring-1 ring-[#224A2C]/20'
                        : 'bg-white border-[#DFD2BE] text-[#5E4735] hover:bg-[#F5EFE4]'
                    }`}
                  >
                    <span className="block text-sm font-extrabold">De bodega</span>
                    <span className="block text-xs font-medium opacity-80 mt-0.5">
                      Ya pesado ({disponibleBuenEstado + disponibleMalEstado} Kg disp.)
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setModoVenta('directa');
                      setSelectedRecoleccionId('');
                      setSaleError('');
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      modoVenta === 'directa'
                        ? 'bg-[#FDF6E9] border-[#C88424] text-[#5D3B0B] ring-1 ring-[#C88424]/20'
                        : 'bg-white border-[#DFD2BE] text-[#5E4735] hover:bg-[#F5EFE4]'
                    }`}
                  >
                    <span className="block text-sm font-extrabold">Directo de la elba</span>
                    <span className="block text-xs font-medium opacity-80 mt-0.5">
                      Pesado donde el comprador
                    </span>
                  </button>
                </div>
              </div>

              {/* Cliente */}
              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">
                  1. ¿A quién le vendiste? (Escribe el nombre del comprador)
                </label>
                <input
                  list="clientes-venta"
                  value={clienteNombreSale}
                  onChange={(e) => setClienteNombreSale(e.target.value)}
                  placeholder="Ej: Cooperativa Cacaotera, Juan Pérez..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white font-semibold text-sm sm:text-base text-[#241208] outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                />
                <datalist id="clientes-venta">
                  {clientes.map((c) => (
                    <option key={c.id} value={c.nombre} />
                  ))}
                </datalist>
              </div>

              {/* Finca de Origen */}
              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">
                  2. ¿De qué finca proviene el cacao?
                </label>
                <select
                  value={fincaIdSale}
                  onChange={(e) => {
                    setFincaIdSale(e.target.value);
                    setSelectedRecoleccionId('');
                    setKilosVendidos('');
                    setSaleError('');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white font-semibold text-sm text-[#241208] outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                >
                  {fincas.map(f => (
                    <option key={f.id} value={f.id}>{f.nombre}</option>
                  ))}
                </select>
              </div>

              {/* Combo de Cosechas con saldo disponible (solo en modo bodega) */}
              {modoVenta === 'bodega' && (
                <div>
                  <label className="block text-xs font-bold text-[#5E4735] mb-1">
                    3. ¿Qué cosecha con saldo vas a vender?
                  </label>
                  <select
                    value={selectedRecoleccionId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedRecoleccionId(nextId);
                      if (!nextId) setKilosVendidos('');
                      setSaleError('');
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5C891] bg-[#FDF6E9] font-semibold text-sm text-[#241208] outline-none focus:border-[#C88424] focus:ring-2 focus:ring-[#C88424]/15"
                  >
                    <option value="">
                      Todas las disponibles en bodega ({disponibleBuenEstado} Kg bueno / {disponibleMalEstado} Kg mal)
                    </option>
                    {cosechasDisponibles.map(({ rec, restanteBuen, restanteMal }) => (
                      <option key={rec.id} value={rec.id}>
                        {rec.fecha} — Quedan {restanteBuen} Kg bueno / {restanteMal} Kg mal ({rec.responsable})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Estado / Calidad del cacao */}
              <div>
                <span className="block text-xs font-bold text-[#5E4735] mb-1.5">
                  {modoVenta === 'bodega' ? '4. Tipo de cacao a vender' : '3. Tipo de cacao vendido'}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {([
                    ['buen_estado', 'Buen estado', kilosBuenParaVenta],
                    ['mal_estado', 'Mal estado (menor calidad)', kilosMalParaVenta]
                  ] as const).map(([value, label, disp]) => {
                    const disabled = modoVenta === 'bodega' && disp <= 0;
                    const active = estadoCalidadSale === value && !disabled;
                    return (
                      <label
                        key={value}
                        className={`p-3 rounded-xl border font-bold transition-colors ${
                          disabled
                            ? 'bg-[#F3ECE2] border-[#E6DAC8] text-[#9A8774] cursor-not-allowed'
                            : active
                              ? value === 'mal_estado'
                                ? 'bg-[#FDF2F1] border-[#9E4540] text-[#78251F] cursor-pointer ring-1 ring-[#9E4540]/20'
                                : 'bg-[#EEF6F0] border-[#224A2C] text-[#163824] cursor-pointer ring-1 ring-[#224A2C]/20'
                              : 'bg-white border-[#DFD2BE] text-[#5E4735] cursor-pointer hover:bg-[#F5EFE4]'
                        }`}
                      >
                        <div className="flex items-center">
                          <input
                            type="radio"
                            name="estado-calidad-venta"
                            value={value}
                            disabled={disabled}
                            checked={estadoCalidadSale === value}
                            onChange={() => {
                              setEstadoCalidadSale(value);
                              setSaleError('');
                            }}
                            className="mr-2 accent-[#224A2C]"
                          />
                          <span className="text-sm">{label}</span>
                        </div>
                        {modoVenta === 'bodega' && (
                          <span className="block text-xs font-medium mt-1 ml-5 opacity-85">
                            {disp > 0 ? `${disp} Kg disponibles` : 'Sin kilos en bodega'}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              {(saleError || superaDisponible) && (
                <div role="alert" className="flex items-start gap-2 p-3 rounded-xl border border-[#E7B5B0] bg-[#FDF2F1] text-[#8A2922] text-xs font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {saleError || `Solo tienes ${disponibleSeleccionado} Kg disponibles en bodega en ${estadoCalidadSale === 'mal_estado' ? 'mal estado' : 'buen estado'}.`}
                  </span>
                </div>
              )}

              {/* Kilos y Precio por Kg */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-[#5E4735]">
                      Kilos vendidos (Kg)
                    </label>
                    {modoVenta === 'bodega' && disponibleSeleccionado > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setKilosVendidos(String(disponibleSeleccionado));
                          setSaleError('');
                        }}
                        className="text-[11px] font-bold text-[#224A2C] underline hover:text-[#163824] cursor-pointer"
                      >
                        Todo ({disponibleSeleccionado} Kg)
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    required
                    min="0.1"
                    max={modoVenta === 'bodega' && disponibleSeleccionado > 0 ? disponibleSeleccionado : undefined}
                    step="0.1"
                    disabled={modoVenta === 'bodega' && disponibleSeleccionado <= 0}
                    placeholder={
                      modoVenta === 'directa'
                        ? 'Ej: 120'
                        : disponibleSeleccionado > 0
                          ? `Máx ${disponibleSeleccionado}`
                          : 'Sin kilos'
                    }
                    value={kilosVendidos}
                    onChange={(e) => {
                      setKilosVendidos(e.target.value);
                      setSaleError('');
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl border font-extrabold text-xl outline-none ${
                      modoVenta === 'bodega' && disponibleSeleccionado <= 0
                        ? 'border-[#E6DAC8] bg-[#F3ECE2] text-[#9A8774] cursor-not-allowed'
                        : superaDisponible
                          ? 'border-[#C85A53] bg-[#FDF2F1] text-[#8A2922]'
                          : 'border-[#B9D3C0] bg-white text-[#163824] focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15'
                    }`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-[#5E4735]">
                      Precio por Kg ($ COP)
                    </label>
                    {precioReferenciaHoy !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setPrecioPorKg(String(precioReferenciaHoy));
                          setSaleError('');
                        }}
                        className="text-[11px] font-bold text-[#224A2C] underline hover:text-[#163824] cursor-pointer"
                      >
                        Ref. hoy ({formatCOP(precioReferenciaHoy)})
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    required
                    min="1"
                    step="1"
                    placeholder={precioReferenciaHoy ? String(precioReferenciaHoy) : 'Ej: 15500'}
                    disabled={modoVenta === 'bodega' && disponibleSeleccionado <= 0}
                    value={precioPorKg}
                    onChange={(e) => {
                      setPrecioPorKg(e.target.value);
                      setSaleError('');
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl border font-extrabold text-xl outline-none ${
                      modoVenta === 'bodega' && disponibleSeleccionado <= 0
                        ? 'border-[#E6DAC8] bg-[#F3ECE2] text-[#9A8774] cursor-not-allowed'
                        : 'border-[#B9D3C0] bg-white text-[#163824] focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15'
                    }`}
                  />
                </div>
              </div>

              {/* Estado del pago: Pagado vs Pendiente/Fiado */}
              <div>
                <span className="block text-xs font-bold text-[#5E4735] mb-1.5">
                  ¿Ya te pagaron esta venta?
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPagadoSale(true)}
                    className={`p-2.5 rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      pagadoSale
                        ? 'bg-[#EEF6F0] border-[#224A2C] text-[#163824]'
                        : 'bg-white border-[#DFD2BE] text-[#5E4735] hover:bg-[#F5EFE4]'
                    }`}
                  >
                    Sí, ya me pagaron
                  </button>
                  <button
                    type="button"
                    onClick={() => setPagadoSale(false)}
                    className={`p-2.5 rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      !pagadoSale
                        ? 'bg-[#FDF6E9] border-[#C88424] text-[#5D3B0B]'
                        : 'bg-white border-[#DFD2BE] text-[#5E4735] hover:bg-[#F5EFE4]'
                    }`}
                  >
                    No, quedó fiado (pendiente)
                  </button>
                </div>
              </div>

              {/* Total Calculado Automático */}
              <div className="bg-gradient-to-br from-[#241208] to-[#3A2011] text-[#FAF2E6] p-4 rounded-xl border border-[#C99546]/50 text-center shadow-md">
                <span className="block text-[11px] font-bold text-[#EAB964] uppercase tracking-wider">Valor total de la venta</span>
                <span className="text-3xl font-extrabold text-white block mt-1 tabular-nums">{formatCOP(totalVentaCOP)}</span>
                <span className="text-xs text-[#E4D1B8] font-medium block mt-1">
                  {pagadoSale
                    ? 'Se sumará automáticamente a la caja diaria de hoy.'
                    : 'Quedará registrada como pendiente por cobrar (no entra a caja todavía).'}
                </span>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-[#EDE2D0]">
                <button
                  type="button"
                  onClick={() => setShowSaleModal(false)}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#DFD2BE] bg-white hover:bg-[#F5EFE4] font-bold text-sm text-[#4D3624] cursor-pointer transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={(modoVenta === 'bodega' && disponibleSeleccionado <= 0) || superaDisponible || kilosNum <= 0 || precioNum <= 0}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#224A2C] hover:bg-[#295A36] disabled:bg-[#D8CFC2] disabled:text-[#7E7060] disabled:cursor-not-allowed text-white font-bold text-sm shadow-2xs cursor-pointer transition-colors"
                >
                  Confirmar venta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PARA REGISTRAR GASTO EN CAJA */}
      {showExpenseModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
          onClick={() => setShowExpenseModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-[#FCF8F2] border border-[#E5D7C3] rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#EDE2D0] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5DFDD] text-[#9E4540] shrink-0">
                  <ArrowDownRight className="w-5 h-5" />
                </span>
                <h3 className="text-lg sm:text-xl font-bold font-serif text-[#241208]">
                  Registrar Gasto
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                aria-label="Cerrar ventana"
                className="p-1.5 rounded-lg text-[#6A523D] hover:bg-[#EFE6D8] cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRegisterExpense} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">Categoría</label>
                <select
                  value={categoriaGasto}
                  onChange={(e) => {
                    const nextCat = e.target.value as CategoriaGasto;
                    setCategoriaGasto(nextCat);
                    if (nextCat !== 'pago_jornales') {
                      setSelectedJornalRecoleccionId('');
                      setValorPorJornal('');
                    }
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white font-semibold text-sm text-[#241208] outline-none focus:border-[#9E4540] focus:ring-2 focus:ring-[#9E4540]/15"
                >
                  <option value="pago_jornales">Pago de Jornales</option>
                  <option value="insumos_fertilizante">Insumos y Fertilizantes</option>
                  <option value="transporte_flete">Transporte y Fletes</option>
                  <option value="mantenimiento_herramientas">Herramientas y Mantenimiento</option>
                  <option value="alimentacion">Alimentación Trabajo</option>
                  <option value="otros_gastos">Otros Gastos</option>
                </select>
              </div>

              {categoriaGasto === 'pago_jornales' && (
                <div className="space-y-2.5 p-3.5 rounded-xl bg-[#FDF6E9] border border-[#E5C891]">
                  <div>
                    <label className="block text-xs font-bold text-[#6B4A14] mb-1">
                      Jornales registrados en cosechas
                    </label>
                    <select
                      value={selectedJornalRecoleccionId}
                      onChange={(e) => {
                        const recId = e.target.value;
                        setSelectedJornalRecoleccionId(recId);
                        const rec = recoleccionesConJornales.find((r) => r.id === recId);
                        if (rec) {
                          const fincaNombre = fincas.find((f) => f.id === rec.fincaId)?.nombre || 'Finca';
                          const etiquetaJornal = rec.jornalesUtilizados === 1 ? 'jornal' : 'jornales';
                          setConceptoGasto(`Pago ${rec.jornalesUtilizados} ${etiquetaJornal} - ${fincaNombre} (${rec.fecha})`);
                          const valorUnit = parseFloat(valorPorJornal) || 0;
                          if (valorUnit > 0) {
                            setMontoGasto(String(Math.round(rec.jornalesUtilizados * valorUnit)));
                          }
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-[#E2C285] font-semibold text-sm bg-white text-[#241208] outline-none focus:border-[#C88424]"
                    >
                      <option value="">
                        {recoleccionesConJornales.length > 0
                          ? 'Selecciona una cosecha con jornales...'
                          : 'No hay jornales registrados en cosechas'}
                      </option>
                      {recoleccionesConJornales.map((rec) => {
                        const fincaNombre = fincas.find((f) => f.id === rec.fincaId)?.nombre || 'Finca';
                        const etiquetaJornal = rec.jornalesUtilizados === 1 ? 'jornal' : 'jornales';
                        return (
                          <option key={rec.id} value={rec.id}>
                            {rec.fecha} — {fincaNombre} — {rec.jornalesUtilizados} {etiquetaJornal} ({rec.responsable})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {selectedJornalRecoleccion && (
                    <div>
                      <label className="block text-xs font-bold text-[#6B4A14] mb-1">
                        Valor por jornal ($ COP) — {selectedJornalRecoleccion.jornalesUtilizados}{' '}
                        {selectedJornalRecoleccion.jornalesUtilizados === 1 ? 'jornal' : 'jornales'}
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        placeholder="Ej: 50000"
                        value={valorPorJornal}
                        onChange={(e) => {
                          const val = e.target.value;
                          setValorPorJornal(val);
                          const unit = parseFloat(val) || 0;
                          setMontoGasto(
                            unit > 0 ? String(Math.round(selectedJornalRecoleccion.jornalesUtilizados * unit)) : ''
                          );
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-[#E2C285] font-bold text-base text-[#241208] bg-white outline-none focus:border-[#C88424]"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">Concepto del gasto</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Pago 2 Jornales de recolección"
                  value={conceptoGasto}
                  onChange={(e) => setConceptoGasto(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white font-semibold text-sm sm:text-base text-[#241208] outline-none focus:border-[#9E4540] focus:ring-2 focus:ring-[#9E4540]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">Monto pagado ($ COP)</label>
                <input
                  type="number"
                  required
                  min="1"
                  step="1"
                  placeholder="Ej: 160000"
                  value={montoGasto}
                  onChange={(e) => setMontoGasto(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7B5B0] bg-[#FDF2F1] font-extrabold text-xl text-[#8A2922] outline-none focus:border-[#9E4540] focus:ring-2 focus:ring-[#9E4540]/15"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-[#EDE2D0]">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#DFD2BE] bg-white hover:bg-[#F5EFE4] font-bold text-sm text-[#4D3624] cursor-pointer transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#9E4540] hover:bg-[#B2504A] text-white font-bold text-sm shadow-2xs cursor-pointer transition-colors"
                >
                  Guardar gasto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PARA IMPRIMIR COMPROBANTE DE VENTA */}
      {printedVentaTicket && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
          onClick={() => setPrintedVentaTicket(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-[#FCF8F2] border border-[#E5D7C3] rounded-2xl max-w-sm w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl font-mono animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-center border-b border-dashed border-[#CDBCA5] pb-3.5 relative">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#241208] text-[#EAB964] font-sans text-[10px] font-bold uppercase tracking-wider mb-1.5">
                Comprobante
              </span>
              <h4 className="text-xl font-bold font-serif text-[#241208] tracking-tight">AppCacao · ADSO</h4>
              <p className="text-[11px] font-sans text-[#6A523D] mt-0.5">Comprobante de venta de cacao</p>
              <p className="text-xs font-bold text-[#3B2616] mt-1">{printedVentaTicket.comprobanteNumero}</p>
            </div>

            <div className="space-y-2.5 text-xs text-[#4A3525] bg-white rounded-xl border border-[#ECE1CF] p-3.5">
              <div className="flex justify-between gap-2">
                <span className="text-[#7A614A]">Fecha:</span>
                <span className="font-bold text-[#241208]">{printedVentaTicket.fecha}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#7A614A]">Comprador:</span>
                <span className="font-bold text-[#241208] text-right">{clientes.find((c) => c.id === printedVentaTicket.clienteId)?.nombre || printedVentaTicket.clienteNombre || 'Cliente'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#7A614A]">Kilos vendidos:</span>
                <span className="font-bold text-[#241208]">{printedVentaTicket.kilosVendidos} Kg</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#7A614A]">Precio / Kg:</span>
                <span className="font-bold text-[#241208]">{formatCOP(printedVentaTicket.precioPorKg)}</span>
              </div>
              <div className="flex justify-between gap-2 text-sm font-extrabold text-[#163824] border-t border-dashed border-[#DFD2BE] pt-2.5 mt-2">
                <span>TOTAL:</span>
                <span>{formatCOP(printedVentaTicket.totalVenta)}</span>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1 font-sans">
              <button
                type="button"
                onClick={() => setPrintedVentaTicket(null)}
                className="w-full sm:w-auto px-4 py-2 rounded-xl border border-[#DFD2BE] bg-white hover:bg-[#F5EFE4] text-[#4D3624] font-bold text-xs cursor-pointer transition-colors"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => {
                  openSaleReceiptPrintWindow(printedVentaTicket, clientes, fincas);
                }}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#241208] hover:bg-[#3A2011] text-[#FAF2E6] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Printer className="w-3.5 h-3.5 text-[#EAB964]" /> Imprimir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE VISTA PREVIA Y GENERACIÓN DE FACTURA PDF */}
      {invoiceVenta && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
          onClick={() => setInvoiceVenta(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-[#FCF8F2] border border-[#E5D7C3] rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#EDE2D0] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E4F1E7] text-[#224A2C] shrink-0">
                  <DollarSign className="w-5 h-5" />
                </span>
                <h3 className="text-xl font-bold font-serif text-[#241208]">
                  Factura Lista
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceVenta(null)}
                aria-label="Cerrar ventana"
                className="p-1.5 rounded-lg text-[#6A523D] hover:bg-[#EFE6D8] cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-white border border-[#E6DAC8] rounded-xl p-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-[#7A614A] font-medium">Comprador</span>
                <span className="font-bold text-[#241208] text-right">{clientes.find((c) => c.id === invoiceVenta.clienteId)?.nombre || invoiceVenta.clienteNombre || 'Cliente'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#7A614A] font-medium">Factura</span>
                <span className="font-bold font-mono text-[#241208]">{invoiceVenta.comprobanteNumero}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#7A614A] font-medium">Fecha</span>
                <span className="font-bold text-[#241208]">{invoiceVenta.fecha}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#7A614A] font-medium">Kilos</span>
                <span className="font-bold text-[#241208]">{invoiceVenta.kilosVendidos} Kg</span>
              </div>
              <div className="flex justify-between gap-2 pt-2.5 mt-1 border-t border-[#EDE2D0]">
                <span className="text-[#5E4735] font-bold">Total</span>
                <span className="font-extrabold text-base text-[#163824]">{formatCOP(invoiceVenta.totalVenta)}</span>
              </div>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setInvoiceVenta(null)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#DFD2BE] bg-white hover:bg-[#F5EFE4] text-[#4D3624] font-bold text-sm cursor-pointer transition-colors"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => openInvoiceWindow(invoiceVenta, clientes, fincas)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#224A2C] hover:bg-[#295A36] text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
              >
                <Printer className="w-4 h-4" />
                Generar PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL AGREGAR CLIENTE */}
      {showAddClienteModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
          onClick={() => setShowAddClienteModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-[#FCF8F2] border border-[#E5D7C3] rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#EDE2D0] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFE2C6] text-[#6B5024] shrink-0">
                  <Users className="w-5 h-5" />
                </span>
                <h3 className="text-lg sm:text-xl font-bold font-serif text-[#241208]">Agregar Comprador</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddClienteModal(false)}
                aria-label="Cerrar ventana"
                className="p-1.5 rounded-lg text-[#6A523D] hover:bg-[#EFE6D8] cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCliente} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">Nombre / Razón social</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Cooperativa Cacaotera"
                  value={nombreClienteNew}
                  onChange={(e) => setNombreClienteNew(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white font-semibold text-sm text-[#241208] outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">Cédula / NIT</label>
                <input
                  type="text"
                  placeholder="Ej: 900.123.456-1"
                  value={docClienteNew}
                  onChange={(e) => setDocClienteNew(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white font-semibold text-sm text-[#241208] outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#5E4735] mb-1">Teléfono</label>
                <input
                  type="text"
                  placeholder="Ej: 310 123 4567"
                  value={telClienteNew}
                  onChange={(e) => setTelClienteNew(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFD2BE] bg-white font-semibold text-sm text-[#241208] outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-[#EDE2D0]">
                <button
                  type="button"
                  onClick={() => setShowAddClienteModal(false)}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#DFD2BE] bg-white hover:bg-[#F5EFE4] text-[#4D3624] font-bold text-sm cursor-pointer transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#224A2C] hover:bg-[#295A36] text-white font-bold text-sm shadow-2xs cursor-pointer transition-colors"
                >
                  Guardar comprador
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
