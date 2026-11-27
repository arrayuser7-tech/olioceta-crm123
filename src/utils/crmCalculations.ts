import type { Deal, Lead, TimePeriod } from '@/types';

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
export function getRevenueChartData(deals: Deal[], period: 'current_month' | 'year_to_date' | 'yearly' | string = 'current_month') {
  const wonDeals = getWonDeals(deals);
  const now = new Date();
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  if (period === 'current_month') {
    const weeks = [
      { month: 'Week 1', contractValue: 0 },
      { month: 'Week 2', contractValue: 0 },
      { month: 'Week 3', contractValue: 0 },
      { month: 'Week 4', contractValue: 0 },
    ];

    wonDeals.forEach(d => {
      const dateStr = d.closedDate || d.createdDate;
      if (!dateStr || dateStr.startsWith(currentMonthPrefix)) {
        const day = dateStr ? new Date(dateStr).getDate() : 1;
        const weekIndex = Math.min(Math.floor((day - 1) / 7), 3);
        weeks[weekIndex].contractValue += Number(d.contractValue) || 0;
      }
    });

    return weeks;
  }

  // Group by month for yearly or year_to_date
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthMap: Record<string, number> = {};
  monthNames.forEach(m => { monthMap[m] = 0; });

  wonDeals.forEach(d => {
    const dateStr = d.closedDate || d.createdDate;
    if (dateStr) {
      const dt = new Date(dateStr);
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
