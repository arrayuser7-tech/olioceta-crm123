import type { Lead, Appointment, Deal, CostEntry } from '@/types';

export type TimePeriod = 'current_month' | 'yearly' | 'year_to_date';

// Updated to use real current date instead of demo constant
export const DEMO_NOW = new Date();
export const DEMO_NOW = new Date(2026, 10, 9, 23, 59, 59);

export interface DateRange {
  start: Date;
  end: Date;
  label: string;
}

export function getDateRange(period: TimePeriod, customYear?: number): DateRange {
  const now = new Date();
  const currentYear = customYear ?? now.getFullYear();
  const currentMonth = now.getMonth();

  switch (period) {
    case 'current_month':
      return {
        start: new Date(currentYear, currentMonth, 1, 0, 0, 0),
        end: new Date(currentYear, currentMonth + 1, 0, 23, 59, 59),
        label: `Current Month (${now.toLocaleString('default', { month: 'short' })} ${currentYear})`,
      };
    case 'yearly':
      return {
        start: new Date(currentYear, 0, 1, 0, 0, 0),
        end: new Date(currentYear, 11, 31, 23, 59, 59),
        label: `Full Year ${currentYear}`,
      };
    case 'year_to_date':
      return {
        start: new Date(currentYear, 0, 1, 0, 0, 0),
        end: new Date(currentYear, currentMonth, now.getDate(), 23, 59, 59),
        label: `Year to Date (${currentYear})`,
      };
    default:
      return {
        start: new Date(currentYear, currentMonth, 1, 0, 0, 0),
        end: new Date(currentYear, currentMonth + 1, 0, 23, 59, 59),
        label: 'Current Month',
      };
  }
}

export function isDateInRange(dateStr: string, range: DateRange): boolean {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  return d >= range.start && d <= range.end;
}

export function filterLeadsByPeriod(leads: Lead[], period: TimePeriod): Lead[] {
  const range = getDateRange(period);
  return leads.filter(l => isDateInRange(l.dateReceived, range));
}

export function filterAppointmentsByPeriod(appointments: Appointment[], period: TimePeriod): Appointment[] {
  const range = getDateRange(period);
  return appointments.filter(a => isDateInRange(a.date, range));
}

export function filterDealsByPeriod(deals: Deal[], period: TimePeriod): Deal[] {
  const range = getDateRange(period);
  return deals.filter(d => {
    // If closed, use closedDate, otherwise use createdDate
    const dateToCheck = d.closedDate || d.createdDate;
    return isDateInRange(dateToCheck, range);
  });
}

export function filterCostsByPeriod(costs: CostEntry[], period: TimePeriod): CostEntry[] {
  const range = getDateRange(period);
  return costs.filter(c => isDateInRange(c.date, range));
}

import { getRevenueChartData } from './crmCalculations';

// Generate aggregated revenue data based on period and canonical deals
export function getFilteredRevenueData(period: TimePeriod, deals: Deal[] = []) {
  return getRevenueChartData(deals, period);
}

// Generate costs data based on period and actual cost entries
export function getFilteredCostsData(period: TimePeriod, costs: CostEntry[] = []) {
  if (costs.length > 0) {
    const monthMap: Record<string, { month: string; total: number; ai: number; telephony: number; ads: number; other: number }> = {};
    costs.forEach(c => {
      const dt = new Date(c.date || Date.now());
      const label = dt.toLocaleString('default', { month: 'short' });
      if (!monthMap[label]) {
        monthMap[label] = { month: label, total: 0, ai: 0, telephony: 0, ads: 0, other: 0 };
      }
      const amt = Number(c.amount) || 0;
      monthMap[label].total += amt;
      const cat = (c.category || '').toLowerCase();
      if (cat.includes('ai')) monthMap[label].ai += amt;
      else if (cat.includes('tel') || cat.includes('voice') || cat.includes('call')) monthMap[label].telephony += amt;
      else if (cat.includes('ad') || cat.includes('meta') || cat.includes('google')) monthMap[label].ads += amt;
      else monthMap[label].other += amt;
    });
    return Object.values(monthMap);
  }
  return [];
}
