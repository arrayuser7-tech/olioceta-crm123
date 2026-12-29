import type { Appointment, Call, Conversation, Deal, Invoice, Lead } from '@/types';
import { parseLocalDate } from './dateFilters';
import { roundMoney } from './invoiceUtils';
import {
  doesAppointmentBelongToLead,
  doesCallBelongToLead,
  doesConversationBelongToLead,
  doesDealBelongToLead,
} from './entityMatching';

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
 * Returns deduplicated paid invoices. Only status === 'paid' invoices contribute to revenue.
 */
export function getPaidInvoices(invoices: Pick<Invoice, 'id' | 'status' | 'dealId' | 'totalAmount' | 'paidAt' | 'issueDate'>[]): Pick<Invoice, 'id' | 'status' | 'dealId' | 'totalAmount' | 'paidAt' | 'issueDate'>[] {
  const seenIds = new Set<string>();
  const paid: Pick<Invoice, 'id' | 'status' | 'dealId' | 'totalAmount' | 'paidAt' | 'issueDate'>[] = [];
  for (const inv of invoices) {
    if (inv.status === 'paid' && !seenIds.has(inv.id)) {
      seenIds.add(inv.id);
      paid.push(inv);
    }
  }
  return paid;
}

/**
 * Returns effective revenue entries formatted as won Deal objects so chart builders
 * and KPI calculators seamlessly include paid invoices without double-counting linked won deals.
 *
 * Rule:
 * - Every paid invoice contributes its `totalAmount` dated by `paidAt` (fallback: `issueDate`).
 * - Every won deal contributes its `contractValue` ONLY if no paid invoice references its `dealId`.
 * - Draft, issued, overdue, and cancelled invoices contribute 0.
 */
export function buildEffectiveRevenueDeals(
  deals: Deal[],
  invoices: Pick<Invoice, 'id' | 'status' | 'dealId' | 'totalAmount' | 'paidAt' | 'issueDate'>[],
): Deal[] {
  const paidInvoices = getPaidInvoices(invoices);
  const paidDealIds = new Set<string>();
  for (const inv of paidInvoices) {
    if (inv.dealId) paidDealIds.add(inv.dealId);
  }

  const uninvoicedWonDeals = getWonDeals(deals).filter(d => !paidDealIds.has(d.id));
  const invoiceEntries: Deal[] = paidInvoices.map(inv => {
    const revDate = (inv.paidAt ? inv.paidAt.slice(0, 10) : '') || inv.issueDate;
    return {
      id: `inv:${inv.id}`,
      leadId: '',
      customerName: 'Paid Invoice',
      status: 'won',
      contractValue: Number(inv.totalAmount) || 0,
      potentialValue: Number(inv.totalAmount) || 0,
      createdDate: revDate,
      closedDate: revDate,
    };
  });

  return [...uninvoicedWonDeals, ...invoiceEntries];
}

/**
 * Calculates total revenue across won deals and paid invoices without double-counting.
 */
export function getTotalCombinedRevenue(
  deals: Deal[],
  invoices: Pick<Invoice, 'id' | 'status' | 'dealId' | 'totalAmount' | 'paidAt' | 'issueDate'>[],
): number {
  const effective = buildEffectiveRevenueDeals(deals, invoices);
  return roundMoney(effective.reduce((sum, entry) => sum + (Number(entry.contractValue) || 0), 0));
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

  if (period === 'last_30_days') {
    const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29, 0, 0, 0, 0);
    const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const startMid = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate(), 12, 0, 0, 0).getTime();
    const weeks = [
      { month: 'Week 1', contractValue: 0 },
      { month: 'Week 2', contractValue: 0 },
      { month: 'Week 3', contractValue: 0 },
      { month: 'Week 4', contractValue: 0 },
    ];

    wonDeals.forEach(d => {
      const dt = parseLocalDate(d.closedDate || d.createdDate);
      if (dt && dt >= startDate && dt <= endDate) {
        const dtMid = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), 12, 0, 0, 0).getTime();
        const daysOffset = Math.round((dtMid - startMid) / 86_400_000);
        const weekIndex = Math.min(Math.max(Math.floor(daysOffset / 7), 0), 3);
        weeks[weekIndex].contractValue += Number(d.contractValue) || 0;
      }
    });

    return weeks;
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
 * Counts leads with actual outreach/engagement on Calls, Messages, Meetings, or Deals pages.
 * Never reads pipelineStage or stageHistory.
 */
export function getContactedLeads(
  leads: Lead[],
  entities: {
    calls?: Call[];
    conversations?: Conversation[];
    appointments?: Appointment[];
    deals?: Deal[];
  } = {},
): number {
  const { calls = [], conversations = [], appointments = [], deals = [] } = entities;
  return leads.filter(l =>
    calls.some(c => doesCallBelongToLead(c, l)) ||
    conversations.some(conv => doesConversationBelongToLead(conv, l)) ||
    appointments.some(a => doesAppointmentBelongToLead(a, l)) ||
    deals.some(d => doesDealBelongToLead(d, l, appointments))
  ).length;
}

/**
 * Counts leads currently in follow-up based on active pending Deals or rescheduled/pending Meetings.
 * Never reads pipelineStage or stageHistory.
 */
export function getFollowUpLeads(
  leads: Lead[],
  entities: {
    appointments?: Appointment[];
    deals?: Deal[];
  } = {},
): number {
  const { appointments = [], deals = [] } = entities;
  return leads.filter(l =>
    deals.some(d => d.status === 'pending' && doesDealBelongToLead(d, l, appointments)) ||
    appointments.some(a => a.status === 'no_show' && doesAppointmentBelongToLead(a, l))
  ).length;
}
