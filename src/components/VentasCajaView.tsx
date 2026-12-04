/**
 * Vista de ventas de cacao, caja diaria y directorio de clientes.
 * Permite registrar ventas (con ingreso automático a caja), registrar egresos/gastos,
 * administrar clientes compradores y generar tickets o facturas imprimibles en PDF.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Wallet, TrendingUp, Users, ArrowUpRight, ArrowDownRight, Plus, Printer, DollarSign } from 'lucide-react';
import { Finca, Cliente, Venta, MovimientoCaja, TipoProductoCacao, MetodoPago, CategoriaGasto, EstadoCalidad, Recoleccion } from '../types';
import { formatCOP } from '../utils/format';
import {
  CATEGORIA_GASTO_LABELS,
  openExpensesPrintWindow,
  openInvoiceWindow,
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
    <div className="space-y-6 pb-12 animate-fadeIn">
      
      {/* 1. ENCABEZADO SIMPLE Y CLARO (SIN JERGA TÉCNICA) */}
      <div className="bg-gradient-to-r from-[#1F2E1A] via-[#1C3322] to-[#2C1A11] border-4 border-emerald-700/90 text-white p-5 sm:p-6 rounded-3xl shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="inline-block bg-amber-400 text-[#1C0D02] font-black text-xs px-3 py-0.5 rounded-full uppercase tracking-wide">
            Tu dinero y ventas
          </span>
          <h2 className="text-2xl sm:text-3xl font-black font-serif text-amber-50 flex items-center gap-2.5">
            <Wallet className="w-7 h-7 sm:w-8 sm:h-8 text-emerald-300 shrink-0" />
            Ventas y Caja Diaria
          </h2>
          <p className="text-emerald-100/90 text-sm sm:text-base max-w-2xl">
            Anota tus ventas de cacao y los gastos de la finca para saber cuánta plata te queda libre.
          </p>
        </div>

        <VoiceHelpButton
          textToRead={cajaAudioReadout}
          label="Escuchar ayuda"
          size="md"
          className="shrink-0"
        />
      </div>

      {/* 2. DOS ACCIONES PRINCIPALES GRANDES Y JUNTAS (LO PRIMERO QUE NECESITA EL CAMPESINO) */}
      <section aria-label="Acciones principales de ventas y gastos" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => setShowSaleModal(true)}
          className="w-full p-5 sm:p-6 rounded-3xl bg-gradient-to-b from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 active:scale-[0.99] text-white border-4 border-emerald-900 shadow-lg transition-all cursor-pointer text-left flex items-center gap-4"
        >
          <div className="w-14 h-14 rounded-2xl bg-white/20 border-2 border-white/30 flex items-center justify-center shrink-0">
            <TrendingUp className="w-8 h-8 text-white stroke-[2.5]" />
          </div>
          <div className="min-w-0">
            <span className="block text-xl sm:text-2xl font-black leading-tight">
              Registrar venta de cacao
            </span>
            <span className="block text-xs sm:text-sm text-emerald-100 font-semibold mt-1">
              Anota kilos vendidos y suma la plata a tu caja
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setShowExpenseModal(true)}
          className="w-full p-5 sm:p-6 rounded-3xl bg-gradient-to-b from-rose-700 to-rose-800 hover:from-rose-600 hover:to-rose-700 active:scale-[0.99] text-white border-4 border-rose-950 shadow-lg transition-all cursor-pointer text-left flex items-center gap-4"
        >
          <div className="w-14 h-14 rounded-2xl bg-white/20 border-2 border-white/30 flex items-center justify-center shrink-0">
            <ArrowDownRight className="w-8 h-8 text-white stroke-[2.5]" />
          </div>
          <div className="min-w-0">
            <span className="block text-xl sm:text-2xl font-black leading-tight">
              Anotar un gasto
            </span>
            <span className="block text-xs sm:text-sm text-rose-100 font-semibold mt-1">
              Pago de jornales, abonos, transporte o herramientas
            </span>
          </div>
        </button>
      </section>

      {/* 3. RESUMEN CLARO DEL DINERO EN 3 TARJETAS (LO QUE QUEDA, LO QUE ENTRÓ, LO QUE SALIÓ) */}
      <section aria-label="Resumen de tu dinero" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Saldo libre en caja (dato más importante) */}
        <div className="bg-[#FFFDF8] border-4 border-amber-500 p-5 rounded-3xl shadow-md flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-xs font-black text-amber-900 uppercase tracking-wide">
              Te queda en caja
            </span>
            <h3 className={`text-2xl sm:text-3xl font-black mt-1 break-words ${saldoNetoCaja >= 0 ? 'text-[#2C1A11]' : 'text-rose-800'}`}>
              {formatCOP(saldoNetoCaja)}
            </h3>
            <span className="block text-xs font-bold text-stone-600 mt-1">
              {totalPendienteCobro > 0
                ? `Además te deben ${formatCOP(totalPendienteCobro)} fiado`
                : 'Dinero libre después de gastos'}
            </span>
          </div>
          <div className="p-3 bg-amber-200 rounded-2xl border-2 border-amber-400 text-amber-950 shrink-0">
            <Wallet className="w-7 h-7" />
          </div>
        </div>

        {/* Plata que entró */}
        <div className="bg-emerald-50 border-4 border-emerald-600 p-5 rounded-3xl shadow-md flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-xs font-black text-emerald-900 uppercase tracking-wide">
              Plata que entró
            </span>
            <h3 className="text-2xl sm:text-3xl font-black text-emerald-950 mt-1 break-words">
              {formatCOP(ingresosCaja)}
            </h3>
            <span className="block text-xs font-bold text-emerald-800 mt-1">
              Ventas cobradas de cacao
            </span>
          </div>
          <div className="p-3 bg-emerald-200 rounded-2xl border-2 border-emerald-400 text-emerald-950 shrink-0">
            <ArrowUpRight className="w-7 h-7" />
          </div>
        </div>

        {/* Plata que salió */}
        <div className="bg-rose-50 border-4 border-rose-600 p-5 rounded-3xl shadow-md flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-xs font-black text-rose-900 uppercase tracking-wide">
              Plata que salió
            </span>
            <h3 className="text-2xl sm:text-3xl font-black text-rose-950 mt-1 break-words">
              {formatCOP(egresosCaja)}
            </h3>
            <span className="block text-xs font-bold text-rose-800 mt-1">
              Jornales, abonos y fletes
            </span>
          </div>
          <div className="p-3 bg-rose-200 rounded-2xl border-2 border-rose-400 text-rose-950 shrink-0">
            <ArrowDownRight className="w-7 h-7" />
          </div>
        </div>
      </section>

      {/* 4. NAVEGACIÓN DE CONSULTA EN 3 BOTONES GRANDES Y SIN DUPLICADOS */}
      <div
        role="tablist"
        aria-label="Listas de ventas, gastos y compradores"
        className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#FAF6F0]/95 border-2 border-[#E6DDD0] p-2.5 rounded-3xl shadow-md"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'ventas'}
          onClick={() => setSubTab('ventas')}
          className={`px-4 py-3.5 rounded-2xl font-black text-base flex items-center justify-center gap-2.5 border-2 cursor-pointer transition-all ${
            subTab === 'ventas'
              ? 'bg-[#005F3C] text-white border-emerald-950 shadow-md'
              : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-100'
          }`}
        >
          <TrendingUp className="w-5 h-5 shrink-0" />
          <span>Ventas realizadas</span>
          <span className={`px-2 py-0.5 rounded-full text-xs font-black ${subTab === 'ventas' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-900'}`}>
            {ventas.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'gastos'}
          onClick={() => setSubTab('gastos')}
          className={`px-4 py-3.5 rounded-2xl font-black text-base flex items-center justify-center gap-2.5 border-2 cursor-pointer transition-all ${
            subTab === 'gastos'
              ? 'bg-rose-800 text-white border-rose-950 shadow-md'
              : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-100'
          }`}
        >
          <ArrowDownRight className="w-5 h-5 shrink-0" />
          <span>Gastos anotados</span>
          <span className={`px-2 py-0.5 rounded-full text-xs font-black ${subTab === 'gastos' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-900'}`}>
            {gastosRegistrados.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'clientes'}
          onClick={() => setSubTab('clientes')}
          className={`px-4 py-3.5 rounded-2xl font-black text-base flex items-center justify-center gap-2.5 border-2 cursor-pointer transition-all ${
            subTab === 'clientes'
              ? 'bg-[#2C1A11] text-amber-50 border-stone-950 shadow-md'
              : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-100'
          }`}
        >
          <Users className="w-5 h-5 shrink-0" />
          <span>Mis compradores</span>
          <span className={`px-2 py-0.5 rounded-full text-xs font-black ${subTab === 'clientes' ? 'bg-amber-400 text-[#1C0D02]' : 'bg-amber-100 text-amber-900'}`}>
            {clientes.length}
          </span>
        </button>
      </div>

      {/* 5. CONTENIDO PRINCIPAL SEGÚN LA PESTAÑA ACTIVA */}
      {subTab === 'ventas' ? (
        <div className="bg-white border-3 border-stone-300 rounded-3xl p-5 sm:p-6 shadow-md space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-stone-200 pb-4">
            <div>
              <h3 className="text-xl sm:text-2xl font-black text-stone-900 flex items-center gap-2">
                <TrendingUp className="w-6 h-6 text-emerald-700" />
                Ventas de Cacao Registradas
              </h3>
              <p className="text-xs sm:text-sm text-stone-600 font-semibold mt-0.5">
                Toca "Ver recibo" o "Factura PDF" en cualquier venta para imprimirla o guardarla.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openSalesHistoryPrintWindow({ ventas, clientes, fincas, currentUserName })}
                disabled={ventas.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-stone-300 disabled:text-stone-500 text-white text-sm font-black shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Printer className="w-4 h-4" />
                <span>Descargar PDF</span>
              </button>
              <VoiceHelpButton
                textToRead="Lista de ventas realizadas. Muestra a quién vendiste, cuánto te pagaron y botones para ver el recibo o descargar el historial en PDF."
                size="sm"
              />
            </div>
          </div>

          <div className="space-y-3.5">
            {ventas.length === 0 && (
              <div className="p-6 rounded-2xl border-2 border-dashed border-stone-300 text-center space-y-3 bg-stone-50">
                <p className="text-base text-stone-700 font-bold">
                  Todavía no has anotado ninguna venta.
                </p>
                <button
                  type="button"
                  onClick={() => setShowSaleModal(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-sm cursor-pointer shadow-sm"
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
                  className={`p-4 sm:p-5 rounded-2xl border-2 border-l-8 space-y-3 transition-colors ${
                    v.pagado
                      ? 'bg-emerald-50/60 border-emerald-200 border-l-emerald-600'
                      : 'bg-amber-50/70 border-amber-300 border-l-rose-600'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-xs font-black px-2.5 py-1 rounded-lg ${
                            v.pagado
                              ? 'bg-emerald-700 text-white'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {v.pagado ? 'Pagada' : 'Fiado · Por cobrar'}
                        </span>
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                            esDirecta
                              ? 'bg-amber-200 text-amber-950'
                              : 'bg-stone-200 text-stone-800'
                          }`}
                        >
                          {esDirecta ? 'Directo de la elba' : 'De bodega'}
                        </span>
                        <span className="text-xs font-bold text-stone-600 bg-white px-2.5 py-1 rounded-lg border border-stone-200">
                          {v.comprobanteNumero || 'VENTA'}
                        </span>
                      </div>
                      <h4 className="text-xl font-black text-stone-900 break-words">{clienteVisible}</h4>
                      <p className="text-sm font-semibold text-stone-600">
                        Finca: <strong className="text-stone-800">{finca?.nombre || 'General'}</strong> · Fecha: <strong className="text-stone-800">{v.fecha}</strong>
                      </p>
                    </div>

                    <div className="sm:text-right shrink-0">
                      <span className="text-2xl sm:text-3xl font-black text-emerald-950 block leading-tight">
                        {formatCOP(v.totalVenta)}
                      </span>
                      <span className="inline-block mt-1 text-xs sm:text-sm font-bold text-emerald-900 bg-white px-2.5 py-1 rounded-lg border border-emerald-300">
                        {v.kilosVendidos} Kg × {formatCOP(v.precioPorKg)}/Kg · {v.estadoCalidad === 'mal_estado' ? 'Mal estado' : 'Buen estado'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-black/10">
                    <span className="text-sm font-bold text-stone-700">
                      Forma de pago: <strong className="text-stone-900">{metodoPagoLabel(v.metodoPago)}</strong>
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPrintedVentaTicket(v)}
                        className="px-3.5 py-2 rounded-xl bg-white hover:bg-stone-100 text-emerald-900 border-2 border-emerald-400 text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <Printer className="w-4 h-4" />
                        Ver recibo
                      </button>
                      <button
                        type="button"
                        onClick={() => setInvoiceVenta(v)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <DollarSign className="w-4 h-4" />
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
        <div className="bg-white border-3 border-stone-300 rounded-3xl p-5 sm:p-6 shadow-md space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-stone-200 pb-4">
            <div>
              <h3 className="text-xl sm:text-2xl font-black text-stone-900 flex items-center gap-2">
                <ArrowDownRight className="w-6 h-6 text-rose-600" />
                Gastos Anotados ({gastosRegistrados.length})
              </h3>
              <p className="text-xs sm:text-sm font-semibold text-stone-600 mt-0.5">
                Pagos de jornales, abonos, transporte y herramientas de tu finca.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openExpensesPrintWindow(gastosRegistrados, egresosCaja)}
                disabled={gastosRegistrados.length === 0}
                className="px-4 py-2.5 rounded-xl bg-rose-800 hover:bg-rose-900 disabled:bg-stone-300 disabled:text-stone-500 text-white text-sm font-black flex items-center gap-2 shadow-sm cursor-pointer disabled:cursor-not-allowed"
              >
                <Printer className="w-4 h-4" />
                Imprimir gastos
              </button>
              <VoiceHelpButton
                textToRead={`Gastos anotados. Tienes ${gastosRegistrados.length} gastos registrados por un total de ${egresosCaja} pesos.`}
                size="sm"
              />
            </div>
          </div>

          {gastosRegistrados.length === 0 ? (
            <div className="p-6 rounded-2xl border-2 border-dashed border-stone-300 text-center space-y-3 bg-stone-50">
              <p className="text-base text-stone-700 font-bold">
                Todavía no tienes gastos anotados.
              </p>
              <button
                type="button"
                onClick={() => setShowExpenseModal(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-black text-sm cursor-pointer shadow-sm"
              >
                <ArrowDownRight className="w-4 h-4" />
                Anotar mi primer gasto
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="bg-rose-50 border-b-2 border-rose-200 text-rose-900 text-xs font-black uppercase">
                    <th className="p-3.5">Fecha</th>
                    <th className="p-3.5">Tipo de gasto</th>
                    <th className="p-3.5">Detalle</th>
                    <th className="p-3.5 text-right">Valor pagado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 text-sm sm:text-base font-bold text-stone-900">
                  {gastosRegistrados.map((gasto) => (
                    <tr key={gasto.id} className="hover:bg-rose-50/40">
                      <td className="p-3.5 whitespace-nowrap">{gasto.fecha}</td>
                      <td className="p-3.5">
                        <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-rose-100 text-rose-900 border border-rose-300">
                          {CATEGORIA_GASTO_LABELS[gasto.categoria] || gasto.categoria}
                        </span>
                      </td>
                      <td className="p-3.5">{gasto.concepto}</td>
                      <td className="p-3.5 text-right font-black text-rose-800 whitespace-nowrap">
                        -{formatCOP(gasto.monto)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-rose-50 border-t-2 border-rose-300 text-sm sm:text-base font-black">
                    <td colSpan={3} className="p-3.5 text-rose-950 uppercase">
                      Total gastos ({gastosRegistrados.length})
                    </td>
                    <td className="p-3.5 text-right text-rose-800 whitespace-nowrap">
                      -{formatCOP(egresosCaja)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* MIS COMPRADORES */
        <div className="bg-white border-3 border-stone-300 rounded-3xl p-5 sm:p-6 shadow-md space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-stone-200 pb-4">
            <div>
              <h3 className="text-xl sm:text-2xl font-black text-stone-900 flex items-center gap-2">
                <Users className="w-6 h-6 text-[#2C1A11]" />
                Mis Compradores de Cacao
              </h3>
              <p className="text-xs sm:text-sm text-stone-600 font-semibold mt-0.5">
                Guarda aquí cooperativas o compradores frecuentes para elegirlos rápido al vender.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowAddClienteModal(true)}
              className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-sm flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Agregar comprador</span>
            </button>
          </div>

          {clientes.length === 0 ? (
            <div className="p-6 rounded-2xl border-2 border-dashed border-stone-300 text-center space-y-3 bg-stone-50">
              <p className="text-base text-stone-700 font-bold">
                Todavía no tienes compradores guardados.
              </p>
              <p className="text-sm text-stone-600">
                Agrégales su nombre y teléfono para no tener que escribirlos cada vez que vendas cacao.
              </p>
              <button
                type="button"
                onClick={() => setShowAddClienteModal(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-sm cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                Agregar primer comprador
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {clientes.map((c) => (
                <div key={c.id} className="p-4 rounded-2xl bg-[#FAF6F0] border-2 border-stone-300 space-y-2">
                  <span className="inline-block bg-amber-200 text-amber-950 text-xs font-black px-2.5 py-0.5 rounded-lg">
                    {tipoClienteLabel(c.tipoCliente)}
                  </span>
                  <h4 className="text-lg font-black text-stone-900">{c.nombre}</h4>
                  <p className="text-sm text-stone-700 font-semibold">Documento: {c.documento}</p>
                  <p className="text-sm text-stone-700 font-semibold">Teléfono: {c.telefono}</p>
                  <p className="text-sm text-stone-700 font-semibold">Lugar: {c.municipio}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL PARA REGISTRAR VENTA (REQUISITO CLAVE Y AUTOMATIZACIÓN DE CAJA) */}
      {showSaleModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border-4 border-emerald-800 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl animate-scaleUp">
            <div className="flex items-center justify-between border-b-2 border-emerald-100 pb-2">
              <h3 className="text-2xl font-black text-stone-900 flex items-center gap-2">
                <TrendingUp className="w-7 h-7 text-emerald-700" />
                Registrar Nueva Venta de Cacao
              </h3>
              <button
                type="button"
                onClick={() => setShowSaleModal(false)}
                className="p-1 rounded-lg bg-stone-100 text-stone-700 hover:bg-stone-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRegisterSale} className="space-y-4">
              {/* Modo de venta: De bodega vs Directo de la elba */}
              <div>
                <span className="block text-sm font-extrabold text-stone-800 mb-1.5">
                  ¿De dónde sale el cacao que vendiste?
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setModoVenta('bodega');
                      setSaleError('');
                    }}
                    className={`p-3 rounded-2xl border-2 text-left transition-colors cursor-pointer ${
                      modoVenta === 'bodega'
                        ? 'bg-emerald-50 border-emerald-600 text-emerald-950'
                        : 'bg-stone-50 border-stone-300 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    <span className="block text-sm font-black">De bodega</span>
                    <span className="block text-xs font-semibold opacity-75 mt-0.5">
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
                    className={`p-3 rounded-2xl border-2 text-left transition-colors cursor-pointer ${
                      modoVenta === 'directa'
                        ? 'bg-amber-50 border-amber-600 text-amber-950'
                        : 'bg-stone-50 border-stone-300 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    <span className="block text-sm font-black">Directo de la elba</span>
                    <span className="block text-xs font-semibold opacity-75 mt-0.5">
                      Pesado donde el comprador
                    </span>
                  </button>
                </div>
              </div>

              {/* Cliente */}
              <div>
                <label className="block text-sm font-extrabold text-stone-800 mb-1">
                  1. ¿A quién le vendiste? (Escribe el nombre del comprador):
                </label>
                <input
                  list="clientes-venta"
                  value={clienteNombreSale}
                  onChange={(e) => setClienteNombreSale(e.target.value)}
                  placeholder="Ej: Cooperativa Cacaotera, Juan Pérez..."
                  className="w-full p-3 rounded-2xl border-2 border-stone-300 font-bold text-lg text-stone-900 bg-white"
                />
                <datalist id="clientes-venta">
                  {clientes.map((c) => (
                    <option key={c.id} value={c.nombre} />
                  ))}
                </datalist>
              </div>

              {/* Finca de Origen */}
              <div>
                <label className="block text-sm font-extrabold text-stone-800 mb-1">
                  2. ¿De qué finca proviene el cacao?:
                </label>
                <select
                  value={fincaIdSale}
                  onChange={(e) => {
                    setFincaIdSale(e.target.value);
                    setSelectedRecoleccionId('');
                    setKilosVendidos('');
                    setSaleError('');
                  }}
                  className="w-full p-3 rounded-2xl border-2 border-stone-300 font-bold text-base text-stone-900 bg-white"
                >
                  {fincas.map(f => (
                    <option key={f.id} value={f.id}>{f.nombre}</option>
                  ))}
                </select>
              </div>

              {/* Combo de Cosechas con saldo disponible (solo en modo bodega) */}
              {modoVenta === 'bodega' && (
                <div>
                  <label className="block text-sm font-extrabold text-stone-800 mb-1">
                    3. ¿Qué cosecha con saldo vas a vender?:
                  </label>
                  <select
                    value={selectedRecoleccionId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedRecoleccionId(nextId);
                      if (!nextId) setKilosVendidos('');
                      setSaleError('');
                    }}
                    className="w-full p-3 rounded-2xl border-2 border-amber-400 font-bold text-sm sm:text-base text-stone-900 bg-amber-50/40"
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
                <span className="block text-sm font-extrabold text-stone-800 mb-2">
                  {modoVenta === 'bodega' ? '4. Tipo de cacao a vender:' : '3. Tipo de cacao vendido:'}
                </span>
                <div className="grid grid-cols-2 gap-3">
                  {([
                    ['buen_estado', 'Buen estado', kilosBuenParaVenta],
                    ['mal_estado', 'Mal estado (menor calidad)', kilosMalParaVenta]
                  ] as const).map(([value, label, disp]) => {
                    const disabled = modoVenta === 'bodega' && disp <= 0;
                    const active = estadoCalidadSale === value && !disabled;
                    return (
                      <label
                        key={value}
                        className={`p-3 rounded-2xl border-2 font-black transition-colors ${
                          disabled
                            ? 'bg-stone-100 border-stone-200 text-stone-400 cursor-not-allowed'
                            : active
                              ? value === 'mal_estado'
                                ? 'bg-rose-100 border-rose-600 text-rose-950 cursor-pointer'
                                : 'bg-emerald-100 border-emerald-600 text-emerald-950 cursor-pointer'
                              : 'bg-stone-50 border-stone-300 text-stone-700 cursor-pointer hover:bg-stone-100'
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
                            className="mr-2"
                          />
                          <span className="text-sm">{label}</span>
                        </div>
                        {modoVenta === 'bodega' && (
                          <span className="block text-xs font-bold mt-1 ml-5">
                            {disp > 0 ? `${disp} Kg disponibles` : 'Sin kilos en bodega'}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              {(saleError || superaDisponible) && (
                <div className="p-3 rounded-2xl border-2 border-rose-300 bg-rose-50 text-rose-900 text-xs font-black">
                  {saleError || `Solo tienes ${disponibleSeleccionado} Kg disponibles en bodega en ${estadoCalidadSale === 'mal_estado' ? 'mal estado' : 'buen estado'}.`}
                </div>
              )}

              {/* Kilos y Precio por Kg */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-sm font-extrabold text-stone-800">
                      Kilos Vendidos (Kg):
                    </label>
                    {modoVenta === 'bodega' && disponibleSeleccionado > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setKilosVendidos(String(disponibleSeleccionado));
                          setSaleError('');
                        }}
                        className="text-[11px] font-black text-emerald-800 underline hover:text-emerald-950 cursor-pointer"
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
                    className={`w-full p-3 rounded-2xl border-2 font-black text-2xl ${
                      modoVenta === 'bodega' && disponibleSeleccionado <= 0
                        ? 'border-stone-300 bg-stone-100 text-stone-400 cursor-not-allowed'
                        : superaDisponible
                          ? 'border-rose-500 bg-rose-50 text-rose-950'
                          : 'border-emerald-500 text-emerald-950'
                    }`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-sm font-extrabold text-stone-800">
                      Precio por Kg ($ COP):
                    </label>
                    {precioReferenciaHoy !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setPrecioPorKg(String(precioReferenciaHoy));
                          setSaleError('');
                        }}
                        className="text-[11px] font-black text-emerald-800 underline hover:text-emerald-950 cursor-pointer"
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
                    className={`w-full p-3 rounded-2xl border-2 font-black text-2xl ${
                      modoVenta === 'bodega' && disponibleSeleccionado <= 0
                        ? 'border-stone-300 bg-stone-100 text-stone-400 cursor-not-allowed'
                        : 'border-emerald-500 text-emerald-950'
                    }`}
                  />
                </div>
              </div>

              {/* Estado del pago: Pagado vs Pendiente/Fiado */}
              <div>
                <span className="block text-sm font-extrabold text-stone-800 mb-1.5">
                  ¿Ya te pagaron esta venta?
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPagadoSale(true)}
                    className={`p-2.5 rounded-2xl border-2 text-xs sm:text-sm font-black transition-colors cursor-pointer ${
                      pagadoSale
                        ? 'bg-emerald-100 border-emerald-600 text-emerald-950'
                        : 'bg-stone-50 border-stone-300 text-stone-700'
                    }`}
                  >
                    Sí, ya me pagaron
                  </button>
                  <button
                    type="button"
                    onClick={() => setPagadoSale(false)}
                    className={`p-2.5 rounded-2xl border-2 text-xs sm:text-sm font-black transition-colors cursor-pointer ${
                      !pagadoSale
                        ? 'bg-amber-100 border-amber-600 text-amber-950'
                        : 'bg-stone-50 border-stone-300 text-stone-700'
                    }`}
                  >
                    No, quedó fiado (pendiente)
                  </button>
                </div>
              </div>

              {/* Total Calculado Automático */}
              <div className="bg-emerald-950 text-emerald-100 p-4 rounded-2xl border-2 border-emerald-500 text-center">
                <span className="block text-xs font-bold text-emerald-300 uppercase">VALOR TOTAL DE LA VENTA</span>
                <span className="text-3xl font-black text-emerald-200 block mt-1">{formatCOP(totalVentaCOP)}</span>
                <span className="text-xs text-emerald-300 font-semibold block mt-1">
                  {pagadoSale
                    ? '⚡ Se sumará automáticamente a la caja diaria de hoy.'
                    : '⏳ Quedará registrada como pendiente por cobrar (no entra a caja todavía).'}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSaleModal(false)}
                  className="px-4 py-3 rounded-2xl bg-stone-200 font-bold text-stone-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={(modoVenta === 'bodega' && disponibleSeleccionado <= 0) || superaDisponible || kilosNum <= 0 || precioNum <= 0}
                  className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-stone-300 disabled:text-stone-500 disabled:border-stone-400 disabled:cursor-not-allowed text-white font-black text-lg border-2 border-emerald-900 shadow-xl cursor-pointer"
                >
                  ¡Confirmar Venta!
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PARA REGISTRAR GASTO EN CAJA */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border-4 border-rose-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-xl font-black text-stone-900 flex items-center gap-2">
              <ArrowDownRight className="w-6 h-6 text-rose-600" />
              Registrar Salida de Dinero / Gasto
            </h3>

            <form onSubmit={handleRegisterExpense} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-stone-800 mb-1">Categoría:</label>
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
                  className="w-full p-2.5 rounded-xl border-2 border-stone-300 font-bold text-sm bg-white"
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
                <div className="space-y-2.5 p-3 rounded-2xl bg-amber-50 border-2 border-amber-300">
                  <div>
                    <label className="block text-xs font-black text-amber-950 mb-1">
                      Jornales registrados en cosechas:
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
                      className="w-full p-2.5 rounded-xl border-2 border-amber-400 font-bold text-sm bg-white text-stone-900"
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
                      <label className="block text-xs font-bold text-amber-900 mb-1">
                        Valor por jornal ($ COP) — {selectedJornalRecoleccion.jornalesUtilizados}{' '}
                        {selectedJornalRecoleccion.jornalesUtilizados === 1 ? 'jornal' : 'jornales'}:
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
                        className="w-full p-2.5 rounded-xl border-2 border-amber-400 font-black text-base text-amber-950 bg-white"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-stone-800">Concepto del Gasto:</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Pago 2 Jornales de recolección"
                  value={conceptoGasto}
                  onChange={(e) => setConceptoGasto(e.target.value)}
                  className="w-full p-3 rounded-2xl border-2 border-stone-300 font-bold text-base text-stone-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-800">Monto pagado ($ COP):</label>
                <input
                  type="number"
                  required
                  min="1"
                  step="1"
                  placeholder="Ej: 160000"
                  value={montoGasto}
                  onChange={(e) => setMontoGasto(e.target.value)}
                  className="w-full p-3 rounded-2xl border-2 border-rose-400 font-black text-2xl text-rose-950 bg-rose-50"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="px-4 py-2 rounded-xl bg-stone-200 font-bold text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-rose-700 text-white font-bold text-sm"
                >
                  Guardar Gasto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PARA IMPRIMIR COMPROBANTE DE VENTA */}
      {printedVentaTicket && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border-4 border-stone-900 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl font-mono">
            <div className="text-center border-b-2 border-dashed border-stone-400 pb-3">
              <h4 className="text-xl font-black font-sans uppercase">ADSO CACAO</h4>
              <p className="text-xs">COMPROBANTE DE VENTA DE CACAO</p>
              <p className="text-xs">{printedVentaTicket.comprobanteNumero}</p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span>Fecha:</span>
                <span className="font-bold">{printedVentaTicket.fecha}</span>
              </div>
              <div className="flex justify-between">
                <span>Comprador:</span>
                <span className="font-bold">{clientes.find((c) => c.id === printedVentaTicket.clienteId)?.nombre || printedVentaTicket.clienteNombre || 'Cliente'}</span>
              </div>
              <div className="flex justify-between">
                <span>Kilos Vendidos:</span>
                <span className="font-bold">{printedVentaTicket.kilosVendidos} Kg</span>
              </div>
              <div className="flex justify-between">
                <span>Precio / Kg:</span>
                <span className="font-bold">{formatCOP(printedVentaTicket.precioPorKg)}</span>
              </div>
              <div className="flex justify-between text-sm font-black border-t border-b py-2 my-2">
                <span>TOTAL RECAUDADO:</span>
                <span>{formatCOP(printedVentaTicket.totalVenta)}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 font-sans">
              <button
                type="button"
                onClick={() => setPrintedVentaTicket(null)}
                className="px-4 py-2 rounded-xl bg-stone-200 font-bold text-xs"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => {
                  window.print();
                }}
                className="px-4 py-2 rounded-xl bg-stone-900 text-white font-bold text-xs flex items-center gap-1"
              >
                <Printer className="w-4 h-4" /> Imprimir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE VISTA PREVIA Y GENERACIÓN DE FACTURA PDF */}
      {invoiceVenta && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border-4 border-lime-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-lime-100 pb-2">
              <h3 className="text-xl font-black text-stone-900 flex items-center gap-2">
                <DollarSign className="w-6 h-6 text-lime-700" />
                Factura Lista
              </h3>
              <button
                type="button"
                onClick={() => setInvoiceVenta(null)}
                className="p-1 rounded-lg bg-stone-100 text-stone-700 hover:bg-stone-200 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="bg-lime-50 border-2 border-lime-200 rounded-2xl p-4 space-y-2 text-sm font-bold text-stone-800">
              <p><span className="text-stone-500">Comprador:</span> {clientes.find((c) => c.id === invoiceVenta.clienteId)?.nombre || invoiceVenta.clienteNombre || 'Cliente'}</p>
              <p><span className="text-stone-500">Factura:</span> {invoiceVenta.comprobanteNumero}</p>
              <p><span className="text-stone-500">Fecha:</span> {invoiceVenta.fecha}</p>
              <p><span className="text-stone-500">Kilos:</span> {invoiceVenta.kilosVendidos} Kg</p>
              <p><span className="text-stone-500">Total:</span> {formatCOP(invoiceVenta.totalVenta)}</p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInvoiceVenta(null)}
                className="px-4 py-2 rounded-xl bg-stone-200 font-bold text-xs"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => openInvoiceWindow(invoiceVenta, clientes, fincas)}
                className="px-5 py-2 rounded-xl bg-lime-700 text-white font-bold text-sm flex items-center gap-1"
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
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border-4 border-stone-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-xl font-black text-stone-900">Agregar Nuevo Comprador/Cliente</h3>
            <form onSubmit={handleCreateCliente} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-stone-800">Nombre / Razón Social:</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Cooperativa Cacaotera"
                  value={nombreClienteNew}
                  onChange={(e) => setNombreClienteNew(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 font-bold text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-800">Cédula / NIT:</label>
                <input
                  type="text"
                  placeholder="Ej: 900.123.456-1"
                  value={docClienteNew}
                  onChange={(e) => setDocClienteNew(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 font-bold text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-800">Teléfono:</label>
                <input
                  type="text"
                  placeholder="Ej: 310 123 4567"
                  value={telClienteNew}
                  onChange={(e) => setTelClienteNew(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-stone-300 font-bold text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddClienteModal(false)}
                  className="px-4 py-2 rounded-xl bg-stone-200 font-bold text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-stone-900 text-white font-bold text-sm"
                >
                  Guardar Cliente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
