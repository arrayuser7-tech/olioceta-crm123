import type {
  ActivityEvent,
  Appointment,
  Call,
  Conversation,
  Deal,
  Lead,
} from '../types';

const GENERIC_CONTACT_NAMES = new Set([
  'caller',
  'whatsapp contact',
  'unnamed lead',
  'client',
  'customer',
  'unknown',
  'unknown caller',
]);

/**
 * Normalizes a person's display name for comparison.
 */
export function normalizeName(name?: string | null): string {
  return (name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Returns true if the supplied name is blank or a generic placeholder.
 */
export function isGenericContactName(name?: string | null): boolean {
  const norm = normalizeName(name);
  return !norm || GENERIC_CONTACT_NAMES.has(norm);
}

/**
 * Strips non-digit characters and leading zeros from a phone number for comparison.
 */
export function normalizePhone(phone?: string | null): string {
  return (phone || '').replace(/\D/g, '');
}

/**
 * Compares two phone numbers safely.
 * Handles common formatting differences and optional US/CA leading country code `1`.
 * Never returns true if either phone number is empty.
 */
export function phonesMatch(phoneA?: string | null, phoneB?: string | null): boolean {
  const a = normalizePhone(phoneA);
  const b = normalizePhone(phoneB);
  if (!a || !b) return false;
  if (a === b) return true;
  // Handle 10-digit vs 11-digit NANP (+1) formatting
  if (a.length === 11 && a.startsWith('1') && b.length === 10 && a.slice(1) === b) {
    return true;
  }
  if (b.length === 11 && b.startsWith('1') && a.length === 10 && b.slice(1) === a) {
    return true;
  }
  return false;
}

/**
 * Strict Name + Phone match:
 * BOTH normalized non-generic name AND normalized phone number MUST match.
 * Never connects records by name alone.
 */
export function isNameAndPhoneMatch(
  nameA?: string | null,
  phoneA?: string | null,
  nameB?: string | null,
  phoneB?: string | null,
): boolean {
  if (isGenericContactName(nameA) || isGenericContactName(nameB)) return false;
  if (normalizeName(nameA) !== normalizeName(nameB)) return false;
  return phonesMatch(phoneA, phoneB);
}

export interface LeadMatchCriteria {
  leadId?: string | null;
  name?: string | null;
  phone?: string | null;
  /**
   * Only for automated telemetry webhooks (e.g., Vapi/WhatsApp) when the payload
   * omits the caller's real name and provides a generic placeholder like "Caller".
   * When a real customer name IS provided, BOTH name and phone MUST match.
   */
  allowPhoneOnlyWhenNameGeneric?: boolean;
}

/**
 * Finds the matching Lead strictly without ever falling back to name-only matching.
 * Priority:
 *  1. Verified existing non-deleted `leadId` (guarding against explicit mismatched phone if provided)
 *  2. Exact non-generic Name + normalized Phone match
 *  3. Optional phone-only match ONLY when caller name is absent/generic
 */
export function findMatchingLead(
  leads: Lead[],
  criteria: LeadMatchCriteria,
): Lead | undefined {
  const activeLeads = leads.filter(l => !l.isDeleted);

  if (criteria.leadId) {
    const byId = activeLeads.find(l => l.id === criteria.leadId);
    if (byId) {
      // If both sides carry phone numbers and they explicitly conflict, do not trust stale leadId blindly
      if (criteria.phone && byId.phone && !phonesMatch(byId.phone, criteria.phone)) {
        // Fall through to check Name + Phone match in case leadId was mismatched
      } else {
        return byId;
      }
    }
  }

  // Mandatory Name + Phone match
  if (!isGenericContactName(criteria.name) && normalizePhone(criteria.phone)) {
    const exactBoth = activeLeads.find(l =>
      isNameAndPhoneMatch(l.name, l.phone, criteria.name, criteria.phone),
    );
    if (exactBoth) return exactBoth;
  }

  // Situational inbound telemetry fallback ONLY when name wasn't provided (generic placeholder)
  if (
    criteria.allowPhoneOnlyWhenNameGeneric &&
    isGenericContactName(criteria.name) &&
    normalizePhone(criteria.phone)
  ) {
    return activeLeads.find(l => phonesMatch(l.phone, criteria.phone));
  }

  return undefined;
}

/**
 * Checks whether an Appointment (from Meetings page) belongs to a given Lead.
 * Uses Name + Phone match, or verified leadId without phone/name contradiction.
 * Never matches by name alone.
 */
export function doesAppointmentBelongToLead(
  appointment: Appointment,
  lead: Pick<Lead, 'id' | 'name' | 'phone' | 'isDeleted'>,
): boolean {
  if (appointment.isDeleted || lead.isDeleted) return false;

  const aptPhone = normalizePhone(appointment.customerPhone);
  const leadPhone = normalizePhone(lead.phone);

  // If both appointment and lead have phone numbers: require Name + Phone (or verified ID + matching phone)
  if (aptPhone && leadPhone) {
    if (isNameAndPhoneMatch(appointment.customerName, appointment.customerPhone, lead.name, lead.phone)) {
      return true;
    }
    if (appointment.leadId === lead.id && phonesMatch(appointment.customerPhone, lead.phone)) {
      return isGenericContactName(appointment.customerName) ||
        normalizeName(appointment.customerName) === normalizeName(lead.name);
    }
    return false;
  }

  // Legacy appointment without stored customerPhone: rely strictly on explicit leadId
  // and ensure name (if non-generic) does not contradict the lead
  if (appointment.leadId && appointment.leadId === lead.id) {
    if (!isGenericContactName(appointment.customerName) && !isGenericContactName(lead.name)) {
      return normalizeName(appointment.customerName) === normalizeName(lead.name);
    }
    return true;
  }

  return false;
}

/**
 * Checks whether a Deal (from Deals page) belongs to a given Lead.
 * Supports:
 *  - Name + Phone match (`deal.customerPhone` + `deal.customerName` vs `lead.phone` + `lead.name`)
 *  - Linked Meeting match (`deal.appointmentId` -> `appointment` belonging to `lead`)
 *  - Verified `deal.leadId === lead.id` (guarded against name/phone contradiction)
 * Never matches by name alone.
 */
export function doesDealBelongToLead(
  deal: Deal,
  lead: Pick<Lead, 'id' | 'name' | 'phone' | 'isDeleted'>,
  appointments: Appointment[] = [],
): boolean {
  if (deal.isDeleted || lead.isDeleted) return false;

  const dealPhone = normalizePhone(deal.customerPhone);
  const leadPhone = normalizePhone(lead.phone);

  if (dealPhone && leadPhone) {
    if (isNameAndPhoneMatch(deal.customerName, deal.customerPhone, lead.name, lead.phone)) {
      return true;
    }
    if (deal.leadId === lead.id && phonesMatch(deal.customerPhone, lead.phone)) {
      return isGenericContactName(deal.customerName) ||
        normalizeName(deal.customerName) === normalizeName(lead.name);
    }
    return false;
  }

  // Situational link through verified Appointment (`appointmentId`)
  if (deal.appointmentId) {
    const linkedApt = appointments.find(a => a.id === deal.appointmentId && !a.isDeleted);
    if (linkedApt && doesAppointmentBelongToLead(linkedApt, lead)) {
      return isGenericContactName(deal.customerName) ||
        isGenericContactName(lead.name) ||
        normalizeName(deal.customerName) === normalizeName(lead.name);
    }
  }

  if (deal.leadId && deal.leadId === lead.id) {
    if (!isGenericContactName(deal.customerName) && !isGenericContactName(lead.name)) {
      return normalizeName(deal.customerName) === normalizeName(lead.name);
    }
    return true;
  }

  return false;
}

/**
 * Checks whether a Call record belongs to a given Lead using Name + Phone or verified leadId + Phone.
 */
export function doesCallBelongToLead(
  call: Call,
  lead: Pick<Lead, 'id' | 'name' | 'phone' | 'isDeleted'>,
): boolean {
  if (lead.isDeleted) return false;

  if (isNameAndPhoneMatch(call.customerName, call.phoneNumber, lead.name, lead.phone)) {
    return true;
  }

  const callPhone = normalizePhone(call.phoneNumber);
  const leadPhone = normalizePhone(lead.phone);

  if (call.leadId && call.leadId === lead.id) {
    if (callPhone && leadPhone) {
      return phonesMatch(call.phoneNumber, lead.phone);
    }
    return true;
  }

  if (isGenericContactName(call.customerName) && callPhone && leadPhone) {
    return phonesMatch(call.phoneNumber, lead.phone);
  }

  return false;
}

/**
 * Checks whether a Conversation / Messaging thread belongs to a given Lead.
 */
export function doesConversationBelongToLead(
  conversation: Conversation,
  lead: Pick<Lead, 'id' | 'name' | 'phone' | 'isDeleted'>,
): boolean {
  if (lead.isDeleted) return false;

  const convPhone = normalizePhone(conversation.customerPhone);
  const leadPhone = normalizePhone(lead.phone);

  if (convPhone && leadPhone) {
    if (isNameAndPhoneMatch(conversation.customerName, conversation.customerPhone, lead.name, lead.phone)) {
      return true;
    }
    if (conversation.leadId === lead.id && phonesMatch(conversation.customerPhone, lead.phone)) {
      return true;
    }
    return false;
  }

  if (conversation.leadId && conversation.leadId === lead.id) {
    if (!isGenericContactName(conversation.customerName) && !isGenericContactName(lead.name)) {
      return normalizeName(conversation.customerName) === normalizeName(lead.name);
    }
    return true;
  }

  return false;
}

/**
 * Checks whether an ActivityEvent belongs to a given Lead.
 */
export function doesActivityBelongToLead(
  activity: ActivityEvent,
  lead: Pick<Lead, 'id' | 'name' | 'phone' | 'isDeleted'>,
): boolean {
  if (lead.isDeleted) return false;
  if (activity.leadId === lead.id) return true;

  const metaName = typeof activity.metadata?.customerName === 'string'
    ? activity.metadata.customerName
    : undefined;
  const metaPhone = typeof activity.metadata?.customerPhone === 'string'
    ? activity.metadata.customerPhone
    : undefined;

  if (metaName && metaPhone) {
    return isNameAndPhoneMatch(metaName, metaPhone, lead.name, lead.phone);
  }
  return false;
}

/**
 * Resolves the customer's verified phone number for an Appointment using either
 * `appointment.customerPhone` or its matching Lead record.
 */
export function resolveAppointmentPhone(appointment: Appointment, leads: Lead[]): string {
  if (appointment.customerPhone) return appointment.customerPhone;
  const lead = findMatchingLead(leads, {
    leadId: appointment.leadId,
    name: appointment.customerName,
  });
  return lead?.phone || '';
}

/**
 * Resolves the customer's verified phone number for a Deal using:
 *  1. `deal.customerPhone`
 *  2. Linked Appointment phone (via `appointmentId`)
 *  3. Matched Lead phone (`leadId` or `Name + Phone`)
 */
export function resolveDealPhone(
  deal: Deal,
  leads: Lead[],
  appointments: Appointment[] = [],
): string {
  if (deal.customerPhone) return deal.customerPhone;

  if (deal.appointmentId) {
    const linkedApt = appointments.find(a => a.id === deal.appointmentId && !a.isDeleted);
    if (linkedApt) {
      const aptPhone = resolveAppointmentPhone(linkedApt, leads);
      if (aptPhone) return aptPhone;
    }
  }

  const lead = findMatchingLead(leads, {
    leadId: deal.leadId,
    name: deal.customerName,
    phone: deal.customerPhone,
  });
  return lead?.phone || '';
}
