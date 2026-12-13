import type { Appointment, Deal, Lead, TimePeriod } from '@/types';
import { getWonDeals } from './crmCalculations';
import { parseLocalDate } from './dateFilters';
import { doesDealBelongToLead } from './entityMatching';

export type PeakPeriod = 'Weekly' | 'Monthly' | 'Yearly';

export interface PeakSeriesResult {
  data: number[];
  labels: string[];
  value: number;
  previousValue: number;
  trend: 'up' | 'down' | 'none';
  caption: string;
  updatedText: string;
}

export function mapTimePeriodToPeakPeriod(period: TimePeriod | string): PeakPeriod {
  if (
    period === 'yearly' ||
    period === 'year_to_date' ||
    period === 'last_quarter' ||
    period === 'last_3_months' ||
    period === 'last_6_months' ||
    period === 'all'
  ) {
    return 'Yearly';
  }
  return 'Monthly';
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatFreshnessLabel(dates: (string | undefined | null)[], now: Date): string {
  let latestMs = -Infinity;
  for (const raw of dates) {
    if (!raw) continue;
    const parsed = parseLocalDate(raw) || new Date(raw);
    const ms = parsed.getTime();
    if (!Number.isNaN(ms) && ms <= now.getTime() + 60_000 && ms > latestMs) {
      latestMs = ms;
    }
  }
  if (!Number.isFinite(latestMs)) return 'Live CRM';
  const diffMins = Math.max(0, Math.floor((now.getTime() - latestMs) / 60_000));
  if (diffMins < 60) return diffMins <= 1 ? 'Updated just now' : `Updated ${diffMins}m ago`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return `Updated ${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays <= 30) return `Updated ${diffDays}d ago`;
  return 'Live CRM';
}

function computeDeltaMeta(
  currentVal: number,
  previousVal: number,
  periodLabel: string,
  emptyCaption: string,
  firstPeriodCaption: string,
): { trend: 'up' | 'down' | 'none'; caption: string } {
  if (currentVal === 0 && previousVal === 0) {
    return { trend: 'none', caption: emptyCaption };
  }
  if (previousVal <= 0 && currentVal > 0) {
    return { trend: 'up', caption: firstPeriodCaption };
  }
  const rawPct = ((currentVal - previousVal) / previousVal) * 100;
  const pct = Math.round(rawPct);
  if (pct > 0) return { trend: 'up', caption: `+${pct}% vs prior ${periodLabel}` };
  if (pct < 0) return { trend: 'down', caption: `${pct}% vs prior ${periodLabel}` };
  return { trend: 'none', caption: `Steady vs prior ${periodLabel}` };
}

/**
 * Builds Weekly (last 7 days: Mon..Sun), Monthly (Week 1..Week 4 of target month),
 * and Yearly (Jan..Dec) revenue series strictly from canonical closed-won deals.
 */
export function buildRevenuePeakSeries(
  deals: Deal[],
  peakPeriod: PeakPeriod,
  nowInput?: Date,
  pagePeriod?: TimePeriod | string,
): PeakSeriesResult {
  const now = nowInput || new Date();
  const wonDeals = getWonDeals(deals);
  const updatedText = formatFreshnessLabel(
    wonDeals.map(d => d.closedDate || d.createdDate),
    now,
  );

  if (peakPeriod === 'Weekly') {
    const bucketKeys: string[] = [];
    const labels: string[] = [];
    const map = new Map<string, number>();

    for (let offset = -6; offset <= 0; offset++) {
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12, 0, 0, 0);
      const k = dayKey(dt);
      bucketKeys.push(k);
      labels.push(dt.toLocaleDateString('en-US', { weekday: 'short' }));
      map.set(k, 0);
    }

    const prevKeys = new Set<string>();
    for (let offset = -13; offset <= -7; offset++) {
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12, 0, 0, 0);
      prevKeys.add(dayKey(dt));
    }

    let previousValue = 0;
    let currentDeals = 0;
    for (const deal of wonDeals) {
      const dt = parseLocalDate(deal.closedDate || deal.createdDate);
      if (!dt) continue;
      const k = dayKey(dt);
      const val = Number(deal.contractValue) || 0;
      if (map.has(k)) {
        map.set(k, (map.get(k) || 0) + val);
        currentDeals += 1;
      } else if (prevKeys.has(k)) {
        previousValue += val;
      }
    }

    const data = bucketKeys.map(k => map.get(k) || 0);
    const value = data.reduce((s, n) => s + n, 0);
    const { trend, caption } = computeDeltaMeta(
      value,
      previousValue,
      '7 days',
      'No won deals in last 7 days',
      `${currentDeals} won deal${currentDeals === 1 ? '' : 's'} closed this week`,
    );

    return { data, labels, value, previousValue, trend, caption, updatedText };
  }

  if (peakPeriod === 'Monthly') {
    if (pagePeriod === 'last_30_days') {
      const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29, 0, 0, 0, 0);
      const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      const prevStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 59, 0, 0, 0, 0);
      const prevEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30, 23, 59, 59, 999);
      const startMid = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate(), 12, 0, 0, 0).getTime();

      const labels = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
      const data = [0, 0, 0, 0];
      let previousValue = 0;
      let currentDeals = 0;

      for (const deal of wonDeals) {
        const dt = parseLocalDate(deal.closedDate || deal.createdDate);
        if (!dt) continue;
        const val = Number(deal.contractValue) || 0;
        if (dt >= startDate && dt <= endDate) {
          const dtMid = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), 12, 0, 0, 0).getTime();
          const daysOffset = Math.round((dtMid - startMid) / 86_400_000);
          const weekIndex = Math.min(Math.max(Math.floor(daysOffset / 7), 0), 3);
          data[weekIndex] += val;
          currentDeals += 1;
        } else if (dt >= prevStart && dt <= prevEnd) {
          previousValue += val;
        }
      }

      const value = data.reduce((s, n) => s + n, 0);
      const { trend, caption } = computeDeltaMeta(
        value,
        previousValue,
        '30 days',
        'No won deals in last 30 days',
        `${currentDeals} won deal${currentDeals === 1 ? '' : 's'} in last 30 days`,
      );

      return { data, labels, value, previousValue, trend, caption, updatedText };
    }

    const usePriorMonth = pagePeriod === 'prior_month' || pagePeriod === 'previous_month';
    const targetRef = usePriorMonth
      ? new Date(now.getFullYear(), now.getMonth() - 1, 1)
      : new Date(now.getFullYear(), now.getMonth(), 1);
    const targetYear = targetRef.getFullYear();
    const targetMonth = targetRef.getMonth();

    const prevRef = new Date(targetYear, targetMonth - 1, 1);
    const prevYear = prevRef.getFullYear();
    const prevMonth = prevRef.getMonth();

    const labels = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
    const data = [0, 0, 0, 0];
    let previousValue = 0;
    let currentDeals = 0;

    for (const deal of wonDeals) {
      const dt = parseLocalDate(deal.closedDate || deal.createdDate);
      if (!dt) continue;
      const val = Number(deal.contractValue) || 0;
      if (dt.getFullYear() === targetYear && dt.getMonth() === targetMonth) {
        const weekIndex = Math.min(Math.floor((dt.getDate() - 1) / 7), 3);
        data[weekIndex] += val;
        currentDeals += 1;
      } else if (dt.getFullYear() === prevYear && dt.getMonth() === prevMonth) {
        previousValue += val;
      }
    }

    const value = data.reduce((s, n) => s + n, 0);
    const monthLabel = targetRef.toLocaleDateString('en-US', { month: 'short' });
    const { trend, caption } = computeDeltaMeta(
      value,
      previousValue,
      'month',
      `No won deals in ${monthLabel}`,
      `${currentDeals} won deal${currentDeals === 1 ? '' : 's'} in ${monthLabel}`,
    );

    return { data, labels, value, previousValue, trend, caption, updatedText };
  }

  // Yearly: 12 months of current calendar year vs prior year
  const year = now.getFullYear();
  const prevYear = year - 1;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const bucketKeys = monthNames.map((_, idx) => `${year}-${String(idx + 1).padStart(2, '0')}`);
  const map = new Map<string, number>(bucketKeys.map(k => [k, 0]));

  let previousValue = 0;
  let currentDeals = 0;
  for (const deal of wonDeals) {
    const dt = parseLocalDate(deal.closedDate || deal.createdDate);
    if (!dt) continue;
    const val = Number(deal.contractValue) || 0;
    const mk = monthKey(dt);
    if (map.has(mk)) {
      map.set(mk, (map.get(mk) || 0) + val);
      currentDeals += 1;
    } else if (dt.getFullYear() === prevYear) {
      previousValue += val;
    }
  }

  const data = bucketKeys.map(k => map.get(k) || 0);
  const value = data.reduce((s, n) => s + n, 0);
  const { trend, caption } = computeDeltaMeta(
    value,
    previousValue,
    'year',
    `No won deals recorded in ${year}`,
    `${currentDeals} won deal${currentDeals === 1 ? '' : 's'} in ${year}`,
  );

  return { data, labels: monthNames, value, previousValue, trend, caption, updatedText };
}

/**
 * Builds Lead -> Won Conversion Rate (%) time-series strictly from operational
 * Leads + Deals (never pipelineStage), matched via doesDealBelongToLead.
 */
export function buildConversionPeakSeries(
  leads: Lead[],
  appointments: Appointment[],
  deals: Deal[],
  peakPeriod: PeakPeriod,
  nowInput?: Date,
  pagePeriod?: TimePeriod | string,
): PeakSeriesResult {
  const now = nowInput || new Date();
  const wonDeals = getWonDeals(deals);
  const updatedText = formatFreshnessLabel(
    [...leads.map(l => l.lastActivity || l.dateReceived), ...wonDeals.map(d => d.closedDate || d.createdDate)],
    now,
  );

  const calcRate = (wonCount: number, leadCount: number): number => {
    if (leadCount <= 0) return 0;
    return Math.min(100, Number(((wonCount / leadCount) * 100).toFixed(1)));
  };

  if (peakPeriod === 'Weekly') {
    const keys: string[] = [];
    const labels: string[] = [];
    const leadCounts = new Map<string, number>();
    const wonCounts = new Map<string, number>();

    for (let offset = -6; offset <= 0; offset++) {
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12, 0, 0, 0);
      const k = dayKey(dt);
      keys.push(k);
      labels.push(dt.toLocaleDateString('en-US', { weekday: 'short' }));
      leadCounts.set(k, 0);
      wonCounts.set(k, 0);
    }

    const prevKeys = new Set<string>();
    for (let offset = -13; offset <= -7; offset++) {
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12, 0, 0, 0);
      prevKeys.add(dayKey(dt));
    }

    let prevLeads = 0;
    let prevWon = 0;
    for (const l of leads) {
      const dt = parseLocalDate(l.dateReceived);
      if (!dt) continue;
      const k = dayKey(dt);
      const hasWon = wonDeals.some(d => doesDealBelongToLead(d, l, appointments));
      if (leadCounts.has(k)) {
        leadCounts.set(k, (leadCounts.get(k) || 0) + 1);
        if (hasWon) wonCounts.set(k, (wonCounts.get(k) || 0) + 1);
      } else if (prevKeys.has(k)) {
        prevLeads += 1;
        if (hasWon) prevWon += 1;
      }
    }

    const curWonByDate = wonDeals.filter(d => {
      const dt = parseLocalDate(d.closedDate || d.createdDate);
      return dt ? leadCounts.has(dayKey(dt)) : false;
    }).length;

    const totalLeads = keys.reduce((s, k) => s + (leadCounts.get(k) || 0), 0);
    const matchedWonTotal = keys.reduce((s, k) => s + (wonCounts.get(k) || 0), 0);
    const effectiveWon = Math.max(matchedWonTotal, curWonByDate);

    const data = keys.map(k => calcRate(wonCounts.get(k) || 0, leadCounts.get(k) || 0));
    const value = calcRate(effectiveWon, totalLeads);
    const previousValue = calcRate(prevWon, prevLeads);

    const diffPts = Number((value - previousValue).toFixed(1));
    const trend: 'up' | 'down' | 'none' =
      value === 0 && previousValue === 0 ? 'none' : diffPts > 0 ? 'up' : diffPts < 0 ? 'down' : 'none';
    const caption =
      totalLeads === 0
        ? 'No new leads in last 7 days'
        : previousValue === 0 && value > 0
        ? `${effectiveWon} won from ${totalLeads} lead${totalLeads === 1 ? '' : 's'}`
        : diffPts === 0
        ? `${effectiveWon} of ${totalLeads} leads converted`
        : `${diffPts > 0 ? '+' : ''}${diffPts} pts vs prior 7 days`;

    return { data, labels, value, previousValue, trend, caption, updatedText };
  }

  if (peakPeriod === 'Monthly') {
    const usePriorMonth = pagePeriod === 'prior_month' || pagePeriod === 'previous_month';
    const targetRef = usePriorMonth
      ? new Date(now.getFullYear(), now.getMonth() - 1, 1)
      : new Date(now.getFullYear(), now.getMonth(), 1);
    const targetYear = targetRef.getFullYear();
    const targetMonth = targetRef.getMonth();

    const prevRef = new Date(targetYear, targetMonth - 1, 1);
    const prevYear = prevRef.getFullYear();
    const prevMonth = prevRef.getMonth();

    const labels = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
    const weekLeads = [0, 0, 0, 0];
    const weekWon = [0, 0, 0, 0];
    let prevLeads = 0;
    let prevWon = 0;

    for (const l of leads) {
      const dt = parseLocalDate(l.dateReceived);
      if (!dt) continue;
      const hasWon = wonDeals.some(d => doesDealBelongToLead(d, l, appointments));
      if (dt.getFullYear() === targetYear && dt.getMonth() === targetMonth) {
        const wIdx = Math.min(Math.floor((dt.getDate() - 1) / 7), 3);
        weekLeads[wIdx] += 1;
        if (hasWon) weekWon[wIdx] += 1;
      } else if (dt.getFullYear() === prevYear && dt.getMonth() === prevMonth) {
        prevLeads += 1;
        if (hasWon) prevWon += 1;
      }
    }

    const curWonInMonth = wonDeals.filter(d => {
      const dt = parseLocalDate(d.closedDate || d.createdDate);
      return dt ? dt.getFullYear() === targetYear && dt.getMonth() === targetMonth : false;
    }).length;

    const totalLeads = weekLeads.reduce((s, n) => s + n, 0);
    const matchedWonTotal = weekWon.reduce((s, n) => s + n, 0);
    const effectiveWon = Math.max(matchedWonTotal, curWonInMonth);

    const data = labels.map((_, idx) => calcRate(weekWon[idx], weekLeads[idx]));
    const value = calcRate(effectiveWon, totalLeads);
    const previousValue = calcRate(prevWon, prevLeads);

    const diffPts = Number((value - previousValue).toFixed(1));
    const trend: 'up' | 'down' | 'none' =
      value === 0 && previousValue === 0 ? 'none' : diffPts > 0 ? 'up' : diffPts < 0 ? 'down' : 'none';
    const monthLabel = targetRef.toLocaleDateString('en-US', { month: 'short' });
    const caption =
      totalLeads === 0
        ? `No leads in ${monthLabel}`
        : previousValue === 0 && value > 0
        ? `${effectiveWon} won of ${totalLeads} lead${totalLeads === 1 ? '' : 's'}`
        : diffPts === 0
        ? `${effectiveWon} of ${totalLeads} leads converted`
        : `${diffPts > 0 ? '+' : ''}${diffPts} pts vs prior month`;

    return { data, labels, value, previousValue, trend, caption, updatedText };
  }

  // Yearly
  const year = now.getFullYear();
  const prevYear = year - 1;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const keys = monthNames.map((_, idx) => `${year}-${String(idx + 1).padStart(2, '0')}`);
  const leadCounts = new Map<string, number>(keys.map(k => [k, 0]));
  const wonCounts = new Map<string, number>(keys.map(k => [k, 0]));

  let prevLeads = 0;
  let prevWon = 0;
  for (const l of leads) {
    const dt = parseLocalDate(l.dateReceived);
    if (!dt) continue;
    const mk = monthKey(dt);
    const hasWon = wonDeals.some(d => doesDealBelongToLead(d, l, appointments));
    if (leadCounts.has(mk)) {
      leadCounts.set(mk, (leadCounts.get(mk) || 0) + 1);
      if (hasWon) wonCounts.set(mk, (wonCounts.get(mk) || 0) + 1);
    } else if (dt.getFullYear() === prevYear) {
      prevLeads += 1;
      if (hasWon) prevWon += 1;
    }
  }

  const curWonByYear = wonDeals.filter(d => {
    const dt = parseLocalDate(d.closedDate || d.createdDate);
    return dt ? dt.getFullYear() === year : false;
  }).length;

  const totalLeads = keys.reduce((s, k) => s + (leadCounts.get(k) || 0), 0);
  const matchedWonTotal = keys.reduce((s, k) => s + (wonCounts.get(k) || 0), 0);
  const effectiveWon = Math.max(matchedWonTotal, curWonByYear);

  const data = keys.map(k => calcRate(wonCounts.get(k) || 0, leadCounts.get(k) || 0));
  const value = calcRate(effectiveWon, totalLeads);
  const previousValue = calcRate(prevWon, prevLeads);
  const diffPts = Number((value - previousValue).toFixed(1));
  const trend: 'up' | 'down' | 'none' =
    value === 0 && previousValue === 0 ? 'none' : diffPts > 0 ? 'up' : diffPts < 0 ? 'down' : 'none';
  const caption =
    totalLeads === 0
      ? `No leads recorded in ${year}`
      : previousValue === 0 && value > 0
      ? `${effectiveWon} won of ${totalLeads} leads in ${year}`
      : diffPts === 0
      ? `${effectiveWon} of ${totalLeads} leads converted`
      : `${diffPts > 0 ? '+' : ''}${diffPts} pts vs ${prevYear}`;

  return { data, labels: monthNames, value, previousValue, trend, caption, updatedText };
}
