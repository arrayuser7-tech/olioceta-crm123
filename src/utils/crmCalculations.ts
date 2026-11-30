import type { Deal, Lead } from '@/types';
import { parseLocalDate } from './dateFilters';

/**
 * Calculates total generated revenue from won deals.
 * Strictly adheres to rules:
 * - Only deals with status === 'won' contribute
 * - Uses finalized contractValue
 * - Pending, lost, and unfinalized deals contribute 0
 * - Each deal is counted exactly once (deduplicated by deal id)
 */
export function getTotalWonRevenue(deals: Deal[]): number {
  const seenIds = new Set<string>();
  let total = 0;

  for (const deal of deals) {
    if (deal.status === 'won' && !seenIds.has(deal.id)) {
      seenIds.add(deal.id);
      total += Number(deal.contractValue) || 0;
    }
  }

  return total;
}

/**
 * Returns all won deals deduplicated by id.
 */
export function getWonDeals(deals: Deal[]): Deal[] {
  const seenIds = new Set<string>();
  const won: Deal[] = [];

  for (const deal of deals) {
    if (deal.status === 'won' && !seenIds.has(deal.id)) {
      seenIds.add(deal.id);
      won.push(deal);
    }
  }

  return won;
}

/**
 * Calculates total potential value of pending deals.
 */
export function getPendingPipelineValue(deals: Deal[]): number {
  const seenIds = new Set<string>();
  let total = 0;

  for (const deal of deals) {
    if (deal.status === 'pending' && !seenIds.has(deal.id)) {
      seenIds.add(deal.id);
      total += Number(deal.potentialValue) || Number(deal.contractValue) || 0;
    }
  }

  return total;
}

/**
 * Calculates lead-to-won conversion rate.
 */
export function getConversionRate(wonCount: number, leadCount: number): number {
  if (leadCount <= 0) return 0;
  return Number(((wonCount / leadCount) * 100).toFixed(1));
}

/**
 * Formats a number as USD currency.
 */
export function formatCurrency(amount: number): string {
  return '$' + Math.round(amount).toLocaleString('en-US');
}

/**
 * Computes revenue chart series directly from canonical deal data.
 */
export function getRevenueChartData(
  deals: Deal[],
  period: string = 'current_month',
  nowInput?: Date,
) {
  const wonDeals = getWonDeals(deals);
  const now = nowInput || new Date();

  const buildWeeklySeriesForMonth = (targetYear: number, targetMonth: number) => {
    const weeks = [
      { month: 'Week 1', contractValue: 0 },
      { month: 'Week 2', contractValue: 0 },
      { month: 'Week 3', contractValue: 0 },
      { month: 'Week 4', contractValue: 0 },
    ];

    wonDeals.forEach(d => {
      const dt = parseLocalDate(d.closedDate || d.createdDate);
      if (dt && dt.getFullYear() === targetYear && dt.getMonth() === targetMonth) {
        const weekIndex = Math.min(Math.floor((dt.getDate() - 1) / 7), 3);
        weeks[weekIndex].contractValue += Number(d.contractValue) || 0;
      }
    });

    return weeks;
  };

  if (period === 'current_month') {
    return buildWeeklySeriesForMonth(now.getFullYear(), now.getMonth());
  }

  if (period === 'prior_month' || period === 'previous_month') {
    const priorDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return buildWeeklySeriesForMonth(priorDate.getFullYear(), priorDate.getMonth());
  }

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  if (period === 'last_quarter' || period === 'last_3_months' || period === 'last_6_months') {
    const count = period === 'last_6_months' ? 6 : 3;
    const buckets: { year: number; monthIdx: number; month: string; contractValue: number }[] = [];
    for (let offset = -(count - 1); offset <= 0; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      buckets.push({
        year: d.getFullYear(),
        monthIdx: d.getMonth(),
        month: monthNames[d.getMonth()],
        contractValue: 0,
      });
    }

    wonDeals.forEach(d => {
      const dt = parseLocalDate(d.closedDate || d.createdDate);
      if (!dt) return;
      const bucket = buckets.find(b => b.year === dt.getFullYear() && b.monthIdx === dt.getMonth());
      if (bucket) {
        bucket.contractValue += Number(d.contractValue) || 0;
      }
    });

    return buckets.map(({ month, contractValue }) => ({ month, contractValue }));
  }

  // Group by month for yearly or year_to_date in the current year
  const currentYear = now.getFullYear();
  const monthMap: Record<string, number> = {};
  monthNames.forEach(m => { monthMap[m] = 0; });

  wonDeals.forEach(d => {
    const dt = parseLocalDate(d.closedDate || d.createdDate);
    if (dt && dt.getFullYear() === currentYear) {
      const mName = monthNames[dt.getMonth()];
      if (mName) {
        monthMap[mName] = (monthMap[mName] || 0) + (Number(d.contractValue) || 0);
      }
    }
  });

  if (period === 'year_to_date') {
    const currentMonthIdx = now.getMonth();
    return monthNames.slice(0, currentMonthIdx + 1).map(m => ({
      month: m,
      contractValue: monthMap[m],
    }));
  }

  return monthNames.map(m => ({
    month: m,
    contractValue: monthMap[m],
  }));
}

/**
 * Counts leads that are in or have passed through the 'contacted' pipeline stage.
 */
export function getContactedLeads(leads: Lead[]): number {
  return leads.filter(
    l => l.pipelineStage === 'contacted' || (Array.isArray(l.stageHistory) && l.stageHistory.includes('contacted'))
  ).length;
}

/**
 * Counts leads that are in or have passed through the 'follow_up' pipeline stage.
 */
export function getFollowUpLeads(leads: Lead[]): number {
  return leads.filter(
    l => l.pipelineStage === 'follow_up' || (Array.isArray(l.stageHistory) && l.stageHistory.includes('follow_up'))
  ).length;
}
