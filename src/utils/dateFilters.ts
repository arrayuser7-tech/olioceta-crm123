import { useEffect, useState } from 'react';
import type { Lead, Appointment, Deal, CostEntry, Invoice, TimePeriod } from '@/types';
import { getRevenueChartData } from './crmCalculations';

export type { TimePeriod };

// Fallback reference for legacy imports; prefer getNow() or useReactiveNow()
export const DEMO_NOW = new Date();

export function getNow(): Date {
  return new Date();
}

/**
 * Reactive clock hook that automatically triggers re-renders across day/month boundaries
 * (e.g. Nov 30 -> Dec 1), or every minute when `granularity === 'minute'`,
 * as well as when the browser tab regains focus/visibility.
 */
export function useReactiveNow(granularity: 'day' | 'minute' = 'day'): Date {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const syncIfChanged = () => {
      const current = new Date();
      setNow(prev => {
        const dayChanged =
          prev.getFullYear() !== current.getFullYear() ||
          prev.getMonth() !== current.getMonth() ||
          prev.getDate() !== current.getDate();

        const minuteChanged =
          granularity === 'minute' &&
          (prev.getHours() !== current.getHours() || prev.getMinutes() !== current.getMinutes());

        if (dayChanged || minuteChanged) {
          return current;
        }
        return prev;
      });
    };

    // Check every 30s (or 15s in minute mode) so time/day rollovers update promptly
    const intervalMs = granularity === 'minute' ? 15_000 : 30_000;
    const intervalId = window.setInterval(syncIfChanged, intervalMs);

    // Also schedule exact timeout for next local midnight
    const current = new Date();
    const nextMidnight = new Date(
      current.getFullYear(),
      current.getMonth(),
      current.getDate() + 1,
      0,
      0,
      1,
    );
    const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - current.getTime());
    const midnightTimer = window.setTimeout(() => {
      setNow(new Date());
    }, Math.min(msUntilMidnight, 2_147_483_647));

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncIfChanged();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(midnightTimer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [now, granularity]);

  return now;
}

/**
 * Parses date strings safely in local timezone.
 * Prevents `YYYY-MM-DD` strings from being parsed as UTC midnight and shifting
 * into the previous day/month in negative UTC offsets.
 */
export function parseLocalDate(dateStr?: string | null): Date | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    return new Date(year, month, day, 12, 0, 0, 0);
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export interface DateRange {
  start: Date;
  end: Date;
  label: string;
}

export function getDateRange(
  period: TimePeriod | string,
  nowInput?: Date,
  customYear?: number,
): DateRange {
  const now = nowInput || new Date();
  const currentYear = customYear ?? now.getFullYear();
  const currentMonth = now.getMonth();

  switch (period) {
    case 'current_month': {
      const monthLabel = now.toLocaleDateString('en-US', { month: 'short' });
      return {
        start: new Date(currentYear, currentMonth, 1, 0, 0, 0, 0),
        end: new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999),
        label: `Current Month (${monthLabel} ${currentYear})`,
      };
    }
    case 'last_30_days': {
      const startDate = new Date(currentYear, currentMonth, now.getDate() - 29, 0, 0, 0, 0);
      const endDate = new Date(currentYear, currentMonth, now.getDate(), 23, 59, 59, 999);
      const startLabel = startDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const endLabel = endDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      return {
        start: startDate,
        end: endDate,
        label: `Last 30 Days (${startLabel}–${endLabel})`,
      };
    }
    case 'prior_month':
    case 'previous_month': {
      const priorDate = new Date(currentYear, currentMonth - 1, 1);
      const priorYear = priorDate.getFullYear();
      const priorMonth = priorDate.getMonth();
      const priorLabel = priorDate.toLocaleDateString('en-US', { month: 'short' });
      return {
        start: new Date(priorYear, priorMonth, 1, 0, 0, 0, 0),
        end: new Date(priorYear, priorMonth + 1, 0, 23, 59, 59, 999),
        label: `Prior Month (${priorLabel} ${priorYear})`,
      };
    }
    case 'last_quarter':
    case 'last_3_months': {
      const startDate = new Date(currentYear, currentMonth - 2, 1, 0, 0, 0, 0);
      const startLabel = startDate.toLocaleDateString('en-US', { month: 'short' });
      const endLabel = now.toLocaleDateString('en-US', { month: 'short' });
      return {
        start: startDate,
        end: new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999),
        label: `Last 3 Months (${startLabel}–${endLabel} ${currentYear})`,
      };
    }
    case 'last_6_months': {
      const startDate = new Date(currentYear, currentMonth - 5, 1, 0, 0, 0, 0);
      const startLabel = startDate.toLocaleDateString('en-US', { month: 'short' });
      const endLabel = now.toLocaleDateString('en-US', { month: 'short' });
      return {
        start: startDate,
        end: new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999),
        label: `Last 6 Months (${startLabel}–${endLabel} ${currentYear})`,
      };
    }
    case 'yearly':
      return {
        start: new Date(currentYear, 0, 1, 0, 0, 0, 0),
        end: new Date(currentYear, 11, 31, 23, 59, 59, 999),
        label: `Full Year ${currentYear}`,
      };
    case 'year_to_date':
      return {
        start: new Date(currentYear, 0, 1, 0, 0, 0, 0),
        end: new Date(currentYear, currentMonth, now.getDate(), 23, 59, 59, 999),
        label: `Year to Date (${currentYear})`,
      };
    case 'all':
      return {
        start: new Date(1970, 0, 1, 0, 0, 0, 0),
        end: new Date(2100, 11, 31, 23, 59, 59, 999),
        label: 'All Available Records',
      };
    default: {
      const monthLabel = now.toLocaleDateString('en-US', { month: 'short' });
      return {
        start: new Date(currentYear, currentMonth, 1, 0, 0, 0, 0),
        end: new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999),
        label: `Current Month (${monthLabel} ${currentYear})`,
      };
    }
  }
}

export function isDateInRange(dateStr: string | undefined | null, range: DateRange): boolean {
  const d = parseLocalDate(dateStr);
  if (!d) return false;
  return d >= range.start && d <= range.end;
}

export function filterLeadsByPeriod(
  leads: Lead[],
  period: TimePeriod | string,
  now?: Date,
): Lead[] {
  if (period === 'all') return leads;
  const range = getDateRange(period, now);
  return leads.filter(l => isDateInRange(l.dateReceived, range));
}

export function filterAppointmentsByPeriod(
  appointments: Appointment[],
  period: TimePeriod | string,
  now?: Date,
): Appointment[] {
  if (period === 'all') return appointments;
  const range = getDateRange(period, now);
  return appointments.filter(a => isDateInRange(a.date, range));
}

export function filterDealsByPeriod(
  deals: Deal[],
  period: TimePeriod | string,
  now?: Date,
): Deal[] {
  if (period === 'all') return deals;
  const range = getDateRange(period, now);
  return deals.filter(d => {
    // If closed, use closedDate, otherwise use createdDate
    const dateToCheck = d.closedDate || d.createdDate;
    return isDateInRange(dateToCheck, range);
  });
}

export function filterCostsByPeriod(
  costs: CostEntry[],
  period: TimePeriod | string,
  now?: Date,
): CostEntry[] {
  if (period === 'all') return costs;
  const range = getDateRange(period, now);
  return costs.filter(c => isDateInRange(c.date, range));
}

export function filterPaidInvoicesByPeriod<T extends Pick<Invoice, 'status' | 'paidAt' | 'issueDate'>>(
  invoices: T[],
  period: TimePeriod | string,
  now?: Date,
): T[] {
  const paid = invoices.filter(inv => inv.status === 'paid');
  if (period === 'all') return paid;
  const range = getDateRange(period, now);
  return paid.filter(inv => {
    const revDate = (inv.paidAt ? inv.paidAt.slice(0, 10) : '') || inv.issueDate;
    return isDateInRange(revDate, range);
  });
}

// Generate aggregated revenue data based on period and canonical deals
export function getFilteredRevenueData(
  period: TimePeriod | string,
  deals: Deal[] = [],
  now?: Date,
) {
  return getRevenueChartData(deals, period, now);
}

// Generate costs data based on period and actual cost entries in chronological order
export function getFilteredCostsData(
  period: TimePeriod | string,
  costs: CostEntry[] = [],
  nowInput?: Date,
) {
  const now = nowInput || new Date();
  const filteredCosts = filterCostsByPeriod(costs, period, now);
  if (filteredCosts.length === 0) return [];

  const monthMap: Record<
    string,
    { sortKey: string; month: string; total: number; ai: number; telephony: number; ads: number; other: number }
  > = {};

  filteredCosts.forEach(c => {
    const dt = parseLocalDate(c.date) || now;
    const sortKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const label = dt.toLocaleDateString('en-US', { month: 'short' });
    if (!monthMap[sortKey]) {
      monthMap[sortKey] = { sortKey, month: label, total: 0, ai: 0, telephony: 0, ads: 0, other: 0 };
    }
    const amt = Number(c.amount) || 0;
    monthMap[sortKey].total += amt;
    const cat = (c.category || '').toLowerCase();
    if (cat.includes('ai')) monthMap[sortKey].ai += amt;
    else if (cat.includes('tel') || cat.includes('voice') || cat.includes('call')) monthMap[sortKey].telephony += amt;
    else if (cat.includes('ad') || cat.includes('meta') || cat.includes('google')) monthMap[sortKey].ads += amt;
    else monthMap[sortKey].other += amt;
  });

  return Object.values(monthMap)
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map(({ sortKey: _s, ...rest }) => rest);
}
