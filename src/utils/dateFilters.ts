import type { Lead, Appointment, Deal, CostEntry } from '@/types';

export type TimePeriod = 'current_month' | 'yearly' | 'year_to_date';

// Anchor demo reference date to November 9, 2026
export const DEMO_NOW = new Date(2026, 10, 9, 23, 59, 59);

export interface DateRange {
  start: Date;
  end: Date;
  label: string;
}

export function getDateRange(period: TimePeriod, year = 2026): DateRange {
  const currentYear = year;
  const currentMonth = 10; // November (0-indexed)

  switch (period) {
    case 'current_month':
      return {
        start: new Date(currentYear, currentMonth, 1, 0, 0, 0),
        end: new Date(currentYear, currentMonth + 1, 0, 23, 59, 59),
        label: 'Current Month (Nov 2026)',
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
        end: new Date(currentYear, currentMonth, 9, 23, 59, 59), // Up to current date, no future dates!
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

// Generate monthly aggregated revenue data based on period
export function getFilteredRevenueData(period: TimePeriod) {
  const allMonths = [
    { month: 'Jun', contractValue: 4200, cashCollected: 3800 },
    { month: 'Jul', contractValue: 5100, cashCollected: 4600 },
    { month: 'Aug', contractValue: 3800, cashCollected: 3500 },
    { month: 'Sep', contractValue: 6200, cashCollected: 5400 },
    { month: 'Oct', contractValue: 7800, cashCollected: 6900 },
    { month: 'Nov', contractValue: 8500, cashCollected: 1200 },
  ];

  if (period === 'current_month') {
    // Show current month day-by-day progression or current vs prior
    return [
      { month: 'Week 1', contractValue: 2400, cashCollected: 400 },
      { month: 'Week 2', contractValue: 3800, cashCollected: 500 },
      { month: 'Week 3', contractValue: 6100, cashCollected: 850 },
      { month: 'Week 4 (Proj)', contractValue: 8500, cashCollected: 1200 },
    ];
  }

  if (period === 'year_to_date') {
    // Jan to Nov 2026
    return [
      { month: 'Jan', contractValue: 2800, cashCollected: 2600 },
      { month: 'Mar', contractValue: 3900, cashCollected: 3400 },
      { month: 'May', contractValue: 4500, cashCollected: 4100 },
      { month: 'Jul', contractValue: 5100, cashCollected: 4600 },
      { month: 'Sep', contractValue: 6200, cashCollected: 5400 },
      { month: 'Nov', contractValue: 8500, cashCollected: 1200 },
    ];
  }

  // yearly: all 12 months with projections for Dec
  return [
    { month: 'Jan', contractValue: 2800, cashCollected: 2600 },
    { month: 'Feb', contractValue: 3200, cashCollected: 2900 },
    { month: 'Mar', contractValue: 3900, cashCollected: 3400 },
    { month: 'Apr', contractValue: 3600, cashCollected: 3200 },
    { month: 'May', contractValue: 4500, cashCollected: 4100 },
    { month: 'Jun', contractValue: 4200, cashCollected: 3800 },
    { month: 'Jul', contractValue: 5100, cashCollected: 4600 },
    { month: 'Aug', contractValue: 3800, cashCollected: 3500 },
    { month: 'Sep', contractValue: 6200, cashCollected: 5400 },
    { month: 'Oct', contractValue: 7800, cashCollected: 6900 },
    { month: 'Nov', contractValue: 8500, cashCollected: 1200 },
    { month: 'Dec (Proj)', contractValue: 9200, cashCollected: 7800 },
  ];
}

// Generate costs data based on period
export function getFilteredCostsData(period: TimePeriod) {
  if (period === 'current_month') {
    return [
      { month: 'Week 1', total: 280, ai: 55, telephony: 12, ads: 180, other: 33 },
      { month: 'Week 2', total: 320, ai: 68, telephony: 14, ads: 210, other: 28 },
      { month: 'Week 3', total: 290, ai: 52, telephony: 10, ads: 195, other: 33 },
      { month: 'Week 4', total: 272, ai: 53, telephony: 10, ads: 185, other: 24 },
    ];
  }

  if (period === 'year_to_date') {
    return [
      { month: 'Jan', total: 680, ai: 140, telephony: 28, ads: 420, other: 92 },
      { month: 'Mar', total: 720, ai: 155, telephony: 30, ads: 450, other: 85 },
      { month: 'May', total: 790, ai: 165, telephony: 32, ads: 500, other: 93 },
      { month: 'Jul', total: 890, ai: 195, telephony: 38, ads: 560, other: 97 },
      { month: 'Sep', total: 950, ai: 210, telephony: 42, ads: 600, other: 98 },
      { month: 'Nov', total: 1162, ai: 228, telephony: 46, ads: 770, other: 118 },
    ];
  }

  return [
    { month: 'Q1', total: 2100, ai: 435, telephony: 90, ads: 1300, other: 275 },
    { month: 'Q2', total: 2400, ai: 520, telephony: 105, ads: 1500, other: 275 },
    { month: 'Q3', total: 2620, ai: 575, telephony: 112, ads: 1640, other: 293 },
    { month: 'Q4 (Est)', total: 3400, ai: 684, telephony: 138, ads: 2280, other: 298 },
  ];
}
