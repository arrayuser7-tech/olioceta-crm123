import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useCRM } from '@/context/CRMContext';
import { COSTS_TABS, buildTabUrl, resolveTabWithFallback, type CostsTab } from '@/utils/tabRouting';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';
import {
  DollarSign,
  Phone,
  Zap,
  MessageSquare,
  Cpu,
  Layers,
  Search,
  ShieldCheck,
  Info,
  Filter,
  X,
  AlertTriangle,
} from 'lucide-react';
import { playSound } from '@/services/audio/AudioManager';
import { AnimatedNumber, staggerStyle, rowStaggerStyle } from '@/components/AnimatedNumber';
import { DonutChart } from '@/components/ui/donut-chart';
import { parseLocalDate, useReactiveNow } from '@/utils/dateFilters';
import { COST_CATEGORIES, normalizeCostCategory } from '@/types';
import { formatProviderLabel } from '@/utils/providerLabels';

// Palette matching global design system
const CATEGORY_COLORS: Record<string, string> = {
  'Voice & Telephony': '#4778A8',
  'AI Voice Agent': '#087F5B',
  'LLM APIs': '#16865D',
  'WhatsApp': '#20C997',
  'Automation': '#B7791F',
  'Software & Hosting': '#737B75',
};

const CURRENCY_CONFIG: Record<string, { symbol: string; rate: number; label: string }> = {
  USD: { symbol: '$', rate: 1.0, label: 'USD ($)' },
  EUR: { symbol: '€', rate: 0.92, label: 'EUR (€)' },
  GBP: { symbol: '£', rate: 0.79, label: 'GBP (£)' },
};

type DateFilterKey = 'current_month' | 'last_30_days' | 'previous_month' | 'last_3_months' | 'last_6_months' | 'year_to_date' | 'all';

interface ModelUsageRow {
  provider: string;
  model: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number;
}

export default function Costs() {
  const { state } = useCRM();
  const { tab: routeTab } = useParams<{ tab?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryParam = searchParams.get('category');
  const periodParam = searchParams.get('period');
  const monthParam = searchParams.get('month');
  const tabParam = searchParams.get('tab');

  const { activeTab, isInvalidRouteTab } = resolveTabWithFallback(
    COSTS_TABS,
    'overview',
    routeTab,
    tabParam,
  );

  // Primary controls
  const [dateFilter, setDateFilter] = useState<DateFilterKey>(() => {
    if (periodParam) {
      if (periodParam === 'prior_month' || periodParam === 'previous_month') return 'previous_month';
      if (periodParam === 'last_quarter' || periodParam === 'last_3_months') return 'last_3_months';
      if (['current_month', 'last_30_days', 'last_6_months', 'year_to_date', 'all'].includes(periodParam)) {
        return periodParam as DateFilterKey;
      }
    }
    return 'current_month';
  });
  const [selectedCurrency, setSelectedCurrency] = useState<string>('USD');
  const [hoveredCostCategory, setHoveredCostCategory] = useState<string | null>(null);

  // Table filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState<string>(() =>
    categoryParam && categoryParam !== 'all' ? normalizeCostCategory(categoryParam) : 'all'
  );
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>('date_desc');

  const now = useReactiveNow();

  // Dynamic month helpers (reactive across month boundaries)
  const monthHelper = useMemo(() => {
    const getMonthKey = (offset: number) => {
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    };
    const getMonthLabel = (offset: number) => {
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      return d.toLocaleDateString('en-US', { month: 'short' });
    };
    const currentYear = String(now.getFullYear());
    const currentMonthKey = getMonthKey(0);
    const prevMonthKey = getMonthKey(-1);
    const currentMonthLabel = getMonthLabel(0);
    const prevMonthLabel = getMonthLabel(-1);
    const last3Keys = [getMonthKey(-2), getMonthKey(-1), getMonthKey(0)];
    const last6Keys = [getMonthKey(-5), getMonthKey(-4), getMonthKey(-3), getMonthKey(-2), getMonthKey(-1), getMonthKey(0)];
    const last6Labels: Record<string, string> = {};
    for (let i = -5; i <= 0; i++) {
      last6Labels[getMonthKey(i)] = getMonthLabel(i);
    }
    return {
      currentYear,
      currentMonthKey,
      prevMonthKey,
      currentMonthLabel,
      prevMonthLabel,
      last3Keys,
      last6Keys,
      last6Labels,
      currentMonthText: `${currentMonthLabel} ${currentYear}`,
      prevMonthText: `${prevMonthLabel} ${new Date(now.getFullYear(), now.getMonth() - 1, 1).getFullYear()}`,
      last3Text: `${getMonthLabel(-2)} - ${currentMonthLabel} ${currentYear}`,
      last6Text: `${getMonthLabel(-5)} - ${currentMonthLabel} ${currentYear}`,
    };
  }, [now]);

  useEffect(() => {
    if (categoryParam) {
      setCategoryFilter(categoryParam === 'all' ? 'all' : normalizeCostCategory(categoryParam));
    }
    if (periodParam) {
      let mapped: DateFilterKey = 'current_month';
      if (periodParam === 'prior_month' || periodParam === 'previous_month') mapped = 'previous_month';
      else if (periodParam === 'last_quarter' || periodParam === 'last_3_months') mapped = 'last_3_months';
      else if (['current_month', 'last_30_days', 'last_6_months', 'year_to_date', 'all'].includes(periodParam)) {
        mapped = periodParam as DateFilterKey;
      }
      setDateFilter(mapped);
    }
    if (monthParam) {
      const norm = monthParam.toLowerCase();
      if (norm === monthHelper.currentMonthLabel.toLowerCase() || norm === monthHelper.currentMonthKey) {
        setDateFilter('current_month');
      } else if (norm === monthHelper.prevMonthLabel.toLowerCase() || norm === monthHelper.prevMonthKey) {
        setDateFilter('previous_month');
      } else {
        setDateFilter('all');
      }
    }
  }, [categoryParam, periodParam, monthParam, monthHelper.currentMonthKey, monthHelper.currentMonthLabel, monthHelper.prevMonthKey, monthHelper.prevMonthLabel]);

  const curr = CURRENCY_CONFIG[selectedCurrency] || CURRENCY_CONFIG.USD;

  // Format currency helper using selected exchange rate
  const formatCost = useCallback((valInUSD: number): string => {
    const converted = valInUSD * curr.rate;
    return `${curr.symbol}${converted.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }, [curr.rate, curr.symbol]);

  const getMonthKeyFromDate = useCallback((dateStr?: string): string | null => {
    if (!dateStr) return null;
    const parsed = parseLocalDate(dateStr);
    if (parsed) {
      return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
    }
    return dateStr.length >= 7 ? dateStr.slice(0, 7) : null;
  }, []);

  // Strictly operational costs — excludes any legacy advertising records and normalizes categories
  const operationalCosts = useMemo(() => {
    return state.costs
      .map(c => ({
        ...c,
        category: normalizeCostCategory(c.category),
      }))
      .filter(c => c.category !== 'Advertising');
  }, [state.costs]);

  // Filter costs by selected date range
  const periodCosts = useMemo(() => {
    const start30 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29, 0, 0, 0, 0);
    const end30 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return operationalCosts.filter(c => {
      if (dateFilter === 'last_30_days') {
        const dt = parseLocalDate(c.date);
        return dt ? dt >= start30 && dt <= end30 : false;
      }
      const entryMonth = getMonthKeyFromDate(c.date);
      if (!entryMonth) return false;
      if (dateFilter === 'current_month') {
        return entryMonth === monthHelper.currentMonthKey;
      }
      if (dateFilter === 'previous_month') {
        return entryMonth === monthHelper.prevMonthKey;
      }
      if (dateFilter === 'last_3_months') {
        return monthHelper.last3Keys.includes(entryMonth);
      }
      if (dateFilter === 'last_6_months') {
        return monthHelper.last6Keys.includes(entryMonth);
      }
      if (dateFilter === 'year_to_date') {
        return entryMonth.startsWith(`${monthHelper.currentYear}-`);
      }
      return true; // 'all'
    });
  }, [operationalCosts, dateFilter, monthHelper, getMonthKeyFromDate, now]);

  // ─── Key Metrics Calculations ───
  const totalOperationalCostUSD = useMemo(() => {
    return periodCosts.reduce((sum, c) => sum + c.amount, 0);
  }, [periodCosts]);

  // Voice metrics (derived strictly from periodCosts, seconds converted to minutes only on display)
  const voiceUsageData = useMemo(() => {
    const telephonyRecords = periodCosts.filter(c => c.category === 'Voice & Telephony');
    const aiVoiceRecords = periodCosts.filter(c => c.category === 'AI Voice Agent');
    const allVoiceRecords = [...telephonyRecords, ...aiVoiceRecords];

    const getEntrySeconds = (entry: (typeof allVoiceRecords)[number]): number => {
      if (typeof entry.durationSeconds === 'number' && Number.isFinite(entry.durationSeconds)) {
        return Math.max(0, entry.durationSeconds);
      }
      const unit = (entry.usageUnit || '').trim().toLowerCase();
      const qty = typeof entry.usageQuantity === 'number' && Number.isFinite(entry.usageQuantity) ? entry.usageQuantity : 0;
      if (qty <= 0) return 0;
      if (unit === 'seconds' || unit === 'sec' || unit === 's') return qty;
      if (unit === 'minutes' || unit === 'min' || unit === 'mins') return qty * 60;
      return 0;
    };

    // Deduplicate minutes & call counts when a single call produces both Telephony & AI Voice line items
    const callMap = new Map<string, { seconds: number; calls: number; direction: 'inbound' | 'outbound' }>();
    for (const entry of allVoiceRecords) {
      const dedupeKey = entry.callId || entry.externalCallId || entry.id;
      const entrySec = getEntrySeconds(entry);
      const unit = (entry.usageUnit || '').trim().toLowerCase();
      const entryCalls = unit === 'calls' || unit === 'call' ? Math.max(1, Math.round(entry.usageQuantity || 1)) : 1;
      const isOutbound = (entry.description || '').toLowerCase().includes('outbound');
      const existing = callMap.get(dedupeKey);
      if (!existing) {
        callMap.set(dedupeKey, {
          seconds: entrySec,
          calls: entryCalls,
          direction: isOutbound ? 'outbound' : 'inbound',
        });
      } else {
        existing.seconds = Math.max(existing.seconds, entrySec);
        existing.calls = Math.max(existing.calls, entryCalls);
      }
    }

    let totalSeconds = 0;
    let inboundSeconds = 0;
    let outboundSeconds = 0;
    let totalCalls = 0;

    for (const item of callMap.values()) {
      totalSeconds += item.seconds;
      totalCalls += item.calls;
      if (item.direction === 'outbound') outboundSeconds += item.seconds;
      else inboundSeconds += item.seconds;
    }

    const totalMinutes = Number((totalSeconds / 60).toFixed(1));
    const inboundMinutes = Number((inboundSeconds / 60).toFixed(1));
    const outboundMinutes = Number((outboundSeconds / 60).toFixed(1));
    const telephonyCost = telephonyRecords.reduce((sum, c) => sum + c.amount, 0);
    const aiVoiceCost = aiVoiceRecords.reduce((sum, c) => sum + c.amount, 0);

    return {
      totalSeconds,
      totalMinutes,
      inboundMinutes,
      outboundMinutes,
      totalCalls,
      telephonyCost,
      aiVoiceCost,
      totalVoiceCost: telephonyCost + aiVoiceCost,
      avgCallDurationSec: totalCalls > 0 ? Math.round(totalSeconds / totalCalls) : 0,
    };
  }, [periodCosts]);

  // LLM metrics (strictly from periodCosts)
  const llmUsageData = useMemo(() => {
    const llmRecords = periodCosts.filter(c => c.category === 'LLM APIs');
    const totalCost = llmRecords.reduce((sum, c) => sum + c.amount, 0);
    const totalTokens = llmRecords.reduce((sum, c) => sum + (c.usageQuantity || 0), 0);

    const modelGroups = new Map<string, ModelUsageRow>();
    for (const rec of llmRecords) {
      const model = rec.modelName || 'Default Model';
      const key = `${rec.provider}::${model}`;
      const existing = modelGroups.get(key) || {
        provider: rec.provider,
        model,
        requests: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        cost: 0,
      };
      const rowTotalTokens = rec.usageQuantity || ((rec.promptTokens || 0) + (rec.completionTokens || 0));
      existing.requests += 1;
      existing.inputTokens += rec.promptTokens || 0;
      existing.outputTokens += rec.completionTokens || 0;
      existing.totalTokens += rowTotalTokens;
      existing.cost += rec.amount;
      modelGroups.set(key, existing);
    }

    const models = Array.from(modelGroups.values()).sort((a, b) => b.cost - a.cost || b.totalTokens - a.totalTokens);
    const totalRequests = models.reduce((sum, m) => sum + m.requests, 0);

    return {
      totalCost,
      totalTokens,
      totalRequests,
      models,
    };
  }, [periodCosts]);

  // WhatsApp metrics (strictly from periodCosts)
  const whatsappUsageData = useMemo(() => {
    const waRecords = periodCosts.filter(c => c.category === 'WhatsApp');
    const totalCost = waRecords.reduce((sum, c) => sum + c.amount, 0);
    const totalMessages = waRecords.reduce((sum, c) => sum + (c.usageQuantity || 0), 0);
    const sent = waRecords
      .filter(c => !(c.description || '').toLowerCase().includes('inbound'))
      .reduce((sum, c) => sum + (c.usageQuantity || 0), 0);
    const received = Math.max(0, totalMessages - sent);

    return {
      totalCost,
      totalMessages,
      sent,
      received,
      templatesSent: waRecords
        .filter(c => (c.description || '').toLowerCase().includes('template'))
        .reduce((sum, c) => sum + (c.usageQuantity || 0), 0),
      serviceConversations: received,
    };
  }, [periodCosts]);

  // Automation operations (strictly from periodCosts)
  const automationUsageData = useMemo(() => {
    const autoRecords = periodCosts.filter(c => c.category === 'Automation');
    const totalCost = autoRecords.reduce((sum, c) => sum + c.amount, 0);
    const totalOps = autoRecords.reduce((sum, c) => sum + (c.usageQuantity || 0), 0);

    return {
      totalCost,
      totalOps,
    };
  }, [periodCosts]);

  // ─── Monthly History Chart Data (Derived from operational ledger) ───
  const monthlyOperationalHistory = useMemo(() => {
    const months = monthHelper.last6Keys;
    const monthLabels = monthHelper.last6Labels;

    return months.map(m => {
      const records = operationalCosts.filter(c => getMonthKeyFromDate(c.date) === m);
      const voice = records.filter(c => c.category === 'Voice & Telephony').reduce((s, c) => s + c.amount, 0);
      const aiVoice = records.filter(c => c.category === 'AI Voice Agent').reduce((s, c) => s + c.amount, 0);
      const llm = records.filter(c => c.category === 'LLM APIs').reduce((s, c) => s + c.amount, 0);
      const whatsapp = records.filter(c => c.category === 'WhatsApp').reduce((s, c) => s + c.amount, 0);
      const automation = records.filter(c => c.category === 'Automation').reduce((s, c) => s + c.amount, 0);
      const hosting = records.filter(c => c.category === 'Software & Hosting').reduce((s, c) => s + c.amount, 0);
      const total = voice + aiVoice + llm + whatsapp + automation + hosting;

      return {
        month: monthLabels[m] || m,
        total: Number((total * curr.rate).toFixed(2)),
        voice: Number((voice * curr.rate).toFixed(2)),
        aiVoice: Number((aiVoice * curr.rate).toFixed(2)),
        llm: Number((llm * curr.rate).toFixed(2)),
        whatsapp: Number((whatsapp * curr.rate).toFixed(2)),
        automation: Number((automation * curr.rate).toFixed(2)),
        hosting: Number((hosting * curr.rate).toFixed(2)),
      };
    });
  }, [operationalCosts, curr.rate, monthHelper, getMonthKeyFromDate]);

  // ─── Category Breakdown (Adding up to 100% of Total Operational Cost) ───
  const categoryBreakdown = useMemo(() => {
    const categories = [...COST_CATEGORIES];

    const categoryDescriptions: Record<string, string> = {
      'Voice & Telephony': 'Carrier lines, inbound & outbound minutes (Number Provider)',
      'AI Voice Agent': 'Speech-to-text, LLM prompt synthesis & agent processing (Voice Provider)',
      'LLM APIs': 'Token generation & multi-model inference (LLM Providers)',
      'WhatsApp': 'Conversations & template messages (Messaging Provider)',
      'Automation': 'Cloud scenario executions & webhook orchestration (Workflow Automation)',
      'Software & Hosting': 'CRM edge hosting, database, domain & SSL infrastructure',
    };

    const categoryUnits: Record<string, string> = {
      'Voice & Telephony': `${voiceUsageData.totalMinutes.toLocaleString()} minutes`,
      'AI Voice Agent': `${voiceUsageData.totalCalls.toLocaleString()} calls handled`,
      'LLM APIs': `${(llmUsageData.totalTokens / 1000000).toFixed(2)}M tokens`,
      'WhatsApp': `${whatsappUsageData.totalMessages.toLocaleString()} messages`,
      'Automation': `${automationUsageData.totalOps.toLocaleString()} operations`,
      'Software & Hosting': '100% cloud uptime',
    };

    return categories.map(cat => {
      const records = periodCosts.filter(c => c.category === cat);
      const amountUSD = records.reduce((sum, c) => sum + c.amount, 0);
      const pct = totalOperationalCostUSD > 0 ? (amountUSD / totalOperationalCostUSD) * 100 : 0;

      return {
        name: cat,
        amountUSD,
        amountFormatted: formatCost(amountUSD),
        percentage: Number(pct.toFixed(1)),
        description: categoryDescriptions[cat] || '',
        usageLabel: categoryUnits[cat] || '',
        color: CATEGORY_COLORS[cat] || '#737B75',
      };
    });
  }, [periodCosts, totalOperationalCostUSD, voiceUsageData, llmUsageData, whatsappUsageData, automationUsageData, formatCost]);

  // ─── Filtered Ledger Invoices ───
  const filteredLedger = useMemo(() => {
    let result = [...periodCosts];

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(
        item =>
          (item.provider || '').toLowerCase().includes(q) ||
          formatProviderLabel(item.provider).toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q) ||
          ((item.modelName || '').toLowerCase().includes(q))
      );
    }

    if (providerFilter !== 'all') {
      result = result.filter(item => item.provider === providerFilter);
    }

    if (categoryFilter !== 'all') {
      result = result.filter(item => item.category === categoryFilter);
    }

    result.sort((a, b) => {
      if (sortBy === 'date_desc') return b.date.localeCompare(a.date);
      if (sortBy === 'date_asc') return a.date.localeCompare(b.date);
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      if (sortBy === 'amount_asc') return a.amount - b.amount;
      return 0;
    });

    return result;
  }, [periodCosts, searchQuery, providerFilter, categoryFilter, sortBy]);

  const uniqueProviders = useMemo(() => {
    return Array.from(new Set(periodCosts.map(c => c.provider))).sort();
  }, [periodCosts]);

  if (isInvalidRouteTab) {
    return <Navigate to={buildTabUrl('/costs', 'overview', searchParams, ['tab'])} replace />;
  }
  if (!routeTab && tabParam) {
    return <Navigate to={buildTabUrl('/costs', activeTab, searchParams, ['tab'])} replace />;
  }

  return (
    <div className="space-y-6 pb-12">
      {/* ─── 1. Header & Primary Filters ─── */}
      <div
        className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-[#EDF0ED]"
        style={staggerStyle(0, 260)}
      >
        <div>
          <h2 className="text-xl font-bold text-[#171C19] tracking-tight">
            AI Infrastructure & Operational Costs
          </h2>
          <p className="text-xs text-[#737B75] mt-0.5">
            Monitor AI usage, communication expenses, API consumption, and software infrastructure costs.
          </p>
        </div>

        {/* Global Controls: Date Range & Currency */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Date Range Selector */}
          <div className="relative">
            <select
              value={dateFilter}
              onChange={e => {
                setDateFilter(e.target.value as DateFilterKey);
                playSound('charts.dateRange');
              }}
              className="text-xs font-semibold text-[#171C19] bg-white border border-[#E8ECE8] rounded-lg px-3 py-1.5 appearance-none cursor-pointer focus:outline-none focus:border-[#087F5B] transition-colors pr-7 shadow-2xs"
            >
              <option value="current_month">Current Month ({monthHelper.currentMonthText})</option>
              <option value="last_30_days">Last 30 Days</option>
              <option value="previous_month">Previous Month ({monthHelper.prevMonthText})</option>
              <option value="last_3_months">Last 3 Months ({monthHelper.last3Text})</option>
              <option value="last_6_months">Last 6 Months ({monthHelper.last6Text})</option>
              <option value="year_to_date">Year to Date ({monthHelper.currentYear})</option>
              <option value="all">All Available Records</option>
            </select>
          </div>

          {/* Currency Selector */}
          <select
            value={selectedCurrency}
            onChange={e => {
              setSelectedCurrency(e.target.value);
              playSound('charts.filter');
            }}
            className="text-xs font-semibold text-[#171C19] bg-white border border-[#E8ECE8] rounded-lg px-3 py-1.5 cursor-pointer focus:outline-none focus:border-[#087F5B] transition-colors shadow-2xs"
          >
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
          </select>

          {/* Illustrative Notice Pill */}
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[#737B75] bg-white border border-[#E8ECE8] px-2.5 py-1.5 rounded-lg shadow-2xs">
            <ShieldCheck size={13} className="text-[#087F5B]" />
            Illustrative Telemetry
          </span>
        </div>
      </div>

      {/* Active Dashboard Filter Banner */}
      {(categoryParam || periodParam || monthParam) && (
        <div
          className="flex items-center justify-between p-3 px-4 rounded-xl bg-[#EAF5EF] border border-[#087F5B]/20 text-xs text-[#075C46] shadow-xs"
          style={staggerStyle(45, 240)}
        >
          <div className="flex items-center gap-2">
            <Filter size={14} className="text-[#087F5B]" />
            <span>
              Applied Dashboard Filter:{' '}
              <strong>
                {categoryParam
                  ? `Category: ${categoryParam}`
                  : monthParam
                  ? `Month: ${monthParam}`
                  : 'Filtered Operational Costs'}
              </strong>
              {periodParam ? ` • Period: ${periodParam.replace(/_/g, ' ')}` : ''}
            </span>
          </div>
          <button
            onClick={() => {
              playSound('interface.buttonSecondary');
              setSearchParams({}, { replace: true });
              setCategoryFilter('all');
              setDateFilter('current_month');
            }}
            className="text-xs font-semibold text-[#087F5B] hover:text-[#075C46] underline flex items-center gap-1 cursor-pointer"
          >
            <X size={13} />
            <span>Clear Filter & Show All</span>
          </button>
        </div>
      )}

      {/* ─── 3. Dashboard KPI Cards ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* A. Total Operational Costs */}
        <div
          className="bg-white rounded-xl border-2 border-[#087F5B]/30 p-4 shadow-xs relative overflow-hidden bg-gradient-to-br from-white to-[#EAF5EF]/30"
          style={staggerStyle(70, 250)}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-[#075C46] uppercase tracking-wider">
              Total Operational Costs
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#EAF5EF] flex items-center justify-center text-[#087F5B]">
              <DollarSign size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold font-mono text-[#171C19] tracking-tight">
            <AnimatedNumber value={totalOperationalCostUSD} delay={85} duration={460} formatter={formatCost} />
          </div>
          <p className="text-[11px] text-[#737B75] mt-1.5 leading-snug">
            All AI, voice, messaging & software systems
          </p>
        </div>

        {/* B. Total Voice Minutes */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-xs" style={staggerStyle(115, 250)}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-[#737B75] uppercase tracking-wider">
              Total Voice Minutes
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#F5F6F4] flex items-center justify-center text-[#4778A8]">
              <Phone size={15} />
            </div>
          </div>
          <div className="text-2xl font-bold font-mono text-[#171C19] tracking-tight">
            <AnimatedNumber
              value={voiceUsageData.totalMinutes}
              delay={130}
              duration={440}
              formatter={(v) => Number(v.toFixed(1)).toLocaleString()}
            />{' '}
            <span className="text-xs font-normal text-[#737B75]">mins</span>
          </div>
          <p className="text-[11px] text-[#737B75] mt-1.5 leading-snug">
            {voiceUsageData.totalCalls} calls • {formatCost(voiceUsageData.totalVoiceCost)}
          </p>
        </div>

        {/* C. Total LLM Usage */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-xs" style={staggerStyle(160, 250)}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-[#737B75] uppercase tracking-wider">
              Total LLM Usage
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#F5F6F4] flex items-center justify-center text-[#16865D]">
              <Cpu size={15} />
            </div>
          </div>
          <div className="text-2xl font-bold font-mono text-[#171C19] tracking-tight">
            <AnimatedNumber
              value={llmUsageData.totalTokens / 1000000}
              delay={175}
              duration={440}
              formatter={(v) => `${v.toFixed(2)}M`}
            />{' '}
            <span className="text-xs font-normal text-[#737B75]">tokens</span>
          </div>
          <p className="text-[11px] text-[#737B75] mt-1.5 leading-snug">
            {llmUsageData.totalRequests.toLocaleString()} requests • {formatCost(llmUsageData.totalCost)}
          </p>
        </div>

        {/* D. WhatsApp Usage */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-xs" style={staggerStyle(205, 250)}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-[#737B75] uppercase tracking-wider">
              WhatsApp Usage
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#F5F6F4] flex items-center justify-center text-[#20C997]">
              <MessageSquare size={15} />
            </div>
          </div>
          <div className="text-2xl font-bold font-mono text-[#171C19] tracking-tight">
            <AnimatedNumber value={whatsappUsageData.totalMessages} delay={220} duration={440} />{' '}
            <span className="text-xs font-normal text-[#737B75]">msgs</span>
          </div>
          <p className="text-[11px] text-[#737B75] mt-1.5 leading-snug">
            {whatsappUsageData.sent} sent • {formatCost(whatsappUsageData.totalCost)}
          </p>
        </div>

        {/* E. Automation Operations */}
        <div className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-xs" style={staggerStyle(250, 250)}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-[#737B75] uppercase tracking-wider">
              Automation Operations
            </span>
            <div className="w-7 h-7 rounded-lg bg-[#F5F6F4] flex items-center justify-center text-[#B7791F]">
              <Zap size={15} />
            </div>
          </div>
          <div className="text-2xl font-bold font-mono text-[#171C19] tracking-tight">
            <AnimatedNumber value={automationUsageData.totalOps} delay={265} duration={440} />{' '}
            <span className="text-xs font-normal text-[#737B75]">ops</span>
          </div>
          <p className="text-[11px] text-[#737B75] mt-1.5 leading-snug">
            Workflow runs • {formatCost(automationUsageData.totalCost)}
          </p>
        </div>
      </div>

      {/* ─── 4. Monthly Operational Cost History Chart ─── */}
      <div className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-xs space-y-4" style={staggerStyle(275, 260)}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#EDF0ED]">
          <div>
            <h3 className="text-sm font-semibold text-[#171C19]">
              Monthly Operational Cost History
            </h3>
            <p className="text-xs text-[#737B75] mt-0.5">
              Historical breakdown of AI voice, LLMs, telephony, messaging, and automation infrastructure
            </p>
          </div>

          {/* Clean Legend */}
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs">
            <span className="flex items-center gap-1.5 text-[#737B75]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#4778A8]" /> Voice Telephony
            </span>
            <span className="flex items-center gap-1.5 text-[#737B75]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#087F5B]" /> AI Voice Agent
            </span>
            <span className="flex items-center gap-1.5 text-[#737B75]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#16865D]" /> LLM APIs
            </span>
            <span className="flex items-center gap-1.5 text-[#737B75]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#20C997]" /> WhatsApp
            </span>
            <span className="flex items-center gap-1.5 text-[#737B75]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#B7791F]" /> Automation
            </span>
            <span className="flex items-center gap-1.5 text-[#737B75]">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#737B75]" /> Software & Hosting
            </span>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyOperationalHistory} margin={{ top: 10, right: 10, bottom: 5, left: 10 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EDF0ED" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#737B75' }} axisLine={false} tickLine={false} />
              <YAxis
                tickFormatter={v => `${curr.symbol}${v}`}
                tick={{ fontSize: 11, fill: '#737B75' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                formatter={(val: any, name: any) => [`${curr.symbol}${Number(val).toFixed(2)}`, name]}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E8ECE8',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(23, 28, 25, 0.08)',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="voice" name="Voice Telephony" stackId="costs" fill="#4778A8" radius={[0, 0, 0, 0]} />
              <Bar dataKey="aiVoice" name="AI Voice Agent" stackId="costs" fill="#087F5B" radius={[0, 0, 0, 0]} />
              <Bar dataKey="llm" name="LLM APIs" stackId="costs" fill="#16865D" radius={[0, 0, 0, 0]} />
              <Bar dataKey="whatsapp" name="WhatsApp" stackId="costs" fill="#20C997" radius={[0, 0, 0, 0]} />
              <Bar dataKey="automation" name="Automation" stackId="costs" fill="#B7791F" radius={[0, 0, 0, 0]} />
              <Bar dataKey="hosting" name="Software & Hosting" stackId="costs" fill="#737B75" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ─── 5. Cost by Category Breakdown ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Category Share Donut */}
        <div
          className="bg-white rounded-xl border border-[#E8ECE8] p-5 shadow-xs flex flex-col justify-between"
          style={staggerStyle(330, 260)}
        >
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#EDF0ED]">
              <h3 className="text-sm font-semibold text-[#171C19]">Cost by Category</h3>
              <span className="text-[11px] font-semibold text-[#075C46] bg-[#EAF5EF] px-2 py-0.5 rounded border border-[#087F5B]/20">
                100% Operational
              </span>
            </div>
            <div className="h-52 w-full my-3 flex items-center justify-center">
              {(() => {
                const costDonutData = categoryBreakdown.map((cat) => ({
                  label: cat.name,
                  value: cat.amountUSD,
                  percentage: cat.percentage,
                  color: cat.color,
                }));
                const activeCost = costDonutData.find((c) => c.label === hoveredCostCategory) || null;
                return costDonutData.every((c) => c.value <= 0) ? (
                  <p className="text-xs text-[#9AA19B]">No operational spend in period</p>
                ) : (
                  <DonutChart
                    data={costDonutData}
                    size={186}
                    strokeWidth={22}
                    animationDuration={0.85}
                    animationDelayPerSegment={0.05}
                    highlightOnHover={true}
                    activeSegmentLabel={hoveredCostCategory}
                    onSegmentHover={(seg) => setHoveredCostCategory(seg?.label ?? null)}
                    centerContent={
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={activeCost?.label || 'total-spend'}
                          initial={{ opacity: 0, scale: 0.92 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.92 }}
                          transition={{ duration: 0.16, ease: 'easeOut' }}
                          className="flex flex-col items-center justify-center text-center px-1"
                        >
                          <span className="text-[10px] font-medium uppercase tracking-wider text-[#737B75] truncate max-w-[105px]">
                            {activeCost ? activeCost.label : 'Total Spend'}
                          </span>
                          <span className="text-lg font-bold font-mono tabular-nums text-[#171C19] leading-tight mt-0.5">
                            {formatCost(activeCost ? activeCost.value : totalOperationalCostUSD)}
                          </span>
                          {activeCost && (
                            <span className="text-[11px] font-mono font-semibold text-[#087F5B]">
                              [{activeCost.percentage.toFixed(1)}%]
                            </span>
                          )}
                        </motion.div>
                      </AnimatePresence>
                    }
                  />
                );
              })()}
            </div>
          </div>

          <div className="space-y-1.5 text-xs pt-2 border-t border-[#EDF0ED]">
            <div className="flex justify-between text-[#737B75] font-medium text-[11px]">
              <span>Period Total</span>
              <span className="font-mono text-[#171C19] font-bold">
                <AnimatedNumber value={totalOperationalCostUSD} delay={360} duration={460} formatter={formatCost} />
              </span>
            </div>
          </div>
        </div>

        {/* Detailed Category Cards (2 cols) */}
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {categoryBreakdown.map((cat, idx) => (
            <div
              key={cat.name}
              onMouseEnter={() => setHoveredCostCategory(cat.name)}
              onMouseLeave={() => setHoveredCostCategory(null)}
              style={staggerStyle(350 + idx * 42, 240)}
              className={`bg-white rounded-xl border p-4 shadow-xs flex flex-col justify-between transition-colors ${
                hoveredCostCategory === cat.name ? 'border-[#087F5B] bg-[#EAF5EF]/20' : 'border-[#E8ECE8] hover:border-[#D0D7D0]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color }} />
                    <span className="text-xs font-semibold text-[#171C19]">{cat.name}</span>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#171C19]">
                    <AnimatedNumber value={cat.amountUSD} delay={365 + idx * 42} duration={420} formatter={formatCost} />
                  </span>
                </div>
                <p className="text-[11px] text-[#737B75] leading-relaxed mb-3">
                  {cat.description}
                </p>
              </div>

              <div>
                <div className="flex justify-between items-center text-[10px] text-[#737B75] mb-1 font-medium">
                  <span>Usage: {cat.usageLabel}</span>
                  <span className="font-mono">
                    <AnimatedNumber
                      value={cat.percentage}
                      delay={365 + idx * 42}
                      duration={420}
                      formatter={(v) => `${v.toFixed(1)}%`}
                    />
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#F5F6F4] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, cat.percentage * 2)}%`, backgroundColor: cat.color }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ─── 6, 7, 8. Technical Deep-Dive Usage Sections ─── */}
      <div className="bg-white rounded-xl border border-[#E8ECE8] shadow-xs overflow-hidden" style={staggerStyle(440, 260)}>
        {/* Navigation Tabs */}
        <div className="flex border-b border-[#EDF0ED] px-4 pt-3 gap-6 overflow-x-auto bg-[#FAFAFA]">
          {(
            [
              { key: 'overview', label: 'Telemetry Overview', icon: Layers },
              { key: 'voice', label: 'Voice Usage & Telephony Details', icon: Phone },
              { key: 'llm', label: 'LLM Token Inferences', icon: Cpu },
              { key: 'whatsapp', label: 'WhatsApp Messaging', icon: MessageSquare },
            ] as Array<{ key: CostsTab; label: string; icon: React.ComponentType<{ size?: number }> }>
          ).map((tabItem) => {
            const Icon = tabItem.icon;
            const isActive = activeTab === tabItem.key;
            return (
              <Link
                key={tabItem.key}
                to={buildTabUrl('/costs', tabItem.key, searchParams, ['tab'])}
                onClick={() => {
                  if (!isActive) playSound('interface.tabSelect');
                }}
                className={`pb-3 text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors border-b-2 whitespace-nowrap ${
                  isActive
                    ? 'border-[#087F5B] text-[#087F5B]'
                    : 'border-transparent text-[#737B75] hover:text-[#171C19]'
                }`}
              >
                <Icon size={14} /> {tabItem.label}
              </Link>
            );
          })}
        </div>

        <div key={activeTab} className="p-5" style={staggerStyle(40, 220)}>
          {/* TAB: Telemetry Overview */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-[#E8ECE8] bg-[#F5F6F4]/50 space-y-2">
                <div className="flex items-center gap-2 text-[#087F5B] font-semibold">
                  <Phone size={15} />
                  <span>Voice Telephony & Speech Synthesis</span>
                </div>
                <p className="text-[#737B75] leading-relaxed">
                  Total of {voiceUsageData.totalMinutes.toLocaleString()} minutes across {voiceUsageData.totalCalls} calls. Carrier network costs ({formatCost(voiceUsageData.telephonyCost)}) and conversational AI agent processing ({formatCost(voiceUsageData.aiVoiceCost)}) are accounted for without double-counting.
                </p>
                <div className="pt-2 text-[11px] font-mono text-[#171C19] font-medium flex justify-between border-t border-[#E8ECE8]">
                  <span>Total Voice Combined:</span>
                  <span className="font-bold">{formatCost(voiceUsageData.totalVoiceCost)}</span>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[#E8ECE8] bg-[#F5F6F4]/50 space-y-2">
                <div className="flex items-center gap-2 text-[#16865D] font-semibold">
                  <Cpu size={15} />
                  <span>Multi-Model LLM Token Inferences</span>
                </div>
                <p className="text-[#737B75] leading-relaxed">
                  {(llmUsageData.totalTokens / 1000000).toFixed(2)}M tokens consumed across {llmUsageData.totalRequests.toLocaleString()} requests. Models deployed include high-reasoning LLM providers for deep extraction, multimodal inference for calendar intent, and low-latency routing engines.
                </p>
                <div className="pt-2 text-[11px] font-mono text-[#171C19] font-medium flex justify-between border-t border-[#E8ECE8]">
                  <span>Total LLM Cost:</span>
                  <span className="font-bold">{formatCost(llmUsageData.totalCost)}</span>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[#E8ECE8] bg-[#F5F6F4]/50 space-y-2">
                <div className="flex items-center gap-2 text-[#20C997] font-semibold">
                  <MessageSquare size={15} />
                  <span>WhatsApp Business & Automation</span>
                </div>
                <p className="text-[#737B75] leading-relaxed">
                  {whatsappUsageData.totalMessages.toLocaleString()} WhatsApp messages ({formatCost(whatsappUsageData.totalCost)}) combined with {automationUsageData.totalOps.toLocaleString()} workflow automation operations ({formatCost(automationUsageData.totalCost)}) running 24/7 client communication.
                </p>
                <div className="pt-2 text-[11px] font-mono text-[#171C19] font-medium flex justify-between border-t border-[#E8ECE8]">
                  <span>Messaging & Automation:</span>
                  <span className="font-bold">{formatCost(whatsappUsageData.totalCost + automationUsageData.totalCost)}</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB: Voice Usage Details */}
          {activeTab === 'voice' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-blue-50/40 border border-blue-100 flex items-start gap-3">
                <Info size={16} className="text-[#4778A8] flex-shrink-0 mt-0.5" />
                <p className="text-xs text-[#203a54] leading-relaxed">
                  <strong>Clear Cost Accounting:</strong> Telephony charges represent carrier network connectivity (Number Provider SIP trunking & phone numbers), while AI Voice Agent charges represent conversational AI processing & speech synthesis (Voice Provider). Expenses are tracked separately without double-counting.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-white border border-[#E8ECE8] rounded-xl space-y-1">
                  <span className="text-[#737B75]">Total Voice Minutes</span>
                  <div className="text-lg font-bold font-mono text-[#171C19]">
                    {voiceUsageData.totalMinutes.toLocaleString()} min
                  </div>
                </div>
                <div className="p-3 bg-white border border-[#E8ECE8] rounded-xl space-y-1">
                  <span className="text-[#737B75]">Inbound / Outbound</span>
                  <div className="text-lg font-bold font-mono text-[#171C19]">
                    {voiceUsageData.inboundMinutes} / {voiceUsageData.outboundMinutes} min
                  </div>
                </div>
                <div className="p-3 bg-white border border-[#E8ECE8] rounded-xl space-y-1">
                  <span className="text-[#737B75]">Total Phone Calls</span>
                  <div className="text-lg font-bold font-mono text-[#171C19]">
                    {voiceUsageData.totalCalls} calls
                  </div>
                </div>
                <div className="p-3 bg-white border border-[#E8ECE8] rounded-xl space-y-1">
                  <span className="text-[#737B75]">Avg Call Duration</span>
                  <div className="text-lg font-bold font-mono text-[#171C19]">
                    {Math.floor(voiceUsageData.avgCallDurationSec / 60)}m {voiceUsageData.avgCallDurationSec % 60}s
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="p-4 border border-[#E8ECE8] rounded-xl bg-[#FAFAFA] space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-[#171C19]">1. Carrier Telephony (Number Provider)</span>
                    <span className="font-mono font-bold text-[#087F5B]">{formatCost(voiceUsageData.telephonyCost)}</span>
                  </div>
                  <p className="text-[11px] text-[#737B75]">
                    Covers dedicated business phone line rental, SIP trunk connection, and telecom carrier per-minute origination/termination rates.
                  </p>
                </div>
                <div className="p-4 border border-[#E8ECE8] rounded-xl bg-[#FAFAFA] space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-[#171C19]">2. AI Voice Agent Platform (Voice Provider)</span>
                    <span className="font-mono font-bold text-[#087F5B]">{formatCost(voiceUsageData.aiVoiceCost)}</span>
                  </div>
                  <p className="text-[11px] text-[#737B75]">
                    Covers conversational voice turn-taking latency, real-time speech-to-text transcriptions, and natural neural voice generation.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB: LLM Usage Details */}
          {activeTab === 'llm' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center text-xs text-[#737B75]">
                <span>Multi-provider model consumption breakdown (Illustrative operational telemetry)</span>
                <span className="font-mono font-bold text-[#171C19]">
                  Total: {formatCost(llmUsageData.totalCost)} ({((llmUsageData.totalTokens) / 1000000).toFixed(2)}M Tokens)
                </span>
              </div>

              <div className="overflow-x-auto border border-[#E8ECE8] rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAFAFA] border-b border-[#E8ECE8] text-[#737B75] uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Provider</th>
                      <th className="py-2.5 px-4 font-semibold">Model Name</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Requests</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Input Tokens</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Output Tokens</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Total Tokens</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Recorded Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF0ED]">
                    {llmUsageData.models.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-xs text-[#737B75]">
                          No LLM API usage records found for this period.
                        </td>
                      </tr>
                    ) : (
                      llmUsageData.models.map(row => (
                        <tr key={`${row.provider}-${row.model}`} className="hover:bg-[#F5F6F4]/50 transition-colors">
                          <td className="py-2.5 px-4 font-semibold text-[#171C19]">{formatProviderLabel(row.provider)}</td>
                          <td className="py-2.5 px-4 font-mono text-[#087F5B] font-medium">{row.model}</td>
                          <td className="py-2.5 px-4 font-mono text-right text-[#737B75]">{row.requests.toLocaleString()}</td>
                          <td className="py-2.5 px-4 font-mono text-right text-[#737B75]">{row.inputTokens.toLocaleString()}</td>
                          <td className="py-2.5 px-4 font-mono text-right text-[#737B75]">{row.outputTokens.toLocaleString()}</td>
                          <td className="py-2.5 px-4 font-mono text-right font-semibold text-[#171C19]">{row.totalTokens.toLocaleString()}</td>
                          <td className="py-2.5 px-4 font-mono text-right font-bold text-[#171C19]">{formatCost(row.cost)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: WhatsApp Usage Details */}
          {activeTab === 'whatsapp' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-white border border-[#E8ECE8] rounded-xl space-y-1">
                  <span className="text-[#737B75]">Total Messages</span>
                  <div className="text-lg font-bold font-mono text-[#171C19]">
                    {whatsappUsageData.totalMessages.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-white border border-[#E8ECE8] rounded-xl space-y-1">
                  <span className="text-[#737B75]">Sent Outbound</span>
                  <div className="text-lg font-bold font-mono text-[#087F5B]">
                    {whatsappUsageData.sent.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-white border border-[#E8ECE8] rounded-xl space-y-1">
                  <span className="text-[#737B75]">Received Inbound</span>
                  <div className="text-lg font-bold font-mono text-[#4778A8]">
                    {whatsappUsageData.received.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-white border border-[#E8ECE8] rounded-xl space-y-1">
                  <span className="text-[#737B75]">API Cost Recorded</span>
                  <div className="text-lg font-bold font-mono text-[#171C19]">
                    {formatCost(whatsappUsageData.totalCost)}
                  </div>
                </div>
              </div>

              <div className="p-4 bg-[#FAFAFA] border border-[#E8ECE8] rounded-xl text-xs space-y-2">
                <span className="font-semibold text-[#171C19] block">Conversation Category Breakdown:</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] text-[#737B75]">
                  <div className="p-2.5 bg-white border border-[#E8ECE8] rounded-lg">
                    <div className="flex justify-between font-medium text-[#171C19]">
                      <span>Marketing / Outbound Templates:</span>
                      <span className="font-mono">{whatsappUsageData.templatesSent} messages</span>
                    </div>
                    <p className="text-[10px] text-[#9AA19B] mt-0.5">Appointment confirmations & automated follow-ups</p>
                  </div>
                  <div className="p-2.5 bg-white border border-[#E8ECE8] rounded-lg">
                    <div className="flex justify-between font-medium text-[#171C19]">
                      <span>User-Initiated Service Sessions:</span>
                      <span className="font-mono">{whatsappUsageData.serviceConversations} sessions</span>
                    </div>
                    <p className="text-[10px] text-[#9AA19B] mt-0.5">Direct patient inquiries within 24h customer window</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ─── 9. Infrastructure Billing & Usage Records Ledger ─── */}
      <div className="bg-white rounded-xl border border-[#E8ECE8] shadow-xs overflow-hidden" style={staggerStyle(490, 260)}>
        {/* Table Title & Search/Filter Controls */}
        <div className="p-4 border-b border-[#EDF0ED] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-[#171C19]">
                Infrastructure Billing & Usage Records
              </h4>
              <p className="text-xs text-[#737B75] mt-0.5">
                Itemized invoice records and operational service consumption
              </p>
            </div>
            <span className="text-xs font-mono text-[#737B75] bg-[#F5F6F4] px-2.5 py-1 rounded-md border border-[#E8ECE8]">
              {filteredLedger.length} of {periodCosts.length} line items
            </span>
          </div>

          {/* Filtering Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
            {/* Search Input */}
            <div className="sm:col-span-4 relative">
              <Search size={14} className="absolute left-3 top-2.5 text-[#9AA19B]" />
              <input
                type="text"
                placeholder="Search provider, model, description..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full text-xs bg-[#F5F6F4] border border-[#E8ECE8] rounded-lg pl-8 pr-3 py-1.5 text-[#171C19] placeholder-[#9AA19B] focus:bg-white focus:outline-none focus:border-[#087F5B] transition-colors"
              />
            </div>

            {/* Provider Filter */}
            <div className="sm:col-span-3">
              <select
                value={providerFilter}
                onChange={e => {
                  setProviderFilter(e.target.value);
                  playSound('charts.filter');
                }}
                className="w-full text-xs font-medium text-[#171C19] bg-[#F5F6F4] border border-[#E8ECE8] rounded-lg px-2.5 py-1.5 cursor-pointer focus:bg-white focus:outline-none focus:border-[#087F5B] transition-colors"
              >
                <option value="all">All Providers ({uniqueProviders.length})</option>
                {uniqueProviders.map(p => (
                  <option key={p} value={p}>{formatProviderLabel(p)}</option>
                ))}
              </select>
            </div>

            {/* Category Filter */}
            <div className="sm:col-span-3">
              <select
                value={categoryFilter}
                onChange={e => {
                  setCategoryFilter(e.target.value);
                  playSound('charts.filter');
                }}
                className="w-full text-xs font-medium text-[#171C19] bg-[#F5F6F4] border border-[#E8ECE8] rounded-lg px-2.5 py-1.5 cursor-pointer focus:bg-white focus:outline-none focus:border-[#087F5B] transition-colors"
              >
                <option value="all">All Categories</option>
                {COST_CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            {/* Sort Order */}
            <div className="sm:col-span-2">
              <select
                value={sortBy}
                onChange={e => {
                  setSortBy(e.target.value as any);
                  playSound('charts.filter');
                }}
                className="w-full text-xs font-medium text-[#171C19] bg-[#F5F6F4] border border-[#E8ECE8] rounded-lg px-2 py-1.5 cursor-pointer focus:bg-white focus:outline-none focus:border-[#087F5B] transition-colors"
              >
                <option value="date_desc">Newest Date</option>
                <option value="date_asc">Oldest Date</option>
                <option value="amount_desc">Highest Cost</option>
                <option value="amount_asc">Lowest Cost</option>
              </select>
            </div>
          </div>
        </div>

        {/* Ledger Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAFAFA] border-b border-[#EDF0ED] text-[#737B75] uppercase text-[10px] tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-4">Provider</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Usage Recorded</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Amount ({selectedCurrency})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF0ED]">
              {filteredLedger.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#737B75]">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <Search size={24} className="text-[#9AA19B]" />
                      <p className="font-medium text-xs text-[#171C19]">No operational records match your filters</p>
                      <button
                        onClick={() => {
                          playSound('interface.buttonSecondary');
                          setSearchQuery('');
                          setProviderFilter('all');
                          setCategoryFilter('all');
                        }}
                        className="text-xs text-[#087F5B] hover:underline font-semibold cursor-pointer"
                      >
                        Reset Search & Filters
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredLedger.map((item, idx) => {
                  const unitLower = (item.usageUnit || '').toLowerCase();
                  const isVoiceCat = item.category === 'Voice & Telephony' || item.category === 'AI Voice Agent';
                  const durationMin =
                    unitLower === 'seconds' || unitLower === 'sec' || unitLower === 's'
                      ? (item.usageQuantity || 0) / 60
                      : unitLower === 'minutes' || unitLower === 'min' || unitLower === 'mins'
                      ? item.usageQuantity || 0
                      : (item.durationSeconds || 0) / 60;
                  const computedRatePerMin = durationMin > 0 ? item.amount / durationMin : 0;
                  const isFlagged = Boolean(item.needsReview) || (isVoiceCat && computedRatePerMin > 1.0);
                  const reviewTooltip =
                    item.reviewReason ||
                    (isFlagged && durationMin > 0
                      ? `High voice rate: $${computedRatePerMin.toFixed(2)}/min (exceeds $1.00/min)`
                      : 'Flagged for cost review');

                  return (
                    <tr
                      key={item.id}
                      style={rowStaggerStyle(idx, 520, 22, 12, 220)}
                      className="hover:bg-[#F5F6F4]/60 transition-colors"
                    >
                      {/* Provider */}
                      <td className="py-3 px-4">
                        <span className="font-semibold text-[#171C19] text-xs block">
                          {formatProviderLabel(item.provider)}
                        </span>
                        {item.modelName && (
                          <span className="text-[10px] text-[#087F5B] font-mono block">
                            {item.modelName}
                          </span>
                        )}
                      </td>

                      {/* Category */}
                      <td className="py-3 px-4">
                        <span
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium"
                          style={{
                            backgroundColor: `${CATEGORY_COLORS[item.category] || '#737B75'}15`,
                            color: CATEGORY_COLORS[item.category] || '#737B75',
                          }}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: CATEGORY_COLORS[item.category] || '#737B75' }}
                          />
                          {item.category}
                        </span>
                      </td>

                      {/* Description */}
                      <td className="py-3 px-4 text-[#737B75] max-w-xs">
                        <span className="line-clamp-1 text-xs">{item.description}</span>
                        {isFlagged && (
                          <span
                            title={reviewTooltip}
                            className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold"
                          >
                            <AlertTriangle size={11} className="text-amber-600 shrink-0" />
                            Needs review
                          </span>
                        )}
                      </td>

                      {/* Usage */}
                      <td className="py-3 px-4 font-mono text-xs text-[#171C19]">
                        {item.usageQuantity !== undefined && item.usageQuantity !== null ? (
                          <span>
                            {item.usageQuantity.toLocaleString()}{' '}
                            <span className="text-[#737B75] text-[11px]">{item.usageUnit || ''}</span>
                            {(unitLower === 'seconds' || unitLower === 'sec' || unitLower === 's') && item.usageQuantity > 0 && (
                              <span className="text-[#9AA19B] text-[10px] ml-1">
                                ({(item.usageQuantity / 60).toFixed(1)} min)
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-[#9AA19B]">—</span>
                        )}
                      </td>

                      {/* Date */}
                      <td className="py-3 px-4 text-[#737B75] text-xs font-mono">
                        {item.date}
                      </td>

                      {/* Amount */}
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#171C19] text-xs">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {isFlagged && (
                            <span title={reviewTooltip} className="text-amber-600">
                              <AlertTriangle size={13} />
                            </span>
                          )}
                          <span>{formatCost(item.amount)}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Ledger Footer Total */}
        {filteredLedger.length > 0 && (
          <div className="p-3 bg-[#FAFAFA] border-t border-[#EDF0ED] flex items-center justify-between text-xs px-4">
            <span className="text-[#737B75]">
              Showing {filteredLedger.length} operational line items
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[#737B75] font-medium">Filtered Total:</span>
              <span className="font-mono font-bold text-[#171C19] text-sm">
                {formatCost(filteredLedger.reduce((sum, c) => sum + c.amount, 0))}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
