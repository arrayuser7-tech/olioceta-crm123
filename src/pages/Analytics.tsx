import React, { useState, useMemo } from 'react';
import { useCRM } from '@/context/CRMContext';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend,
} from 'recharts';
import {
  BarChart3,
  TrendingUp,
  Download,
  Calendar,
  Filter,
  DollarSign,
  Users,
  Clock,
  Sparkles,
  Layers,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react';
import { Toast } from '@/components/ui';
import {
  TimePeriod,
  getDateRange,
  getFilteredRevenueData,
  getFilteredCostsData,
  filterLeadsByPeriod,
  filterAppointmentsByPeriod,
  filterDealsByPeriod,
  filterCostsByPeriod,
} from '@/utils/dateFilters';

const PIE_COLORS = ['#087F5B', '#12B886', '#20C997', '#63E6BE', '#A9E34B', '#82C91E'];

function fmt(n: number) {
  return '$' + n.toLocaleString('en-US');
}

export default function Analytics() {
  const { state } = useCRM();

  const [timePeriod, setTimePeriod] = useState<TimePeriod>('current_month');
  const [attributionModel, setAttributionModel] = useState<'first_touch' | 'last_touch'>('first_touch');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Period-driven dataset calculations
  const activeDateRange = useMemo(() => getDateRange(timePeriod), [timePeriod]);
  const revenueData = useMemo(() => getFilteredRevenueData(timePeriod), [timePeriod]);
  const costsData = useMemo(() => getFilteredCostsData(timePeriod), [timePeriod]);

  // Dynamic metrics based on timePeriod
  const periodLeads = useMemo(() => filterLeadsByPeriod(state.leads, timePeriod), [state.leads, timePeriod]);
  const periodAppointments = useMemo(() => filterAppointmentsByPeriod(state.appointments, timePeriod), [state.appointments, timePeriod]);
  const periodDeals = useMemo(() => filterDealsByPeriod(state.deals, timePeriod), [state.deals, timePeriod]);
  const periodCosts = useMemo(() => filterCostsByPeriod(state.costs, timePeriod), [state.costs, timePeriod]);

  // Aggregates
  const totalContract = useMemo(() => {
    return revenueData.reduce((acc, r) => acc + r.contractValue, 0);
  }, [revenueData]);

  const totalCash = useMemo(() => {
    return revenueData.reduce((acc, r) => acc + r.cashCollected, 0);
  }, [revenueData]);

  const totalExpenses = useMemo(() => {
    return costsData.reduce((acc, c) => acc + c.total, 0);
  }, [costsData]);

  // Channel attribution data from filtered leads
  const sourceData = useMemo(() => {
    const counts: Record<string, number> = {};
    const leadList = periodLeads.length > 0 ? periodLeads : state.leads;
    leadList.forEach(l => {
      const src = l.source || 'Other';
      counts[src] = (counts[src] || 0) + 1;
    });
    return Object.entries(counts).map(([source, count]) => ({
      source: source.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase()),
      count,
    }));
  }, [periodLeads, state.leads]);

  // Funnel breakdown
  const funnelData = useMemo(() => {
    const leadCount = periodLeads.length > 0 ? periodLeads.length : 12;
    const engagedCount = Math.round(leadCount * 0.83);
    const apptCount = periodAppointments.length > 0 ? periodAppointments.length : 7;
    const closedCount = periodDeals.filter(d => d.status === 'won').length || 1;

    return [
      { stage: 'Total Inquiries', count: leadCount },
      { stage: 'Qualified by AI', count: engagedCount },
      { stage: 'Consultation Booked', count: apptCount },
      { stage: 'Contract Won', count: closedCount },
    ];
  }, [periodLeads, periodAppointments, periodDeals]);

  // Response time and cycle metrics
  const responseMetrics = [
    { label: 'Avg AI First Response', value: '1.8 mins', desc: 'From ad click or call trigger' },
    { label: 'Sales Velocity (Lead → Won)', value: '14.2 days', desc: 'Average conversion speed' },
    { label: 'Show-Up Rate', value: '87.5%', desc: '7 completed, 1 no-show' },
    { label: 'Missed Call Recovery', value: '93.7%', desc: 'Instant AI dial-back' },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Analytics & Business Intelligence</h2>
          <p className="text-sm text-surface-500 mt-0.5">
            Realized cash collection, multi-touch attribution, and operational unit economics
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
      <div className="flex items-center justify-between p-3 px-4 rounded-xl bg-white border border-surface-200/70 text-xs text-surface-600 shadow-xs">
        <div className="flex items-center gap-2">
          <Calendar size={14} className="text-[#087F5B]" />
          <span>Active Reporting Window: <strong className="text-surface-900">{activeDateRange.label}</strong></span>
        </div>
        <div className="flex items-center gap-6 font-mono text-xs">
          <span>Contract Value: <strong className="text-surface-900 font-semibold">{fmt(totalContract)}</strong></span>
          <span>Cash Collected: <strong className="text-[#087F5B] font-semibold">{fmt(totalCash)}</strong></span>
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

      {/* Attribution & Revenue Comparison Section */}
      <div className="card space-y-4 shadow-xs border border-surface-200/70 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-surface-100">
          <div>
            <h3 className="text-base font-semibold text-surface-900">
              Revenue Realization: Contract Value vs Cash Collected
            </h3>
            <p className="text-xs text-surface-500 mt-0.5">
              Comparing booked patient treatment contracts against cleared bank deposits
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#171C19]" />
              <span className="text-surface-600 font-medium">Contract Value</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#087F5B]" />
              <span className="text-surface-600 font-medium">Actual Cash Collected</span>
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
                formatter={(value: any) => [fmt(Number(value) || 0)]}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E8ECE8',
                  borderRadius: '12px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="contractValue" name="Contract Value" fill="#171C19" radius={[4, 4, 0, 0]} />
              <Bar dataKey="cashCollected" name="Cash Collected" fill="#087F5B" radius={[4, 4, 0, 0]} />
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
              {Math.round(((funnelData[3]?.count || 1) / (funnelData[0]?.count || 12)) * 100)}% Win Rate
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
              ${(totalExpenses / (periodLeads.length || 12)).toFixed(2)}
            </span>
            <span className="text-[11px] text-[#087F5B] block mt-1 font-medium">↓ 8% vs prior 30-day baseline</span>
          </div>
          <div className="p-4 rounded-xl bg-surface-50/80 border border-surface-200/70">
            <span className="text-xs text-surface-500 block mb-1">Cost per Booked Appointment</span>
            <span className="text-2xl font-bold text-surface-900 font-mono">
              ${(totalExpenses / (periodAppointments.length || 7)).toFixed(2)}
            </span>
            <span className="text-[11px] text-surface-500 block mt-1">
              {periodAppointments.length || 7} appointments secured
            </span>
          </div>
          <div className="p-4 rounded-xl bg-surface-50/80 border border-surface-200/70">
            <span className="text-xs text-surface-500 block mb-1">Cost per Closed-Won Deal</span>
            <span className="text-2xl font-bold text-[#087F5B] font-mono">
              ${(totalExpenses / (periodDeals.filter(d => d.status === 'won').length || 1)).toFixed(2)}
            </span>
            <span className="text-[11px] text-surface-500 block mt-1">
              {(totalContract / (totalExpenses || 1)).toFixed(1)}x ROAS on contract value
            </span>
          </div>
        </div>
      </div>

      {toastMessage && <Toast message={toastMessage} onClose={() => setToastMessage(null)} />}
    </div>
  );
}
