import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCRM } from '@/context/CRMContext';
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend,
} from 'recharts';
import {
  Download,
  Calendar,
  Filter,
  X,
} from 'lucide-react';
import { Toast } from '@/components/ui';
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
  getTotalWonRevenue,
  getPendingPipelineValue,
  getRevenueChartData,
  formatCurrency as fmt,
} from '@/utils/crmCalculations';
import { playSound } from '@/services/audio/AudioManager';

const PIE_COLORS = ['#087F5B', '#12B886', '#20C997', '#63E6BE', '#A9E34B', '#82C91E'];

const VALID_ANALYTICS_PERIODS = ['current_month', 'prior_month', 'last_quarter', 'year_to_date', 'yearly'] as const;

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
  const [attributionModel, setAttributionModel] = useState<'first_touch' | 'last_touch'>('first_touch');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (periodParam) {
      setTimePeriod(normalizeAnalyticsPeriod(periodParam));
    }
  }, [periodParam]);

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

  // Period-driven dataset calculations
  const activeDateRange = useMemo(() => getDateRange(timePeriod, now), [timePeriod, now]);
  const revenueData = useMemo(() => getRevenueChartData(state.deals, timePeriod, now), [state.deals, timePeriod, now]);
  const costsData = useMemo(() => getFilteredCostsData(timePeriod, state.costs, now), [timePeriod, state.costs, now]);

  // Dynamic metrics based on timePeriod and reactive clock
  const periodLeads = useMemo(() => filterLeadsByPeriod(state.leads, timePeriod, now), [state.leads, timePeriod, now]);
  const periodAppointments = useMemo(() => filterAppointmentsByPeriod(state.appointments, timePeriod, now), [state.appointments, timePeriod, now]);
  const periodDeals = useMemo(() => filterDealsByPeriod(state.deals, timePeriod, now), [state.deals, timePeriod, now]);
  const periodCosts = useMemo(() => filterCostsByPeriod(state.costs, timePeriod, now), [state.costs, timePeriod, now]);

  // Canonical Revenue aggregates strictly for active period
  const totalRevenue = useMemo(() => getTotalWonRevenue(periodDeals), [periodDeals]);
  const pendingPipeline = useMemo(() => getPendingPipelineValue(periodDeals), [periodDeals]);
  const totalExpenses = useMemo(() => periodCosts.reduce((sum, c) => sum + (Number(c.amount) || 0), 0), [periodCosts]);

  // Channel attribution data from filtered leads
  const sourceData = useMemo(() => {
    const counts: Record<string, number> = {};
    periodLeads.forEach(l => {
      const src = (attributionModel === 'first_touch' ? l.firstTouchSource : l.lastTouchSource) || l.source || 'Other';
      counts[src] = (counts[src] || 0) + 1;
    });
    return Object.entries(counts).map(([source, count]) => ({
      source: source.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase()),
      count,
    }));
  }, [periodLeads, attributionModel]);

  // Funnel breakdown from period leads, appointments, and deals
  const funnelData = useMemo(() => {
    const leadCount = periodLeads.length;
    const engagedCount = periodLeads.filter(l =>
      !['new', 'regular'].includes(l.status) || l.pipelineStage !== 'leads' || (l.stageHistory && l.stageHistory.length > 1)
    ).length;
    const apptCount = periodAppointments.length;
    const closedCount = periodDeals.filter(d => d.status === 'won').length;

    return [
      { stage: 'Total Inquiries', count: leadCount },
      { stage: 'Qualified by AI', count: engagedCount },
      { stage: 'Consultation Booked', count: apptCount },
      { stage: 'Contract Won', count: closedCount },
    ];
  }, [periodLeads, periodAppointments, periodDeals]);

  // Response time, velocity, and conversion rate metrics derived from period-filtered live state
  const { responseMetrics, conversionRatesChartData } = useMemo(() => {
    const activeLeads = periodLeads;
    const activeAppts = periodAppointments;
    const activeDeals = periodDeals;

    // Map won deals by leadId
    const wonDealsByLeadId = new Map<string, (typeof state.deals)[number]>();
    activeDeals
      .filter(d => d.status === 'won' && d.leadId)
      .forEach(d => {
        if (!wonDealsByLeadId.has(d.leadId)) {
          wonDealsByLeadId.set(d.leadId, d);
        }
      });

    // Sales Velocity (Lead -> Won): average days from lead.dateReceived to wonDeal.closedDate / lead.lastActivity for the same lead
    const velocityLeads = activeLeads.filter(
      l => l.pipelineStage === 'deal_won' || (l.stageHistory && l.stageHistory.includes('deal_won')) || wonDealsByLeadId.has(l.id)
    );
    let salesVelocity = '0.0 days';
    let salesVelocityDays = 0;
    if (velocityLeads.length > 0) {
      const durations: number[] = [];
      velocityLeads.forEach(l => {
        const startMs = new Date(l.dateReceived).getTime();
        const wonDeal = wonDealsByLeadId.get(l.id);
        const endDateStr = wonDeal?.closedDate || l.lastActivity;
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

    // Lead to Appointment Rate
    const leadIdsInAppts = new Set(activeAppts.map(a => a.leadId).filter(Boolean));
    const leadsBookedIds = new Set<string>();
    activeLeads.forEach(l => {
      if (
        leadIdsInAppts.has(l.id) ||
        l.pipelineStage === 'meeting_booked' ||
        (l.stageHistory && l.stageHistory.includes('meeting_booked'))
      ) {
        leadsBookedIds.add(l.id);
      }
    });
    const leadToApptPct = activeLeads.length > 0
      ? Math.min(100, Math.round((leadsBookedIds.size / activeLeads.length) * 100))
      : 0;

    // Appointment to Won Rate
    const apptLeadIds = new Set<string>(leadIdsInAppts);
    activeLeads.forEach(l => {
      if (l.pipelineStage === 'meeting_booked' || (l.stageHistory && l.stageHistory.includes('meeting_booked'))) {
        apptLeadIds.add(l.id);
      }
    });
    const wonFromApptCount = Array.from(apptLeadIds).filter(id => {
      const lead = state.leads.find(l => l.id === id);
      return (
        wonDealsByLeadId.has(id) ||
        lead?.pipelineStage === 'deal_won' ||
        Boolean(lead?.stageHistory?.includes('deal_won'))
      );
    }).length;
    const apptDenominator = apptLeadIds.size > 0 ? apptLeadIds.size : activeAppts.length;
    const apptToWonPct = apptDenominator > 0
      ? Math.min(100, Math.round((wonFromApptCount / apptDenominator) * 100))
      : 0;

    return {
      responseMetrics: [
        { label: 'Avg AI First Response', value: '1 min', numeric: 1, unit: 'min', decimals: 0, desc: 'From ad click or call trigger' },
        { label: 'Sales Velocity (Lead → Won)', value: salesVelocity, numeric: salesVelocityDays, unit: 'days', decimals: 1, desc: 'Average conversion speed' },
        { label: 'Lead to Appointment Rate', value: `${leadToApptPct}%`, numeric: leadToApptPct, unit: '%', decimals: 0, desc: `${leadsBookedIds.size} of ${activeLeads.length} leads booked` },
        { label: 'Appointment to Won', value: `${apptToWonPct}%`, numeric: apptToWonPct, unit: '%', decimals: 0, desc: `${wonFromApptCount} of ${apptDenominator} appointments won` },
      ],
      conversionRatesChartData: [
        {
          stage: 'Lead → Appointment',
          rate: leadToApptPct,
          detail: `${leadsBookedIds.size} of ${activeLeads.length} leads`,
        },
        {
          stage: 'Appointment → Won',
          rate: apptToWonPct,
          detail: `${wonFromApptCount} of ${apptDenominator} appointments`,
        },
      ],
    };
  }, [periodAppointments, periodDeals, periodLeads, state.appointments, state.deals, state.leads]);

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
                  setTimePeriod(p);
                }}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  timePeriod === p
                    ? 'bg-[#087F5B] text-white shadow-xs font-semibold'
                    : 'text-surface-600 hover:text-surface-900'
                }`}
              >
                {p === 'current_month'
                  ? 'Current Month'
                  : p === 'prior_month'
                  ? 'Prior Month'
                  : p === 'last_quarter'
                  ? 'Last 3 Months'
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

      {/* Lead-to-Appointment & Appointment-to-Won Conversion Rates Chart */}
      <div className="card space-y-4 shadow-xs border border-surface-200/70 bg-white" style={staggerStyle(275, 260)}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-surface-100">
          <div>
            <h3 className="text-base font-semibold text-surface-900">
              Pipeline Conversion Efficiency
            </h3>
            <p className="text-xs text-surface-500 mt-0.5">
              Lead to Appointment rate and Appointment to Won percentage from live CRM data
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono">
            <span className="text-surface-600">
              Lead → Appt: <strong className="text-[#087F5B]">{conversionRatesChartData[0]?.rate ?? 0}%</strong>
            </span>
            <span className="text-surface-600">
              Appt → Won: <strong className="text-[#12B886]">{conversionRatesChartData[1]?.rate ?? 0}%</strong>
            </span>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={conversionRatesChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E8ECE8" />
              <XAxis dataKey="stage" tick={{ fontSize: 12, fill: '#737B75' }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tickFormatter={v => `${v}%`} tick={{ fontSize: 12, fill: '#737B75' }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(value: any, _name: any, props: any) => [
                  `${Number(value) || 0}% (${props?.payload?.detail || ''})`,
                  'Conversion Rate',
                ]}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E8ECE8',
                  borderRadius: '12px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="rate" name="Conversion Rate" radius={[6, 6, 0, 0]} barSize={64}>
                <Cell fill="#087F5B" />
                <Cell fill="#12B886" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Revenue Realization Chart */}
      <div className="card space-y-4 shadow-xs border border-surface-200/70 bg-white" style={staggerStyle(335, 260)}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-surface-100">
          <div>
            <h3 className="text-base font-semibold text-surface-900">
              Monthly Revenue Generated
            </h3>
            <p className="text-xs text-surface-500 mt-0.5">
              Closed-won signed contract commitments achieved across reporting periods
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#087F5B]" />
              <span className="text-surface-600 font-medium">Revenue Generated</span>
            </div>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={revenueData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E8ECE8" />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#737B75' }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={v => `$${v}`} tick={{ fontSize: 12, fill: '#737B75' }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(value: any) => [fmt(Number(value) || 0), 'Revenue Generated']}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E8ECE8',
                  borderRadius: '12px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="contractValue" name="Revenue Generated" fill="#087F5B" radius={[4, 4, 0, 0]} animationDuration={460} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Two Column Grid: Funnel & Lead Attribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Full Funnel Drop-off */}
        <div className="card space-y-4 shadow-xs border border-surface-200/70 bg-white" style={staggerStyle(395, 260)}>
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

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={sourceData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={3}
                  dataKey="count"
                  nameKey="source"
                >
                  {sourceData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val: any) => [val, 'Inquiries']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E8ECE8',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Legend formatter={(val) => <span className="text-xs text-surface-700">{val}</span>} />
              </PieChart>
            </ResponsiveContainer>
          </div>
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
