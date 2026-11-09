import { useMemo, useState } from 'react';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer,
} from 'recharts';
import {
  DollarSign, Users, Calendar, Trophy, TrendingUp, CreditCard,
  Phone, MessageSquare, CheckCircle2, PhoneMissed, AlertTriangle,
  Clock, Flame, Snowflake, Sun, ChevronDown, Sparkles, ArrowUpRight,
  ShieldCheck, RefreshCw,
} from 'lucide-react';
import { useCRM } from '@/context/CRMContext';
import {
  getMonthlyRevenue, getMonthlyCosts, getLeadsBySource, getConversionFunnel,
} from '@/data/demo-data';

// ─── Design Tokens ───
const THEME = {
  bg: '#F5F6F4',
  card: '#FFFFFF',
  textPrimary: '#171C19',
  textSecondary: '#737B75',
  textMuted: '#9AA19B',
  emerald: '#087F5B',
  emeraldDeep: '#075C46',
  emeraldSoft: '#EAF5EF',
  border: '#E8ECE8',
  divider: '#EDF0ED',
  positive: '#16865D',
  warning: '#B7791F',
  warningSoft: '#FBF4E8',
  danger: '#C44D4D',
  dangerSoft: '#FAEEEE',
  info: '#4778A8',
  infoSoft: '#EEF3F8',
};

// Refined charts palette
const SOURCE_PALETTE = ['#087F5B', '#4778A8', '#B7791F', '#737B75', '#16865D', '#9AA19B'];

function fmt(n: number) {
  return '$' + n.toLocaleString('en-US');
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
          const isCash = entry.dataKey === 'cashCollected' || entry.name?.toLowerCase().includes('cash');
          const isContract = entry.dataKey === 'contractValue' || entry.name?.toLowerCase().includes('contract');
          const displayName = isCash
            ? 'Cash Collected'
            : isContract
            ? 'Contract Value'
            : entry.name;
          const displayVal = typeof entry.value === 'number' && entry.value > 100
            ? fmt(entry.value)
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

export default function Overview() {
  const { state } = useCRM();
  const [dateRange, setDateRange] = useState('current_month');

  const revenueData = useMemo(() => getMonthlyRevenue(), []);
  const costsData = useMemo(() => getMonthlyCosts(), []);
  const leadsBySource = useMemo(() => getLeadsBySource(), []);
  const funnelData = useMemo(() => getConversionFunnel(), []);

  const recentLeads = useMemo(() => {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    return state.leads
      .filter(l => new Date(l.dateReceived) >= oneDayAgo)
      .sort((a, b) => new Date(b.dateReceived).getTime() - new Date(a.dateReceived).getTime());
  }, [state.leads]);

  const upcomingAppointments = useMemo(() => {
    return state.appointments
      .filter(a => a.status === 'upcoming')
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(0, 3);
  }, [state.appointments]);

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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-[#EDF0ED]">
        <div>
          <h2 className="text-xl font-semibold text-[#171C19] tracking-[-0.02em]">
            Dashboard
          </h2>
          <p className="text-xs text-[#737B75] mt-0.5">
            Executive financial intelligence and automated customer operations
          </p>
        </div>

        {/* Date Selector & Status Indicator */}
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAF5EF] border border-[#087F5B]/20 text-[11px] font-medium text-[#075C46]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#087F5B]" />
            <span>Telemetry Live</span>
          </div>

          <div className="relative">
            <select
              value={dateRange}
              onChange={e => setDateRange(e.target.value)}
              className="text-xs font-medium text-[#171C19] bg-white border border-[#E8ECE8] rounded-lg px-3 py-1.5 pr-7 appearance-none cursor-pointer focus:outline-none focus:border-[#087F5B] transition-colors"
            >
              <option value="current_month">Current Month (Nov 2026)</option>
              <option value="prior_month">Prior Month (Oct 2026)</option>
              <option value="last_quarter">Last 90 Days</option>
              <option value="year_to_date">Year to Date (2026)</option>
            </select>
            <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#737B75] pointer-events-none" />
          </div>
        </div>
      </div>

      {/* ─── Financial Summary: Primary Financial Metrics ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Metric 1: Closed-Won Contract Value */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.03)] hover:border-[#D0D7D0] transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#737B75]">
              Total Contract Value
            </span>
            <span className="text-[11px] font-medium text-[#737B75] bg-[#F5F6F4] px-2 py-0.5 rounded border border-[#E8ECE8]">
              Agreed Commitments
            </span>
          </div>

          <div className="flex items-baseline gap-3 my-1">
            <span className="text-3xl sm:text-4xl font-semibold text-[#171C19] tracking-tight font-mono">
              {fmt(8500)}
            </span>
            <span className="text-xs font-medium text-[#16865D] flex items-center gap-0.5">
              <ArrowUpRight size={14} /> +9.0% vs Oct
            </span>
          </div>

          <p className="text-xs text-[#737B75] mt-2 leading-relaxed">
            Closed-won signed deal value generated through active sales pipeline.
          </p>
        </div>

        {/* Metric 2: Actual Cash Collected */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.03)] hover:border-[#D0D7D0] transition-colors relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-[#087F5B]" />

          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#087F5B]">
              Actual Cash Collected
            </span>
            <span className="text-[11px] font-medium text-[#075C46] bg-[#EAF5EF] px-2 py-0.5 rounded border border-[#087F5B]/20">
              Cleared Bank Deposits
            </span>
          </div>

          <div className="flex items-baseline gap-3 my-1">
            <span className="text-3xl sm:text-4xl font-semibold text-[#171C19] tracking-tight font-mono">
              {fmt(1200)}
            </span>
            <span className="text-xs text-[#737B75]">
              14.1% of pipeline value
            </span>
          </div>

          <p className="text-xs text-[#737B75] mt-2 leading-relaxed">
            Directly received customer payments. Distinguished from outstanding contract balance.
          </p>
        </div>
      </div>

      {/* ─── Supporting Operational Metrics Grid ─── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {/* New Leads */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-[0_1px_2px_rgba(23,28,25,0.02)] hover:border-[#D0D7D0] transition-colors">
          <span className="text-[11px] font-medium uppercase tracking-wide text-[#737B75] block mb-1">
            New Leads
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-semibold text-[#171C19] tracking-tight font-mono">
              12
            </span>
            <span className="text-[11px] font-medium text-[#16865D]">
              +15%
            </span>
          </div>
          <span className="text-[11px] text-[#9AA19B] block mt-1">This month</span>
        </div>

        {/* Appointments */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-[0_1px_2px_rgba(23,28,25,0.02)] hover:border-[#D0D7D0] transition-colors">
          <span className="text-[11px] font-medium uppercase tracking-wide text-[#737B75] block mb-1">
            Appointments
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-semibold text-[#171C19] tracking-tight font-mono">
              7
            </span>
            <span className="text-[11px] text-[#737B75]">
              Active
            </span>
          </div>
          <span className="text-[11px] text-[#9AA19B] block mt-1">Booked schedule</span>
        </div>

        {/* Deals Won */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-[0_1px_2px_rgba(23,28,25,0.02)] hover:border-[#D0D7D0] transition-colors">
          <span className="text-[11px] font-medium uppercase tracking-wide text-[#737B75] block mb-1">
            Deals Won
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-semibold text-[#171C19] tracking-tight font-mono">
              1
            </span>
            <span className="text-[11px] text-[#737B75] font-mono">
              {fmt(1200)}
            </span>
          </div>
          <span className="text-[11px] text-[#9AA19B] block mt-1">Closed contract</span>
        </div>

        {/* Conversion Rate */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-[0_1px_2px_rgba(23,28,25,0.02)] hover:border-[#D0D7D0] transition-colors">
          <span className="text-[11px] font-medium uppercase tracking-wide text-[#737B75] block mb-1">
            Conversion Rate
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-semibold text-[#171C19] tracking-tight font-mono">
              15.0%
            </span>
            <span className="text-[11px] text-[#16865D]">
              Target
            </span>
          </div>
          <span className="text-[11px] text-[#9AA19B] block mt-1">Leads → Won</span>
        </div>

        {/* Total Expenses */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-[0_1px_2px_rgba(23,28,25,0.02)] hover:border-[#D0D7D0] transition-colors col-span-2 sm:col-span-1">
          <span className="text-[11px] font-medium uppercase tracking-wide text-[#737B75] block mb-1">
            Total Expenses
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-semibold text-[#171C19] tracking-tight font-mono">
              {fmt(1162)}
            </span>
            <span className="text-[11px] text-[#737B75]">
              Budget
            </span>
          </div>
          <span className="text-[11px] text-[#9AA19B] block mt-1">AI, ads & tools</span>
        </div>
      </div>

      {/* ─── Analytics / Charts Grid ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 1: Revenue Realization Trend */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.02)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-3 border-b border-[#EDF0ED]">
            <div>
              <h3 className="text-sm font-semibold text-[#171C19]">Revenue Trajectory</h3>
              <p className="text-xs text-[#737B75] mt-0.5">Contract commitment value vs realized cash</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#737B75]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-[#4778A8] rounded-full inline-block" />
                Contract Value
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-[#087F5B] rounded-full inline-block" />
                Cash Collected
              </span>
            </div>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={revenueData} margin={{ top: 10, right: 15, bottom: 5, left: 5 }}>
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
                  tickFormatter={v => `$${(v / 1000).toFixed(0)}k`}
                />
                <Tooltip content={<CustomChartTooltip />} />
                <Line
                  type="monotone"
                  dataKey="contractValue"
                  name="Contract Value"
                  stroke="#4778A8"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#4778A8' }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="cashCollected"
                  name="Cash Collected"
                  stroke="#087F5B"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#087F5B' }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Leads by Source */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.02)]">
          <div className="flex items-center justify-between pb-4 mb-3 border-b border-[#EDF0ED]">
            <div>
              <h3 className="text-sm font-semibold text-[#171C19]">Acquisition by Source</h3>
              <p className="text-xs text-[#737B75] mt-0.5">Channel volume and share of total inquiries</p>
            </div>
            <span className="text-[11px] text-[#737B75] bg-[#F5F6F4] px-2 py-0.5 rounded border border-[#E8ECE8]">
              120 Leads
            </span>
          </div>

          <div className="h-64 flex flex-col sm:flex-row items-center gap-4">
            <div className="w-full sm:w-1/2 h-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={leadsBySource}
                    dataKey="count"
                    nameKey="source"
                    cx="50%"
                    cy="50%"
                    outerRadius={85}
                    innerRadius={52}
                    paddingAngle={2}
                  >
                    {leadsBySource.map((_, i) => (
                      <Cell key={i} fill={SOURCE_PALETTE[i % SOURCE_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Custom Clean Legend List */}
            <div className="w-full sm:w-1/2 space-y-1.5 text-xs">
              {leadsBySource.map((item, i) => (
                <div key={item.source} className="flex items-center justify-between py-1 border-b border-[#EDF0ED] last:border-0">
                  <span className="flex items-center gap-2 text-[#737B75]">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: SOURCE_PALETTE[i % SOURCE_PALETTE.length] }}
                    />
                    <span className="truncate">{item.source}</span>
                  </span>
                  <span className="font-mono text-[#171C19] font-medium ml-2">
                    {item.count} <span className="text-[#9AA19B] font-normal text-[11px]">({item.percentage}%)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Chart 3: Monthly Costs */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.02)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-3 border-b border-[#EDF0ED]">
            <div>
              <h3 className="text-sm font-semibold text-[#171C19]">Operating Expenses Trajectory</h3>
              <p className="text-xs text-[#737B75] mt-0.5">Categorized monthly expense breakdown</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#737B75]">
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm bg-[#087F5B]" /> AI & LLM</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm bg-[#4778A8]" /> Voice</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm bg-[#B7791F]" /> Ads</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm bg-[#9AA19B]" /> Other</span>
            </div>
          </div>

          <div className="h-64">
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
                <Bar dataKey="ai" name="AI & LLM" stackId="costs" fill="#087F5B" radius={[0, 0, 0, 0]} />
                <Bar dataKey="telephony" name="Telephony" stackId="costs" fill="#4778A8" radius={[0, 0, 0, 0]} />
                <Bar dataKey="ads" name="Advertising" stackId="costs" fill="#B7791F" radius={[0, 0, 0, 0]} />
                <Bar dataKey="other" name="Other Tools" stackId="costs" fill="#9AA19B" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 4: Lead Conversion Funnel */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.02)]">
          <div className="flex items-center justify-between pb-4 mb-3 border-b border-[#EDF0ED]">
            <div>
              <h3 className="text-sm font-semibold text-[#171C19]">Conversion Funnel</h3>
              <p className="text-xs text-[#737B75] mt-0.5">Stage velocity and drop-off rate</p>
            </div>
            <span className="text-[11px] font-semibold text-[#16865D] bg-[#EAF5EF] px-2 py-0.5 rounded border border-[#087F5B]/20">
              15.0% Overall Win
            </span>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnelData} layout="vertical" margin={{ top: 5, right: 30, bottom: 5, left: 15 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDF0ED" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#737B75' }}
                  axisLine={{ stroke: '#E8ECE8' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="stage"
                  tick={{ fontSize: 11, fill: '#171C19' }}
                  axisLine={false}
                  tickLine={false}
                  width={110}
                />
                <Tooltip content={<CustomChartTooltip />} />
                <Bar dataKey="count" name="Count" radius={[0, 4, 4, 0]} barSize={22}>
                  {funnelData.map((_, i) => {
                    const barColors = ['#087F5B', '#16865D', '#4778A8', '#B7791F', '#075C46'];
                    return <Cell key={i} fill={barColors[i % barColors.length]} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ─── Recent Activity Section ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Recent Leads (24 Hours) */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.02)]">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#EDF0ED]">
            <div>
              <h3 className="text-sm font-semibold text-[#171C19]">Recent Inquiries (Last 24 Hours)</h3>
              <p className="text-xs text-[#737B75]">New prospects registered across all channels</p>
            </div>
            <span className="text-[11px] font-mono text-[#737B75] bg-[#F5F6F4] px-2 py-0.5 rounded border border-[#E8ECE8]">
              {recentLeads.length} received
            </span>
          </div>

          {recentLeads.length === 0 ? (
            <p className="text-xs text-[#9AA19B] py-8 text-center">No new inquiries in the past 24 hours.</p>
          ) : (
            <div className="divide-y divide-[#EDF0ED]">
              {recentLeads.map(lead => (
                <div key={lead.id} className="py-2.5 flex items-center justify-between gap-3 hover:bg-[#F5F6F4]/50 px-1 rounded transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#F5F6F4] border border-[#E8ECE8] text-[#171C19] flex items-center justify-center text-xs font-semibold shrink-0">
                      {lead.name.split(' ').map(n => n[0]).join('')}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#171C19] truncate">{lead.name}</p>
                      <p className="text-[11px] text-[#737B75]">{sourceLabels[lead.source] || lead.source}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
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
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Appointments */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.02)]">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#EDF0ED]">
            <div>
              <h3 className="text-sm font-semibold text-[#171C19]">Upcoming Appointments</h3>
              <p className="text-xs text-[#737B75]">Next confirmed customer consultations</p>
            </div>
            <span className="text-[11px] font-mono text-[#737B75] bg-[#F5F6F4] px-2 py-0.5 rounded border border-[#E8ECE8]">
              {upcomingAppointments.length} scheduled
            </span>
          </div>

          {upcomingAppointments.length === 0 ? (
            <p className="text-xs text-[#9AA19B] py-8 text-center">No upcoming appointments on schedule.</p>
          ) : (
            <div className="divide-y divide-[#EDF0ED]">
              {upcomingAppointments.map(apt => (
                <div key={apt.id} className="py-2.5 flex items-center justify-between gap-3 hover:bg-[#F5F6F4]/50 px-1 rounded transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#EAF5EF] text-[#087F5B] flex items-center justify-center shrink-0">
                      <Calendar size={15} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#171C19] truncate">{apt.customerName}</p>
                      <p className="text-[11px] text-[#737B75]">{apt.type}</p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-xs font-medium text-[#171C19] font-mono">
                      {new Date(apt.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </p>
                    <p className="text-[11px] text-[#737B75] font-mono">{apt.time}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ─── AI Operational Telemetry & Cost Efficiency ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* AI Operational Summary */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.02)]">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#EDF0ED]">
            <div>
              <h3 className="text-sm font-semibold text-[#171C19]">AI Autonomous Operations</h3>
              <p className="text-xs text-[#737B75]">Make.com orchestration & Vapi voice execution</p>
            </div>
            <span className="text-[11px] font-medium text-[#075C46] bg-[#EAF5EF] px-2 py-0.5 rounded border border-[#087F5B]/20">
              Active
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="p-3 rounded-lg bg-[#F5F6F4] border border-[#E8ECE8]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#737B75] block">Calls Handled</span>
              <p className="text-xl font-semibold font-mono text-[#171C19] mt-0.5">10</p>
              <span className="text-[10px] text-[#737B75]">Inbound & Outbound</span>
            </div>

            <div className="p-3 rounded-lg bg-[#F5F6F4] border border-[#E8ECE8]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#737B75] block">Messages Sent</span>
              <p className="text-xl font-semibold font-mono text-[#171C19] mt-0.5">15</p>
              <span className="text-[10px] text-[#737B75]">WhatsApp & SMS</span>
            </div>

            <div className="p-3 rounded-lg bg-[#F5F6F4] border border-[#E8ECE8]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#737B75] block">Follow-ups Done</span>
              <p className="text-xl font-semibold font-mono text-[#16865D] mt-0.5">8</p>
              <span className="text-[10px] text-[#737B75]">Automated nurture</span>
            </div>

            <div className="p-3 rounded-lg bg-[#F5F6F4] border border-[#E8ECE8]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#737B75] block">Missed Recovered</span>
              <p className="text-xl font-semibold font-mono text-[#171C19] mt-0.5">3</p>
              <span className="text-[10px] text-[#737B75]">Converted callers</span>
            </div>

            <div className="p-3 rounded-lg bg-[#F5F6F4] border border-[#E8ECE8] col-span-2 sm:col-span-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#C44D4D] block">Exceptions</span>
              <p className="text-xl font-semibold font-mono text-[#C44D4D] mt-0.5">3</p>
              <span className="text-[10px] text-[#737B75]">Non-deliveries</span>
            </div>
          </div>
        </div>

        {/* Cost Efficiency (CAC) */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-[0_1px_3px_rgba(23,28,25,0.02)]">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#EDF0ED]">
            <div>
              <h3 className="text-sm font-semibold text-[#171C19]">Unit Economics & Efficiency</h3>
              <p className="text-xs text-[#737B75]">Customer acquisition cost ratios</p>
            </div>
            <span className="text-[11px] font-mono text-[#737B75] bg-[#F5F6F4] px-2 py-0.5 rounded border border-[#E8ECE8]">
              ROI 7.3x
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="p-3.5 rounded-lg bg-[#F5F6F4] border border-[#E8ECE8]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#737B75] block">Cost Per Lead</span>
              <p className="text-xl font-semibold font-mono text-[#171C19] mt-1">$96.83</p>
              <span className="text-[11px] text-[#16865D] block mt-1">↓ 8% vs benchmark</span>
            </div>

            <div className="p-3.5 rounded-lg bg-[#F5F6F4] border border-[#E8ECE8]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#737B75] block">Cost Per Meeting</span>
              <p className="text-xl font-semibold font-mono text-[#171C19] mt-1">$166.00</p>
              <span className="text-[11px] text-[#737B75] block mt-1">7 scheduled</span>
            </div>

            <div className="p-3.5 rounded-lg bg-[#F5F6F4] border border-[#E8ECE8]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#737B75] block">Cost Per Won Deal</span>
              <p className="text-xl font-semibold font-mono text-[#087F5B] mt-1">{fmt(1162)}</p>
              <span className="text-[11px] text-[#737B75] block mt-1">On $8,500 contract</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
