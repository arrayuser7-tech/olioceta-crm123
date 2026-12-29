import type { Appointment, Deal, Lead, LeadStatus } from '../types';
import { doesAppointmentBelongToLead, doesDealBelongToLead } from './entityMatching';
import { getEffectiveAppointmentStatus } from './appointmentLifecycle';

export const LEAD_STATUS_OPTIONS: { value: LeadStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'regular', label: 'Regular' },
  { value: 'booked', label: 'Booked' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'dealed', label: 'Dealed' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];

export const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export const VALID_LEAD_STATUSES = new Set<string>([
  'new',
  'regular',
  'booked',
  'cancelled',
  'dealed',
  'won',
  'lost',
]);

export const LEGACY_LEAD_STATUSES = new Set<string>([
  'contacted',
  'responded',
  'qualified',
  'unqualified',
  'converted',
]);

export function isWithin24Hours(dateStr?: string | null, nowMs = Date.now()): boolean {
  if (!dateStr) return true;
  const receivedMs = new Date(dateStr).getTime();
  if (Number.isNaN(receivedMs)) return true;
  return nowMs - receivedMs <= TWENTY_FOUR_HOURS_MS;
}

export function getTimeBasedLeadStatus(dateStr?: string | null, nowMs = Date.now()): 'new' | 'regular' {
  return isWithin24Hours(dateStr, nowMs) ? 'new' : 'regular';
}

function getIdTimestamp(id?: string): number {
  if (!id) return 0;
  const m = /(\d{10,})$/.exec(id);
  return m ? Number(m[1]) : 0;
}

function getDealRecencyScore(deal: Deal): number {
  const datePart = deal.closedDate || deal.createdDate;
  const dateMs = datePart ? new Date(datePart).getTime() : 0;
  const validDateMs = Number.isNaN(dateMs) ? 0 : dateMs;
  const idTs = getIdTimestamp(deal.id);
  return Math.max(validDateMs, idTs);
}

/**
 * Resolves a lead's authoritative lifecycle status from page records (Deals & Meetings):
 * 1. Deals (`won` -> 'won', `pending` -> 'dealed', `lost` -> 'lost')
 * 2. Appointments (`upcoming`/`completed` -> 'booked', `cancelled` -> 'cancelled')
 * 3. Age since `dateReceived` (within 24h -> 'new', outside 24h -> 'regular')
 */
export function resolveLeadStatus(
  lead: Pick<Lead, 'id' | 'name' | 'phone' | 'status' | 'dateReceived' | 'isDeleted'>,
  appointments: Appointment[] = [],
  deals: Deal[] = [],
  options?: { nowMs?: number; forceFromEntities?: boolean },
): LeadStatus {
  const nowMs = options?.nowMs ?? Date.now();
  const forceFromEntities = options?.forceFromEntities ?? false;

  // 1. Deals take highest lifecycle precedence (matched by Name+Phone, appointmentId link, or verified leadId)
  const leadDeals = deals.filter(d => doesDealBelongToLead(d, lead, appointments));
  if (leadDeals.length > 0) {
    // Pick the most recent deal by timestamp/date (preserving array order as tie-breaker since newest deals are first)
    let latestDeal = leadDeals[0];
    let bestScore = getDealRecencyScore(latestDeal);
    for (let i = 1; i < leadDeals.length; i++) {
      const score = getDealRecencyScore(leadDeals[i]);
      if (score > bestScore) {
        bestScore = score;
        latestDeal = leadDeals[i];
      }
    }

    if (latestDeal.status === 'won') return 'won';
    if (latestDeal.status === 'pending') return 'dealed';
    if (latestDeal.status === 'lost') return 'lost';
  }

  // 2. Appointments (booked / in_progress / completed -> 'booked', all cancelled -> 'cancelled')
  const leadAppointments = appointments.filter(a => doesAppointmentBelongToLead(a, lead));
  if (leadAppointments.length > 0) {
    const hasBookedAppointment = leadAppointments.some(a => {
      const effective = getEffectiveAppointmentStatus(a, nowMs);
      return effective === 'upcoming' || effective === 'in_progress' || effective === 'completed';
    });
    if (hasBookedAppointment) return 'booked';

    const hasCancelledAppointment = leadAppointments.some(a => a.status === 'cancelled');
    if (hasCancelledAppointment) return 'cancelled';
  }

  // 3. Time-based rule (within 24 hours -> 'new', outside 24 hours -> 'regular')
  const rawStatus = (lead.status || '').toLowerCase();
  if (
    forceFromEntities ||
    !rawStatus ||
    rawStatus === 'new' ||
    rawStatus === 'regular' ||
    (rawStatus === 'booked' && leadAppointments.length > 0) ||
    LEGACY_LEAD_STATUSES.has(rawStatus) ||
    !VALID_LEAD_STATUSES.has(rawStatus)
  ) {
    return getTimeBasedLeadStatus(lead.dateReceived, nowMs);
  }

  return rawStatus as LeadStatus;
}

export function normalizeExplicitLeadStatus(
  status: string | undefined | null,
  dateReceived?: string | null,
  nowMs = Date.now(),
): LeadStatus {
  const s = (status || '').trim().toLowerCase();
  if (VALID_LEAD_STATUSES.has(s)) {
    if (s === 'new' || s === 'regular') {
      return getTimeBasedLeadStatus(dateReceived, nowMs);
    }
    return s as LeadStatus;
  }
  return getTimeBasedLeadStatus(dateReceived, nowMs);
}
