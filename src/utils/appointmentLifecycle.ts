import type { ActivityEvent, Appointment, AppointmentStatus, Lead, PipelineStage } from '../types';
import { doesAppointmentBelongToLead } from './entityMatching';

export type LeadMeetingState =
  | 'rescheduled'
  | 'in_progress'
  | 'booked'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'none';

export interface LeadAppointmentSummary {
  state: LeadMeetingState;
  allAppointments: Appointment[];
  upcomingAppointments: Appointment[];
  inProgressAppointments: Appointment[];
  completedAppointments: Appointment[];
  cancelledAppointments: Appointment[];
  noShowAppointments: Appointment[];
  primaryAppointment: Appointment | null;
  isRescheduled: boolean;
}

/**
 * Parses an appointment's date (YYYY-MM-DD or parseable string) and time (24h "14:30" or 12h "02:30 PM")
 * in LOCAL time so UTC offsets never shift the calendar day or trigger premature transitions.
 */
export function getAppointmentScheduledTimestamp(
  dateStr?: string | null,
  timeStr?: string | null,
): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmedDate = dateStr.trim();
  if (!trimmedDate) return null;

  let year: number;
  let month: number;
  let day: number;

  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmedDate);
  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]) - 1;
    day = Number(isoMatch[3]);
    const check = new Date(year, month, day);
    if (check.getFullYear() !== year || check.getMonth() !== month || check.getDate() !== day) {
      return null;
    }
  } else {
    const parsedDate = new Date(trimmedDate);
    if (Number.isNaN(parsedDate.getTime())) return null;
    year = parsedDate.getFullYear();
    month = parsedDate.getMonth();
    day = parsedDate.getDate();
  }

  let hours = 0;
  let minutes = 0;
  if (timeStr && typeof timeStr === 'string') {
    const timeMatch = /^(\d{1,2}):(\d{2})(?:\s*(am|pm))?/i.exec(timeStr.trim());
    if (timeMatch) {
      hours = Number(timeMatch[1]);
      minutes = Number(timeMatch[2]);
      const meridiem = timeMatch[3]?.toLowerCase();
      if (meridiem === 'pm' && hours < 12) hours += 12;
      if (meridiem === 'am' && hours === 12) hours = 0;
      if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
        return null;
      }
    }
  }

  const ts = new Date(year, month, day, hours, minutes, 0, 0).getTime();
  return Number.isNaN(ts) ? null : ts;
}

/**
 * Single source of truth for an appointment's time-aware status:
 * - Explicit terminal statuses ('completed', 'cancelled', 'no_show') ALWAYS stay as stored.
 * - Non-terminal appointments ('upcoming' or 'in_progress'):
 *   - Scheduled strictly AFTER nowMs -> 'upcoming'
 *   - Scheduled AT or BEFORE nowMs -> 'in_progress'
 */
export function getEffectiveAppointmentStatus(
  apt: Pick<Appointment, 'date' | 'time' | 'status'>,
  nowMs = Date.now(),
): AppointmentStatus {
  if (apt.status === 'completed' || apt.status === 'cancelled' || apt.status === 'no_show') {
    return apt.status;
  }

  const scheduledMs = getAppointmentScheduledTimestamp(apt.date, apt.time);
  if (scheduledMs !== null && scheduledMs <= nowMs) {
    return 'in_progress';
  }
  return 'upcoming';
}

function getAptSortMs(apt: Appointment): number {
  const ts = getAppointmentScheduledTimestamp(apt.date, apt.time);
  return ts !== null ? ts : 0;
}

function getLatestTouchMs(apt: Appointment): number {
  const raw = apt.updatedAt || apt.createdAt || apt.date;
  const ms = raw ? new Date(raw).getTime() : 0;
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Checks whether an appointment has been rescheduled.
 * Only future active 'upcoming' appointments are reported as currently rescheduled;
 * once a rescheduled meeting passes current time it transitions to 'in_progress',
 * and once completed/cancelled/no-show its terminal status takes precedence.
 */
export function isAppointmentRescheduled(
  apt: Pick<Appointment, 'id' | 'status' | 'notes' | 'date' | 'time'>,
  activities: Pick<ActivityEvent, 'type' | 'description' | 'date' | 'metadata'>[] = [],
  nowMs = Date.now(),
): boolean {
  if (getEffectiveAppointmentStatus(apt, nowMs) !== 'upcoming') return false;

  const notes = (apt.notes || '').toLowerCase();
  if (notes.includes('[rescheduled')) return true;

  const aptActivities = activities
    .filter(a => a.type === 'appointment' && a.metadata?.appointmentId === apt.id)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  for (const act of aptActivities) {
    const action = typeof act.metadata?.action === 'string' ? act.metadata.action : '';
    if (action === 'updated') continue;
    if (action === 'rescheduled') return true;
    if (action === 'booked' || action === 'cancelled' || action === 'no_show' || action === 'completed') {
      return false;
    }
    if ((act.description || '').toLowerCase().includes('rescheduled')) return true;
  }

  return false;
}

export function getLeadAppointmentSummary(
  lead: Pick<Lead, 'id' | 'name' | 'phone'>,
  appointments: Appointment[] = [],
  activities: ActivityEvent[] = [],
  nowMs = Date.now(),
): LeadAppointmentSummary {
  const allAppointments = appointments.filter(
    a => !a.isDeleted && doesAppointmentBelongToLead(a, lead),
  );

  const upcomingAppointments = allAppointments
    .filter(a => getEffectiveAppointmentStatus(a, nowMs) === 'upcoming')
    .sort((a, b) => getAptSortMs(a) - getAptSortMs(b));

  const inProgressAppointments = allAppointments
    .filter(a => getEffectiveAppointmentStatus(a, nowMs) === 'in_progress')
    .sort((a, b) => getAptSortMs(b) - getAptSortMs(a));

  const completedAppointments = allAppointments
    .filter(a => getEffectiveAppointmentStatus(a, nowMs) === 'completed')
    .sort((a, b) => getAptSortMs(b) - getAptSortMs(a));

  const cancelledAppointments = allAppointments
    .filter(a => getEffectiveAppointmentStatus(a, nowMs) === 'cancelled')
    .sort((a, b) => getLatestTouchMs(b) - getLatestTouchMs(a) || getAptSortMs(b) - getAptSortMs(a));

  const noShowAppointments = allAppointments
    .filter(a => getEffectiveAppointmentStatus(a, nowMs) === 'no_show')
    .sort((a, b) => getLatestTouchMs(b) - getLatestTouchMs(a) || getAptSortMs(b) - getAptSortMs(a));

  if (inProgressAppointments.length > 0) {
    return {
      state: 'in_progress',
      allAppointments,
      upcomingAppointments,
      inProgressAppointments,
      completedAppointments,
      cancelledAppointments,
      noShowAppointments,
      primaryAppointment: inProgressAppointments[0],
      isRescheduled: false,
    };
  }

  if (upcomingAppointments.length > 0) {
    const rescheduledUpcoming = upcomingAppointments.find(a =>
      isAppointmentRescheduled(a, activities, nowMs),
    );
    const primaryAppointment = rescheduledUpcoming || upcomingAppointments[0];
    const isRescheduled = Boolean(rescheduledUpcoming);
    return {
      state: isRescheduled ? 'rescheduled' : 'booked',
      allAppointments,
      upcomingAppointments,
      inProgressAppointments,
      completedAppointments,
      cancelledAppointments,
      noShowAppointments,
      primaryAppointment,
      isRescheduled,
    };
  }

  if (completedAppointments.length > 0) {
    return {
      state: 'completed',
      allAppointments,
      upcomingAppointments,
      inProgressAppointments,
      completedAppointments,
      cancelledAppointments,
      noShowAppointments,
      primaryAppointment: completedAppointments[0],
      isRescheduled: false,
    };
  }

  if (cancelledAppointments.length > 0) {
    return {
      state: 'cancelled',
      allAppointments,
      upcomingAppointments,
      inProgressAppointments,
      completedAppointments,
      cancelledAppointments,
      noShowAppointments,
      primaryAppointment: cancelledAppointments[0],
      isRescheduled: false,
    };
  }

  if (noShowAppointments.length > 0) {
    return {
      state: 'no_show',
      allAppointments,
      upcomingAppointments,
      inProgressAppointments,
      completedAppointments,
      cancelledAppointments,
      noShowAppointments,
      primaryAppointment: noShowAppointments[0],
      isRescheduled: false,
    };
  }

  return {
    state: 'none',
    allAppointments,
    upcomingAppointments,
    inProgressAppointments,
    completedAppointments,
    cancelledAppointments,
    noShowAppointments,
    primaryAppointment: null,
    isRescheduled: false,
  };
}

/**
 * Computes the next pipelineStage, stageHistory, and nextAction for a Lead
 * from its real Meetings page appointments (NEVER leaving a cancelled/no-show lead
 * stuck in 'meeting_booked' as an active booking).
 */
export function computeNextLeadPipelineState(
  lead: Pick<Lead, 'id' | 'name' | 'phone' | 'pipelineStage' | 'stageHistory' | 'nextAction'>,
  appointments: Appointment[],
  options?: {
    activities?: ActivityEvent[];
    justUpdatedApt?: Appointment;
    isRescheduled?: boolean;
    nowMs?: number;
  },
): {
  pipelineStage: PipelineStage;
  stageHistory: PipelineStage[];
  nextAction: string | undefined;
} {
  const nowMs = options?.nowMs ?? Date.now();
  const summary = getLeadAppointmentSummary(lead, appointments, options?.activities || [], nowMs);
  const currentHistory = (lead.stageHistory && lead.stageHistory.length > 0
    ? [...lead.stageHistory]
    : [lead.pipelineStage || 'leads']) as PipelineStage[];

  // Active upcoming, in-progress, or completed appointment -> lead legitimately belongs in meeting_booked (unless already deal_won)
  if (
    summary.upcomingAppointments.length > 0 ||
    summary.inProgressAppointments.length > 0 ||
    summary.completedAppointments.length > 0
  ) {
    const nextHistory = currentHistory.includes('meeting_booked')
      ? currentHistory
      : [...currentHistory, 'meeting_booked' as PipelineStage];

    const nextStage: PipelineStage =
      lead.pipelineStage === 'deal_won' ? 'deal_won' : 'meeting_booked';

    let nextAction = lead.nextAction;
    if (summary.inProgressAppointments.length > 0 && summary.primaryAppointment) {
      const apt = summary.primaryAppointment;
      nextAction = `In progress: ${apt.type} (${apt.date} at ${apt.time})`;
    } else if (summary.primaryAppointment && summary.upcomingAppointments.length > 0) {
      const apt = summary.primaryAppointment;
      const rescheduled =
        options?.isRescheduled ||
        summary.isRescheduled ||
        (options?.justUpdatedApt?.id === apt.id && Boolean(options?.isRescheduled));
      nextAction = rescheduled
        ? `Rescheduled: ${apt.type} on ${apt.date} at ${apt.time}`
        : `${apt.type} on ${apt.date} at ${apt.time}`;
    } else if (summary.completedAppointments.length > 0) {
      nextAction = 'Consultation completed — ready for deal';
    }

    return {
      pipelineStage: nextStage,
      stageHistory: nextHistory,
      nextAction,
    };
  }

  // No active/completed appointments (e.g. all cancelled, no-show, or deleted)
  const cleanedHistory = currentHistory.filter(s => s !== 'meeting_booked');
  if (lead.pipelineStage === 'meeting_booked' && !cleanedHistory.includes('follow_up')) {
    cleanedHistory.push('follow_up');
  }
  if (cleanedHistory.length === 0) {
    cleanedHistory.push('leads');
  }

  let nextStage: PipelineStage = lead.pipelineStage;
  if (nextStage === 'meeting_booked') {
    const nonBookingStages = cleanedHistory.filter(s => s !== 'deal_won');
    nextStage = nonBookingStages[nonBookingStages.length - 1] || 'follow_up';
    if (nextStage === 'leads') {
      nextStage = 'follow_up';
      if (!cleanedHistory.includes('follow_up')) cleanedHistory.push('follow_up');
    }
  }

  let nextAction = lead.nextAction;
  if (summary.state === 'cancelled') {
    const cancelledApt = summary.primaryAppointment;
    nextAction = cancelledApt
      ? `Cancelled: ${cancelledApt.type} (${cancelledApt.date} at ${cancelledApt.time}) — follow-up needed`
      : 'Meeting cancelled — follow-up needed';
  } else if (summary.state === 'no_show') {
    const noShowApt = summary.primaryAppointment;
    nextAction = noShowApt
      ? `No-Show: ${noShowApt.type} (${noShowApt.date} at ${noShowApt.time}) — follow-up needed`
      : 'Meeting no-show — follow-up needed';
  } else if (options?.justUpdatedApt || (lead.nextAction || '').toLowerCase().includes(' on ')) {
    nextAction = 'Follow-up pending';
  }

  return {
    pipelineStage: nextStage,
    stageHistory: cleanedHistory,
    nextAction,
  };
}
