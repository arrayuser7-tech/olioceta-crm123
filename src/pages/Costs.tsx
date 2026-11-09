import React, { useState, useMemo } from 'react';
import { useCRM } from '@/context/CRMContext';
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend,
} from 'recharts';
import {
  DollarSign,
  TrendingDown,
  Phone,
  Bot,
  Zap,
  Globe,
  CreditCard,
  Building,
  HelpCircle,
  FileSpreadsheet,
} from 'lucide-react';
import { KPICard, StatusBadge, TabGroup } from '@/components/ui';
import { getMonthlyCosts } from '@/data/demo-data';

const PROVIDER_COLORS = ['#087F5B', '#12B886', '#20C997', '#63E6BE', '#343A40', '#868E96'];

function fmt(n: number) {
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function Costs() {
  const { state } = useCRM();

  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('all');
  const [selectedCurrency, setSelectedCurrency] = useState('USD');

  const monthlyCostsHistory = useMemo(() => getMonthlyCosts(), []);

  // Filter costs
  const filteredCosts = useMemo(() => {
    if (activeCategoryFilter === 'all') return state.costs;
    return state.costs.filter(c => c.category.toLowerCase().includes(activeCategoryFilter.toLowerCase()));
  }, [state.costs, activeCategoryFilter]);

  // Aggregate stats
  const currentMonthTotal = useMemo(() => {
    return state.costs
      .filter(c => c.date.startsWith('2026-11'))
      .reduce((sum, c) => sum + c.amount, 0);
  }, [state.costs]);

  const aiSystemTotal = useMemo(() => {
    return state.costs
      .filter(c => c.date.startsWith('2026-11') && ['Voice & Telephony', 'AI Voice Agent', 'LLM APIs', 'WhatsApp', 'Automation'].includes(c.category))
      .reduce((sum, c) => sum + c.amount, 0);
  }, [state.costs]);

  const adSpendTotal = useMemo(() => {
    return state.costs
      .filter(c => c.date.startsWith('2026-11') && c.category === 'Advertising')
      .reduce((sum, c) => sum + c.amount, 0);
  }, [state.costs]);

  // Category breakdown for pie chart
  const categoryBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    state.costs
      .filter(c => c.date.startsWith('2026-11'))
      .forEach(c => {
        map[c.category] = (map[c.category] || 0) + c.amount;
      });
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [state.costs]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Costs & Operational Usage</h2>
          <p className="text-sm text-surface-500 mt-0.5">
            Transparent breakdown of AI telephony, LLM inferences, automations, and ad spend
          </p>
        </div>

        {/* Currency and notice */}
        <div className="flex items-center gap-2">
          <select
            value={selectedCurrency}
            onChange={e => setSelectedCurrency(e.target.value)}
            className="input !w-auto text-xs py-1.5 bg-white font-medium"
          >
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
          </select>
          <span className="text-xs text-surface-400 bg-surface-100 px-2.5 py-1.5 rounded-lg border border-surface-200">
            Illustrative billing data
          </span>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          title="Total Monthly Business Expenses"
          value={fmt(currentMonthTotal)}
          subtitle="Includes ad spend & software"
          icon={<DollarSign size={20} />}
        />
        <KPICard
          title="Olioceta AI-System Costs"
          value={fmt(aiSystemTotal)}
          subtitle="Telephony, LLM, Vapi, WhatsApp"
          icon={<Bot size={20} />}
          className="border-primary-200 bg-primary-50/20"
        />
        <KPICard
          title="Total Ad Spend (Meta & Google)"
          value={fmt(adSpendTotal)}
          subtitle="Customer acquisition budgets"
          icon={<CreditCard size={20} />}
        />
        <KPICard
          title="Voice Telephony Minutes"
          value="482 mins"
          subtitle="Average $0.37 / call minute"
          icon={<Phone size={20} />}
        />
      </div>

      {/* Monthly Trend Chart */}
      <div className="card space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-surface-100">
          <div>
            <h3 className="text-base font-semibold text-surface-900">Monthly Expenditure History</h3>
            <p className="text-xs text-surface-500 mt-0.5">Comparing AI infrastructure vs advertising investments</p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#171C19]" />
              <span className="text-surface-600 font-medium">Total Spend</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-[#087F5B]" />
              <span className="text-surface-600 font-medium">Ad Campaigns</span>
            </div>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyCostsHistory}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E8ECE8" />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#737B75' }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={v => `$${v}`} tick={{ fontSize: 12, fill: '#737B75' }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(value: any) => [`$${value}`, '']} />
              <Bar dataKey="total" name="Total Spend" fill="#171C19" radius={[4, 4, 0, 0]} />
              <Bar dataKey="ads" name="Ad Campaigns" fill="#087F5B" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Two Column Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Pie Breakdown */}
        <div className="card space-y-4 shadow-xs lg:col-span-1">
          <h3 className="text-base font-semibold text-surface-900">Cost by Category</h3>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryBreakdown}
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={3}
                  dataKey="value"
                  nameKey="name"
                >
                  {categoryBreakdown.map((_, i) => (
                    <Cell key={i} fill={PROVIDER_COLORS[i % PROVIDER_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(val: any) => fmt(Number(val) || 0)} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 text-xs">
            {categoryBreakdown.map((cat, i) => (
              <div key={cat.name} className="flex justify-between items-center py-1 border-b border-surface-100 last:border-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: PROVIDER_COLORS[i % PROVIDER_COLORS.length] }}
                  />
                  <span className="text-surface-700">{cat.name}</span>
                </div>
                <span className="font-semibold text-surface-900">{fmt(cat.value)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Detailed Line Item Ledger Table */}
        <div className="card !p-0 overflow-hidden shadow-xs lg:col-span-2">
          <div className="p-4 border-b border-surface-100 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-semibold text-surface-900">Current Billing Invoices & Line Items</h4>
              <p className="text-xs text-surface-500 mt-0.5">Direct provider ledger entries</p>
            </div>
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Date</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {filteredCosts.map(item => (
                  <tr key={item.id}>
                    <td>
                      <span className="font-semibold text-surface-900 text-xs">{item.provider}</span>
                    </td>
                    <td>
                      <span className="text-xs text-surface-600 bg-surface-100 px-2 py-0.5 rounded-md">
                        {item.category}
                      </span>
                    </td>
                    <td>
                      <span className="text-xs text-surface-600">{item.description}</span>
                    </td>
                    <td>
                      <span className="text-xs text-surface-400">{item.date}</span>
                    </td>
                    <td className="text-right font-mono font-semibold text-surface-900 text-xs">
                      {fmt(item.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
