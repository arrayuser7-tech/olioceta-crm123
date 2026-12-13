import type { ActivityEvent, Appointment, Lead, PipelineStage } from '../types';
import { doesAppointmentBelongToLead } from './entityMatching';

export type LeadMeetingState =
  | 'rescheduled'
  | 'booked'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'none';

export interface LeadAppointmentSummary {
  state: LeadMeetingState;
  allAppointments: Appointment[];
  upcomingAppointments: Appointment[];
  completedAppointments: Appointment[];
  cancelledAppointments: Appointment[];
  noShowAppointments: Appointment[];
  primaryAppointment: Appointment | null;
  isRescheduled: boolean;
}

function getAptSortMs(apt: Appointment): number {
  const datePart = apt.date || '1970-01-01';
  const timePart = apt.time || '00:00';
  const parsed = new Date(`${datePart} ${timePart}`).getTime();
  if (!Number.isNaN(parsed)) return parsed;
  const dateOnly = new Date(datePart).getTime();
  return Number.isNaN(dateOnly) ? 0 : dateOnly;
}

function getLatestTouchMs(apt: Appointment): number {
  const raw = apt.updatedAt || apt.createdAt || apt.date;
  const ms = raw ? new Date(raw).getTime() : 0;
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Checks whether an appointment has been rescheduled.
 * Only active 'upcoming' appointments are reported as currently rescheduled;
 * if a previously rescheduled appointment was later cancelled/no-show/completed,
 * its current terminal status takes precedence.
 */
export function isAppointmentRescheduled(
  apt: Pick<Appointment, 'id' | 'status' | 'notes'>,
  activities: Pick<ActivityEvent, 'type' | 'description' | 'date' | 'metadata'>[] = [],
): boolean {
  if (apt.status !== 'upcoming') return false;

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
): LeadAppointmentSummary {
  const allAppointments = appointments.filter(
    a => !a.isDeleted && doesAppointmentBelongToLead(a, lead),
  );

  const upcomingAppointments = allAppointments
    .filter(a => a.status === 'upcoming')
    .sort((a, b) => getAptSortMs(a) - getAptSortMs(b));

  const completedAppointments = allAppointments
    .filter(a => a.status === 'completed')
    .sort((a, b) => getAptSortMs(b) - getAptSortMs(a));

  const cancelledAppointments = allAppointments
    .filter(a => a.status === 'cancelled')
    .sort((a, b) => getLatestTouchMs(b) - getLatestTouchMs(a) || getAptSortMs(b) - getAptSortMs(a));

  const noShowAppointments = allAppointments
    .filter(a => a.status === 'no_show')
    .sort((a, b) => getLatestTouchMs(b) - getLatestTouchMs(a) || getAptSortMs(b) - getAptSortMs(a));

  if (upcomingAppointments.length > 0) {
    const rescheduledUpcoming = upcomingAppointments.find(a => isAppointmentRescheduled(a, activities));
    const primaryAppointment = rescheduledUpcoming || upcomingAppointments[0];
    const isRescheduled = Boolean(rescheduledUpcoming);
    return {
      state: isRescheduled ? 'rescheduled' : 'booked',
      allAppointments,
      upcomingAppointments,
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
  },
): {
  pipelineStage: PipelineStage;
  stageHistory: PipelineStage[];
  nextAction: string | undefined;
} {
  const summary = getLeadAppointmentSummary(lead, appointments, options?.activities || []);
  const currentHistory = (lead.stageHistory && lead.stageHistory.length > 0
    ? [...lead.stageHistory]
    : [lead.pipelineStage || 'leads']) as PipelineStage[];

  // Active upcoming or completed appointment -> lead legitimately belongs in meeting_booked (unless already deal_won)
  if (summary.upcomingAppointments.length > 0 || summary.completedAppointments.length > 0) {
    const nextHistory = currentHistory.includes('meeting_booked')
      ? currentHistory
      : [...currentHistory, 'meeting_booked' as PipelineStage];

    const nextStage: PipelineStage =
      lead.pipelineStage === 'deal_won' ? 'deal_won' : 'meeting_booked';

    let nextAction = lead.nextAction;
    if (summary.primaryAppointment && summary.upcomingAppointments.length > 0) {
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
