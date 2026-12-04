import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Plus, Trash2, X } from 'lucide-react';
import {
  completeCalendarioCultivo,
  createCalendarioCultivo,
  deleteCalendarioCultivo,
  fetchCalendarioAlertas,
  fetchCalendarioCultivo
} from '../services/api';
import type { CalendarioCultivoAlerta, CalendarioCultivoEvento, Finca, TipoLaborCultivo, ZonaCultivo } from '../types';

interface CultivationCalendarViewProps {
  token: string;
  fincas: Finca[];
  zonas: ZonaCultivo[];
  defaultFincaId?: string;
  onCalendarChanged: () => void;
}

const laborTypes: Array<{ value: TipoLaborCultivo; label: string }> = [
  { value: 'siembra', label: 'Siembra' },
  { value: 'abonado', label: 'Abonado' },
  { value: 'fumigacion', label: 'Fumigación' },
  { value: 'poda', label: 'Poda' },
  { value: 'control_maleza', label: 'Control de maleza' },
  { value: 'cosecha_estimada', label: 'Cosecha estimada' },
  { value: 'otro', label: 'Otro' }
];

const todayLocal = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const formatDate = (date: string) => {
  const day = date.slice(0, 10);
  const [year, month, dayOfMonth] = day.split('-').map(Number);
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(new Date(year, month - 1, dayOfMonth));
};

const priorityLabel: Record<CalendarioCultivoAlerta['prioridad_alerta'], string> = {
  atrasada: 'Atrasada',
  hoy: 'Para hoy',
  manana: 'Para mañana',
  proxima: 'Próxima'
};

const weekdays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

const laborColors: Record<TipoLaborCultivo, string> = {
  siembra: 'border-emerald-300 bg-emerald-100 text-emerald-950',
  abonado: 'border-amber-300 bg-amber-100 text-amber-950',
  fumigacion: 'border-sky-300 bg-sky-100 text-sky-950',
  poda: 'border-lime-300 bg-lime-100 text-lime-950',
  control_maleza: 'border-orange-300 bg-orange-100 text-orange-950',
  cosecha_estimada: 'border-violet-300 bg-violet-100 text-violet-950',
  otro: 'border-stone-300 bg-stone-100 text-stone-900'
};

const dateKey = (date: Date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0')
].join('-');

export const CultivationCalendarView: React.FC<CultivationCalendarViewProps> = ({
  token,
  fincas,
  zonas,
  defaultFincaId,
  onCalendarChanged
}) => {
  const [selectedFarmId, setSelectedFarmId] = useState(defaultFincaId || '');
  const [events, setEvents] = useState<CalendarioCultivoEvento[]>([]);
  const [alerts, setAlerts] = useState<CalendarioCultivoAlerta[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [workingEventId, setWorkingEventId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [laborType, setLaborType] = useState<TipoLaborCultivo>('abonado');
  const [zoneId, setZoneId] = useState('');
  const [plantingDate, setPlantingDate] = useState('');
  const [startDate, setStartDate] = useState(todayLocal);
  const [frequency, setFrequency] = useState('');
  const [notes, setNotes] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  useEffect(() => {
    if (fincas.length === 0) return;
    if (fincas.some((farm) => farm.id === selectedFarmId)) return;
    const preferredFarm = fincas.find((farm) => farm.id === defaultFincaId);
    setSelectedFarmId(preferredFarm?.id || fincas[0].id);
  }, [defaultFincaId, fincas, selectedFarmId]);

  useEffect(() => {
    if (!selectedFarmId) {
      setEvents([]);
      setAlerts([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');
    Promise.all([
      fetchCalendarioCultivo(token, selectedFarmId),
      fetchCalendarioAlertas(token, selectedFarmId)
    ]).then(([eventRows, alertRows]) => {
      if (cancelled) return;
      setEvents(eventRows);
      setAlerts(alertRows);
    }).catch((loadError: unknown) => {
      if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'No fue posible cargar el calendario.');
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [refreshKey, selectedFarmId, token]);

  const farmZones = useMemo(
    () => zonas.filter((zone) => zone.fincaId === selectedFarmId),
    [selectedFarmId, zonas]
  );
  const selectedFarm = fincas.find((farm) => farm.id === selectedFarmId);
  const inputClassName = 'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-stone-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100 disabled:bg-stone-100';
  const monthLabel = visibleMonth.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
  const calendarDays = useMemo(() => {
    const firstDay = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
    const mondayOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
    const totalCells = Math.max(35, Math.ceil((mondayOffset + daysInMonth) / 7) * 7);
    const firstVisibleDay = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1 - mondayOffset);
    return Array.from({ length: totalCells }, (_value, index) => {
      const date = new Date(firstVisibleDay);
      date.setDate(firstVisibleDay.getDate() + index);
      return date;
    });
  }, [visibleMonth]);
  const eventsByDate = useMemo(() => {
    const grouped = new Map<string, CalendarioCultivoEvento[]>();
    events.forEach((event) => {
      const key = event.proxima_fecha.slice(0, 10);
      const dayEvents = grouped.get(key) || [];
      dayEvents.push(event);
      grouped.set(key, dayEvents);
    });
    return grouped;
  }, [events]);
  const todayKey = todayLocal();

  const navigateMonth = (amount: number) => {
    setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() + amount, 1));
  };

  const openCreateModal = (date: string) => {
    setStartDate(date);
    setError('');
    setIsCreateModalOpen(true);
  };

  const closeCreateModal = () => {
    if (saving) return;
    setIsCreateModalOpen(false);
    setError('');
  };

  useEffect(() => {
    if (!isCreateModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) closeCreateModal();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCreateModalOpen, saving]);

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedFarmId) {
      setError('Primero selecciona una finca.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const created = await createCalendarioCultivo(token, {
        id_finca: Number(selectedFarmId),
        id_zona: zoneId ? Number(zoneId) : null,
        titulo: title.trim(),
        tipo_labor: laborType,
        fecha_siembra: laborType === 'siembra' && plantingDate ? plantingDate : null,
        fecha_inicio: startDate,
        frecuencia_dias: frequency ? Number(frequency) : null,
        notificar_dias_antes: 1,
        notas: notes.trim() || null
      });
      setEvents((current) => [...current, created].sort((a, b) => a.proxima_fecha.localeCompare(b.proxima_fecha)));
      setTitle('');
      setLaborType('abonado');
      setZoneId('');
      setPlantingDate('');
      setStartDate(todayLocal());
      setFrequency('');
      setNotes('');
      setIsCreateModalOpen(false);
      setRefreshKey((current) => current + 1);
      onCalendarChanged();
    } catch (createError: unknown) {
      setError(createError instanceof Error ? createError.message : 'No fue posible programar la labor.');
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async (eventId: number | string) => {
    const id = String(eventId);
    setError('');
    setWorkingEventId(id);
    try {
      const updated = await completeCalendarioCultivo(token, id);
      setEvents((current) => current.map((event) => String(event.id_evento) === id ? updated : event));
      setRefreshKey((current) => current + 1);
      onCalendarChanged();
    } catch (completeError: unknown) {
      setError(completeError instanceof Error ? completeError.message : 'No fue posible completar la labor.');
    } finally {
      setWorkingEventId(null);
    }
  };

  const handleDelete = async (eventId: number | string) => {
    const id = String(eventId);
    setError('');
    setWorkingEventId(id);
    try {
      await deleteCalendarioCultivo(token, id);
      setEvents((current) => current.filter((event) => String(event.id_evento) !== id));
      setAlerts((current) => current.filter((alert) => String(alert.id_evento) !== id));
      setRefreshKey((current) => current + 1);
      onCalendarChanged();
    } catch (deleteError: unknown) {
      setError(deleteError instanceof Error ? deleteError.message : 'No fue posible eliminar la labor.');
    } finally {
      setWorkingEventId(null);
    }
  };

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-col gap-4 rounded-2xl border border-emerald-800/20 bg-white/95 p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div>
          <p className="text-sm font-bold uppercase tracking-wider text-emerald-800">Seguimiento agrícola</p>
          <h2 className="flex items-center gap-2 text-3xl font-black text-stone-900">
            <CalendarDays className="h-8 w-8 text-emerald-800" />
            Calendario de cultivo
          </h2>
        </div>
        <div className="min-w-56">
          <label htmlFor="calendar-farm" className="mb-1 block text-sm font-bold text-stone-700">Finca</label>
          <select
            id="calendar-farm"
            className={inputClassName}
            value={selectedFarmId}
            onChange={(event) => setSelectedFarmId(event.currentTarget.value)}
            disabled={fincas.length === 0}
          >
            {fincas.length === 0 && <option value="">No hay fincas disponibles</option>}
            {fincas.map((farm) => <option key={farm.id} value={farm.id}>{farm.nombre}</option>)}
          </select>
        </div>
      </header>

      {alerts.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950" role="status">
          <h3 className="flex items-center gap-2 font-black"><AlertTriangle className="h-5 w-5" /> Labores que requieren atención</h3>
          <ul className="space-y-1 text-sm">
            {alerts.map((alert) => (
              <li key={String(alert.id_evento)}>
                <strong>{priorityLabel[alert.prioridad_alerta]}:</strong> {alert.titulo}
                {alert.nombre_zona ? ` · ${alert.nombre_zona}` : ''}
                {' · '}{formatDate(alert.proxima_fecha)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white/95 shadow-sm" aria-label="Calendario mensual de labores">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
          <div>
            <h3 className="text-xl font-black capitalize text-stone-900">{monthLabel}</h3>
            <p className="text-xs text-stone-600">Selecciona un día para programar una labor.</p>
          </div>
          <CalendarDays className="h-6 w-6 text-emerald-800" />
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => navigateMonth(-1)} aria-label="Mes anterior" className="rounded-lg border border-stone-300 p-2 text-stone-700 hover:bg-stone-100">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => setVisibleMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))} className="rounded-lg border border-stone-300 px-3 py-2 text-sm font-bold text-stone-700 hover:bg-stone-100">
              Hoy
            </button>
            <button type="button" onClick={() => navigateMonth(1)} aria-label="Mes siguiente" className="rounded-lg border border-stone-300 p-2 text-stone-700 hover:bg-stone-100">
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[700px]">
            <div className="grid grid-cols-7 border-b border-stone-200 bg-emerald-900 text-center text-xs font-bold text-white sm:text-sm">
              {weekdays.map((weekday) => (
                <div key={weekday} className="px-2 py-2.5">{weekday}</div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {calendarDays.map((date) => {
                const key = dateKey(date);
                const inVisibleMonth = date.getMonth() === visibleMonth.getMonth();
                const dayEvents = eventsByDate.get(key) || [];
                const isToday = key === todayKey;
                return (
                  <div
                    key={key}
                    className={`min-h-28 border-b border-r border-stone-200 p-1.5 sm:min-h-32 sm:p-2 ${
                      inVisibleMonth ? 'bg-white' : 'bg-stone-100 text-stone-400'
                    } ${isToday ? 'ring-2 ring-inset ring-emerald-600' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => openCreateModal(key)}
                      disabled={!selectedFarm || loading}
                      aria-label={`Programar labor para el ${formatDate(key)}`}
                      title={`Programar labor para el ${formatDate(key)}`}
                      className="mb-1 flex w-full items-center justify-between rounded-md px-1 py-0.5 text-left hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed"
                    >
                      <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                        isToday ? 'bg-emerald-800 text-white' : inVisibleMonth ? 'text-stone-700' : 'text-stone-400'
                      }`}>
                        {date.getDate()}
                      </span>
                      <Plus className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    </button>
                    <div className="space-y-1">
                      {dayEvents.slice(0, 3).map((event) => (
                        <button
                          key={String(event.id_evento)}
                          type="button"
                          title={`${event.titulo}${event.nombre_zona ? ` · ${event.nombre_zona}` : ''}`}
                          onClick={() => document.getElementById(`calendar-event-${event.id_evento}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                          className={`block w-full truncate rounded-md border px-1.5 py-1 text-left text-[10px] font-bold leading-tight sm:text-xs ${laborColors[event.tipo_labor]} ${
                            event.estado !== 'pendiente' ? 'opacity-60 line-through' : ''
                          }`}
                        >
                          {event.titulo}
                        </button>
                      ))}
                      {dayEvents.length > 3 && (
                        <p className="px-1 text-[10px] font-bold text-stone-600">+{dayEvents.length - 3} más</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-stone-200 px-4 py-3 text-xs text-stone-600 sm:px-6">
          {laborTypes.map((labor) => (
            <span key={labor.value} className="inline-flex items-center gap-1.5">
              <span className={`h-3 w-3 rounded-sm border ${laborColors[labor.value]}`} />
              {labor.label}
            </span>
          ))}
        </div>
      </section>

      {error && !isCreateModalOpen && <p className="rounded-xl border border-rose-200 bg-rose-50 p-4 font-medium text-rose-800" role="alert">{error}</p>}

      <section className="space-y-4 rounded-2xl border border-stone-200 bg-white/95 p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-xl font-black text-stone-900">Labores programadas</h3>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-900">{events.length}</span>
        </div>

        {loading ? (
          <p className="rounded-xl bg-stone-50 p-4 text-stone-600" role="status">Cargando calendario…</p>
        ) : events.length === 0 ? (
          <p className="rounded-xl bg-stone-50 p-4 text-stone-600">No hay labores programadas para {selectedFarm?.nombre || 'esta finca'}.</p>
        ) : (
          <ul className="space-y-3">
            {events.map((event) => {
              const pending = event.estado === 'pendiente';
              const busy = workingEventId === String(event.id_evento);
              return (
                <li id={`calendar-event-${event.id_evento}`} key={String(event.id_evento)} className="scroll-mt-24 rounded-xl border border-stone-200 p-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row">
                    <div className="min-w-0">
                      <p className="font-black text-stone-900">{event.titulo}</p>
                      <p className="text-sm text-stone-600">
                        {laborTypes.find((labor) => labor.value === event.tipo_labor)?.label || event.tipo_labor}
                        {event.nombre_zona ? ` · ${event.nombre_zona}` : ' · Toda la finca'}
                      </p>
                      <p className="mt-2 flex items-center gap-1 text-sm font-semibold text-emerald-900">
                        <Clock3 className="h-4 w-4" /> Próxima: {formatDate(event.proxima_fecha)}
                      </p>
                      <p className="text-xs text-stone-600">
                        {event.frecuencia_dias ? `Cada ${event.frecuencia_dias} días` : 'Sin repetición'}
                        {' · '}Aviso {event.notificar_dias_antes} día(s) antes
                        {' · '}<span className={pending ? 'text-amber-800' : 'text-emerald-800'}>{event.estado}</span>
                      </p>
                      {event.notas && <p className="mt-2 whitespace-pre-wrap text-sm text-stone-700">{event.notas}</p>}
                    </div>
                    <div className="flex shrink-0 gap-2 sm:flex-col">
                      {pending && (
                        <button type="button" onClick={() => handleComplete(event.id_evento)} disabled={busy} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60" title="Marcar como completada">
                          <CheckCircle2 className="h-4 w-4" /> Completar
                        </button>
                      )}
                      <button type="button" onClick={() => handleDelete(event.id_evento)} disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-3 py-2 text-sm font-bold text-rose-800 hover:bg-rose-50 disabled:opacity-60" title="Eliminar labor">
                        <Trash2 className="h-4 w-4" /> Eliminar
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {isCreateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeCreateModal();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-create-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7"
          >
            <div className="mb-5 flex items-center justify-between gap-3">
              <h3 id="calendar-create-title" className="flex items-center gap-2 text-xl font-black text-stone-900">
                <Plus className="h-5 w-5 text-emerald-700" /> Programar labor
              </h3>
              <button
                type="button"
                onClick={closeCreateModal}
                disabled={saving}
                aria-label="Cerrar formulario"
                className="rounded-lg p-2 text-stone-600 hover:bg-stone-100 disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
          {!selectedFarm && <p className="text-sm text-stone-600">Crea o asigna una finca antes de programar labores.</p>}

          <div>
            <label htmlFor="calendar-title" className="mb-1 block text-sm font-bold text-stone-700">Título</label>
            <input id="calendar-title" className={inputClassName} value={title} onChange={(event) => setTitle(event.currentTarget.value)} maxLength={150} required disabled={!selectedFarm || saving} placeholder="Ej. Abonar lote norte" />
          </div>

          <div>
            <label htmlFor="calendar-type" className="mb-1 block text-sm font-bold text-stone-700">Tipo de labor</label>
            <select id="calendar-type" className={inputClassName} value={laborType} onChange={(event) => setLaborType(event.currentTarget.value as TipoLaborCultivo)} disabled={!selectedFarm || saving}>
              {laborTypes.map((labor) => <option key={labor.value} value={labor.value}>{labor.label}</option>)}
            </select>
          </div>

          <div>
            <label htmlFor="calendar-zone" className="mb-1 block text-sm font-bold text-stone-700">Zona (opcional)</label>
            <select id="calendar-zone" className={inputClassName} value={zoneId} onChange={(event) => setZoneId(event.currentTarget.value)} disabled={!selectedFarm || saving}>
              <option value="">Toda la finca</option>
              {farmZones.map((zone) => <option key={zone.id} value={zone.id}>{zone.nombreZona}</option>)}
            </select>
          </div>

          {laborType === 'siembra' && (
            <div>
              <label htmlFor="calendar-planting-date" className="mb-1 block text-sm font-bold text-stone-700">Fecha de siembra (opcional)</label>
              <input id="calendar-planting-date" type="date" className={inputClassName} value={plantingDate} onChange={(event) => setPlantingDate(event.currentTarget.value)} disabled={saving} />
            </div>
          )}

          <div>
            <label htmlFor="calendar-start-date" className="mb-1 block text-sm font-bold text-stone-700">Fecha de inicio / próxima labor</label>
            <input id="calendar-start-date" type="date" className={inputClassName} value={startDate} onChange={(event) => setStartDate(event.currentTarget.value)} required disabled={!selectedFarm || saving} />
          </div>

          <div>
            <label htmlFor="calendar-frequency" className="mb-1 block text-sm font-bold text-stone-700">Repetir cada (días, opcional)</label>
            <input id="calendar-frequency" type="number" min="1" max="65535" className={inputClassName} value={frequency} onChange={(event) => setFrequency(event.currentTarget.value)} disabled={!selectedFarm || saving} placeholder="Ej. 15 o 30" />
          </div>

          <div>
            <label htmlFor="calendar-notes" className="mb-1 block text-sm font-bold text-stone-700">Notas (opcional)</label>
            <textarea id="calendar-notes" className={inputClassName} value={notes} onChange={(event) => setNotes(event.currentTarget.value)} rows={3} disabled={!selectedFarm || saving} />
          </div>

          <p className="text-xs text-stone-600">Se mostrará un aviso 1 día antes de la fecha programada.</p>
          {error && <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-800" role="alert">{error}</p>}
          <button type="button" onClick={closeCreateModal} disabled={saving} className="w-full rounded-xl border border-stone-300 px-4 py-3 font-bold text-stone-700 hover:bg-stone-100 disabled:opacity-60">
            Cancelar
          </button>
          <button type="submit" className="w-full rounded-xl bg-emerald-800 px-4 py-3 font-black text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60" disabled={!selectedFarm || saving}>
            {saving ? 'Guardando…' : 'Programar labor'}
          </button>
            </form>
          </section>
        </div>
      )}
    </section>
  );
};
