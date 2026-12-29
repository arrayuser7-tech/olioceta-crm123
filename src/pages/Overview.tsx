import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart, Bar, Cell,
  XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, LabelList,
} from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users, Calendar, Phone, CheckCircle2, Clock, Flame, Snowflake, Sun,
  ChevronDown, Sparkles, ArrowUpRight, ChevronRight, Mail, Tag, MapPin,
  Check, XCircle,
} from 'lucide-react';
import { Modal, StatusBadge } from '@/components/ui';
import { PeakChart } from '@/components/ui/peak-chart';
import { DonutChart } from '@/components/ui/donut-chart';
import { SkeletonLines } from '@/components/ui/xevrion-loader-set';
import { AnimatedNumber, staggerStyle, rowStaggerStyle } from '@/components/AnimatedNumber';
import type { Lead, Appointment, LeadTemperature, AppointmentStatus } from '@/types';
import { useCRM } from '@/context/CRMContext';
import {
  buildEffectiveRevenueDeals,
  getTotalWonRevenue, getWonDeals, getPendingPipelineValue,
  getConversionRate,
} from '@/utils/crmCalculations';
import {
  buildRevenuePeakSeries,
  mapTimePeriodToPeakPeriod,
  type PeakPeriod,
} from '@/utils/crmChartSeries';
import {
  useReactiveNow,
  parseLocalDate,
  filterLeadsByPeriod,
  filterAppointmentsByPeriod,
  filterDealsByPeriod,
  filterCostsByPeriod,
  filterPaidInvoicesByPeriod,
  getFilteredCostsData,
} from '@/utils/dateFilters';
import {
  doesAppointmentBelongToLead,
  doesCallBelongToLead,
  doesConversationBelongToLead,
  doesDealBelongToLead,
} from '@/utils/entityMatching';
import {
  getAppointmentScheduledTimestamp,
  getEffectiveAppointmentStatus,
} from '@/utils/appointmentLifecycle';
import { playSound } from '@/services/audio/AudioManager';

// Refined charts palette
const SOURCE_PALETTE = ['#087F5B', '#4778A8', '#B7791F', '#737B75', '#16865D', '#9AA19B'];

function fmt(n: number) {
  return '$' + Math.round(n).toLocaleString('en-US');
}

function timeAgo(dateStr: string) {
  const now = new Date();
  const d = new Date(dateStr);
  const diffMs = now.getTime() - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function getSourceKey(label: string): string {
  const map: Record<string, string> = {
    'Meta Ads': 'meta_ads',
    'Google Ads': 'google_ads',
    'Website': 'website',
    'Direct Calls': 'direct_call',
    'WhatsApp': 'whatsapp',
    'Referrals': 'referral',
    'Manual': 'manual',
  };
  return map[label] || label.toLowerCase().replace(/\s+/g, '_');
}

// Custom tooltip matching Linear/Stripe design standards
function CustomChartTooltip({ active, payload, label }: any) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        borderColor: '#E8ECE8',
        boxShadow: '0 4px 12px rgba(23, 28, 25, 0.06)',
      }}
      className="p-3 rounded-lg border text-xs min-w-[160px]"
    >
      <p style={{ color: '#737B75' }} className="font-medium mb-1.5 uppercase tracking-wider text-[10px]">
        {label}
      </p>
      <div className="space-y-1">
        {payload.map((entry: any, index: number) => {
          const isCount = entry.dataKey === 'count' || entry.name === 'Count' || entry.name === 'Leads';
          const displayName = entry.name || (isCount ? 'Leads' : 'Revenue Generated');
          const displayVal = typeof entry.value === 'number'
            ? isCount
              ? `${entry.value.toLocaleString()} leads`
              : fmt(entry.value)
            : entry.value;

          return (
            <div key={`item-${index}`} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-[#737B75]">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: entry.color || entry.fill }}
                />
                {displayName}
              </span>
              <span className="font-mono font-medium text-[#171C19]">{displayVal}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Dedicated tooltip for Lead Conversion Funnel showing non-dollar stage counts
function FunnelTooltip({ active, payload, label }: any) {
  if (!active || !payload || !payload.length) return null;
  const entry = payload[0];
  const count = typeof entry.value === 'number' ? entry.value : Number(entry.value) || 0;
  const stage = label || entry.payload?.stage || 'Stage';

  let stageLabel = `${count} ${stage}`;
  if (stage === 'Leads') {
    stageLabel = `${count} ${count === 1 ? 'Lead' : 'Leads'}`;
  } else if (stage === 'Contacted') {
    stageLabel = `${count} Contacted`;
  } else if (stage === 'Responded') {
    stageLabel = `${count} Responded`;
  } else if (stage === 'Meeting Booked') {
    stageLabel = `${count} ${count === 1 ? 'Meeting Booked' : 'Meetings Booked'}`;
  } else if (stage === 'Deal Won') {
    stageLabel = `${count} ${count === 1 ? 'Deal Won' : 'Deals Won'}`;
  }

  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        borderColor: '#E8ECE8',
        boxShadow: '0 4px 12px rgba(23, 28, 25, 0.08)',
      }}
      className="p-3 rounded-lg border text-xs min-w-[170px]"
    >
      <p style={{ color: '#737B75' }} className="font-medium mb-1.5 uppercase tracking-wider text-[10px]">
        {stage}
      </p>
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-[#737B75]">
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: entry.color || entry.fill || '#087F5B' }}
          />
          Volume
        </span>
        <span className="font-mono font-semibold text-[#171C19] text-xs">
          {stageLabel}
        </span>
      </div>
    </div>
  );
}

export default function Overview() {
  const { state, dispatch } = useCRM();
  const navigate = useNavigate();
  const [dateRange, setDateRange] = useState('current_month');
  const [revPeakPeriod, setRevPeakPeriod] = useState<PeakPeriod>(() => mapTimePeriodToPeakPeriod('current_month'));
  const [hoveredSource, setHoveredSource] = useState<string | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string | null>(null);

  const playEntrance = state.playDashboardEntrance;
  const [chartsReady, setChartsReady] = useState(() => !state.playDashboardEntrance);
  const [isDesktopViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );

  const countDelay = {
    rev1: playEntrance ? (isDesktopViewport ? 2320 : 700) : 110,
    rev2: playEntrance ? (isDesktopViewport ? 2395 : 770) : 160,
    metricBase: playEntrance ? (isDesktopViewport ? 2480 : 860) : 200,
  };

  useEffect(() => {
    if (chartsReady) return;
    const delay = window.innerWidth >= 1024 ? 2440 : 960;
    const timer = window.setTimeout(() => {
      setChartsReady(true);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [chartsReady]);

  const activeLead = useMemo(() => {
    return selectedLeadId ? state.leads.find(l => l.id === selectedLeadId) || null : null;
  }, [selectedLeadId, state.leads]);

  const activeAppointment = useMemo(() => {
    return selectedAppointmentId ? state.appointments.find(a => a.id === selectedAppointmentId) || null : null;
  }, [selectedAppointmentId, state.appointments]);

  const handleUpdateLeadTemperature = (lead: Lead, temp: LeadTemperature) => {
    const updated: Lead = { ...lead, temperature: temp };
    dispatch({ type: 'UPDATE_LEAD', lead: updated });
    playSound('leads.stageChange');
  };

  const handleUpdateAppointmentStatus = (apt: Appointment, status: AppointmentStatus) => {
    const updated: Appointment = {
      ...apt,
      status,
      outcome: status === 'completed' && !apt.outcome ? 'Consultation completed successfully.' : apt.outcome,
    };
    dispatch({ type: 'UPDATE_APPOINTMENT', appointment: updated });
    if (status === 'completed') {
      playSound('appointments.completed');
    } else if (status === 'cancelled') {
      playSound('appointments.cancelled');
    } else if (status === 'no_show') {
      playSound('notifications.warning');
    } else {
      playSound('appointments.rescheduled');
    }
  };

  const now = useReactiveNow();
  const liveTimeNow = useReactiveNow('minute');
  const currentMonthLabel = now.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  const priorMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const priorMonthLabel = priorMonthDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  const currentYearLabel = now.getFullYear();

  // Period-filtered datasets reactive to both dateRange and current month rollover
  const periodLeads = useMemo(() => filterLeadsByPeriod(state.leads, dateRange, now), [state.leads, dateRange, now]);
  const periodAppointments = useMemo(() => filterAppointmentsByPeriod(state.appointments, dateRange, now), [state.appointments, dateRange, now]);
  const periodDeals = useMemo(() => filterDealsByPeriod(state.deals, dateRange, now), [state.deals, dateRange, now]);
  const periodCosts = useMemo(() => filterCostsByPeriod(state.costs, dateRange, now), [state.costs, dateRange, now]);

  // Canonical calculations derived from period-filtered state
  // Paid invoices contribute to Total Revenue without double-counting linked won deals.
  const effectiveRevenueDeals = useMemo(
    () => buildEffectiveRevenueDeals(state.deals, state.invoices),
    [state.deals, state.invoices],
  );
  const periodRevenueDeals = useMemo(
    () => filterDealsByPeriod(effectiveRevenueDeals, dateRange, now),
    [effectiveRevenueDeals, dateRange, now],
  );
  const periodPaidInvoicesCount = useMemo(
    () => filterPaidInvoicesByPeriod(state.invoices, dateRange, now).length,
    [state.invoices, dateRange, now],
  );
  const totalWonRevenue = useMemo(() => getTotalWonRevenue(periodRevenueDeals), [periodRevenueDeals]);
  const wonDeals = useMemo(() => getWonDeals(periodDeals), [periodDeals]);
  const pendingDealsCount = useMemo(() => periodDeals.filter(d => d.status === 'pending').length, [periodDeals]);
  const pendingPipeline = useMemo(() => getPendingPipelineValue(periodDeals), [periodDeals]);
  const totalExpenses = useMemo(() => periodCosts.reduce((sum, c) => sum + (c.amount || 0), 0), [periodCosts]);
  const conversionRate = useMemo(() => getConversionRate(wonDeals.length, periodLeads.length), [wonDeals.length, periodLeads.length]);

  const costsData = useMemo(() => getFilteredCostsData(dateRange, state.costs, now), [dateRange, state.costs, now]);

  const revenuePeak = useMemo(
    () => buildRevenuePeakSeries(effectiveRevenueDeals, revPeakPeriod, now, dateRange),
    [effectiveRevenueDeals, revPeakPeriod, now, dateRange],
  );

  // Compute live acquisition sources strictly from period-filtered leads
  const leadsBySource = useMemo(() => {
    if (!periodLeads || periodLeads.length === 0) return [];

    const sourceLabels: Record<string, string> = {
      meta_ads: 'Meta Ads',
      google_ads: 'Google Ads',
      website: 'Website',
      direct_call: 'Direct Calls',
      whatsapp: 'WhatsApp',
      manual: 'Manual',
      referral: 'Referrals',
    };

    const counts: Record<string, number> = {};
    periodLeads.forEach(l => {
      const srcKey = l.source || 'website';
      const label = sourceLabels[srcKey] || srcKey.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
      counts[label] = (counts[label] || 0) + 1;
    });

    const total = periodLeads.length;
    return Object.entries(counts)
      .map(([source, count]) => ({
        source,
        count,
        percentage: total > 0 ? Math.round((count / total) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);
  }, [periodLeads]);

  const sourceDonutData = useMemo(
    () =>
      leadsBySource.map((item, i) => ({
        label: item.source,
        value: item.count,
        percentage: item.percentage,
        color: SOURCE_PALETTE[i % SOURCE_PALETTE.length],
      })),
    [leadsBySource],
  );

  const activeSourceSegment = useMemo(
    () => sourceDonutData.find((s) => s.label === hoveredSource) || null,
    [sourceDonutData, hoveredSource],
  );

  // Funnel strictly derived from operational page records (Leads, Calls, Messages, Meetings, Deals)
  const funnelData = useMemo(() => {
    const totalLeads = periodLeads.length;

    const contactedLeads = periodLeads.filter(l =>
      state.calls.some(c => doesCallBelongToLead(c, l)) ||
      state.conversations.some(conv => doesConversationBelongToLead(conv, l)) ||
      state.appointments.some(a => doesAppointmentBelongToLead(a, l)) ||
      state.deals.some(d => doesDealBelongToLead(d, l, state.appointments))
    ).length;

    const respondedLeads = periodLeads.filter(l =>
      state.calls.some(c => c.outcome === 'answered' && doesCallBelongToLead(c, l)) ||
      state.conversations.some(conv => doesConversationBelongToLead(conv, l) && (conv.messages || []).some(m => m.direction === 'inbound')) ||
      state.appointments.some(a => doesAppointmentBelongToLead(a, l)) ||
      state.deals.some(d => doesDealBelongToLead(d, l, state.appointments))
    ).length;

    const apptCount = periodAppointments.filter(a => a.status !== 'cancelled').length;
    const wonCount = wonDeals.length;

    return [
      { stage: 'Leads', count: totalLeads },
      { stage: 'Contacted', count: contactedLeads },
      { stage: 'Responded', count: respondedLeads },
      { stage: 'Meeting Booked', count: apptCount },
      { stage: 'Deal Won', count: wonCount },
    ];
  }, [periodLeads, periodAppointments, wonDeals.length, state.calls, state.conversations, state.appointments, state.deals]);

  const recentLeads = useMemo(() => {
    const oneDayAgo = new Date(liveTimeNow.getTime() - 24 * 60 * 60 * 1000);
    return state.leads
      .filter(l => new Date(l.dateReceived) >= oneDayAgo)
      .sort((a, b) => new Date(b.dateReceived).getTime() - new Date(a.dateReceived).getTime());
  }, [state.leads, liveTimeNow]);

  const upcomingAppointments = useMemo(() => {
    const nowMs = liveTimeNow.getTime();
    const threeDaysAheadMs = nowMs + 3 * 24 * 60 * 60 * 1000;

    return state.appointments
      .map(a => ({
        appointment: a,
        ts: getAppointmentScheduledTimestamp(a.date, a.time),
        effectiveStatus: getEffectiveAppointmentStatus(a, nowMs),
      }))
      .filter(({ effectiveStatus, ts }) => {
        if (effectiveStatus !== 'upcoming' || ts === null) return false;
        return ts > nowMs && ts <= threeDaysAheadMs;
      })
      .sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0))
      .map(({ appointment }) => appointment);
  }, [state.appointments, liveTimeNow]);

  const sourceLabels: Record<string, string> = {
    meta_ads: 'Meta Ads',
    google_ads: 'Google Ads',
    website: 'Website',
    direct_call: 'Direct Call',
    whatsapp: 'WhatsApp',
    manual: 'Manual',
    referral: 'Referral',
  };

  return (
    <div className="space-y-6 pb-8">
      {/* ─── Compact Polished Header ─── */}
      <div
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-[#EDF0ED]"
        style={
          playEntrance
            ? { animation: 'dash-fade-in 260ms ease-out var(--dash-header-delay) both' }
            : staggerStyle(0, 240)
        }
      >
        <div
          style={
            playEntrance
              ? { animation: 'dash-card-enter 280ms cubic-bezier(0.22, 1, 0.36, 1) var(--dash-header-delay) both' }
              : staggerStyle(0, 260)
          }
        >
          <h2 className="text-xl font-semibold text-[#171C19] tracking-[-0.02em]">
            Dashboard
          </h2>
          <p className="text-xs text-[#737B75] mt-0.5">
            {state.settings.businessName} — Financial intelligence and automated operations
          </p>
        </div>

        {/* Date Selector & Status Indicator */}
        <div
          className="flex items-center gap-2"
          style={
            playEntrance
              ? { animation: 'dash-card-enter 260ms cubic-bezier(0.22, 1, 0.36, 1) var(--dash-header-sub-delay) both' }
              : staggerStyle(55, 250)
          }
        >
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAF5EF] border border-[#087F5B]/20 text-[11px] font-medium text-[#075C46]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#087F5B]" />
            <span>Telemetry Live</span>
          </div>

          <div className="relative">
            <select
              value={dateRange}
              onChange={e => {
                const next = e.target.value;
                const mapped = mapTimePeriodToPeakPeriod(next);
                setDateRange(next);
                setRevPeakPeriod(mapped);
                playSound('charts.dateRange');
              }}
              className="text-xs font-medium text-[#171C19] bg-white border border-[#E8ECE8] rounded-lg px-3 py-1.5 pr-7 appearance-none cursor-pointer focus:outline-none focus:border-[#087F5B] transition-colors"
            >
              <option value="current_month">Current Month ({currentMonthLabel})</option>
              <option value="last_30_days">Last 30 Days</option>
              <option value="prior_month">Prior Month ({priorMonthLabel})</option>
              <option value="last_quarter">Last 90 Days</option>
              <option value="year_to_date">Year to Date ({currentYearLabel})</option>
            </select>
            <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#737B75] pointer-events-none" />
          </div>
        </div>
      </div>

      {/* ─── Financial Summary: Primary Financial Metrics ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Metric 1: Total Revenue Generated */}
        <div
          onClick={() => {
            playSound('interface.buttonSecondary');
            navigate(`/deals/won?period=${dateRange}`);
          }}
          style={
            playEntrance
              ? { animation: 'dash-card-enter 280ms cubic-bezier(0.22, 1, 0.36, 1) var(--dash-rev1-delay) both' }
              : staggerStyle(100, 270)
          }
          className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.03)] hover:border-[#087F5B] hover:shadow-md transition-all cursor-pointer group"
          title="Click to view all closed-won deals"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#737B75] group-hover:text-[#087F5B] transition-colors flex items-center gap-1.5">
              Total Revenue Generated
              <ArrowUpRight size={13} className="text-[#9AA19B] group-hover:text-[#087F5B] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </span>
            <span className="text-[11px] font-medium text-[#075C46] bg-[#EAF5EF] px-2 py-0.5 rounded border border-[#087F5B]/20 group-hover:bg-[#087F5B] group-hover:text-white transition-colors">
              {wonDeals.length} Won Deal{wonDeals.length === 1 ? '' : 's'}
              {periodPaidInvoicesCount > 0
                ? ` · ${periodPaidInvoicesCount} Paid Inv.`
                : ''} →
            </span>
          </div>

          <div className="flex items-baseline gap-3 my-1">
            <span className="text-3xl sm:text-4xl font-semibold text-[#171C19] tracking-tight font-mono">
              <AnimatedNumber value={totalWonRevenue} delay={countDelay.rev1} duration={500} formatter={fmt} />
            </span>
            <span className="text-xs font-medium text-[#16865D] flex items-center gap-0.5">
              <Check size={14} /> Finalized Value
            </span>
          </div>

          <p className="text-xs text-[#737B75] mt-2 leading-relaxed">
            Closed-won contracts and paid invoices (without double-counting linked deals). Click to inspect won deals.
          </p>
        </div>

        {/* Metric 2: Pending Pipeline Potential */}
        <div
          onClick={() => {
            playSound('interface.buttonSecondary');
            navigate(`/deals/pending?period=${dateRange}`);
          }}
          style={
            playEntrance
              ? { animation: 'dash-card-enter 280ms cubic-bezier(0.22, 1, 0.36, 1) var(--dash-rev2-delay) both' }
              : staggerStyle(145, 270)
          }
          className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.03)] hover:border-[#B7791F] hover:shadow-md transition-all relative overflow-hidden cursor-pointer group"
          title="Click to view pending pipeline deals"
        >
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-[#B7791F]" />

          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#B7791F] flex items-center gap-1.5">
              Pending Pipeline Potential
              <ArrowUpRight size={13} className="text-[#B7791F] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </span>
            <span className="text-[11px] font-medium text-[#975A16] bg-[#FBF4E8] px-2 py-0.5 rounded border border-[#B7791F]/20 group-hover:bg-[#B7791F] group-hover:text-white transition-colors">
              {pendingDealsCount} Awaiting Decision →
            </span>
          </div>

          <div className="flex items-baseline gap-3 my-1">
            <span className="text-3xl sm:text-4xl font-semibold text-[#171C19] tracking-tight font-mono">
              <AnimatedNumber value={pendingPipeline} delay={countDelay.rev2} duration={500} formatter={fmt} />
            </span>
            <span className="text-xs text-[#737B75]">
              Active opportunities
            </span>
          </div>

          <p className="text-xs text-[#737B75] mt-2 leading-relaxed">
            Potential contract value for deals pending consultation completion or owner review. Click to inspect.
          </p>
        </div>
      </div>

      {/* ─── Supporting Operational Metrics Grid ─── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {/* New Leads */}
        <div
          onClick={() => navigate(`/leads?period=${dateRange}`)}
          style={
            playEntrance
              ? { animation: 'dash-card-enter 250ms cubic-bezier(0.22, 1, 0.36, 1) var(--dash-metric-base) both' }
              : staggerStyle(185, 250)
          }
          className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-[0_1px_2px_rgba(23,28,25,0.02)] hover:border-[#087F5B] hover:shadow-xs transition-all cursor-pointer group"
          title="Click to view all leads"
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wide text-[#737B75] group-hover:text-[#087F5B] transition-colors">
              New Leads
            </span>
            <ArrowUpRight size={12} className="text-[#9AA19B] group-hover:text-[#087F5B] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-semibold text-[#171C19] tracking-tight font-mono">
              <AnimatedNumber value={periodLeads.length} delay={countDelay.metricBase} duration={420} />
            </span>
            <span className="text-[11px] font-medium text-[#16865D]">
              Active
            </span>
          </div>
          <span className="text-[11px] text-[#9AA19B] group-hover:text-[#087F5B] block mt-1 transition-colors">Total inquiries →</span>
        </div>

        {/* Appointments */}
        <div
          onClick={() => navigate(`/meetings?period=${dateRange}`)}
          style={
            playEntrance
              ? { animation: 'dash-card-enter 250ms cubic-bezier(0.22, 1, 0.36, 1) calc(var(--dash-metric-base) + 45ms) both' }
              : staggerStyle(225, 250)
          }
          className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-[0_1px_2px_rgba(23,28,25,0.02)] hover:border-[#087F5B] hover:shadow-xs transition-all cursor-pointer group"
          title="Click to view all appointments in schedule"
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wide text-[#737B75] group-hover:text-[#087F5B] transition-colors">
              Appointments
            </span>
            <ArrowUpRight size={12} className="text-[#9AA19B] group-hover:text-[#087F5B] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-semibold text-[#171C19] tracking-tight font-mono">
              <AnimatedNumber value={periodAppointments.length} delay={countDelay.metricBase + 45} duration={420} />
            </span>
            <span className="text-[11px] text-[#737B75]">
              Booked
            </span>
          </div>
          <span className="text-[11px] text-[#9AA19B] group-hover:text-[#087F5B] block mt-1 transition-colors">Schedule total →</span>
        </div>

        {/* Deals Won */}
        <div
          onClick={() => navigate(`/deals/won?period=${dateRange}`)}
          style={
            playEntrance
              ? { animation: 'dash-card-enter 250ms cubic-bezier(0.22, 1, 0.36, 1) calc(var(--dash-metric-base) + 90ms) both' }
              : staggerStyle(265, 250)
          }
          className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-[0_1px_2px_rgba(23,28,25,0.02)] hover:border-[#087F5B] hover:shadow-xs transition-all cursor-pointer group"
          title="Click to view all won deals"
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wide text-[#737B75] group-hover:text-[#087F5B] transition-colors">
              Deals Won
            </span>
            <ArrowUpRight size={12} className="text-[#9AA19B] group-hover:text-[#087F5B] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-semibold text-[#171C19] tracking-tight font-mono">
              <AnimatedNumber value={wonDeals.length} delay={countDelay.metricBase + 90} duration={420} />
            </span>
            <span className="text-[11px] text-[#087F5B] font-mono font-semibold">
              <AnimatedNumber value={totalWonRevenue} delay={countDelay.metricBase + 90} duration={420} formatter={fmt} />
            </span>
          </div>
          <span className="text-[11px] text-[#9AA19B] group-hover:text-[#087F5B] block mt-1 transition-colors">Closed contracts →</span>
        </div>

        {/* Conversion Rate */}
        <div
          onClick={() => navigate(`/analytics?section=funnel&period=${dateRange}`)}
          style={
            playEntrance
              ? { animation: 'dash-card-enter 250ms cubic-bezier(0.22, 1, 0.36, 1) calc(var(--dash-metric-base) + 135ms) both' }
              : staggerStyle(305, 250)
          }
          className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-[0_1px_2px_rgba(23,28,25,0.02)] hover:border-[#087F5B] hover:shadow-xs transition-all cursor-pointer group"
          title="Click to open conversion & funnel analytics"
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wide text-[#737B75] group-hover:text-[#087F5B] transition-colors">
              Conversion Rate
            </span>
            <ArrowUpRight size={12} className="text-[#9AA19B] group-hover:text-[#087F5B] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-semibold text-[#171C19] tracking-tight font-mono">
              <AnimatedNumber
                value={conversionRate}
                delay={countDelay.metricBase + 135}
                duration={420}
                formatter={(v) => `${Math.round(v)}%`}
              />
            </span>
            <span className="text-[11px] text-[#16865D]">
              Won / Leads
            </span>
          </div>
          <span className="text-[11px] text-[#9AA19B] group-hover:text-[#087F5B] block mt-1 transition-colors">Performance ratio →</span>
        </div>

        {/* Total Expenses */}
        <div
          onClick={() => navigate(`/costs?period=${dateRange}`)}
          style={
            playEntrance
              ? { animation: 'dash-card-enter 250ms cubic-bezier(0.22, 1, 0.36, 1) calc(var(--dash-metric-base) + 180ms) both' }
              : staggerStyle(345, 250)
          }
          className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-[0_1px_2px_rgba(23,28,25,0.02)] hover:border-[#087F5B] hover:shadow-xs transition-all cursor-pointer group col-span-2 sm:col-span-1"
          title="Click to open Costs & Usage page"
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-medium uppercase tracking-wide text-[#737B75] group-hover:text-[#087F5B] transition-colors">
              Total Expenses
            </span>
            <ArrowUpRight size={12} className="text-[#9AA19B] group-hover:text-[#087F5B] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-semibold text-[#171C19] tracking-tight font-mono">
              <AnimatedNumber value={totalExpenses} delay={countDelay.metricBase + 180} duration={420} formatter={fmt} />
            </span>
            <span className="text-[11px] text-[#737B75]">
              Budget
            </span>
          </div>
          <span className="text-[11px] text-[#9AA19B] group-hover:text-[#087F5B] block mt-1 transition-colors">AI, voice & tools →</span>
        </div>
      </div>

      {/* ─── Revenue Trajectory PeakChart (Full Desktop Width) ─── */}
      {chartsReady && !state.isLoading ? (
        <PeakChart
          accent="#087F5B"
          data={revenuePeak.data}
          labels={revenuePeak.labels}
          value={revenuePeak.value}
          valuePrefix="$"
          valueSuffix=""
          decimals={0}
          title="Revenue Trajectory"
          subtitle="Closed-won contracts and paid invoices across CRM periods"
          caption={revenuePeak.caption}
          updatedText={revenuePeak.updatedText}
          trend={revenuePeak.trend}
          period={revPeakPeriod}
          onPeriodChange={(p) => {
            playSound('charts.dateRange');
            setRevPeakPeriod(p as PeakPeriod);
          }}
          onHeaderClick={() => {
            playSound('interface.buttonSecondary');
            navigate(`/deals/won?period=${dateRange}`);
          }}
          headerTooltip="Click to view all closed-won deals"
          headerActions={
            <button
              type="button"
              onClick={() => {
                playSound('interface.buttonSecondary');
                navigate(`/analytics?section=revenue&period=${dateRange}`);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#075C46] bg-[#EAF5EF] hover:bg-[#087F5B] hover:text-white px-2.5 py-1.5 rounded-lg border border-[#087F5B]/20 transition-colors cursor-pointer"
            >
              <span>Analytics</span>
              <ArrowUpRight size={12} />
            </button>
          }
          formatValue={(v) => fmt(v)}
          style={
            playEntrance
              ? { animation: 'dash-card-enter 260ms cubic-bezier(0.22, 1, 0.36, 1) var(--dash-chart1-delay) both' }
              : staggerStyle(310, 260)
          }
        />
      ) : (
        <div
          className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.02)]"
          style={
            playEntrance
              ? { animation: 'dash-card-enter 260ms cubic-bezier(0.22, 1, 0.36, 1) var(--dash-chart1-delay) both' }
              : staggerStyle(310, 260)
          }
        >
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#EDF0ED]">
            <div>
              <h3 className="text-sm font-semibold text-[#171C19]">Revenue Trajectory</h3>
              <p className="text-xs text-[#737B75] mt-0.5">Closed-won contract value achieved across CRM periods</p>
            </div>
          </div>
          <div className="h-60 flex flex-col justify-center px-2">
            <SkeletonLines
              label="Loading revenue chart"
              done={chartsReady && !state.isLoading}
              lines={4}
              widths={["w-1/3", "w-full", "w-5/6", "w-2/3"]}
            />
          </div>
        </div>
      )}

      {/* ─── Breakdown Charts Grid ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 2: Leads by Source */}
        <div
          className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.02)]"
          style={
            playEntrance
              ? { animation: 'dash-card-enter 260ms cubic-bezier(0.22, 1, 0.36, 1) var(--dash-chart2-delay) both' }
              : staggerStyle(365, 260)
          }
        >
          <div className="flex items-center justify-between pb-4 mb-3 border-b border-[#EDF0ED]">
            <div
              onClick={() => navigate(`/analytics?section=acquisition&period=${dateRange}`)}
              className="cursor-pointer group"
              title="Click to view full Acquisition Analytics"
            >
              <h3 className="text-sm font-semibold text-[#171C19] group-hover:text-[#087F5B] transition-colors flex items-center gap-1.5">
                Acquisition by Source
                <ArrowUpRight size={13} className="text-[#9AA19B] group-hover:text-[#087F5B] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </h3>
              <p className="text-xs text-[#737B75] mt-0.5">Channel volume and share of total inquiries</p>
            </div>
            <button
              type="button"
              onClick={() => navigate(`/leads?period=${dateRange}`)}
              className="text-[11px] text-[#737B75] bg-[#F5F6F4] hover:bg-[#EAF5EF] hover:text-[#087F5B] hover:border-[#087F5B]/30 px-2.5 py-1 rounded-lg border border-[#E8ECE8] transition-all cursor-pointer font-medium"
              title="Click to view all leads"
            >
              {periodLeads.length} Leads →
            </button>
          </div>

          {state.isLoading && state.leads.length === 0 ? (
            <div className="min-h-[260px] sm:h-64 flex items-center px-2">
              <SkeletonLines label="Loading lead sources" lines={4} widths={["w-1/2", "w-full", "w-5/6", "w-3/4"]} />
            </div>
          ) : leadsBySource.length === 0 ? (
            <div className="h-48 flex flex-col items-center justify-center text-center p-4">
              <Users size={28} className="text-[#9AA19B] mb-2 opacity-40" />
              <p className="text-xs font-semibold text-[#171C19]">No lead acquisition data yet</p>
              <p className="text-[11px] text-[#737B75] mt-0.5">Leads from Meta Ads, Google, Website, or Calls will appear here.</p>
            </div>
          ) : (
            <div className="min-h-[260px] sm:h-64 flex flex-col sm:flex-row items-center gap-4 sm:gap-6 py-2">
              <div className="w-full sm:w-1/2 h-48 sm:h-full flex items-center justify-center shrink-0" title="Click segment to filter leads by source">
                {chartsReady ? (
                  <DonutChart
                    data={sourceDonutData}
                    size={184}
                    strokeWidth={22}
                    animationDuration={0.85}
                    animationDelayPerSegment={0.05}
                    highlightOnHover={true}
                    activeSegmentLabel={hoveredSource}
                    onSegmentHover={(seg) => setHoveredSource(seg?.label ?? null)}
                    onSegmentClick={(seg) => {
                      playSound('charts.pointSelect');
                      navigate(`/leads?source=${getSourceKey(seg.label)}&period=${dateRange}`);
                    }}
                    centerContent={
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={activeSourceSegment?.label || 'total-leads'}
                          initial={{ opacity: 0, scale: 0.92 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.92 }}
                          transition={{ duration: 0.16, ease: 'easeOut' }}
                          className="flex flex-col items-center justify-center text-center px-1"
                        >
                          <span className="text-[10px] font-medium uppercase tracking-wider text-[#737B75] truncate max-w-[105px]">
                            {activeSourceSegment ? activeSourceSegment.label : 'Total Leads'}
                          </span>
                          <span className="text-2xl font-bold font-mono tabular-nums text-[#171C19] leading-tight mt-0.5">
                            {activeSourceSegment ? activeSourceSegment.value : periodLeads.length}
                          </span>
                          {activeSourceSegment && (
                            <span className="text-[11px] font-mono font-semibold text-[#087F5B]">
                              [{activeSourceSegment.percentage}%]
                            </span>
                          )}
                        </motion.div>
                      </AnimatePresence>
                    }
                  />
                ) : (
                  <div className="flex h-full items-center justify-center px-4">
                    <SkeletonLines label="Loading acquisition chart" lines={3} />
                  </div>
                )}
              </div>

              {/* Custom Clean Legend List (Clickable rows, hover-synced with DonutChart) */}
              <div className="w-full sm:w-1/2 space-y-1 text-xs">
                {chartsReady ? leadsBySource.map((item, i) => (
                  <div
                    key={item.source}
                    onMouseEnter={() => setHoveredSource(item.source)}
                    onMouseLeave={() => setHoveredSource(null)}
                    onClick={() => {
                      playSound('charts.pointSelect');
                      navigate(`/leads?source=${getSourceKey(item.source)}&period=${dateRange}`);
                    }}
                    style={
                      playEntrance
                        ? {
                            animation: `dash-nav-item 200ms cubic-bezier(0.22, 1, 0.36, 1) ${240 + i * 40}ms both`,
                          }
                        : rowStaggerStyle(i, 410, 35, 8, 200)
                    }
                    className={`flex items-center justify-between py-1.5 px-2 rounded-lg border-b border-[#EDF0ED] last:border-0 cursor-pointer group transition-colors ${
                      hoveredSource === item.source ? 'bg-[#EAF5EF]/70' : 'hover:bg-[#F5F6F4]'
                    }`}
                    title={`Filter leads by ${item.source}`}
                  >
                    <span className="flex items-center gap-2 text-[#737B75] group-hover:text-[#171C19] transition-colors min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: SOURCE_PALETTE[i % SOURCE_PALETTE.length] }}
                      />
                      <span className="truncate font-medium">{item.source}</span>
                    </span>
                    <span className="font-mono text-[#171C19] font-medium ml-2 flex items-center gap-1 group-hover:text-[#087F5B] shrink-0">
                      {item.count} <span className="text-[#9AA19B] font-normal text-[11px]">({item.percentage}%)</span>
                      <ArrowUpRight size={11} className="text-[#9AA19B] group-hover:text-[#087F5B] transition-transform" />
                    </span>
                  </div>
                )) : (
                  <SkeletonLines label="Loading channel breakdown" lines={4} widths={["w-5/6", "w-full", "w-4/5", "w-2/3"]} />
                )}
              </div>
            </div>
          )}
        
        </div>

        {/* Chart 3: Lead Conversion Funnel */}
        <div
          className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.02)]"
          style={
            playEntrance
              ? { animation: 'dash-card-enter 260ms cubic-bezier(0.22, 1, 0.36, 1) calc(var(--dash-lower-delay) + 60ms) both' }
              : staggerStyle(415, 260)
          }
        >
          <div className="flex items-center justify-between pb-4 mb-3 border-b border-[#EDF0ED]">
            <div
              onClick={() => navigate(`/analytics?section=funnel&period=${dateRange}`)}
              className="cursor-pointer group"
              title="Click to open Conversion Funnel Analytics"
            >
              <h3 className="text-sm font-semibold text-[#171C19] group-hover:text-[#087F5B] transition-colors flex items-center gap-1.5">
                Conversion Funnel
                <ArrowUpRight size={13} className="text-[#9AA19B] group-hover:text-[#087F5B] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </h3>
              <p className="text-xs text-[#737B75] mt-0.5">Live progression across Leads, Meetings, and Deals</p>
            </div>
            <button
              type="button"
              onClick={() => navigate(`/analytics?section=funnel&period=${dateRange}`)}
              className="text-[11px] font-semibold text-[#16865D] bg-[#EAF5EF] hover:bg-[#087F5B] hover:text-white px-2.5 py-1 rounded-lg border border-[#087F5B]/20 transition-all cursor-pointer"
              title="Open Funnel Analytics"
            >
              {conversionRate.toFixed(1)}% Overall Win →
            </button>
          </div>

          <div className="h-64 cursor-pointer" title="Click any stage bar to open corresponding view">
            {chartsReady && !state.isLoading ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnelData} layout="vertical" margin={{ top: 5, right: 35, bottom: 5, left: 15 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EDF0ED" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11, fill: '#737B75' }}
                    axisLine={{ stroke: '#E8ECE8' }}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="stage"
                    tick={{ fontSize: 11, fill: '#171C19' }}
                    axisLine={false}
                    tickLine={false}
                    width={110}
                  />
                  <Tooltip content={<FunnelTooltip />} />
                  <Bar
                    dataKey="count"
                    name="Count"
                    radius={[0, 4, 4, 0]}
                    barSize={22}
                    animationDuration={420}
                    className="cursor-pointer"
                    onClick={(entry: any) => {
                      if (!entry) return;
                      playSound('charts.pointSelect');
                      const stage = entry.stage;
                      if (stage === 'Leads') navigate(`/leads?period=${dateRange}`);
                      else if (stage === 'Contacted') navigate('/calls');
                      else if (stage === 'Responded') navigate(`/leads?period=${dateRange}`);
                      else if (stage === 'Meeting Booked') navigate(`/meetings?period=${dateRange}`);
                      else if (stage === 'Deal Won') navigate(`/deals/won?period=${dateRange}`);
                    }}
                  >
                    <LabelList
                      dataKey="count"
                      position="right"
                      fill="#737B75"
                      fontSize={11}
                      fontWeight={600}
                      offset={8}
                      formatter={(val: any) => `${val}`}
                    />
                    {funnelData.map((_, i) => {
                      const barColors = ['#087F5B', '#16865D', '#4778A8', '#B7791F', '#075C46'];
                      return <Cell key={i} fill={barColors[i % barColors.length]} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full flex-col justify-center px-2">
                <SkeletonLines label="Loading conversion funnel" lines={4} widths={["w-full", "w-4/5", "w-3/5", "w-2/5"]} />
              </div>
            )}
          </div>
        </div>

        {/* Chart 4: Monthly Costs */}
        <div
          className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.02)] lg:col-span-2"
          style={
            playEntrance
              ? { animation: 'dash-card-enter 260ms cubic-bezier(0.22, 1, 0.36, 1) var(--dash-lower-delay) both' }
              : staggerStyle(460, 260)
          }
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-3 border-b border-[#EDF0ED]">
            <div
              onClick={() => navigate(`/costs?period=${dateRange}`)}
              className="cursor-pointer group"
              title="Click to view Costs & Usage page"
            >
              <h3 className="text-sm font-semibold text-[#171C19] group-hover:text-[#087F5B] transition-colors flex items-center gap-1.5">
                Operating Expenses Trajectory
                <ArrowUpRight size={13} className="text-[#9AA19B] group-hover:text-[#087F5B] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </h3>
              <p className="text-xs text-[#737B75] mt-0.5">Categorized monthly expense breakdown</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#737B75]">
              <button
                type="button"
                onClick={() => navigate(`/costs?category=ai_voice&period=${dateRange}`)}
                className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-[#F5F6F4] hover:text-[#171C19] cursor-pointer transition-colors"
                title="View AI & Voice Costs"
              >
                <span className="w-2 h-2 rounded-sm bg-[#087F5B]" /> AI & LLM
              </button>
              <button
                type="button"
                onClick={() => navigate(`/costs?category=telephony&period=${dateRange}`)}
                className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-[#F5F6F4] hover:text-[#171C19] cursor-pointer transition-colors"
                title="View Telephony Costs"
              >
                <span className="w-2 h-2 rounded-sm bg-[#4778A8]" /> Voice
              </button>
              <button
                type="button"
                onClick={() => navigate(`/costs?category=whatsapp&period=${dateRange}`)}
                className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-[#F5F6F4] hover:text-[#171C19] cursor-pointer transition-colors"
                title="View Messaging Costs"
              >
                <span className="w-2 h-2 rounded-sm bg-[#B7791F]" /> Messaging
              </button>
              <button
                type="button"
                onClick={() => navigate(`/costs?period=${dateRange}`)}
                className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-[#F5F6F4] hover:text-[#171C19] cursor-pointer transition-colors"
                title="View All Expenses"
              >
                <span className="w-2 h-2 rounded-sm bg-[#9AA19B]" /> Other
              </button>
            </div>
          </div>

          <div
            className="h-64 cursor-pointer"
            onClick={() => navigate(`/costs?period=${dateRange}`)}
            title="Click to view detailed Costs breakdown"
          >
            {chartsReady && !state.isLoading ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={costsData} margin={{ top: 10, right: 15, bottom: 5, left: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EDF0ED" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: '#737B75' }}
                    axisLine={{ stroke: '#E8ECE8' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#737B75' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={v => `$${v}`}
                  />
                  <Tooltip content={<CustomChartTooltip />} />
                  <Bar dataKey="ai" name="AI & LLM" stackId="costs" fill="#087F5B" radius={[0, 0, 0, 0]} animationDuration={420} />
                  <Bar dataKey="telephony" name="Telephony" stackId="costs" fill="#4778A8" radius={[0, 0, 0, 0]} animationDuration={420} />
                  <Bar dataKey="ads" name="Advertising" stackId="costs" fill="#B7791F" radius={[0, 0, 0, 0]} animationDuration={420} />
                  <Bar dataKey="other" name="Other Tools" stackId="costs" fill="#9AA19B" radius={[3, 3, 0, 0]} animationDuration={420} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full flex-col justify-center px-2">
                <SkeletonLines label="Loading operating expenses chart" lines={4} widths={["w-2/5", "w-full", "w-4/5", "w-3/5"]} />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ─── Recent Activity Section ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Leads (24 Hours) */}
        <div
          className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.02)]"
          style={
            playEntrance
              ? { animation: 'dash-card-enter 260ms cubic-bezier(0.22, 1, 0.36, 1) calc(var(--dash-lower-delay) + 120ms) both' }
              : staggerStyle(505, 260)
          }
        >
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#EDF0ED]">
            <div>
              <h3 className="text-sm font-semibold text-[#171C19]">Recent Inquiries (Last 24 Hours)</h3>
              <p className="text-xs text-[#737B75]">New prospects registered across all channels</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/leads?filter=recent24h')}
              className="text-[11px] font-mono text-[#737B75] bg-[#F5F6F4] hover:bg-[#EAF5EF] hover:text-[#087F5B] hover:border-[#087F5B]/30 px-2.5 py-1 rounded-lg border border-[#E8ECE8] transition-all cursor-pointer flex items-center gap-1 font-medium"
              title="View all recent inquiries in Leads page"
            >
              <span>{recentLeads.length} received</span>
              <ArrowUpRight size={12} />
            </button>
          </div>

          {state.isLoading && recentLeads.length === 0 ? (
            <div className="py-4 px-1">
              <SkeletonLines label="Loading recent inquiries" lines={3} />
            </div>
          ) : recentLeads.length === 0 ? (
            <p className="text-xs text-[#9AA19B] py-8 text-center">No new inquiries in the past 24 hours.</p>
          ) : (
            <div className="divide-y divide-[#EDF0ED]">
              {recentLeads.map(lead => (
                <button
                  key={lead.id}
                  type="button"
                  onClick={() => setSelectedLeadId(lead.id)}
                  className="w-full py-2.5 px-2 flex items-center justify-between gap-3 hover:bg-[#F5F6F4] rounded-lg transition-colors cursor-pointer group text-left"
                  title="Click to view lead details"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#F5F6F4] group-hover:bg-white border border-[#E8ECE8] text-[#171C19] flex items-center justify-center text-xs font-semibold shrink-0 transition-colors">
                      {(lead.name || 'L').split(' ').filter(Boolean).map(n => n[0]).join('') || 'L'}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#171C19] group-hover:text-[#087F5B] transition-colors truncate">{lead.name || 'Unnamed Lead'}</p>
                      <p className="text-[11px] text-[#737B75]">{sourceLabels[lead.source] || lead.source}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {lead.temperature === 'hot' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-[#FAEEEE] text-[#C44D4D] border border-[#C44D4D]/20">
                        <Flame size={11} /> Hot
                      </span>
                    )}
                    {lead.temperature === 'warm' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-[#FBF4E8] text-[#B7791F] border border-[#B7791F]/20">
                        <Sun size={11} /> Warm
                      </span>
                    )}
                    {lead.temperature === 'cold' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-[#EEF3F8] text-[#4778A8] border border-[#4778A8]/20">
                        <Snowflake size={11} /> Cold
                      </span>
                    )}
                    <span className="text-[11px] font-mono text-[#9AA19B] hidden sm:inline">
                      {timeAgo(lead.dateReceived)}
                    </span>
                    <ChevronRight size={14} className="text-[#9AA19B] group-hover:text-[#171C19] group-hover:translate-x-0.5 transition-all shrink-0 ml-1" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Appointments */}
        <div
          className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.02)]"
          style={
            playEntrance
              ? { animation: 'dash-card-enter 260ms cubic-bezier(0.22, 1, 0.36, 1) calc(var(--dash-lower-delay) + 180ms) both' }
              : staggerStyle(550, 260)
          }
        >
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#EDF0ED]">
            <div>
              <h3 className="text-sm font-semibold text-[#171C19]">Upcoming Appointments</h3>
              <p className="text-xs text-[#737B75]">Scheduled within the next 3 days</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/meetings')}
              className="text-[11px] font-mono text-[#737B75] bg-[#F5F6F4] hover:bg-[#EAF5EF] hover:text-[#087F5B] hover:border-[#087F5B]/30 px-2.5 py-1 rounded-lg border border-[#E8ECE8] transition-all cursor-pointer flex items-center gap-1 font-medium"
              title="View full schedule in Meetings page"
            >
              <span>{upcomingAppointments.length} scheduled</span>
              <ArrowUpRight size={12} />
            </button>
          </div>

          {state.isLoading && upcomingAppointments.length === 0 ? (
            <div className="py-4 px-1">
              <SkeletonLines label="Loading upcoming appointments" lines={3} />
            </div>
          ) : upcomingAppointments.length === 0 ? (
            <p className="text-xs text-[#9AA19B] py-8 text-center">No upcoming appointments within the next 3 days.</p>
          ) : (
            <div className="divide-y divide-[#EDF0ED] max-h-[280px] overflow-y-auto">
              {upcomingAppointments.map(apt => (
                <button
                  key={apt.id}
                  type="button"
                  onClick={() => setSelectedAppointmentId(apt.id)}
                  className="w-full py-2.5 px-2 flex items-center justify-between gap-3 hover:bg-[#F5F6F4] rounded-lg transition-colors cursor-pointer group text-left"
                  title="Click to view appointment details"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#EAF5EF] text-[#087F5B] group-hover:bg-[#087F5B] group-hover:text-white transition-colors flex items-center justify-center shrink-0">
                      <Calendar size={15} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#171C19] group-hover:text-[#087F5B] transition-colors truncate">{apt.customerName}</p>
                      <p className="text-[11px] text-[#737B75]">{apt.type}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-xs font-medium text-[#171C19] font-mono">
                        {(parseLocalDate(apt.date) || new Date(apt.date)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </p>
                      <p className="text-[11px] text-[#737B75] font-mono">{apt.time}</p>
                    </div>
                    <ChevronRight size={14} className="text-[#9AA19B] group-hover:text-[#171C19] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ─── Lead Details Modal ─── */}
      {activeLead && (
        <Modal
          open={!!activeLead}
          onClose={() => setSelectedLeadId(null)}
          title={activeLead.name}
          size="lg"
        >
          <div className="space-y-4">
            {/* Lead Header Overview */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#F5F6F4] rounded-xl border border-[#E8ECE8]">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-white border border-[#E8ECE8] text-[#171C19] flex items-center justify-center font-bold text-base shadow-xs">
                  {(activeLead.name || 'L').split(' ').filter(Boolean).map(n => n[0]).join('') || 'L'}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-base font-semibold text-[#171C19]">{activeLead.name || 'Unnamed Lead'}</h4>
                    <StatusBadge status={activeLead.status} />
                  </div>
                  <p className="text-xs text-[#737B75] mt-0.5">
                    Source: <span className="font-medium text-[#171C19]">{sourceLabels[activeLead.source] || activeLead.source}</span> • Registered {timeAgo(activeLead.dateReceived)}
                  </p>
                </div>
              </div>

              {/* Lead Temperature Selector */}
              <div className="flex items-center gap-1.5 self-start sm:self-auto bg-white p-1 rounded-lg border border-[#E8ECE8]">
                <span className="text-[11px] font-medium text-[#737B75] px-1.5">Temp:</span>
                {(['hot', 'warm', 'cold'] as LeadTemperature[]).map(t => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleUpdateLeadTemperature(activeLead, t)}
                    className={`px-2 py-1 rounded text-xs font-medium cursor-pointer transition-colors flex items-center gap-1 ${
                      activeLead.temperature === t
                        ? t === 'hot'
                          ? 'bg-[#FAEEEE] text-[#C44D4D] border border-[#C44D4D]/30 font-semibold'
                          : t === 'warm'
                          ? 'bg-[#FBF4E8] text-[#B7791F] border border-[#B7791F]/30 font-semibold'
                          : 'bg-[#EEF3F8] text-[#4778A8] border border-[#4778A8]/30 font-semibold'
                        : 'text-[#737B75] hover:bg-[#F5F6F4]'
                    }`}
                  >
                    {t === 'hot' && <Flame size={12} />}
                    {t === 'warm' && <Sun size={12} />}
                    {t === 'cold' && <Snowflake size={12} />}
                    <span className="capitalize">{t}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Contact Channels Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <a
                href={`tel:${activeLead.phone}`}
                className="flex items-center gap-3 p-3 rounded-lg border border-[#E8ECE8] bg-white hover:border-[#087F5B] hover:bg-[#EAF5EF]/20 transition-colors group cursor-pointer"
              >
                <div className="w-8 h-8 rounded-lg bg-[#EAF5EF] text-[#087F5B] flex items-center justify-center shrink-0">
                  <Phone size={14} />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] text-[#737B75] uppercase font-semibold tracking-wider block">Phone Number</span>
                  <span className="text-xs font-mono font-medium text-[#171C19] group-hover:text-[#087F5B] transition-colors truncate block">
                    {activeLead.phone}
                  </span>
                </div>
              </a>

              <a
                href={`mailto:${activeLead.email}`}
                className="flex items-center gap-3 p-3 rounded-lg border border-[#E8ECE8] bg-white hover:border-[#087F5B] hover:bg-[#EAF5EF]/20 transition-colors group cursor-pointer"
              >
                <div className="w-8 h-8 rounded-lg bg-[#EEF3F8] text-[#4778A8] flex items-center justify-center shrink-0">
                  <Mail size={14} />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] text-[#737B75] uppercase font-semibold tracking-wider block">Email Address</span>
                  <span className="text-xs font-mono font-medium text-[#171C19] group-hover:text-[#4778A8] transition-colors truncate block">
                    {activeLead.email}
                  </span>
                </div>
              </a>

              <div className="flex items-center gap-3 p-3 rounded-lg border border-[#E8ECE8] bg-white">
                <div className="w-8 h-8 rounded-lg bg-[#FBF4E8] text-[#B7791F] flex items-center justify-center shrink-0">
                  <Tag size={14} />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] text-[#737B75] uppercase font-semibold tracking-wider block">Meetings & Deals</span>
                  <span className="text-xs font-medium text-[#171C19] truncate block">
                    {state.appointments.filter(a => doesAppointmentBelongToLead(a, activeLead)).length} Meetings · {state.deals.filter(d => doesDealBelongToLead(d, activeLead, state.appointments)).length} Deals
                  </span>
                </div>
              </div>
            </div>

            {/* AI Intelligence & Intent Analysis */}
            <div className="p-4 rounded-xl border border-[#087F5B]/20 bg-[#EAF5EF]/40 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#075C46]">
                  <Sparkles size={15} className="text-[#087F5B]" />
                  <h5 className="text-xs font-semibold uppercase tracking-wider">AI Lead Intelligence & Intent</h5>
                </div>
                {activeLead.urgency && (
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border uppercase ${
                    activeLead.urgency === 'high'
                      ? 'bg-[#FAEEEE] text-[#C44D4D] border-[#C44D4D]/20'
                      : 'bg-[#FBF4E8] text-[#B7791F] border-[#B7791F]/20'
                  }`}>
                    Urgency: {activeLead.urgency}
                  </span>
                )}
              </div>

              <p className="text-xs text-[#171C19] leading-relaxed">
                {activeLead.aiSummary || 'Automated inquiry capture completed. Conversation and intent analysis in progress.'}
              </p>

              {activeLead.customerIntent && (
                <div className="pt-2 border-t border-[#087F5B]/10 flex items-start gap-2 text-xs">
                  <span className="text-[#737B75] shrink-0 font-medium">Customer Intent:</span>
                  <span className="text-[#171C19] font-medium">{activeLead.customerIntent}</span>
                </div>
              )}

              {activeLead.aiQualification && (
                <div className="flex items-start gap-2 text-xs">
                  <span className="text-[#737B75] shrink-0 font-medium">AI Qualification:</span>
                  <span className="text-[#075C46] font-medium">{activeLead.aiQualification}</span>
                </div>
              )}
            </div>

            {/* Next Action & Activity Timeline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl border border-[#E8ECE8] bg-white">
                <div className="flex items-center gap-1.5 mb-1.5 text-[#171C19]">
                  <Clock size={13} className="text-[#087F5B]" />
                  <h5 className="text-xs font-semibold">Recommended Next Action</h5>
                </div>
                <p className="text-xs text-[#171C19] bg-[#F5F6F4] p-2 rounded-lg border border-[#E8ECE8]">
                  {activeLead.nextAction || 'Contact lead via WhatsApp or call to schedule consultation.'}
                </p>
              </div>

              <div className="p-3 rounded-xl border border-[#E8ECE8] bg-white">
                <div className="flex items-center gap-1.5 mb-1.5 text-[#171C19]">
                  <CheckCircle2 size={13} className="text-[#087F5B]" />
                  <h5 className="text-xs font-semibold">Acquisition Attribution</h5>
                </div>
                <div className="text-xs space-y-1 text-[#737B75]">
                  <div className="flex justify-between">
                    <span>First Touch:</span>
                    <span className="font-medium text-[#171C19]">{sourceLabels[activeLead.firstTouchSource] || activeLead.firstTouchSource}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Last Interaction:</span>
                    <span className="font-medium text-[#171C19]">{timeAgo(activeLead.lastActivity)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Notes Section */}
            {activeLead.notes && activeLead.notes.length > 0 && (
              <div className="p-3.5 rounded-xl border border-[#E8ECE8] bg-white">
                <h5 className="text-xs font-semibold text-[#171C19] mb-2">Logged Notes & Activity History</h5>
                <div className="space-y-1.5">
                  {activeLead.notes.map((note, idx) => (
                    <div key={idx} className="text-xs text-[#737B75] flex items-start gap-2 bg-[#F5F6F4] p-2 rounded border border-[#E8ECE8]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#087F5B] mt-1.5 shrink-0" />
                      <span className="text-[#171C19]">{note}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Modal Footer Actions */}
            <div className="pt-3 border-t border-[#EDF0ED] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedLeadId(null);
                  navigate('/leads');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#087F5B] hover:text-[#075C46] transition-colors cursor-pointer"
              >
                <span>Open Full Profile in Leads</span>
                <ArrowUpRight size={14} />
              </button>

              <button
                type="button"
                onClick={() => setSelectedLeadId(null)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-[#171C19] bg-[#F5F6F4] hover:bg-[#E8ECE8] transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ─── Appointment Details Modal ─── */}
      {activeAppointment && (
        <Modal
          open={!!activeAppointment}
          onClose={() => setSelectedAppointmentId(null)}
          title={`Appointment: ${activeAppointment.customerName}`}
          size="md"
        >
          <div className="space-y-4">
            {/* Appointment Summary Box */}
            <div className="p-4 bg-[#F5F6F4] rounded-xl border border-[#E8ECE8]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#737B75] block">
                    Consultation Service
                  </span>
                  <h4 className="text-base font-semibold text-[#171C19] mt-0.5">{activeAppointment.type}</h4>
                  <p className="text-xs text-[#737B75] mt-1">
                    Assigned Specialist: <span className="font-medium text-[#171C19]">{activeAppointment.assignedTo || 'Practice Staff'}</span>
                  </p>
                </div>
                <StatusBadge
                  status={getEffectiveAppointmentStatus(activeAppointment, liveTimeNow.getTime())}
                />
              </div>
            </div>

            {/* Schedule & Venue Details */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-white rounded-lg border border-[#E8ECE8]">
                <div className="flex items-center gap-1.5 text-[#087F5B] mb-1">
                  <Calendar size={13} />
                  <span className="text-[10px] font-semibold uppercase tracking-wider">Date & Time</span>
                </div>
                <p className="text-xs font-medium text-[#171C19] font-mono">
                  {(parseLocalDate(activeAppointment.date) || new Date(activeAppointment.date)).toLocaleDateString('en-US', {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                  })}
                </p>
                <p className="text-[11px] text-[#737B75] font-mono mt-0.5">
                  {activeAppointment.time} ({activeAppointment.duration} mins)
                </p>
              </div>

              <div className="p-3 bg-white rounded-lg border border-[#E8ECE8]">
                <div className="flex items-center gap-1.5 text-[#4778A8] mb-1">
                  <MapPin size={13} />
                  <span className="text-[10px] font-semibold uppercase tracking-wider">Location</span>
                </div>
                <p className="text-xs font-medium text-[#171C19] truncate">
                  {activeAppointment.location || 'Main Office Clinic'}
                </p>
                <p className="text-[11px] text-[#737B75] mt-0.5">In-person consultation</p>
              </div>
            </div>

            {/* Notes / Clinical Instructions */}
            <div className="p-3.5 bg-white rounded-lg border border-[#E8ECE8]">
              <h5 className="text-xs font-semibold text-[#171C19] mb-1.5">Preparation Notes & Instructions</h5>
              <p className="text-xs text-[#737B75] leading-relaxed">
                {activeAppointment.notes || 'No specific clinical preparation notes recorded.'}
              </p>
              {activeAppointment.outcome && (
                <div className="mt-2.5 pt-2.5 border-t border-[#EDF0ED]">
                  <span className="text-[10px] font-semibold uppercase text-[#16865D] block mb-0.5">Recorded Outcome</span>
                  <p className="text-xs text-[#171C19]">{activeAppointment.outcome}</p>
                </div>
              )}
            </div>

            {/* Automated Reminders Status */}
            {activeAppointment.reminders && activeAppointment.reminders.length > 0 && (
              <div className="p-3 bg-white rounded-lg border border-[#E8ECE8]">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#737B75] block mb-2">
                  Automated Reminders Dispatched
                </span>
                <div className="space-y-1.5">
                  {activeAppointment.reminders.map((rem, i) => (
                    <div key={i} className="flex items-center justify-between text-xs bg-[#F5F6F4] p-2 rounded">
                      <span className="flex items-center gap-1.5 text-[#171C19]">
                        <CheckCircle2 size={13} className="text-[#087F5B]" />
                        <span className="capitalize">{rem.method}</span> Confirmation
                      </span>
                      <span className="font-mono text-[11px] text-[#737B75]">{rem.date}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Status Quick Actions */}
            <div className="p-3 bg-[#F5F6F4] rounded-lg border border-[#E8ECE8]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#737B75] block mb-2">
                Update Appointment Status
              </span>
              {(() => {
                const activeEffective = getEffectiveAppointmentStatus(activeAppointment, liveTimeNow.getTime());
                return (
                  <div className="flex flex-wrap items-center gap-2">
                    {activeEffective !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateAppointmentStatus(activeAppointment, 'completed')}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#087F5B] text-white hover:bg-[#075C46] transition-colors cursor-pointer flex items-center gap-1"
                      >
                        <Check size={13} />
                        <span>Mark Completed</span>
                      </button>
                    )}
                    {activeEffective !== 'no_show' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateAppointmentStatus(activeAppointment, 'no_show')}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white text-[#B7791F] border border-[#B7791F]/30 hover:bg-[#FBF4E8] transition-colors cursor-pointer"
                      >
                        Mark No-Show
                      </button>
                    )}
                    {activeEffective !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateAppointmentStatus(activeAppointment, 'cancelled')}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white text-[#C44D4D] border border-[#C44D4D]/30 hover:bg-[#FAEEEE] transition-colors cursor-pointer flex items-center gap-1"
                      >
                        <XCircle size={13} />
                        <span>Cancel</span>
                      </button>
                    )}
                    {(activeEffective === 'cancelled' || activeEffective === 'no_show') && (
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateAppointmentStatus(
                            activeAppointment,
                            getEffectiveAppointmentStatus(
                              { date: activeAppointment.date, time: activeAppointment.time, status: 'upcoming' },
                              Date.now(),
                            ),
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white text-[#171C19] border border-[#E8ECE8] hover:bg-white transition-colors cursor-pointer"
                      >
                        Reopen
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Footer */}
            <div className="pt-3 border-t border-[#EDF0ED] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedAppointmentId(null);
                  navigate('/meetings');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#087F5B] hover:text-[#075C46] transition-colors cursor-pointer"
              >
                <span>Open Full Meetings Calendar</span>
                <ArrowUpRight size={14} />
              </button>

              <button
                type="button"
                onClick={() => setSelectedAppointmentId(null)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-[#171C19] bg-[#F5F6F4] hover:bg-[#E8ECE8] transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
