import React, { useState, useMemo, useEffect } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCRM } from '@/context/CRMContext';
import { MEETINGS_TABS, buildTabUrl, resolveTabWithFallback } from '@/utils/tabRouting';
import {
  StatusBadge,
  TabGroup,
  Modal,
  Toast,
  SearchInput,
  EmptyState,
} from '@/components/ui';
import { SkeletonLines } from '@/components/ui/xevrion-loader-set';
import { staggerStyle, rowStaggerStyle } from '@/components/AnimatedNumber';
import {
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  User,
  Plus,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  CalendarDays,
  List as ListIcon,
  Search,
  UserPlus,
  AlertCircle,
  CalendarRange,
  ArrowRight,
  Info,
  Filter,
  X,
  Phone,
} from 'lucide-react';
import type { Appointment, AppointmentStatus } from '@/types';
import { playSound } from '@/services/audio/AudioManager';
import { useReactiveNow, parseLocalDate, filterAppointmentsByPeriod, getDateRange } from '@/utils/dateFilters';
import {
  findMatchingLead,
  resolveAppointmentPhone,
} from '@/utils/entityMatching';
import {
  getEffectiveAppointmentStatus,
  isAppointmentRescheduled,
} from '@/utils/appointmentLifecycle';

type CalendarViewMode = 'day' | 'week' | 'month' | 'list';

export default function Meetings() {
  const { state, dispatch } = useCRM();
  const { tab: routeTab } = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const statusParam = searchParams.get('status');
  const viewParam = searchParams.get('view');
  const periodParam = searchParams.get('period');

  const { activeTab: activeStatusFilter, isInvalidRouteTab } = resolveTabWithFallback(
    MEETINGS_TABS,
    'all',
    routeTab,
    statusParam,
  );

  // Active view: 'day' | 'week' | 'month' | 'list'
  const [viewMode, setViewMode] = useState<CalendarViewMode>(() => {
    if (viewParam && ['day', 'week', 'month', 'list'].includes(viewParam)) {
      return viewParam as CalendarViewMode;
    }
    return statusParam ? 'list' : 'week';
  });
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (viewParam && ['day', 'week', 'month', 'list'].includes(viewParam)) {
      setViewMode(viewParam as CalendarViewMode);
    }
  }, [viewParam]);

  const now = useReactiveNow('minute');
  const nowMs = now.getTime();
  const getEffectiveStatus = (apt: Appointment): AppointmentStatus =>
    getEffectiveAppointmentStatus(apt, nowMs);

  // Selected date anchor (auto-advances when the real calendar month rolls over unless user navigated away)
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const prevMonthRef = React.useRef({ year: now.getFullYear(), month: now.getMonth() });

  useEffect(() => {
    const prev = prevMonthRef.current;
    if (now.getFullYear() !== prev.year || now.getMonth() !== prev.month) {
      setCurrentDate(curr => {
        if (curr.getFullYear() === prev.year && curr.getMonth() === prev.month) {
          return new Date(now);
        }
        return curr;
      });
      prevMonthRef.current = { year: now.getFullYear(), month: now.getMonth() };
    }
  }, [now]);

  // Modals
  const [selectedApt, setSelectedApt] = useState<Appointment | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isRescheduleOpen, setIsRescheduleOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const activeSelectedApt = useMemo(() => {
    if (!selectedApt) return null;
    const live = state.appointments.find(a => a.id === selectedApt.id);
    if (!live || live.isDeleted) return null;
    return live;
  }, [selectedApt, state.appointments]);

  const activeSelectedStatus = activeSelectedApt ? getEffectiveStatus(activeSelectedApt) : null;

  // Appointment creation form state
  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('existing');
  const [leadSearch, setLeadSearch] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<string>('');

  // New customer / appointment fields
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formType, setFormType] = useState('Whitening Consultation');
  const [formDate, setFormDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [formTime, setFormTime] = useState('10:00');
  const [formDuration, setFormDuration] = useState(30);
  const [formAssignedTo, setFormAssignedTo] = useState('Dr. Martinez');
  const [formLocation, setFormLocation] = useState('Office — Room 2');
  const [formNotes, setFormNotes] = useState('');

  // Reschedule form state
  const [rescheduleData, setRescheduleData] = useState({ date: '', time: '' });

  // ─── Operating Hours from Settings ───
  // Default to 9 AM - 5 PM if not set
  const businessHoursConfig = state.settings.businessHours;

  const getDayConfig = (date: Date) => {
    const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const dayKey = days[date.getDay()];
    return businessHoursConfig[dayKey] || { open: '09:00', close: '17:00', closed: false };
  };

  // Convert "09:00" or "02:00 PM" to 24-hour integer
  const parseHour = (timeStr: string) => {
    if (!timeStr) return 9;
    const raw = timeStr.trim();
    const match = raw.match(/^(\d{1,2}):(\d{2})(?:\s*(am|pm))?/i);
    if (!match) {
      const fallback = parseInt(raw.split(':')[0], 10);
      return Number.isNaN(fallback) ? 9 : fallback;
    }
    let h = parseInt(match[1], 10);
    const meridiem = match[3]?.toLowerCase();
    if (meridiem === 'pm' && h < 12) h += 12;
    if (meridiem === 'am' && h === 12) h = 0;
    return h;
  };

  // Timeline hours from business hours + any booked appointment hours so no booked slot is hidden
  const timelineHours = useMemo(() => {
    let startHour = 9;
    let endHour = 17;
    Object.values(businessHoursConfig).forEach(cfg => {
      if (!cfg.closed) {
        const o = parseHour(cfg.open);
        const c = parseHour(cfg.close);
        if (!isNaN(o) && o < startHour) startHour = o;
        if (!isNaN(c) && c > endHour) endHour = c;
      }
    });
    state.appointments.forEach(apt => {
      if (apt.isDeleted) return;
      const h = parseHour(apt.time);
      if (!isNaN(h)) {
        if (h < startHour) startHour = h;
        if (h > endHour) endHour = h;
      }
    });
    const hours = [];
    for (let h = startHour; h <= endHour; h++) {
      hours.push(h);
    }
    return hours;
  }, [businessHoursConfig, state.appointments]);

  // Format hour label: 9 -> "9:00 AM"
  const formatHourLabel = (h: number) => {
    const ampm = h >= 12 ? 'PM' : 'AM';
    const displayH = h % 12 === 0 ? 12 : h % 12;
    return `${displayH}:00 ${ampm}`;
  };

  // Period-scoped appointments when navigated with ?period=...
  const periodScopedAppointments = useMemo(() => {
    if (!periodParam) return state.appointments;
    return filterAppointmentsByPeriod(state.appointments, periodParam, now);
  }, [state.appointments, periodParam, now]);

  // ─── Filtered Appointments ───
  const filteredAppointments = useMemo(() => {
    return periodScopedAppointments.filter(apt => {
      // Status filter (evaluated using live time-aware effective status)
      if (activeStatusFilter !== 'all') {
        const effectiveStatus = getEffectiveAppointmentStatus(apt, nowMs);
        if (effectiveStatus !== activeStatusFilter) return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const resolvedPhone = resolveAppointmentPhone(apt, state.leads);
        const matchName = (apt.customerName || '').toLowerCase().includes(q);
        const matchPhone = (resolvedPhone || '').toLowerCase().includes(q);
        const matchType = (apt.type || '').toLowerCase().includes(q);
        const matchLocation = (apt.location || '').toLowerCase().includes(q);
        const matchDoctor = (apt.assignedTo || '').toLowerCase().includes(q);
        if (!matchName && !matchPhone && !matchType && !matchLocation && !matchDoctor) return false;
      }

      return true;
    });
  }, [periodScopedAppointments, activeStatusFilter, searchQuery, state.leads, nowMs]);

  // Filter tabs count (reactive to live time transitions)
  const statusTabs = useMemo(() => {
    const counts = {
      upcoming: 0,
      in_progress: 0,
      completed: 0,
      cancelled: 0,
      no_show: 0,
    };
    periodScopedAppointments.forEach(a => {
      counts[getEffectiveAppointmentStatus(a, nowMs)] += 1;
    });
    return [
      { key: 'all', label: 'All', count: periodScopedAppointments.length },
      { key: 'upcoming', label: 'Upcoming', count: counts.upcoming },
      { key: 'in_progress', label: 'In Progress', count: counts.in_progress },
      { key: 'completed', label: 'Completed', count: counts.completed },
      { key: 'cancelled', label: 'Cancelled', count: counts.cancelled },
      { key: 'no_show', label: 'No-Show', count: counts.no_show },
    ];
  }, [periodScopedAppointments, nowMs]);

  // ─── Date Navigations ───
  const formatISODate = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const handlePrev = () => {
    const next = new Date(currentDate);
    if (viewMode === 'day') next.setDate(next.getDate() - 1);
    else if (viewMode === 'week') next.setDate(next.getDate() - 7);
    else next.setMonth(next.getMonth() - 1);
    setCurrentDate(next);
    playSound('appointments.calendarSelect');
  };

  const handleNext = () => {
    const next = new Date(currentDate);
    if (viewMode === 'day') next.setDate(next.getDate() + 1);
    else if (viewMode === 'week') next.setDate(next.getDate() + 7);
    else next.setMonth(next.getMonth() + 1);
    setCurrentDate(next);
    playSound('appointments.calendarSelect');
  };

  const handleToday = () => {
    setCurrentDate(new Date());
    playSound('appointments.calendarSelect');
  };

  // Open modal with prefilled slot
  const openCreateModalWithSlot = (dateStr: string, timeStr = '10:00') => {
    setFormDate(dateStr);
    setFormTime(timeStr);
    setSelectedLeadId('');
    setCustomerMode('existing');
    setLeadSearch('');
    setIsCreateOpen(true);
  };

  // ─── Week Days Calculation (Monday to Sunday) ───
  const weekDays = useMemo(() => {
    const curr = new Date(currentDate);
    const dayOfWeek = curr.getDay(); // 0 is Sun, 1 is Mon...
    const distanceToMonday = (dayOfWeek + 6) % 7; // distance from Monday
    const monday = new Date(curr);
    monday.setDate(curr.getDate() - distanceToMonday);

    const days: { date: Date; dateStr: string; label: string; isToday: boolean; isClosed: boolean }[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const cfg = getDayConfig(d);
      days.push({
        date: d,
        dateStr: formatISODate(d),
        label: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
        isToday: formatISODate(d) === formatISODate(now),
        isClosed: cfg.closed,
      });
    }
    return days;
  }, [currentDate, businessHoursConfig, now]);

  // ─── Month Days Calculation ───
  const monthDays = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const firstDayIndex = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();

    const days = [];
    for (let i = 0; i < firstDayIndex; i++) {
      days.push({ day: null, dateStr: null });
    }
    for (let d = 1; d <= totalDays; d++) {
      const monthStr = String(month + 1).padStart(2, '0');
      const dayStr = String(d).padStart(2, '0');
      days.push({
        day: d,
        dateStr: `${year}-${monthStr}-${dayStr}`,
      });
    }
    return days;
  }, [currentDate]);

  // ─── Lead Selection Search ───
  const matchingLeads = useMemo(() => {
    const activeLeads = state.leads.filter(l => !l.isDeleted);
    if (!leadSearch.trim()) return activeLeads.slice(0, 5);
    const q = leadSearch.trim().toLowerCase();
    return activeLeads.filter(l =>
      (l.name || '').toLowerCase().includes(q) ||
      (l.phone || '').toLowerCase().includes(q) ||
      (l.email || '').toLowerCase().includes(q)
    );
  }, [state.leads, leadSearch]);

  // ─── Create Appointment Submission ───
  const handleCreateAppointment = (e: React.FormEvent) => {
    e.preventDefault();

    let targetLeadId = '';
    let customerName = '';
    let customerPhone = '';
    let customerEmail = '';

    if (customerMode === 'new') {
      if (!formName.trim() || !formPhone.trim()) {
        playSound('notifications.actionUnavailable');
        setToastMessage('Customer name and phone number are required.');
        return;
      }

      const cleanName = formName.trim();
      const cleanPhone = formPhone.trim();
      const cleanEmail = formEmail.trim();
      const existingMatch = findMatchingLead(state.leads, {
        name: cleanName,
        phone: cleanPhone,
      });

      if (existingMatch) {
        targetLeadId = existingMatch.id;
        customerName = existingMatch.name;
        customerPhone = existingMatch.phone || cleanPhone;
        customerEmail = existingMatch.email || cleanEmail;
      } else {
        // Leave leadId empty so backend atomically creates & returns the new Lead for this Name + Phone
        customerName = cleanName;
        customerPhone = cleanPhone;
        customerEmail = cleanEmail || `${(cleanName || 'contact').toLowerCase().replace(/\s+/g, '.')}@email.com`;
      }
    } else {
      // Existing lead mode
      const existing = state.leads.find(l => !l.isDeleted && l.id === selectedLeadId);
      if (!existing) {
        playSound('notifications.actionUnavailable');
        setToastMessage('Please select an existing lead or choose "Create New Customer".');
        return;
      }
      targetLeadId = existing.id;
      customerName = existing.name;
      customerPhone = existing.phone || '';
      customerEmail = existing.email || '';
    }

    const targetStatus = getEffectiveAppointmentStatus(
      { date: formDate, time: formTime, status: 'upcoming' },
      Date.now(),
    );

    const createdApt: Appointment = {
      id: `apt-${Date.now()}`,
      leadId: targetLeadId,
      customerName,
      customerPhone: customerPhone || undefined,
      customerEmail: customerEmail || undefined,
      type: formType,
      date: formDate,
      time: formTime,
      duration: Number(formDuration),
      assignedTo: formAssignedTo,
      location: formLocation,
      status: targetStatus,
      notes: formNotes,
      reminders: [
        { date: `${formDate}T09:00:00`, method: 'WhatsApp', status: 'Scheduled' },
      ],
    };

    dispatch({ type: 'ADD_APPOINTMENT', appointment: createdApt });
    if (activeStatusFilter !== 'all' && activeStatusFilter !== targetStatus) {
      navigate(buildTabUrl('/meetings', targetStatus, searchParams, ['status']), { replace: true });
    }
    playSound('appointments.booked');
    setIsCreateOpen(false);
    setToastMessage(
      targetStatus === 'in_progress'
        ? `Appointment logged as In Progress for ${customerName}.`
        : `Appointment booked for ${customerName}.`,
    );

    // Reset fields
    setFormName('');
    setFormPhone('');
    setFormEmail('');
    setFormNotes('');
  };

  // Status updates on existing appointment
  const handleUpdateStatus = (apt: Appointment, newStatus: AppointmentStatus, outcomeNote?: string) => {
    const updated: Appointment = {
      ...apt,
      status: newStatus,
      outcome: outcomeNote || apt.outcome,
    };
    dispatch({ type: 'UPDATE_APPOINTMENT', appointment: updated });
    setSelectedApt(updated);

    if (newStatus === 'completed') {
      playSound('appointments.completed');
      setToastMessage(`Completed! Associated deal ready for decision in Deals.`);
    } else if (newStatus === 'cancelled') {
      playSound('appointments.cancelled');
      setToastMessage(`Appointment marked as ${newStatus}.`);
    } else if (newStatus === 'no_show') {
      playSound('notifications.warning');
      setToastMessage(`Appointment marked as ${newStatus}.`);
    } else {
      playSound('appointments.rescheduled');
      setToastMessage(`Appointment marked as ${newStatus}.`);
    }
  };

  // Reschedule
  const handleRescheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelectedApt) return;

    const rescheduleMarker = `[Rescheduled to ${rescheduleData.date} at ${rescheduleData.time}]`;
    const baseNotes = activeSelectedApt.notes || '';
    const nextNotes = baseNotes.includes(rescheduleMarker)
      ? baseNotes
      : `${baseNotes}\n${rescheduleMarker}`.trim();

    const targetStatus = getEffectiveAppointmentStatus(
      { date: rescheduleData.date, time: rescheduleData.time, status: 'upcoming' },
      Date.now(),
    );

    const updated: Appointment = {
      ...activeSelectedApt,
      date: rescheduleData.date,
      time: rescheduleData.time,
      status: targetStatus,
      notes: nextNotes,
    };

    dispatch({ type: 'UPDATE_APPOINTMENT', appointment: updated });
    setSelectedApt(updated);
    if (activeStatusFilter !== 'all' && activeStatusFilter !== targetStatus) {
      navigate(buildTabUrl('/meetings', targetStatus, searchParams, ['status']), { replace: true });
    }
    playSound('appointments.rescheduled');
    setIsRescheduleOpen(false);
    setToastMessage(
      targetStatus === 'in_progress'
        ? `Rescheduled appointment for ${updated.customerName} (In Progress).`
        : `Rescheduled appointment for ${updated.customerName}.`,
    );
  };

  // Current day config for Day View
  const selectedDayConfig = getDayConfig(currentDate);
  const selectedDateStr = formatISODate(currentDate);

  if (isInvalidRouteTab) {
    return <Navigate to={buildTabUrl('/meetings', 'all', searchParams, ['status'])} replace />;
  }

  return (
    <div className="space-y-5 pb-8">
      {/* ─── Header & Controls Bar ─── */}
      <div
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[#EDF0ED]"
        style={staggerStyle(0, 250)}
      >
        <div>
          <h2 className="text-xl font-semibold text-[#171C19] tracking-[-0.02em]">
            Meetings & Calendar
          </h2>
          <p className="text-xs text-[#737B75] mt-0.5">
            Internal scheduling engine operating within business hours ({selectedDayConfig.open} – {selectedDayConfig.close})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Selector */}
          <div className="flex items-center bg-white p-1 rounded-xl border border-[#E8ECE8] shadow-xs text-xs font-medium">
            <button
              onClick={() => {
                if (viewMode !== 'day') playSound('appointments.calendarSelect');
                setViewMode('day');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                viewMode === 'day' ? 'bg-[#EAF5EF] text-[#075C46] font-semibold' : 'text-[#737B75] hover:text-[#171C19]'
              }`}
            >
              Daily
            </button>
            <button
              onClick={() => {
                if (viewMode !== 'week') playSound('appointments.calendarSelect');
                setViewMode('week');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                viewMode === 'week' ? 'bg-[#EAF5EF] text-[#075C46] font-semibold' : 'text-[#737B75] hover:text-[#171C19]'
              }`}
            >
              Weekly
            </button>
            <button
              onClick={() => {
                if (viewMode !== 'month') playSound('appointments.calendarSelect');
                setViewMode('month');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                viewMode === 'month' ? 'bg-[#EAF5EF] text-[#075C46] font-semibold' : 'text-[#737B75] hover:text-[#171C19]'
              }`}
            >
              Monthly
            </button>
            <button
              onClick={() => {
                if (viewMode !== 'list') playSound('appointments.calendarSelect');
                setViewMode('list');
              }}
              className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                viewMode === 'list' ? 'bg-[#EAF5EF] text-[#075C46] font-semibold' : 'text-[#737B75] hover:text-[#171C19]'
              }`}
              title="List View"
            >
              <ListIcon size={14} />
            </button>
          </div>

          <button
            onClick={() => openCreateModalWithSlot(selectedDateStr, '10:00')}
            className="btn-primary text-xs py-2 px-3.5"
          >
            <Plus size={15} />
            <span>Book Appointment</span>
          </button>
        </div>
      </div>

      {/* ─── Active Dashboard Filter Banner ─── */}
      {(statusParam || periodParam) && (
        <div
          className="flex items-center justify-between p-3 px-4 rounded-xl bg-[#EAF5EF] border border-[#087F5B]/20 text-xs text-[#075C46] shadow-xs"
          style={staggerStyle(45, 240)}
        >
          <div className="flex items-center gap-2">
            <Filter size={14} className="text-[#087F5B]" />
            <span>
              Applied Dashboard Filter:{' '}
              <strong>
                {statusParam
                  ? `${statusParam.replace(/_/g, ' ').toUpperCase()} Appointments`
                  : 'Filtered Appointments'}
              </strong>
              {periodParam ? ` • Reporting Period: ${getDateRange(periodParam, now).label}` : ''}
            </span>
          </div>
          <button
            onClick={() => {
              navigate('/meetings/all', { replace: true });
            }}
            className="text-xs font-semibold text-[#087F5B] hover:text-[#075C46] underline flex items-center gap-1 cursor-pointer"
          >
            <X size={13} />
            <span>Clear Filter & Show All</span>
          </button>
        </div>
      )}

      {/* ─── Filters & Search Toolbar ─── */}
      <div
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-[#E8ECE8] shadow-[0_1px_2px_rgba(23,28,25,0.02)]"
        style={staggerStyle(80, 250)}
      >
        <TabGroup
          tabs={statusTabs}
          activeTab={activeStatusFilter}
          onChange={() => {}}
          getTabHref={(key) => buildTabUrl('/meetings', key, searchParams, ['status'])}
        />

        <div className="flex items-center gap-2">
          <div className="w-full sm:w-64">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search customer, procedure..."
            />
          </div>
        </div>
      </div>

      {/* ─── Navigation Header (Date, Prev, Next, Today) ─── */}
      <div className="flex items-center justify-between px-1" style={staggerStyle(125, 240)}>
        <div className="flex items-center gap-3">
          <h3 className="text-base font-semibold text-[#171C19] tracking-tight">
            {viewMode === 'day' && currentDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            {viewMode === 'week' && `Week of ${weekDays[0].label} – ${weekDays[6].label}`}
            {viewMode === 'month' && currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            {viewMode === 'list' && 'Appointment Directory'}
          </h3>
          {selectedDayConfig.closed && (
            <span className="text-[11px] font-medium text-[#C44D4D] bg-[#FAEEEE] border border-[#C44D4D]/20 px-2.5 py-0.5 rounded-full">
              Business Closed
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleToday}
            className="btn-secondary text-xs py-1.5 px-3"
          >
            Today
          </button>
          <button
            onClick={handlePrev}
            className="p-1.5 rounded-lg border border-[#E8ECE8] hover:bg-white bg-[#F5F6F4] text-[#171C19] cursor-pointer"
            title="Previous"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            onClick={handleNext}
            className="p-1.5 rounded-lg border border-[#E8ECE8] hover:bg-white bg-[#F5F6F4] text-[#171C19] cursor-pointer"
            title="Next"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* ─── CALENDAR VIEW 1: DAILY VIEW ─── */}
      {viewMode === 'day' && (
        <div
          key="view-day"
          className="bg-white rounded-xl border border-[#E8ECE8] shadow-[0_1px_3px_rgba(23,28,25,0.03)] overflow-hidden"
          style={staggerStyle(165, 260)}
        >
          <div className="p-3.5 border-b border-[#EDF0ED] bg-[#F5F6F4]/50 flex items-center justify-between">
            <span className="text-xs font-semibold text-[#737B75] uppercase tracking-wide">
              {currentDate.toLocaleDateString('en-US', { weekday: 'long' })} Schedule Timeline
            </span>
            <span className="text-[11px] text-[#737B75]">
              Operating Hours: <strong className="text-[#171C19]">{selectedDayConfig.open} – {selectedDayConfig.close}</strong>
            </span>
          </div>

          {selectedDayConfig.closed ? (
            <div className="py-20 text-center text-xs text-[#737B75] space-y-2">
              <p className="font-semibold text-sm text-[#171C19]">Business is closed on this day.</p>
              <p>Operating hours can be adjusted in Settings under Business Hours.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#EDF0ED]">
              {timelineHours.map((hour, idx) => {
                const hourFormatted = String(hour).padStart(2, '0') + ':00';
                const nextHourFormatted = String(hour + 1).padStart(2, '0') + ':00';
                const slotAppointments = filteredAppointments.filter(
                  a => a.date === selectedDateStr && parseHour(a.time) === hour
                );

                return (
                  <div
                    key={hour}
                    style={rowStaggerStyle(idx, 200, 18, 12, 200)}
                    className="flex min-h-[72px] hover:bg-[#F5F6F4]/40 transition-colors group"
                  >
                    {/* Time Label Column */}
                    <div className="w-24 sm:w-28 p-3 text-right pr-4 border-r border-[#EDF0ED] bg-[#F5F6F4]/30 select-none">
                      <span className="text-xs font-mono font-medium text-[#737B75]">
                        {formatHourLabel(hour)}
                      </span>
                    </div>

                    {/* Timeline Slot Content */}
                    <div
                      className="flex-1 p-2 relative cursor-pointer"
                      onClick={() => openCreateModalWithSlot(selectedDateStr, hourFormatted)}
                    >
                      {slotAppointments.length === 0 ? (
                        <div className="h-full flex items-center text-[11px] text-[#9AA19B] opacity-0 group-hover:opacity-100 transition-opacity pl-2">
                          + Click to book {formatHourLabel(hour)}
                        </div>
                      ) : (
                        <div className="space-y-1.5" onClick={e => e.stopPropagation()}>
                          {slotAppointments.map(apt => {
                            const effectiveStatus = getEffectiveStatus(apt);
                            return (
                              <div
                                key={apt.id}
                                onClick={() => setSelectedApt(apt)}
                                className={`p-3 rounded-lg border text-xs cursor-pointer shadow-xs transition-transform hover:scale-[1.01] ${
                                  effectiveStatus === 'completed'
                                    ? 'bg-[#EAF5EF] border-[#087F5B]/30 text-[#075C46]'
                                    : effectiveStatus === 'in_progress'
                                    ? 'bg-[#FBF4E8] border-[#B7791F]/35 text-[#8A5A12] border-l-4 border-l-[#B7791F]'
                                    : effectiveStatus === 'no_show'
                                    ? 'bg-[#FAEEEE] border-[#C44D4D]/30 text-[#9B2C2C]'
                                    : effectiveStatus === 'cancelled'
                                    ? 'bg-[#F5F6F4] border-[#E8ECE8] text-[#737B75] line-through'
                                    : 'bg-white border-[#087F5B]/40 text-[#171C19] border-l-4 border-l-[#087F5B]'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold">{apt.customerName}</span>
                                    <span className="text-[11px] text-[#737B75]">• {apt.type}</span>
                                  </div>
                                  <StatusBadge
                                    status={
                                      isAppointmentRescheduled(apt, state.activities, nowMs)
                                        ? 'rescheduled'
                                        : effectiveStatus
                                    }
                                  />
                                </div>
                              <div className="flex items-center gap-3 mt-1 text-[11px] text-[#737B75]">
                                <span className="font-mono">{apt.time} ({apt.duration} min)</span>
                                <span>Doctor: {apt.assignedTo || 'General'}</span>
                                <span>Room: {apt.location}</span>
                              </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── CALENDAR VIEW 2: WEEKLY VIEW ─── */}
      {viewMode === 'week' && (
        <div
          key="view-week"
          className="bg-white rounded-xl border border-[#E8ECE8] shadow-[0_1px_3px_rgba(23,28,25,0.03)] overflow-x-auto"
          style={staggerStyle(165, 260)}
        >
          <div className="min-w-[850px]">
            {/* Week Days Header Row */}
            <div className="grid grid-cols-8 border-b border-[#EDF0ED] bg-[#F5F6F4]/70">
              <div className="p-3 text-xs font-semibold text-[#737B75] border-r border-[#EDF0ED] text-center">
                Time
              </div>
              {weekDays.map(day => (
                <div
                  key={day.dateStr}
                  onClick={() => {
                    playSound('appointments.calendarSelect');
                    setCurrentDate(day.date);
                    setViewMode('day');
                  }}
                  className={`p-2.5 text-center border-r border-[#EDF0ED] last:border-0 cursor-pointer transition-colors ${
                    day.isToday ? 'bg-[#EAF5EF]/70 font-semibold' : 'hover:bg-white'
                  }`}
                  title="Click to switch to Daily View"
                >
                  <p className="text-[11px] font-semibold text-[#737B75] uppercase tracking-wider">
                    {day.date.toLocaleDateString('en-US', { weekday: 'short' })}
                  </p>
                  <p className={`text-sm font-mono mt-0.5 ${day.isToday ? 'text-[#087F5B] font-bold' : 'text-[#171C19]'}`}>
                    {day.date.getDate()}
                  </p>
                  {day.isClosed && (
                    <span className="text-[9px] text-[#C44D4D] block uppercase font-medium">Closed</span>
                  )}
                </div>
              ))}
            </div>

            {/* Timeline Rows */}
            <div className="divide-y divide-[#EDF0ED]">
              {timelineHours.map(hour => {
                const hourFormatted = String(hour).padStart(2, '0') + ':00';

                return (
                  <div key={hour} className="grid grid-cols-8 min-h-[58px]">
                    {/* Hour label */}
                    <div className="p-2 text-right pr-3 border-r border-[#EDF0ED] bg-[#F5F6F4]/30 select-none">
                      <span className="text-[11px] font-mono text-[#737B75]">
                        {formatHourLabel(hour)}
                      </span>
                    </div>

                    {/* 7 day columns */}
                    {weekDays.map(day => {
                      const dayAppointments = filteredAppointments.filter(
                        a => a.date === day.dateStr && parseHour(a.time) === hour
                      );

                      return (
                        <div
                          key={day.dateStr}
                          onClick={() => {
                            if (!day.isClosed) {
                              openCreateModalWithSlot(day.dateStr, hourFormatted);
                            }
                          }}
                          className={`p-1 border-r border-[#EDF0ED] last:border-0 transition-colors relative group ${
                            day.isClosed ? 'bg-[#F5F6F4]/40 cursor-not-allowed' : 'hover:bg-[#F5F6F4]/30 cursor-pointer'
                          }`}
                        >
                          {dayAppointments.map(apt => {
                            const effectiveStatus = getEffectiveStatus(apt);
                            return (
                              <div
                                key={apt.id}
                                onClick={e => {
                                  e.stopPropagation();
                                  setSelectedApt(apt);
                                }}
                                className={`p-1.5 rounded border text-[11px] font-medium leading-tight truncate mb-1 shadow-xs transition-transform hover:scale-[1.02] cursor-pointer ${
                                  effectiveStatus === 'completed'
                                    ? 'bg-[#EAF5EF] border-[#087F5B]/30 text-[#075C46]'
                                    : effectiveStatus === 'in_progress'
                                    ? 'bg-[#FBF4E8] border-[#B7791F]/40 text-[#8A5A12] border-l-2 border-l-[#B7791F]'
                                    : effectiveStatus === 'no_show'
                                    ? 'bg-[#FAEEEE] border-[#C44D4D]/30 text-[#9B2C2C]'
                                    : effectiveStatus === 'cancelled'
                                    ? 'bg-[#F5F6F4] text-[#737B75] line-through'
                                    : 'bg-white border-[#087F5B]/50 text-[#171C19] border-l-2 border-l-[#087F5B]'
                                }`}
                              >
                                <div className="font-semibold truncate">{apt.customerName}</div>
                                <div className="text-[10px] text-[#737B75] truncate">
                                  {apt.time} • {effectiveStatus === 'in_progress' ? 'In Progress' : apt.type}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ─── CALENDAR VIEW 3: MONTHLY VIEW ─── */}
      {viewMode === 'month' && (
        <div
          key="view-month"
          className="bg-white rounded-xl border border-[#E8ECE8] shadow-[0_1px_3px_rgba(23,28,25,0.03)] overflow-hidden"
          style={staggerStyle(165, 260)}
        >
          {/* Header weekdays */}
          <div className="grid grid-cols-7 border-b border-[#EDF0ED] bg-[#F5F6F4]/70">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
              <div key={d} className="py-2.5 text-center text-xs font-semibold text-[#737B75] uppercase tracking-wider">
                {d}
              </div>
            ))}
          </div>

          {/* Month Cells Grid */}
          <div className="grid grid-cols-7 gap-px bg-[#EDF0ED]">
            {monthDays.map((item, idx) => {
              if (item.day === null) {
                return <div key={idx} className="min-h-[105px] bg-[#F5F6F4]/40" />;
              }

              const isToday = item.dateStr === formatISODate(now);
              const dayAppointments = filteredAppointments.filter(a => a.date === item.dateStr);

              return (
                <div
                  key={idx}
                  onClick={() => openCreateModalWithSlot(item.dateStr!, '10:00')}
                  className="min-h-[105px] p-2 bg-white hover:bg-[#F5F6F4]/40 transition-colors cursor-pointer group flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span
                        onClick={e => {
                          e.stopPropagation();
                          setCurrentDate(parseLocalDate(item.dateStr!) || new Date(item.dateStr!));
                          setViewMode('day');
                        }}
                        className={`text-xs font-mono font-semibold px-1.5 py-0.5 rounded cursor-pointer hover:bg-[#EAF5EF] ${
                          isToday ? 'bg-[#087F5B] text-white' : 'text-[#171C19]'
                        }`}
                        title="Click date to view daily timeline"
                      >
                        {item.day}
                      </span>
                      {dayAppointments.length > 0 && (
                        <span className="text-[10px] text-[#737B75] font-mono">
                          {dayAppointments.length} apt
                        </span>
                      )}
                    </div>

                    {/* Compact appointment chips */}
                    <div className="space-y-1">
                      {dayAppointments.slice(0, 2).map(apt => {
                        const effectiveStatus = getEffectiveStatus(apt);
                        return (
                          <div
                            key={apt.id}
                            onClick={e => {
                              e.stopPropagation();
                              setSelectedApt(apt);
                            }}
                            className={`p-1 rounded text-[10px] font-medium truncate border shadow-2xs ${
                              effectiveStatus === 'completed'
                                ? 'bg-[#EAF5EF] border-[#087F5B]/30 text-[#075C46]'
                                : effectiveStatus === 'in_progress'
                                ? 'bg-[#FBF4E8] border-[#B7791F]/40 text-[#8A5A12]'
                                : effectiveStatus === 'no_show'
                                ? 'bg-[#FAEEEE] border-[#C44D4D]/30 text-[#9B2C2C]'
                                : effectiveStatus === 'cancelled'
                                ? 'bg-[#F5F6F4] text-[#737B75] line-through'
                                : 'bg-white border-[#E8ECE8] text-[#171C19]'
                            }`}
                          >
                            <span className="font-semibold mr-1">{apt.time}</span>
                            <span className="truncate">{apt.customerName}</span>
                          </div>
                        );
                      })}
                      {dayAppointments.length > 2 && (
                        <span className="text-[10px] text-[#087F5B] font-medium block pl-1">
                          +{dayAppointments.length - 2} more
                        </span>
                      )}
                    </div>
                  </div>

                  <span className="text-[10px] text-[#9AA19B] opacity-0 group-hover:opacity-100 transition-opacity">
                    + Add
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── CALENDAR VIEW 4: LIST VIEW ─── */}
      {viewMode === 'list' && (
        <div key="view-list" className="card !p-0 overflow-hidden shadow-xs" style={staggerStyle(165, 260)}>
          {state.isLoading && filteredAppointments.length === 0 ? (
            <div className="p-6">
              <SkeletonLines label="Loading appointments" lines={4} widths={["w-1/2", "w-full", "w-5/6", "w-2/3"]} />
            </div>
          ) : filteredAppointments.length === 0 ? (
            <EmptyState
              icon={<CalendarIcon size={36} />}
              title="No appointments found"
              description="No scheduled meetings match your active filters."
              action={
                <button
                  onClick={() => openCreateModalWithSlot(selectedDateStr, '10:00')}
                  className="btn-primary text-xs mt-2"
                >
                  Book Appointment Now
                </button>
              }
            />
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Procedure Type</th>
                    <th>Date & Time</th>
                    <th>Duration</th>
                    <th>Doctor</th>
                    <th>Location</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAppointments.map((apt, idx) => (
                    <tr
                      key={apt.id}
                      onClick={() => setSelectedApt(apt)}
                      style={rowStaggerStyle(idx, 200, 22, 12, 220)}
                      className="hover:bg-[#F5F6F4]/70 cursor-pointer"
                    >
                      <td>
                        <span className="font-semibold text-[#171C19] text-xs block">
                          {apt.customerName}
                        </span>
                        {(() => {
                          const aptPhone = resolveAppointmentPhone(apt, state.leads);
                          return aptPhone ? (
                            <span className="text-[11px] text-[#737B75] font-mono block mt-0.5">
                              {aptPhone}
                            </span>
                          ) : null;
                        })()}
                      </td>
                      <td>
                        <span className="text-xs text-[#737B75]">{apt.type}</span>
                      </td>
                      <td>
                        <div className="text-xs">
                          <span className="font-medium text-[#171C19] block">{apt.date}</span>
                          <span className="text-[#737B75] font-mono text-[11px]">{apt.time}</span>
                        </div>
                      </td>
                      <td>
                        <span className="text-xs text-[#737B75] font-mono">{apt.duration} mins</span>
                      </td>
                      <td>
                        <span className="text-xs text-[#737B75]">{apt.assignedTo || 'General'}</span>
                      </td>
                      <td>
                        <span className="text-xs text-[#737B75] flex items-center gap-1">
                          <MapPin size={12} />
                          {apt.location}
                        </span>
                      </td>
                      <td>
                        <StatusBadge
                          status={
                            isAppointmentRescheduled(apt, state.activities, nowMs)
                              ? 'rescheduled'
                              : getEffectiveStatus(apt)
                          }
                        />
                      </td>
                      <td className="text-right" onClick={e => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {(getEffectiveStatus(apt) === 'in_progress' || getEffectiveStatus(apt) === 'upcoming') && (
                            <button
                              onClick={() =>
                                handleUpdateStatus(apt, 'completed', 'Consultation finished successfully.')
                              }
                              className="btn-primary text-xs py-1 px-2.5 bg-[#087F5B] hover:bg-[#075C46]"
                            >
                              Complete
                            </button>
                          )}
                          <button
                            onClick={() => setSelectedApt(apt)}
                            className="btn-secondary text-xs py-1 px-2.5"
                          >
                            View
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── REUSABLE APPOINTMENT CREATION MODAL ─── */}
      {/* Works for both Existing Leads and Brand New Customers */}
      <Modal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Schedule Appointment"
        size="lg"
      >
        <form onSubmit={handleCreateAppointment} className="space-y-4">
          {/* Customer Selection Choice */}
          <div className="p-3 rounded-xl bg-[#F5F6F4] border border-[#E8ECE8]">
            <span className="text-xs font-semibold text-[#171C19] block mb-2">
              Customer Assignment
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (customerMode !== 'existing') playSound('interface.tabSelect');
                  setCustomerMode('existing');
                }}
                className={`py-2 px-3 rounded-lg text-xs font-medium border text-center transition-all cursor-pointer ${
                  customerMode === 'existing'
                    ? 'bg-white border-[#087F5B] text-[#075C46] font-semibold shadow-xs'
                    : 'border-[#E8ECE8] text-[#737B75] hover:bg-white'
                }`}
              >
                Option 1: Select Existing Lead
              </button>
              <button
                type="button"
                onClick={() => {
                  if (customerMode !== 'new') playSound('interface.tabSelect');
                  setCustomerMode('new');
                }}
                className={`py-2 px-3 rounded-lg text-xs font-medium border text-center transition-all cursor-pointer ${
                  customerMode === 'new'
                    ? 'bg-white border-[#087F5B] text-[#075C46] font-semibold shadow-xs'
                    : 'border-[#E8ECE8] text-[#737B75] hover:bg-white'
                }`}
              >
                Option 2: Create New Customer
              </button>
            </div>
          </div>

          {/* Option 1: Search Existing Leads */}
          {customerMode === 'existing' ? (
            <div className="space-y-2">
              <label className="text-xs font-medium text-[#737B75] block">
                Search & Select Existing Contact *
              </label>
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9AA19B]" />
                <input
                  type="text"
                  value={leadSearch}
                  onChange={e => setLeadSearch(e.target.value)}
                  placeholder="Type name, phone or email..."
                  className="input pl-9 text-xs"
                />
              </div>

              <div className="max-h-40 overflow-y-auto border border-[#E8ECE8] rounded-lg divide-y divide-[#EDF0ED] bg-white">
                {matchingLeads.map(l => {
                  const isSelected = selectedLeadId === l.id;
                  return (
                    <div
                      key={l.id}
                      onClick={() => setSelectedLeadId(l.id)}
                      className={`p-2.5 flex items-center justify-between text-xs cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#EAF5EF] font-semibold text-[#075C46]' : 'hover:bg-[#F5F6F4]'
                      }`}
                    >
                      <div>
                        <span className="block text-[#171C19]">{l.name}</span>
                        <span className="text-[11px] text-[#737B75]">{[l.phone, l.email].filter(Boolean).join(' • ') || 'No contact info'}</span>
                      </div>
                      <StatusBadge status={l.status} />
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Option 2: New Customer Form */
            <div className="space-y-3 p-3.5 rounded-xl border border-[#087F5B]/30 bg-[#EAF5EF]/20">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#075C46]">
                <UserPlus size={14} />
                <span>New Customer Information (Will be auto-added to Leads)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-[#737B75] block mb-1">Full Name *</label>
                  <input
                    type="text"
                    required={customerMode === 'new'}
                    value={formName}
                    onChange={e => setFormName(e.target.value)}
                    placeholder="e.g. John Henderson"
                    className="input text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#737B75] block mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required={customerMode === 'new'}
                    value={formPhone}
                    onChange={e => setFormPhone(e.target.value)}
                    placeholder="+1 (555) 000-0000"
                    className="input text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-[#737B75] block mb-1">Email Address (Optional)</label>
                <input
                  type="email"
                  value={formEmail}
                  onChange={e => setFormEmail(e.target.value)}
                  placeholder="name@email.com"
                  className="input text-xs"
                />
              </div>
            </div>
          )}

          {/* Procedure Type & Provider */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-[#737B75] block mb-1">Procedure / Treatment Type *</label>
              <input
                type="text"
                required
                value={formType}
                onChange={e => setFormType(e.target.value)}
                placeholder="e.g. Whitening Consultation"
                className="input text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[#737B75] block mb-1">Doctor / Assigned Staff</label>
              <input
                type="text"
                value={formAssignedTo}
                onChange={e => setFormAssignedTo(e.target.value)}
                className="input text-xs"
              />
            </div>
          </div>

          {/* Timing & Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium text-[#737B75] block mb-1">Date *</label>
              <input
                type="date"
                required
                value={formDate}
                onChange={e => setFormDate(e.target.value)}
                className="input text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[#737B75] block mb-1">Start Time *</label>
              <input
                type="time"
                required
                value={formTime}
                onChange={e => setFormTime(e.target.value)}
                className="input text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[#737B75] block mb-1">Duration (min)</label>
              <select
                value={formDuration}
                onChange={e => setFormDuration(Number(e.target.value))}
                className="input text-xs"
              >
                <option value={15}>15 mins</option>
                <option value={30}>30 mins</option>
                <option value={45}>45 mins</option>
                <option value={60}>60 mins</option>
                <option value={90}>90 mins</option>
              </select>
            </div>
          </div>

          {/* Location & Notes */}
          <div>
            <label className="text-xs font-medium text-[#737B75] block mb-1">Location / Office Room</label>
            <input
              type="text"
              value={formLocation}
              onChange={e => setFormLocation(e.target.value)}
              className="input text-xs"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-[#737B75] block mb-1">Notes / Instructions</label>
            <textarea
              rows={2}
              value={formNotes}
              onChange={e => setFormNotes(e.target.value)}
              placeholder="Preparation notes..."
              className="input text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EDF0ED]">
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="btn-secondary text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary text-xs">
              Confirm & Book Meeting
            </button>
          </div>
        </form>
      </Modal>

      {/* ─── APPOINTMENT DETAILS MODAL ─── */}
      {activeSelectedApt && (
        <Modal
          open={!!activeSelectedApt}
          onClose={() => setSelectedApt(null)}
          title={`Appointment: ${activeSelectedApt.customerName}`}
          size="lg"
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#F5F6F4] border border-[#E8ECE8]">
              <div>
                <h4 className="text-sm font-semibold text-[#171C19]">{activeSelectedApt.type}</h4>
                <p className="text-xs text-[#737B75] mt-0.5 flex flex-wrap items-center gap-2">
                  <span>Assigned to: {activeSelectedApt.assignedTo || 'Practice Staff'}</span>
                  {(() => {
                    const phone = resolveAppointmentPhone(activeSelectedApt, state.leads);
                    return phone ? (
                      <span className="inline-flex items-center gap-1 font-mono text-[#171C19]">
                        • <Phone size={11} className="text-[#087F5B]" /> {phone}
                      </span>
                    ) : null;
                  })()}
                </p>
              </div>
              <StatusBadge
                status={
                  isAppointmentRescheduled(activeSelectedApt, state.activities, nowMs)
                    ? 'rescheduled'
                    : (activeSelectedStatus || activeSelectedApt.status)
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-lg border border-[#E8ECE8] bg-white">
                <span className="text-[10px] uppercase font-semibold text-[#737B75] block">Date</span>
                <span className="text-xs font-semibold text-[#171C19] mt-0.5 block">{activeSelectedApt.date}</span>
              </div>
              <div className="p-3 rounded-lg border border-[#E8ECE8] bg-white">
                <span className="text-[10px] uppercase font-semibold text-[#737B75] block">Time & Duration</span>
                <span className="text-xs font-semibold text-[#171C19] mt-0.5 block">{activeSelectedApt.time} ({activeSelectedApt.duration}m)</span>
              </div>
              <div className="p-3 rounded-lg border border-[#E8ECE8] bg-white">
                <span className="text-[10px] uppercase font-semibold text-[#737B75] block">Location</span>
                <span className="text-xs font-semibold text-[#171C19] mt-0.5 block truncate">{activeSelectedApt.location}</span>
              </div>
            </div>

            <div className="border border-[#E8ECE8] rounded-lg p-3 bg-white">
              <span className="text-xs font-semibold text-[#171C19] block mb-1">Appointment Notes</span>
              <p className="text-xs text-[#737B75] whitespace-pre-line leading-relaxed">
                {activeSelectedApt.notes || 'No notes logged for this appointment.'}
              </p>
            </div>

            {activeSelectedApt.outcome && (
              <div className="p-3 rounded-lg bg-[#EAF5EF] border border-[#087F5B]/20 text-xs text-[#075C46]">
                <strong className="block mb-0.5">Completed Outcome:</strong>
                <p>{activeSelectedApt.outcome}</p>
              </div>
            )}

            {activeSelectedStatus === 'in_progress' && (
              <div className="p-3 rounded-lg bg-[#FBF4E8] border border-[#B7791F]/25 text-xs text-[#8A5A12] flex items-center gap-2">
                <Clock size={14} className="shrink-0" />
                <span>
                  This appointment&apos;s scheduled time has been reached or passed. Mark it completed once finished, or reschedule / mark no-show.
                </span>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EDF0ED]">
              <div className="flex flex-wrap items-center gap-2">
                {(activeSelectedStatus === 'upcoming' || activeSelectedStatus === 'in_progress') && (
                  <>
                    <button
                      onClick={() => handleUpdateStatus(activeSelectedApt, 'completed', 'Consultation finished successfully.')}
                      className="btn-primary text-xs py-1.5 bg-[#087F5B] hover:bg-[#075C46]"
                    >
                      <CheckCircle2 size={14} /> Mark Completed
                    </button>
                    <button
                      onClick={() => {
                        setRescheduleData({ date: activeSelectedApt.date, time: activeSelectedApt.time });
                        setIsRescheduleOpen(true);
                      }}
                      className="btn-secondary text-xs py-1.5"
                    >
                      Reschedule
                    </button>
                    <button
                      onClick={() => handleUpdateStatus(activeSelectedApt, 'cancelled')}
                      className="btn-danger text-xs py-1.5"
                    >
                      <XCircle size={14} /> Cancel
                    </button>
                    <button
                      onClick={() => handleUpdateStatus(activeSelectedApt, 'no_show')}
                      className="btn-secondary text-xs py-1.5 text-[#C44D4D]"
                    >
                      Mark No-Show
                    </button>
                  </>
                )}
                {(activeSelectedStatus === 'cancelled' || activeSelectedStatus === 'no_show') && (
                  <button
                    onClick={() => {
                      setRescheduleData({ date: activeSelectedApt.date, time: activeSelectedApt.time });
                      setIsRescheduleOpen(true);
                    }}
                    className="btn-primary text-xs py-1.5 bg-[#087F5B] hover:bg-[#075C46]"
                  >
                    Reschedule Appointment
                  </button>
                )}
              </div>

              <button onClick={() => setSelectedApt(null)} className="btn-secondary text-xs py-1.5">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ─── RESCHEDULE MODAL ─── */}
      <Modal
        open={isRescheduleOpen}
        onClose={() => setIsRescheduleOpen(false)}
        title="Reschedule Appointment"
        size="sm"
      >
        <form onSubmit={handleRescheduleSubmit} className="space-y-4">
          <p className="text-xs text-[#737B75]">
            Updates the appointment time without creating a duplicate record.
          </p>
          <div>
            <label className="text-xs font-semibold text-[#171C19] block mb-1">New Date</label>
            <input
              type="date"
              required
              value={rescheduleData.date}
              onChange={e => setRescheduleData({ ...rescheduleData, date: e.target.value })}
              className="input text-xs"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#171C19] block mb-1">New Time</label>
            <input
              type="time"
              required
              value={rescheduleData.time}
              onChange={e => setRescheduleData({ ...rescheduleData, time: e.target.value })}
              className="input text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EDF0ED]">
            <button
              type="button"
              onClick={() => setIsRescheduleOpen(false)}
              className="btn-secondary text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary text-xs">
              Confirm Reschedule
            </button>
          </div>
        </form>
      </Modal>

      {/* Toast */}
      {toastMessage && (
        <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
      )}
    </div>
  );
}
