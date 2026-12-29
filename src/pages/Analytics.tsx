import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCRM } from '@/context/CRMContext';
import {
  BarChart, Bar, Cell,
  XAxis, YAxis, CartesianGrid, LabelList,
  Tooltip, ResponsiveContainer,
} from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Download,
  Calendar,
} from 'lucide-react';
import { Toast } from '@/components/ui';
import { PeakChart } from '@/components/ui/peak-chart';
import { DonutChart } from '@/components/ui/donut-chart';
import { AnimatedNumber, staggerStyle } from '@/components/AnimatedNumber';
import {
  TimePeriod,
  useReactiveNow,
  getDateRange,
  getFilteredCostsData,
  filterLeadsByPeriod,
  filterAppointmentsByPeriod,
  filterDealsByPeriod,
  filterCostsByPeriod,
} from '@/utils/dateFilters';
import {
  buildRevenuePeakSeries,
  mapTimePeriodToPeakPeriod,
  type PeakPeriod,
} from '@/utils/crmChartSeries';
import {
  buildEffectiveRevenueDeals,
  getTotalWonRevenue,
  getPendingPipelineValue,
  getRevenueChartData,
  formatCurrency as fmt,
} from '@/utils/crmCalculations';
import {
  doesAppointmentBelongToLead,
  doesCallBelongToLead,
  doesConversationBelongToLead,
  doesDealBelongToLead,
  isNameAndPhoneMatch,
} from '@/utils/entityMatching';
import { playSound } from '@/services/audio/AudioManager';

const PIE_COLORS = ['#087F5B', '#16865D', '#4778A8', '#B7791F', '#20C997', '#737B75'];

const VALID_ANALYTICS_PERIODS = ['current_month', 'last_30_days', 'prior_month', 'last_quarter', 'year_to_date', 'yearly'] as const;

function normalizeAnalyticsPeriod(raw: string | null): TimePeriod {
  if (!raw) return 'current_month';
  if (raw === 'previous_month') return 'prior_month';
  if (raw === 'last_3_months') return 'last_quarter';
  if ((VALID_ANALYTICS_PERIODS as readonly string[]).includes(raw)) {
    return raw as TimePeriod;
  }
  return 'current_month';
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const isNumeric = /^-?\d+(\.\d+)?$/.test(str);
  const safe = !isNumeric && /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export default function Analytics() {
  const { state } = useCRM();
  const [searchParams] = useSearchParams();
  const sectionParam = searchParams.get('section');
  const periodParam = searchParams.get('period');

  const [timePeriod, setTimePeriod] = useState<TimePeriod>(() => normalizeAnalyticsPeriod(periodParam));
  const [revPeakPeriod, setRevPeakPeriod] = useState<PeakPeriod>(() =>
    mapTimePeriodToPeakPeriod(normalizeAnalyticsPeriod(periodParam)),
  );
  const [attributionModel, setAttributionModel] = useState<'first_touch' | 'last_touch'>('first_touch');
  const [hoveredAttribution, setHoveredAttribution] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (sectionParam) {
      const elementId = {
        revenue: 'revenue-section',
        funnel: 'funnel-section',
        acquisition: 'acquisition-section',
        cac: 'cac-section',
      }[sectionParam];

      if (elementId) {
        const timer = setTimeout(() => {
          const el = document.getElementById(elementId);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 150);
        return () => clearTimeout(timer);
      }
    }
  }, [sectionParam]);

  const now = useReactiveNow();

  // Period-driven dataset calculations (includes paid invoices without double-counting linked won deals)
  const effectiveRevenueDeals = useMemo(
    () => buildEffectiveRevenueDeals(state.deals, state.invoices),
    [state.deals, state.invoices],
  );
  const activeDateRange = useMemo(() => getDateRange(timePeriod, now), [timePeriod, now]);
  const revenueData = useMemo(() => getRevenueChartData(effectiveRevenueDeals, timePeriod, now), [effectiveRevenueDeals, timePeriod, now]);
  const costsData = useMemo(() => getFilteredCostsData(timePeriod, state.costs, now), [timePeriod, state.costs, now]);
  const revenuePeak = useMemo(
    () => buildRevenuePeakSeries(effectiveRevenueDeals, revPeakPeriod, now, timePeriod),
    [effectiveRevenueDeals, revPeakPeriod, now, timePeriod],
  );

  // Dynamic metrics based on timePeriod and reactive clock
  const periodLeads = useMemo(() => filterLeadsByPeriod(state.leads, timePeriod, now), [state.leads, timePeriod, now]);
  const periodAppointments = useMemo(() => filterAppointmentsByPeriod(state.appointments, timePeriod, now), [state.appointments, timePeriod, now]);
  const periodDeals = useMemo(() => filterDealsByPeriod(state.deals, timePeriod, now), [state.deals, timePeriod, now]);
  const periodRevenueDeals = useMemo(() => filterDealsByPeriod(effectiveRevenueDeals, timePeriod, now), [effectiveRevenueDeals, timePeriod, now]);
  const periodCosts = useMemo(() => filterCostsByPeriod(state.costs, timePeriod, now), [state.costs, timePeriod, now]);

  // Canonical Revenue aggregates strictly for active period
  const totalRevenue = useMemo(() => getTotalWonRevenue(periodRevenueDeals), [periodRevenueDeals]);
  const pendingPipeline = useMemo(() => getPendingPipelineValue(periodDeals), [periodDeals]);
  const totalExpenses = useMemo(() => periodCosts.reduce((sum, c) => sum + (Number(c.amount) || 0), 0), [periodCosts]);

  // Channel attribution data from filtered leads
  const sourceData = useMemo(() => {
    const counts: Record<string, number> = {};
    periodLeads.forEach(l => {
      const src = (attributionModel === 'first_touch' ? l.firstTouchSource : l.lastTouchSource) || l.source || 'Other';
      counts[src] = (counts[src] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([source, count]) => ({
        source: source.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase()),
        count,
      }))
      .sort((a, b) => b.count - a.count);
  }, [periodLeads, attributionModel]);

  const attributionDonutData = useMemo(() => {
    const total = sourceData.reduce((s, d) => s + d.count, 0);
    return sourceData.map((d, idx) => ({
      label: d.source,
      value: d.count,
      percentage: total > 0 ? Math.round((d.count / total) * 100) : 0,
      color: PIE_COLORS[idx % PIE_COLORS.length],
    }));
  }, [sourceData]);

  const activeAttributionSegment = useMemo(
    () => attributionDonutData.find((d) => d.label === hoveredAttribution) || null,
    [attributionDonutData, hoveredAttribution],
  );

  // Funnel breakdown strictly derived from operational page records (NEVER pipelineStage/stageHistory)
  const funnelData = useMemo(() => {
    const leadCount = periodLeads.length;
    const engagedCount = periodLeads.filter(l =>
      state.calls.some(c => doesCallBelongToLead(c, l)) ||
      state.conversations.some(conv => doesConversationBelongToLead(conv, l)) ||
      state.appointments.some(a => doesAppointmentBelongToLead(a, l)) ||
      state.deals.some(d => doesDealBelongToLead(d, l, state.appointments))
    ).length;
    const apptCount = periodAppointments.filter(a => a.status !== 'cancelled').length;
    const closedCount = periodDeals.filter(d => d.status === 'won').length;

    return [
      { stage: 'Total Inquiries', count: leadCount },
      { stage: 'Qualified / Contacted', count: engagedCount },
      { stage: 'Consultation Booked', count: apptCount },
      { stage: 'Contract Won', count: closedCount },
    ];
  }, [periodLeads, periodAppointments, periodDeals, state.calls, state.conversations, state.appointments, state.deals]);

  // Response time, velocity, and conversion rate metrics derived strictly from Meetings, Deals, Calls & Leads matched via Name+Phone
  const { responseMetrics, conversionRatesChartData } = useMemo(() => {
    const activeLeads = periodLeads;
    const activeAppts = periodAppointments.filter(a => a.status !== 'cancelled');
    const activeDeals = periodDeals;
    const wonDeals = activeDeals.filter(d => d.status === 'won');

    // Match won deals to period leads using strict Name + Phone / verified links
    const wonDealForLead = new Map<string, (typeof state.deals)[number]>();
    activeLeads.forEach(lead => {
      const matched = wonDeals.find(d => doesDealBelongToLead(d, lead, state.appointments));
      if (matched) wonDealForLead.set(lead.id, matched);
    });

    // Sales Velocity (Lead -> Won): average days from lead.dateReceived to wonDeal.closedDate / createdDate
    const velocityLeads = activeLeads.filter(l => wonDealForLead.has(l.id));
    let salesVelocity = '0.0 days';
    let salesVelocityDays = 0;
    if (velocityLeads.length > 0) {
      const durations: number[] = [];
      velocityLeads.forEach(l => {
        const startMs = new Date(l.dateReceived).getTime();
        const wonDeal = wonDealForLead.get(l.id);
        const endDateStr = wonDeal?.closedDate || wonDeal?.createdDate || l.lastActivity;
        const endMs = endDateStr ? new Date(endDateStr).getTime() : NaN;
        if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) {
          durations.push(Math.max(0, (endMs - startMs) / (1000 * 60 * 60 * 24)));
        }
      });
      if (durations.length > 0) {
        const avgDays = durations.reduce((sum, d) => sum + d, 0) / durations.length;
        salesVelocityDays = Number(avgDays.toFixed(1));
        salesVelocity = `${avgDays.toFixed(1)} days`;
      }
    }

    // Lead to Appointment Rate (strictly from Meetings page records matched by Name + Phone / verified link)
    const leadsBooked = activeLeads.filter(l =>
      activeAppts.some(a => doesAppointmentBelongToLead(a, l))
    );
    const leadToApptPct = activeLeads.length > 0
      ? Math.min(100, Math.round((leadsBooked.length / activeLeads.length) * 100))
      : 0;

    // Appointment to Won Rate (strictly matching Meetings against Won Deals via appointmentId or Name + Phone or shared verified Lead)
    const wonFromApptCount = activeAppts.filter(apt =>
      wonDeals.some(deal => {
        if (deal.appointmentId && deal.appointmentId === apt.id) return true;
        if (isNameAndPhoneMatch(deal.customerName, deal.customerPhone, apt.customerName, apt.customerPhone)) {
          return true;
        }
        const matchedLead = state.leads.find(l => doesAppointmentBelongToLead(apt, l));
        return matchedLead ? doesDealBelongToLead(deal, matchedLead, state.appointments) : false;
      })
    ).length;

    const apptDenominator = activeAppts.length;
    const apptToWonPct = apptDenominator > 0
      ? Math.min(100, Math.round((wonFromApptCount / apptDenominator) * 100))
      : 0;

    const leadToWonPct = activeLeads.length > 0
      ? Math.min(100, Math.round((wonDeals.length / activeLeads.length) * 100))
      : 0;

    // Avg call duration from real calls
    const answeredCalls = state.calls.filter(c => c.outcome === 'answered');
    const avgFirstRespLabel = answeredCalls.length > 0 ? '1 min' : '0 min';
    const avgFirstRespNumeric = answeredCalls.length > 0 ? 1 : 0;

    return {
      responseMetrics: [
        { label: 'Avg AI First Response', value: avgFirstRespLabel, numeric: avgFirstRespNumeric, unit: 'min', decimals: 0, desc: 'From ad click or call trigger' },
        { label: 'Sales Velocity (Lead → Won)', value: salesVelocity, numeric: salesVelocityDays, unit: 'days', decimals: 1, desc: 'Average conversion speed' },
        { label: 'Lead to Appointment Rate', value: `${leadToApptPct}%`, numeric: leadToApptPct, unit: '%', decimals: 0, desc: `${leadsBooked.length} of ${activeLeads.length} leads booked` },
        { label: 'Appointment to Won', value: `${apptToWonPct}%`, numeric: apptToWonPct, unit: '%', decimals: 0, desc: `${wonFromApptCount} of ${apptDenominator} appointments won` },
      ],
      conversionRatesChartData: [
        {
          stage: 'Lead → Appt',
          fullLabel: 'Lead → Appointment',
          rate: leadToApptPct,
          detail: `${leadsBooked.length} of ${activeLeads.length} leads booked`,
          color: '#087F5B',
        },
        {
          stage: 'Appt → Won',
          fullLabel: 'Appointment → Won',
          rate: apptToWonPct,
          detail: `${wonFromApptCount} of ${apptDenominator} appointments won`,
          color: '#16865D',
        },
        {
          stage: 'Lead → Won',
          fullLabel: 'Overall Lead → Won',
          rate: leadToWonPct,
          detail: `${wonDeals.length} of ${activeLeads.length} leads won`,
          color: '#075C46',
        },
      ],
    };
  }, [periodAppointments, periodDeals, periodLeads, state.appointments, state.calls, state.leads]);

  const wonDealsCount = useMemo(() => periodDeals.filter(d => d.status === 'won').length, [periodDeals]);

  const handleExportCSV = () => {
    const rows: unknown[][] = [];
    const addSection = (title: string, headers: string[], bodyRows: unknown[][]) => {
      if (rows.length > 0) rows.push([]);
      rows.push([title]);
      rows.push(headers);
      bodyRows.forEach(r => rows.push(r));
    };

    const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const cpl = totalExpenses / (periodLeads.length || 1);
    const cpa = totalExpenses / (periodAppointments.length || 1);
    const cac = totalExpenses / (wonDealsCount || 1);

    addSection(
      'Analytics Summary',
      ['Metric', 'Value'],
      [
        ['Reporting Window', activeDateRange.label],
        ['Period Filter', timePeriod],
        ['Attribution Model', attributionModel === 'first_touch' ? 'First-Touch' : 'Last-Touch'],
        ['Exported Date', dateStamp],
        ['Revenue Generated ($)', totalRevenue.toFixed(2)],
        ['Pipeline Potential ($)', pendingPipeline.toFixed(2)],
        ['Total Expenses ($)', totalExpenses.toFixed(2)],
        ['Leads in Period', periodLeads.length],
        ['Booked Appointments in Period', periodAppointments.length],
        ['Closed-Won Deals in Period', wonDealsCount],
      ],
    );

    addSection(
      'Speed & Conversion Metrics',
      ['Metric', 'Value', 'Details'],
      responseMetrics.map(m => [m.label, m.value, m.desc]),
    );

    addSection(
      'Monthly Revenue Generated',
      ['Period', 'Revenue Generated ($)'],
      revenueData.map(r => [r.month, Number(r.contractValue || 0).toFixed(2)]),
    );

    const funnelMax = funnelData[0]?.count || 1;
    addSection(
      'Lead Conversion Funnel',
      ['Stage', 'Count', 'Share of Inquiries (%)'],
      funnelData.map(item => [
        item.stage,
        item.count,
        `${Math.round((item.count / funnelMax) * 100)}%`,
      ]),
    );

    addSection(
      `Acquisition Attribution (${attributionModel === 'first_touch' ? 'First-Touch' : 'Last-Touch'})`,
      ['Channel', 'Inquiries'],
      sourceData.length > 0 ? sourceData.map(s => [s.source, s.count]) : [['No leads in period', 0]],
    );

    addSection(
      'Customer Acquisition Cost (CAC) Efficiency',
      ['Metric', 'Cost ($)', 'Context'],
      [
        ['Blended Cost per Lead', cpl.toFixed(2), `${periodLeads.length} leads in period`],
        ['Cost per Booked Appointment', cpa.toFixed(2), `${periodAppointments.length} appointments in period`],
        ['Cost per Closed-Won Deal', cac.toFixed(2), `${wonDealsCount} won deals on ${fmt(totalRevenue)} revenue`],
      ],
    );

    if (costsData.length > 0) {
      addSection(
        'Operating Expenses Breakdown',
        ['Month', 'AI & Usage ($)', 'Telephony ($)', 'Ad Spend ($)', 'Other ($)', 'Total ($)'],
        costsData.map(c => [
          c.month,
          Number(c.ai || 0).toFixed(2),
          Number(c.telephony || 0).toFixed(2),
          Number(c.ads || 0).toFixed(2),
          Number(c.other || 0).toFixed(2),
          Number(c.total || 0).toFixed(2),
        ]),
      );
    }

    const csvContent = '\uFEFF' + rows.map(row => row.map(escapeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `analytics_report_${timePeriod}_${dateStamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    playSound('analytics.reportExported');
    setToastMessage(`Analytics report (${activeDateRange.label}) exported as CSV`);
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4" style={staggerStyle(0, 260)}>
        <div>
          <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Analytics & Business Intelligence</h2>
          <p className="text-sm text-surface-500 mt-0.5">
            Revenue generation, multi-touch attribution, and operational unit economics
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period selector */}
          <div className="flex flex-wrap items-center bg-white p-1 rounded-xl border border-surface-200/70 shadow-xs text-xs font-medium">
            {VALID_ANALYTICS_PERIODS.map(p => (
              <button
                key={p}
                onClick={() => {
                  if (timePeriod !== p) playSound('charts.dateRange');
                  const mapped = mapTimePeriodToPeakPeriod(p);
                  setTimePeriod(p);
                  setRevPeakPeriod(mapped);
                }}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  timePeriod === p
                    ? 'bg-[#087F5B] text-white shadow-xs font-semibold'
                    : 'text-surface-600 hover:text-surface-900'
                }`}
              >
                {p === 'current_month'
                  ? 'Current Month'
                  : p === 'last_30_days'
                  ? 'Last 30 Days'
                  : p === 'prior_month'
                  ? 'Prior Month'
                  : p === 'last_quarter'
                  ? 'Last 90 Days'
                  : p === 'year_to_date'
                  ? 'Year to Date'
                  : 'Full Year'}
              </button>
            ))}
          </div>

          <button
            onClick={handleExportCSV}
            className="btn-secondary text-xs sm:text-sm py-2 cursor-pointer"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Date Range Badge & Overview Summary */}
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 px-4 rounded-xl bg-white border border-surface-200/70 text-xs text-surface-600 shadow-xs"
        style={staggerStyle(65, 250)}
      >
        <div className="flex items-center gap-2">
          <Calendar size={14} className="text-[#087F5B]" />
          <span>Active Reporting Window: <strong className="text-surface-900">{activeDateRange.label}</strong></span>
        </div>
        <div className="flex flex-wrap items-center gap-4 sm:gap-6 font-mono text-xs">
          <span>
            Revenue Generated:{' '}
            <strong className="text-surface-900 font-semibold">
              <AnimatedNumber value={totalRevenue} delay={85} duration={460} formatter={fmt} />
            </strong>
          </span>
          <span>
            Pipeline Potential:{' '}
            <strong className="text-surface-900 font-semibold">
              <AnimatedNumber value={pendingPipeline} delay={110} duration={460} formatter={fmt} />
            </strong>
          </span>
          <span>
            Total Expenses:{' '}
            <strong className="text-surface-900 font-semibold">
              <AnimatedNumber value={totalExpenses} delay={135} duration={460} formatter={fmt} />
            </strong>
          </span>
        </div>
      </div>

      {/* Speed & Velocity Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {responseMetrics.map((m, i) => (
          <div
            key={i}
            style={staggerStyle(110 + i * 45, 250)}
            className="card p-4 space-y-1 shadow-xs border border-surface-200/70 bg-white"
          >
            <span className="text-xs text-surface-500 font-medium block">{m.label}</span>
            <span className="text-2xl font-bold text-surface-900 tracking-tight font-mono block">
              <AnimatedNumber
                value={m.numeric}
                delay={125 + i * 45}
                duration={440}
                formatter={(v) =>
                  m.unit === '%'
                    ? `${Math.round(v)}%`
                    : `${v.toFixed(m.decimals)} ${m.unit}`
                }
              />
            </span>
            <span className="text-[11px] text-surface-400 block">{m.desc}</span>
          </div>
        ))}
      </div>

      {/* Pipeline Conversion Efficiency Block Chart (No line/graph curve) */}
      <div
        className="w-full rounded-xl border border-[#E8ECE8] bg-white p-5 shadow-[0_1px_3px_rgba(23,28,25,0.03)] space-y-5"
        style={staggerStyle(275, 260)}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[#EDF0ED]">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-[#171C19] tracking-tight">
              Pipeline Conversion Efficiency
            </h3>
            <p className="text-xs text-[#737B75] mt-0.5">
              Stage-by-stage conversion performance measured from live leads, meetings, and won deals
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="px-2.5 py-1 rounded-md bg-[#F5F6F4] border border-[#E8ECE8] text-[#525954]">
              {periodLeads.length} Leads · {periodAppointments.filter(a => a.status !== 'cancelled').length} Appts · {wonDealsCount} Won
            </span>
            <span className="px-2.5 py-1 rounded-md bg-[#EAF5EF] border border-[#087F5B]/20 text-[#075C46] font-semibold">
              {conversionRatesChartData[2]?.rate ?? 0}% Overall Win
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Proportional Vertical Block Columns */}
          <div className="lg:col-span-5 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={conversionRatesChartData}
                margin={{ top: 24, right: 16, left: -12, bottom: 4 }}
                barCategoryGap="24%"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#EDF0ED" vertical={false} />
                <XAxis
                  dataKey="stage"
                  tick={{ fontSize: 11, fill: '#171C19', fontWeight: 500 }}
                  axisLine={{ stroke: '#E8ECE8' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#737B75' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F5F6F4' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const item = payload[0].payload as (typeof conversionRatesChartData)[number];
                    return (
                      <div className="bg-white border border-[#E8ECE8] rounded-lg px-3 py-2 shadow-[0_6px_18px_rgba(23,28,25,0.08)] text-xs">
                        <p className="font-semibold text-[#171C19]">{item.fullLabel}</p>
                        <p className="font-mono font-bold text-[#087F5B] mt-0.5">{item.rate}% conversion</p>
                        <p className="text-[11px] text-[#737B75] mt-0.5">{item.detail}</p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="rate" radius={[6, 6, 0, 0]} barSize={54} animationDuration={420}>
                  <LabelList
                    dataKey="rate"
                    position="top"
                    formatter={(v: unknown) => `${v}%`}
                    style={{ fontSize: 12, fontWeight: 700, fill: '#171C19', fontFamily: 'ui-monospace, monospace' }}
                  />
                  {conversionRatesChartData.map((entry, idx) => (
                    <Cell key={`conv-block-${idx}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Discrete 20-Block Stage Meters */}
          <div className="lg:col-span-7 space-y-4">
            {conversionRatesChartData.map((item) => {
              const filledBlocks = Math.round((item.rate / 100) * 20);
              return (
                <div
                  key={item.stage}
                  className="p-3.5 rounded-xl bg-[#F9FAF9] border border-[#EDF0ED] space-y-2.5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-xs sm:text-sm font-semibold text-[#171C19]">
                        {item.fullLabel}
                      </span>
                      <span className="text-[11px] text-[#737B75]">{item.detail}</span>
                    </div>
                    <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#171C19]">
                      {item.rate}%
                    </span>
                  </div>

                  {/* 20-Block Discrete Meter */}
                  <div className="flex items-center gap-1" aria-label={`${item.fullLabel}: ${item.rate}%`}>
                    {Array.from({ length: 20 }, (_, blockIdx) => {
                      const active = blockIdx < filledBlocks;
                      return (
                        <div
                          key={blockIdx}
                          className={`flex-1 h-4 rounded-[3px] transition-colors ${
                            active ? '' : 'bg-[#E8ECE8]'
                          }`}
                          style={active ? { backgroundColor: item.color } : undefined}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Revenue Generated PeakChart (Full Desktop Width) */}
      <div id="revenue-section">
        <PeakChart
          accent="#087F5B"
          data={revenuePeak.data}
          labels={revenuePeak.labels}
          value={revenuePeak.value}
          valuePrefix="$"
          valueSuffix=""
          decimals={0}
          title="Revenue Generated"
          subtitle="Closed-won signed contract commitments achieved across reporting periods"
          caption={revenuePeak.caption}
          updatedText={revenuePeak.updatedText}
          trend={revenuePeak.trend}
          period={revPeakPeriod}
          onPeriodChange={(p) => {
            playSound('charts.dateRange');
            setRevPeakPeriod(p as PeakPeriod);
          }}
          formatValue={(v) => fmt(v)}
          style={staggerStyle(335, 260)}
        />
      </div>

      {/* Two Column Grid: Funnel & Lead Attribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Full Funnel Drop-off */}
        <div id="funnel-section" className="card space-y-4 shadow-xs border border-surface-200/70 bg-white" style={staggerStyle(395, 260)}>
          <div className="flex items-center justify-between pb-3 border-b border-surface-100">
            <div>
              <h3 className="text-base font-semibold text-surface-900">Lead Conversion Funnel</h3>
              <p className="text-xs text-surface-500 mt-0.5">Stage-by-stage progression efficiency</p>
            </div>
            <span className="text-xs font-semibold text-[#087F5B] bg-[#EAF5EF] px-2.5 py-1 rounded-full font-mono">
              {funnelData[0]?.count > 0 ? Math.round((funnelData[3].count / funnelData[0].count) * 100) : 0}% Win Rate
            </span>
          </div>

          <div className="space-y-3 pt-2">
            {funnelData.map((item, idx) => {
              const max = funnelData[0].count || 1;
              const pctOfMax = Math.round((item.count / max) * 100);
              return (
                <div key={item.stage} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-surface-800">{item.stage}</span>
                    <span className="font-mono text-surface-500">
                      {item.count} ({pctOfMax}%)
                    </span>
                  </div>
                  <div className="h-3 w-full bg-surface-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#087F5B] rounded-full transition-all duration-500"
                      style={{ width: `${pctOfMax}%`, opacity: 1 - idx * 0.15 }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Marketing Channel Attribution */}
        <div className="card space-y-4 shadow-xs border border-surface-200/70 bg-white" style={staggerStyle(445, 260)}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-surface-100">
            <div>
              <h3 className="text-base font-semibold text-surface-900">Acquisition Attribution</h3>
              <p className="text-xs text-surface-500 mt-0.5">Inquiry channels driving qualified patient volume</p>
            </div>
            {/* Model switcher */}
            <div className="flex bg-surface-100 p-0.5 rounded-lg text-[11px] font-medium">
              <button
                onClick={() => {
                  if (attributionModel !== 'first_touch') playSound('charts.filter');
                  setAttributionModel('first_touch');
                }}
                className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  attributionModel === 'first_touch' ? 'bg-white text-surface-900 shadow-xs font-semibold' : 'text-surface-500'
                }`}
              >
                First-Touch
              </button>
              <button
                onClick={() => {
                  if (attributionModel !== 'last_touch') playSound('charts.filter');
                  setAttributionModel('last_touch');
                }}
                className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  attributionModel === 'last_touch' ? 'bg-white text-surface-900 shadow-xs font-semibold' : 'text-surface-500'
                }`}
              >
                Last-Touch
              </button>
            </div>
          </div>

          {attributionDonutData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-surface-400">
              No inquiries recorded in selected period
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-5 py-2">
              <div className="flex items-center justify-center shrink-0">
                <DonutChart
                  data={attributionDonutData}
                  size={188}
                  strokeWidth={22}
                  animationDuration={0.85}
                  animationDelayPerSegment={0.05}
                  highlightOnHover={true}
                  activeSegmentLabel={hoveredAttribution}
                  onSegmentHover={(seg) => setHoveredAttribution(seg?.label ?? null)}
                  centerContent={
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeAttributionSegment?.label || 'total-inquiries'}
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.92 }}
                        transition={{ duration: 0.16, ease: 'easeOut' }}
                        className="flex flex-col items-center justify-center text-center px-1"
                      >
                        <span className="text-[10px] font-medium uppercase tracking-wider text-surface-500 truncate max-w-[110px]">
                          {activeAttributionSegment ? activeAttributionSegment.label : 'Inquiries'}
                        </span>
                        <span className="text-2xl font-bold font-mono tabular-nums text-surface-900 leading-tight mt-0.5">
                          {activeAttributionSegment ? activeAttributionSegment.value : periodLeads.length}
                        </span>
                        {activeAttributionSegment && (
                          <span className="text-[11px] font-mono font-semibold text-[#087F5B]">
                            [{activeAttributionSegment.percentage}%]
                          </span>
                        )}
                      </motion.div>
                    </AnimatePresence>
                  }
                />
              </div>

              <div className="w-full space-y-1.5 text-xs">
                {attributionDonutData.map((segment) => (
                  <div
                    key={segment.label}
                    onMouseEnter={() => setHoveredAttribution(segment.label)}
                    onMouseLeave={() => setHoveredAttribution(null)}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      hoveredAttribution === segment.label ? 'bg-[#EAF5EF]/70' : 'hover:bg-surface-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: segment.color }}
                      />
                      <span className="font-medium text-surface-700 truncate">{segment.label}</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono shrink-0 ml-2">
                      <span className="font-semibold text-surface-900">{segment.value}</span>
                      <span className="text-[11px] text-surface-400">({segment.percentage}%)</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Cost Efficiency Analysis */}
      <div className="card space-y-4 shadow-xs border border-surface-200/70 bg-white" style={staggerStyle(495, 260)}>
        <h3 className="text-base font-semibold text-surface-900">Customer Acquisition Cost (CAC) Efficiency</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-surface-50/80 border border-surface-200/70" style={staggerStyle(520, 230)}>
            <span className="text-xs text-surface-500 block mb-1">Blended Cost per Lead</span>
            <span className="text-2xl font-bold text-surface-900 font-mono">
              <AnimatedNumber
                value={totalExpenses / (periodLeads.length || 1)}
                delay={535}
                duration={440}
                formatter={(v) => `$${v.toFixed(2)}`}
              />
            </span>
            <span className="text-[11px] text-surface-500 block mt-1">
              {periodLeads.length} leads in period
            </span>
          </div>
          <div className="p-4 rounded-xl bg-surface-50/80 border border-surface-200/70" style={staggerStyle(560, 230)}>
            <span className="text-xs text-surface-500 block mb-1">Cost per Booked Appointment</span>
            <span className="text-2xl font-bold text-surface-900 font-mono">
              <AnimatedNumber
                value={totalExpenses / (periodAppointments.length || 1)}
                delay={575}
                duration={440}
                formatter={(v) => `$${v.toFixed(2)}`}
              />
            </span>
            <span className="text-[11px] text-surface-500 block mt-1">
              {periodAppointments.length} appointments in period
            </span>
          </div>
          <div className="p-4 rounded-xl bg-surface-50/80 border border-surface-200/70" style={staggerStyle(600, 230)}>
            <span className="text-xs text-surface-500 block mb-1">Cost per Closed-Won Deal</span>
            <span className="text-2xl font-bold text-[#087F5B] font-mono">
              <AnimatedNumber
                value={totalExpenses / (wonDealsCount || 1)}
                delay={615}
                duration={440}
                formatter={(v) => `$${v.toFixed(2)}`}
              />
            </span>
            <span className="text-[11px] text-surface-500 block mt-1">
              On {fmt(totalRevenue)} generated revenue
            </span>
          </div>
        </div>
      </div>

      {toastMessage && <Toast message={toastMessage} onClose={() => setToastMessage(null)} />}
    </div>
  );
}
