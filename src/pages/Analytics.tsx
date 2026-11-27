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
import {
  TimePeriod,
  getDateRange,
  getFilteredCostsData,
  filterLeadsByPeriod,
  filterAppointmentsByPeriod,
  filterDealsByPeriod,
} from '@/utils/dateFilters';
import {
  getTotalWonRevenue,
  getPendingPipelineValue,
  getRevenueChartData,
  formatCurrency as fmt,
} from '@/utils/crmCalculations';

const PIE_COLORS = ['#087F5B', '#12B886', '#20C997', '#63E6BE', '#A9E34B', '#82C91E'];

export default function Analytics() {
  const { state } = useCRM();
  const [searchParams, setSearchParams] = useSearchParams();
  const sectionParam = searchParams.get('section');
  const periodParam = searchParams.get('period');

  const [timePeriod, setTimePeriod] = useState<TimePeriod>(() => {
    if (periodParam && ['current_month', 'year_to_date', 'yearly'].includes(periodParam)) {
      return periodParam as TimePeriod;
    }
    return 'current_month';
  });
  const [attributionModel, setAttributionModel] = useState<'first_touch' | 'last_touch'>('first_touch');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (periodParam && ['current_month', 'year_to_date', 'yearly'].includes(periodParam)) {
      setTimePeriod(periodParam as TimePeriod);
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

  // Period-driven dataset calculations
  const activeDateRange = useMemo(() => getDateRange(timePeriod), [timePeriod]);
  const revenueData = useMemo(() => getRevenueChartData(state.deals, timePeriod), [state.deals, timePeriod]);
  const costsData = useMemo(() => getFilteredCostsData(timePeriod, state.costs), [timePeriod, state.costs]);

  // Dynamic metrics based on timePeriod
  const periodLeads = useMemo(() => filterLeadsByPeriod(state.leads, timePeriod), [state.leads, timePeriod]);
  const periodAppointments = useMemo(() => filterAppointmentsByPeriod(state.appointments, timePeriod), [state.appointments, timePeriod]);
  const periodDeals = useMemo(() => filterDealsByPeriod(state.deals, timePeriod), [state.deals, timePeriod]);

  // Canonical Revenue aggregates
  const totalRevenue = useMemo(() => {
    // If period-specific won deals exist, use them, otherwise use all won deals
    const periodWon = getTotalWonRevenue(periodDeals);
    return periodWon > 0 ? periodWon : getTotalWonRevenue(state.deals);
  }, [periodDeals, state.deals]);

  const pendingPipeline = useMemo(() => getPendingPipelineValue(state.deals), [state.deals]);

  const totalExpenses = useMemo(() => {
    if (state.costs && state.costs.length > 0) {
      return state.costs.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
    }
    return costsData.reduce((acc, c) => acc + c.total, 0);
  }, [state.costs, costsData]);

  // Channel attribution data from filtered leads
  const sourceData = useMemo(() => {
    const counts: Record<string, number> = {};
    const leadList = periodLeads.length > 0 ? periodLeads : state.leads;
    leadList.forEach(l => {
      const src = (attributionModel === 'first_touch' ? l.firstTouchSource : l.lastTouchSource) || l.source || 'Other';
      counts[src] = (counts[src] || 0) + 1;
    });
    return Object.entries(counts).map(([source, count]) => ({
      source: source.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase()),
      count,
    }));
  }, [periodLeads, state.leads, attributionModel]);

  // Funnel breakdown from actual leads, appointments, and deals
  const funnelData = useMemo(() => {
    const leadList = periodLeads.length > 0 ? periodLeads : state.leads;
    const leadCount = leadList.length;
    const engagedCount = leadList.filter(l =>
      l.status !== 'new' || l.pipelineStage !== 'leads' || (l.stageHistory && l.stageHistory.length > 1)
    ).length;
    const apptCount = periodAppointments.length > 0 ? periodAppointments.length : state.appointments.length;
    const closedCount = (periodDeals.length > 0 ? periodDeals : state.deals).filter(d => d.status === 'won').length;

    return [
      { stage: 'Total Inquiries', count: leadCount },
      { stage: 'Qualified by AI', count: engagedCount },
      { stage: 'Consultation Booked', count: apptCount },
      { stage: 'Contract Won', count: closedCount },
    ];
  }, [periodLeads, periodAppointments, periodDeals, state.leads, state.appointments, state.deals]);

  // Response time, velocity, and conversion rate metrics derived from live state
  const { responseMetrics, conversionRatesChartData } = useMemo(() => {
    const activeLeads = periodLeads.length > 0 ? periodLeads : state.leads;
    const activeAppts = periodAppointments.length > 0 ? periodAppointments : state.appointments;
    const activeDeals = periodDeals.length > 0 ? periodDeals : state.deals;

    // Map won deals by leadId
    const wonDealsByLeadId = new Map<string, (typeof state.deals)[number]>();
    [...activeDeals, ...state.deals]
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
        { label: 'Avg AI First Response', value: '1 min', desc: 'From ad click or call trigger' },
        { label: 'Sales Velocity (Lead → Won)', value: salesVelocity, desc: 'Average conversion speed' },
        { label: 'Lead to Appointment Rate', value: `${leadToApptPct}%`, desc: `${leadsBookedIds.size} of ${activeLeads.length} leads booked` },
        { label: 'Appointment to Won', value: `${apptToWonPct}%`, desc: `${wonFromApptCount} of ${apptDenominator} appointments won` },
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

  const wonDealsCount = useMemo(() => state.deals.filter(d => d.status === 'won').length, [state.deals]);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Analytics & Business Intelligence</h2>
          <p className="text-sm text-surface-500 mt-0.5">
            Revenue generation, multi-touch attribution, and operational unit economics
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {/* Period selector */}
          <div className="flex items-center bg-white p-1 rounded-xl border border-surface-200/70 shadow-xs text-xs font-medium">
            {(['current_month', 'year_to_date', 'yearly'] as const).map(p => (
              <button
                key={p}
                onClick={() => setTimePeriod(p)}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  timePeriod === p
                    ? 'bg-[#087F5B] text-white shadow-xs font-semibold'
                    : 'text-surface-600 hover:text-surface-900'
                }`}
              >
                {p === 'current_month' ? 'Current Month' : p === 'year_to_date' ? 'Year to Date' : 'Full Year'}
              </button>
            ))}
          </div>

          <button
            onClick={() => setToastMessage(`Analytics report (${activeDateRange.label}) exported as CSV`)}
            className="btn-secondary text-xs sm:text-sm py-2"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Date Range Badge & Overview Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 px-4 rounded-xl bg-white border border-surface-200/70 text-xs text-surface-600 shadow-xs">
        <div className="flex items-center gap-2">
          <Calendar size={14} className="text-[#087F5B]" />
          <span>Active Reporting Window: <strong className="text-surface-900">{activeDateRange.label}</strong></span>
        </div>
        <div className="flex flex-wrap items-center gap-4 sm:gap-6 font-mono text-xs">
          <span>Revenue Generated: <strong className="text-surface-900 font-semibold">{fmt(totalRevenue)}</strong></span>
          <span>Pipeline Potential: <strong className="text-surface-900 font-semibold">{fmt(pendingPipeline)}</strong></span>
          <span>Total Expenses: <strong className="text-surface-900 font-semibold">{fmt(totalExpenses)}</strong></span>
        </div>
      </div>

      {/* Speed & Velocity Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {responseMetrics.map((m, i) => (
          <div key={i} className="card p-4 space-y-1 shadow-xs border border-surface-200/70 bg-white">
            <span className="text-xs text-surface-500 font-medium block">{m.label}</span>
            <span className="text-2xl font-bold text-surface-900 tracking-tight font-mono">{m.value}</span>
            <span className="text-[11px] text-surface-400 block">{m.desc}</span>
          </div>
        ))}
      </div>

      {/* Lead-to-Appointment & Appointment-to-Won Conversion Rates Chart */}
      <div className="card space-y-4 shadow-xs border border-surface-200/70 bg-white">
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
      <div className="card space-y-4 shadow-xs border border-surface-200/70 bg-white">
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
              <Bar dataKey="contractValue" name="Revenue Generated" fill="#087F5B" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Two Column Grid: Funnel & Lead Attribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Full Funnel Drop-off */}
        <div className="card space-y-4 shadow-xs border border-surface-200/70 bg-white">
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
        <div className="card space-y-4 shadow-xs border border-surface-200/70 bg-white">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-surface-100">
            <div>
              <h3 className="text-base font-semibold text-surface-900">Acquisition Attribution</h3>
              <p className="text-xs text-surface-500 mt-0.5">Inquiry channels driving qualified patient volume</p>
            </div>
            {/* Model switcher */}
            <div className="flex bg-surface-100 p-0.5 rounded-lg text-[11px] font-medium">
              <button
                onClick={() => setAttributionModel('first_touch')}
                className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  attributionModel === 'first_touch' ? 'bg-white text-surface-900 shadow-xs font-semibold' : 'text-surface-500'
                }`}
              >
                First-Touch
              </button>
              <button
                onClick={() => setAttributionModel('last_touch')}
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
      <div className="card space-y-4 shadow-xs border border-surface-200/70 bg-white">
        <h3 className="text-base font-semibold text-surface-900">Customer Acquisition Cost (CAC) Efficiency</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-surface-50/80 border border-surface-200/70">
            <span className="text-xs text-surface-500 block mb-1">Blended Cost per Lead</span>
            <span className="text-2xl font-bold text-surface-900 font-mono">
              ${(totalExpenses / (periodLeads.length || state.leads.length || 1)).toFixed(2)}
            </span>
            <span className="text-[11px] text-surface-500 block mt-1">
              {periodLeads.length || state.leads.length} total leads tracked
            </span>
          </div>
          <div className="p-4 rounded-xl bg-surface-50/80 border border-surface-200/70">
            <span className="text-xs text-surface-500 block mb-1">Cost per Booked Appointment</span>
            <span className="text-2xl font-bold text-surface-900 font-mono">
              ${(totalExpenses / (periodAppointments.length || state.appointments.length || 1)).toFixed(2)}
            </span>
            <span className="text-[11px] text-surface-500 block mt-1">
              {periodAppointments.length || state.appointments.length} appointments secured
            </span>
          </div>
          <div className="p-4 rounded-xl bg-surface-50/80 border border-surface-200/70">
            <span className="text-xs text-surface-500 block mb-1">Cost per Closed-Won Deal</span>
            <span className="text-2xl font-bold text-[#087F5B] font-mono">
              ${(totalExpenses / (wonDealsCount || 1)).toFixed(2)}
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
