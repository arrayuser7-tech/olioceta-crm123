import { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, ChevronRight } from 'lucide-react';
import { useCRM } from '../context/CRMContext';
import { parseLocalDate, useReactiveNow } from '../utils/dateFilters';
import { formatProviderLabel, sanitizeProviderText } from '../utils/providerLabels';
import {
  doesActivityBelongToLead,
  doesAppointmentBelongToLead,
  doesDealBelongToLead,
  resolveAppointmentPhone,
  resolveDealPhone,
} from '../utils/entityMatching';
import {
  getEffectiveAppointmentStatus,
  getLeadAppointmentSummary,
  isAppointmentRescheduled,
} from '../utils/appointmentLifecycle';
import { playSound } from '@/services/audio/AudioManager';

const STORAGE_KEY = 'crm_notifications_read_v1';
const MAX_STORED_READ_IDS = 1000;

const SOURCE_LABELS: Record<string, string> = {
  meta_ads: 'Meta Ads',
  google_ads: 'Google Ads',
  website: 'Website',
  direct_call: 'Direct Call',
  whatsapp: 'WhatsApp',
  manual: 'Manual',
  referral: 'Referral',
  api: 'API Integration',
};

type NotificationTab = 'all' | 'leads' | 'meetings' | 'deals' | 'logs';
type ActivityScope = 'all' | 'current' | 'history';

interface NotificationItem {
  id: string;
  tab: Exclude<NotificationTab, 'all'>;
  kind: 'lead' | 'meeting' | 'deal' | 'message' | 'call' | 'automation' | 'activity';
  title: string;
  phoneLabel?: string;
  categoryLabel: string;
  stateType: 'current' | 'history' | 'failed';
  stateText: string;
  detailText: string;
  timestamp: string;
  ts: number;
  redirectTo: string;
}

function loadReadIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((x): x is string => typeof x === 'string');
    }
    if (parsed && Array.isArray(parsed.readIds)) {
      return parsed.readIds.filter((x: unknown): x is string => typeof x === 'string');
    }
  } catch {
    // ignore storage parse error
  }
  return [];
}

function saveReadIds(ids: string[]) {
  try {
    const trimmed = ids.slice(-MAX_STORED_READ_IDS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ readIds: trimmed }));
  } catch {
    // ignore storage quota error
  }
}

function formatTimeAgo(dateStr?: string): string {
  if (!dateStr) return '—';
  const parsed = parseLocalDate(dateStr) || new Date(dateStr);
  const ms = parsed.getTime();
  if (Number.isNaN(ms)) return '—';
  const mins = Math.floor((Date.now() - ms) / 60000);
  if (mins < -1) {
    return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getSafeTimestamp(dateStr?: string): number {
  if (!dateStr) return 0;
  const parsed = parseLocalDate(dateStr) || new Date(dateStr);
  const ms = parsed.getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export default function NotificationCenter() {
  const { state } = useCRM();
  const navigate = useNavigate();
  const liveNow = useReactiveNow('minute');
  const nowMs = liveNow.getTime();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<NotificationTab>('all');
  const [scope, setScope] = useState<ActivityScope>('all');
  const [readIds, setReadIds] = useState<string[]>(() => loadReadIds());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; right: number }>({
    top: 60,
    right: 24,
  });

  const updatePopoverPosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    setPopoverCoords({
      top: Math.round(rect.bottom + 8),
      right: Math.max(12, Math.round(window.innerWidth - rect.right)),
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePopoverPosition();
  }, [open, updatePopoverPosition]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inTrigger = containerRef.current?.contains(target);
      const inPopover = popoverRef.current?.contains(target);
      if (!inTrigger && !inPopover) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    window.addEventListener('resize', updatePopoverPosition);
    window.addEventListener('scroll', updatePopoverPosition, true);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePopoverPosition);
      window.removeEventListener('scroll', updatePopoverPosition, true);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, updatePopoverPosition]);

  const readIdSet = useMemo(() => new Set(readIds), [readIds]);

  // 1. Leads page items (linked to Meetings & Deals strictly via Name + Phone / verified IDs)
  const leadItems = useMemo<NotificationItem[]>(() => {
    return state.leads
      .filter(l => !l.isDeleted)
      .map(lead => {
        const matchedApts = state.appointments.filter(a => !a.isDeleted && doesAppointmentBelongToLead(a, lead));
        const matchedDeals = state.deals.filter(d => !d.isDeleted && doesDealBelongToLead(d, lead, state.appointments));
        const aptSummary = getLeadAppointmentSummary(lead, state.appointments, state.activities, nowMs);
        const srcLabel = SOURCE_LABELS[lead.source] || lead.source || 'Lead';
        const timestamp = lead.lastActivity || lead.dateReceived;
        const isCurrent =
          (lead.status === 'new' || lead.status === 'regular' || lead.status === 'booked' || lead.status === 'dealed') &&
          !(lead.status === 'booked' && (aptSummary.state === 'cancelled' || aptSummary.state === 'no_show'));

        const statusLabelMap: Record<string, string> = {
          new: 'New Lead (<24h)',
          regular: 'Regular Lead',
          booked: 'Booked Meeting',
          cancelled: 'Cancelled Meeting',
          dealed: 'Active Deal',
          won: 'Deal Won',
          lost: 'Deal Lost',
        };

        let categoryLabel = statusLabelMap[lead.status] || 'Lead';
        if (aptSummary.state === 'in_progress' && (lead.status === 'booked' || lead.status === 'new' || lead.status === 'regular')) {
          categoryLabel = 'Meeting In Progress';
        } else if (aptSummary.state === 'rescheduled' && (lead.status === 'booked' || lead.status === 'new' || lead.status === 'regular')) {
          categoryLabel = 'Rescheduled Meeting';
        } else if (aptSummary.state === 'cancelled' && lead.status === 'booked') {
          categoryLabel = 'Cancelled Meeting';
        } else if (aptSummary.state === 'no_show' && lead.status === 'booked') {
          categoryLabel = 'Meeting No-Show';
        }

        const contextParts: string[] = [];
        if (matchedApts.length > 0) {
          contextParts.push(`${matchedApts.length} meeting${matchedApts.length > 1 ? 's' : ''}`);
        }
        if (matchedDeals.length > 0) {
          contextParts.push(`${matchedDeals.length} deal${matchedDeals.length > 1 ? 's' : ''}`);
        }
        const summaryPrefix = contextParts.length > 0 ? `${contextParts.join(' · ')} · ` : '';

        let leadDetail = lead.nextAction || lead.aiSummary || lead.customerIntent || 'Lead profile registered';
        if (aptSummary.state === 'in_progress' && aptSummary.primaryAppointment) {
          leadDetail = `In progress: ${aptSummary.primaryAppointment.type} (${aptSummary.primaryAppointment.date} at ${aptSummary.primaryAppointment.time})`;
        } else if (aptSummary.state === 'rescheduled' && aptSummary.primaryAppointment) {
          leadDetail = `Rescheduled to ${aptSummary.primaryAppointment.date} at ${aptSummary.primaryAppointment.time}`;
        } else if (aptSummary.state === 'cancelled' && aptSummary.primaryAppointment) {
          leadDetail = `Cancelled: ${aptSummary.primaryAppointment.type} (${aptSummary.primaryAppointment.date} at ${aptSummary.primaryAppointment.time})`;
        } else if (aptSummary.state === 'no_show' && aptSummary.primaryAppointment) {
          leadDetail = `No-Show: ${aptSummary.primaryAppointment.type} (${aptSummary.primaryAppointment.date} at ${aptSummary.primaryAppointment.time})`;
        }

        const isFailed =
          lead.status === 'cancelled' ||
          lead.status === 'lost' ||
          (lead.status === 'booked' && (aptSummary.state === 'cancelled' || aptSummary.state === 'no_show'));

        return {
          id: `lead:${lead.id}:${lead.status}:${aptSummary.state}:${aptSummary.primaryAppointment?.date || ''}:${aptSummary.primaryAppointment?.time || ''}:${timestamp}`,
          tab: 'leads' as const,
          kind: 'lead' as const,
          title: lead.name || 'Unnamed Lead',
          phoneLabel: lead.phone || undefined,
          categoryLabel,
          stateType: isFailed ? ('failed' as const) : isCurrent ? ('current' as const) : ('history' as const),
          stateText: `${isCurrent ? 'Current' : 'History'} · ${srcLabel}`,
          detailText: `${summaryPrefix}${leadDetail}`,
          timestamp,
          ts: getSafeTimestamp(timestamp),
          redirectTo: '/leads',
        };
      })
      .sort((a, b) => b.ts - a.ts);
  }, [state.leads, state.appointments, state.deals, state.activities, nowMs]);

  // 2. Meetings page items (Appointments resolved with Name + Phone & live reschedule/cancel state)
  const meetingItems = useMemo<NotificationItem[]>(() => {
    const latestActByAptId = new Map<string, string>();
    for (const act of state.activities) {
      if (act.type !== 'appointment') continue;
      const aptId = typeof act.metadata?.appointmentId === 'string' ? act.metadata.appointmentId : '';
      if (!aptId) continue;
      const prevDate = latestActByAptId.get(aptId);
      if (!prevDate || getSafeTimestamp(act.date) > getSafeTimestamp(prevDate)) {
        latestActByAptId.set(aptId, act.date);
      }
    }

    return state.appointments
      .filter(a => !a.isDeleted)
      .map(apt => {
        const phone = resolveAppointmentPhone(apt, state.leads);
        const dateTimeStr = `${apt.date || ''}T${apt.time || '09:00'}`;
        const effectiveStatus = getEffectiveAppointmentStatus(apt, nowMs);
        const rescheduled = isAppointmentRescheduled(apt, state.activities, nowMs);

        const statusLabel =
          effectiveStatus === 'cancelled'
            ? 'Cancelled'
            : effectiveStatus === 'no_show'
            ? 'No-Show'
            : effectiveStatus === 'completed'
            ? 'Completed'
            : effectiveStatus === 'in_progress'
            ? 'In Progress'
            : rescheduled
            ? 'Rescheduled'
            : 'Booked';

        const categoryPrefix = rescheduled
          ? 'Rescheduled Meeting'
          : effectiveStatus === 'cancelled'
          ? 'Cancelled Meeting'
          : effectiveStatus === 'no_show'
          ? 'No-Show Meeting'
          : effectiveStatus === 'completed'
          ? 'Completed Meeting'
          : effectiveStatus === 'in_progress'
          ? 'Meeting In Progress'
          : 'Meeting Booked';

        const detailPrefix = rescheduled
          ? 'Rescheduled to '
          : effectiveStatus === 'in_progress'
          ? 'In progress since '
          : effectiveStatus === 'cancelled'
          ? 'Cancelled slot: '
          : effectiveStatus === 'no_show'
          ? 'Missed slot: '
          : '';

        const isActive = effectiveStatus === 'upcoming' || effectiveStatus === 'in_progress';
        const changeTimestamp = latestActByAptId.get(apt.id) || apt.updatedAt || apt.createdAt || apt.date;

        return {
          id: `meeting:${apt.id}:${rescheduled ? 'rescheduled' : effectiveStatus}:${apt.date}:${apt.time}`,
          tab: 'meetings' as const,
          kind: 'meeting' as const,
          title: apt.customerName || 'Client',
          phoneLabel: phone || undefined,
          categoryLabel: `${categoryPrefix} · ${apt.type || 'Consultation'}`,
          stateType:
            effectiveStatus === 'cancelled' || effectiveStatus === 'no_show'
              ? ('failed' as const)
              : isActive
              ? ('current' as const)
              : ('history' as const),
          stateText: `${isActive ? 'Current' : 'History'} · ${statusLabel}`,
          detailText: `${detailPrefix}${apt.date} at ${apt.time}${apt.assignedTo ? ` · ${apt.assignedTo}` : ''}`,
          timestamp: changeTimestamp,
          ts: getSafeTimestamp(changeTimestamp) || getSafeTimestamp(dateTimeStr) || getSafeTimestamp(apt.date),
          redirectTo: `/meetings/${effectiveStatus}`,
        };
      })
      .sort((a, b) => b.ts - a.ts);
  }, [state.appointments, state.leads, state.activities, nowMs]);

  // 3. Deals page items (resolved via Name + Phone or linked Appointment)
  const dealItems = useMemo<NotificationItem[]>(() => {
    return state.deals
      .filter(d => !d.isDeleted)
      .map(deal => {
        const phone = resolveDealPhone(deal, state.leads, state.appointments);
        const displayVal = deal.status === 'won' ? deal.contractValue : (deal.potentialValue || deal.contractValue || 0);
        const timestamp = deal.closedDate || deal.followUpDate || deal.createdDate;
        const statusLabel = deal.status === 'won' ? 'Won' : deal.status === 'lost' ? 'Lost' : 'Pending Deal';

        return {
          id: `deal:${deal.id}:${deal.status}:${timestamp}`,
          tab: 'deals' as const,
          kind: 'deal' as const,
          title: deal.customerName || 'Client',
          phoneLabel: phone || undefined,
          categoryLabel: `Deal · $${Number(displayVal).toLocaleString()}`,
          stateType:
            deal.status === 'lost'
              ? ('failed' as const)
              : deal.status === 'pending'
              ? ('current' as const)
              : ('history' as const),
          stateText: `${deal.status === 'pending' ? 'Current' : 'History'} · ${statusLabel}`,
          detailText: deal.aiSummary || (deal.lossReason ? `Lost reason: ${deal.lossReason}` : `Created ${deal.createdDate}`),
          timestamp,
          ts: getSafeTimestamp(timestamp),
          redirectTo: '/deals',
        };
      })
      .sort((a, b) => b.ts - a.ts);
  }, [state.deals, state.leads, state.appointments]);

  // 4. Calls, Messages, Automations & Activity Logs (sourced strictly from actual pages)
  const logItems = useMemo<NotificationItem[]>(() => {
    const items: NotificationItem[] = [];

    state.conversations.forEach(conv => {
      const lastMsg = conv.messages?.[conv.messages.length - 1];
      const timestamp = lastMsg?.date || conv.lastMessageDate;
      items.push({
        id: `conv:${conv.id}:${timestamp}`,
        tab: 'logs',
        kind: 'message',
        title: conv.customerName || 'Contact',
        phoneLabel: conv.customerPhone || lastMsg?.customerPhone || undefined,
        categoryLabel: `${conv.channel === 'sms' ? 'SMS' : 'WhatsApp'} · ${lastMsg?.direction === 'outbound' ? 'Msg Sent' : 'Msg Received'}`,
        stateType: lastMsg?.status === 'failed' ? 'failed' : 'current',
        stateText: lastMsg?.status ? `Current · ${lastMsg.status}` : 'Current · Active Thread',
        detailText: sanitizeProviderText(lastMsg?.content || 'Conversation update'),
        timestamp,
        ts: getSafeTimestamp(timestamp),
        redirectTo: '/leads',
      });
    });

    state.calls.forEach(call => {
      const outcomeLabel = (call.outcome || 'completed').replace(/_/g, ' ');
      const durSeconds = Number(call.duration) || 0;
      const dur = `${Math.floor(durSeconds / 60)}m ${durSeconds % 60}s`;
      const providerLabel = call.provider ? formatProviderLabel(call.provider) : 'Voice Provider';
      items.push({
        id: `call:${call.id}`,
        tab: 'logs',
        kind: 'call',
        title: call.customerName || 'Caller',
        phoneLabel: call.phoneNumber || undefined,
        categoryLabel: `${providerLabel} · ${call.direction === 'inbound' ? 'Inbound' : 'Outbound'}`,
        stateType: call.outcome === 'failed' ? 'failed' : 'history',
        stateText: call.outcome === 'failed' ? 'Failed' : `${outcomeLabel} · ${dur}`,
        detailText: sanitizeProviderText(call.aiSummary || call.nextAction) || `${call.phoneNumber} · ${outcomeLabel}`,
        timestamp: call.date,
        ts: getSafeTimestamp(call.date),
        redirectTo: '/calls',
      });
    });

    state.automations.forEach(auto => {
      const cleanAutoName = sanitizeProviderText(auto.name);
      (auto.recentExecutions || []).forEach(exec => {
        items.push({
          id: `auto:${auto.id}:${exec.id}`,
          tab: 'logs',
          kind: 'automation',
          title: exec.relatedCustomer || cleanAutoName,
          categoryLabel: 'Workflow Automation',
          stateType: exec.status === 'failed' ? 'failed' : 'history',
          stateText: exec.status === 'failed' ? 'Failed' : 'Completed',
          detailText: `${cleanAutoName} · ${sanitizeProviderText(exec.message)}`,
          timestamp: exec.date,
          ts: getSafeTimestamp(exec.date),
          redirectTo: '/automation',
        });
      });
    });

    const latestActIdByAptId = new Map<string, string>();
    const latestActTsByAptId = new Map<string, number>();
    state.activities.forEach(act => {
      if (act.type !== 'appointment') return;
      const aptId = typeof act.metadata?.appointmentId === 'string' ? act.metadata.appointmentId : '';
      if (!aptId) return;
      const ts = getSafeTimestamp(act.date);
      const prevTs = latestActTsByAptId.get(aptId) ?? -1;
      if (ts >= prevTs) {
        latestActTsByAptId.set(aptId, ts);
        latestActIdByAptId.set(aptId, act.id);
      }
    });

    state.activities.forEach(act => {
      const linkedLead = state.leads.find(l => doesActivityBelongToLead(act, l));
      let redirectTo = '/leads';
      if (act.type === 'call') redirectTo = '/calls';
      else if (act.type === 'appointment') redirectTo = '/meetings';
      else if (act.type === 'deal') redirectTo = '/deals';

      const phoneFromMeta = typeof act.metadata?.customerPhone === 'string'
        ? act.metadata.customerPhone
        : linkedLead?.phone;

      let categoryLabel = (act.type || 'activity').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      let stateType: NotificationItem['stateType'] = 'history';
      let stateText = 'Activity Log';

      if (act.type === 'appointment') {
        const aptId = typeof act.metadata?.appointmentId === 'string' ? act.metadata.appointmentId : '';
        const liveApt = aptId ? state.appointments.find(a => a.id === aptId) : undefined;
        const liveEffectiveStatus = liveApt && !liveApt.isDeleted
          ? getEffectiveAppointmentStatus(liveApt, nowMs)
          : undefined;
        const liveRescheduled = liveApt && !liveApt.isDeleted
          ? isAppointmentRescheduled(liveApt, state.activities, nowMs)
          : false;
        const metaAction = typeof act.metadata?.action === 'string' ? act.metadata.action : '';
        const descLower = (act.description || '').toLowerCase();

        const isReschedAct = metaAction === 'rescheduled' || descLower.includes('rescheduled');
        const isCancelAct = metaAction === 'cancelled' || descLower.includes('cancelled');
        const isNoShowAct = metaAction === 'no_show' || descLower.includes('no-show') || descLower.includes('no_show');
        const isCompletedAct = metaAction === 'completed' || descLower.includes('completed');
        const isRemovedAct = metaAction === 'removed' || descLower.includes('removed');

        if (isReschedAct) {
          categoryLabel = 'Appointment Rescheduled';
          if (!liveApt || liveApt.isDeleted) {
            stateType = 'history';
            stateText = 'History · Superseded';
          } else if (liveEffectiveStatus === 'in_progress') {
            stateType = 'current';
            stateText = 'In Progress';
          } else if (liveEffectiveStatus !== 'upcoming') {
            stateType = 'history';
            stateText = `History · Now ${(liveEffectiveStatus || liveApt.status).replace(/_/g, ' ')}`;
          } else {
            stateType = 'current';
            stateText = 'Rescheduled';
          }
        } else if (isCancelAct) {
          categoryLabel = 'Appointment Cancelled';
          stateType = 'failed';
          stateText = 'Cancelled';
        } else if (isNoShowAct) {
          categoryLabel = 'Appointment No-Show';
          stateType = 'failed';
          stateText = 'No-Show';
        } else if (isCompletedAct) {
          categoryLabel = 'Appointment Completed';
          stateType = 'history';
          stateText = 'Completed';
        } else if (isRemovedAct) {
          categoryLabel = 'Appointment Removed';
          stateType = 'failed';
          stateText = 'Removed';
        } else {
          const isSupersededByNewerAct = Boolean(aptId && latestActIdByAptId.get(aptId) && latestActIdByAptId.get(aptId) !== act.id);
          const liveChangedAwayFromInitialBooking = Boolean(
            liveApt && (liveApt.isDeleted || liveEffectiveStatus !== 'upcoming' || liveRescheduled),
          );
          if (isSupersededByNewerAct || liveChangedAwayFromInitialBooking) {
            categoryLabel = liveEffectiveStatus === 'in_progress' && !isSupersededByNewerAct
              ? 'Meeting In Progress'
              : 'Initial Booking (History)';
            stateType = liveEffectiveStatus === 'in_progress' && !isSupersededByNewerAct
              ? 'current'
              : 'history';
            if (!liveApt || liveApt.isDeleted) {
              stateText = 'History · Superseded';
            } else if (liveRescheduled) {
              stateText = 'History · Now Rescheduled';
            } else if (liveEffectiveStatus === 'in_progress') {
              stateText = isSupersededByNewerAct ? 'History · Now In Progress' : 'In Progress';
            } else {
              stateText = `History · Now ${(liveEffectiveStatus || liveApt.status).replace(/_/g, ' ')}`;
            }
          } else {
            categoryLabel = 'Appointment Booked';
            stateType = 'current';
            stateText = 'Booked';
          }
        }
      }

      items.push({
        id: `act:${act.id}`,
        tab: 'logs',
        kind: 'activity',
        title: linkedLead?.name || (typeof act.metadata?.customerName === 'string' ? act.metadata.customerName : 'CRM Activity'),
        phoneLabel: phoneFromMeta || undefined,
        categoryLabel,
        stateType,
        stateText,
        detailText: sanitizeProviderText(act.description),
        timestamp: act.date,
        ts: getSafeTimestamp(act.date),
        redirectTo,
      });
    });

    return items.sort((a, b) => b.ts - a.ts);
  }, [state.conversations, state.calls, state.automations, state.activities, state.leads, state.appointments, nowMs]);

  const allItems = useMemo<NotificationItem[]>(() => {
    return [...leadItems, ...meetingItems, ...dealItems, ...logItems].sort((a, b) => b.ts - a.ts);
  }, [leadItems, meetingItems, dealItems, logItems]);

  const unreadCount = useMemo(() => {
    return allItems.reduce((count, item) => (readIdSet.has(item.id) ? count : count + 1), 0);
  }, [allItems, readIdSet]);

  const visibleItems = useMemo(() => {
    let base: NotificationItem[];
    if (activeTab === 'leads') base = leadItems;
    else if (activeTab === 'meetings') base = meetingItems;
    else if (activeTab === 'deals') base = dealItems;
    else if (activeTab === 'logs') base = logItems;
    else base = allItems;

    if (activeTab !== 'logs' && scope !== 'all') {
      base = base.filter(item =>
        scope === 'current' ? item.stateType === 'current' : item.stateType !== 'current',
      );
    }
    return base;
  }, [activeTab, scope, leadItems, meetingItems, dealItems, logItems, allItems]);

  const markAsRead = useCallback((idsToMark: string[]) => {
    if (idsToMark.length === 0) return;
    setReadIds(prev => {
      const nextSet = new Set(prev);
      let changed = false;
      idsToMark.forEach(id => {
        if (!nextSet.has(id)) {
          nextSet.add(id);
          changed = true;
        }
      });
      if (!changed) return prev;
      const nextArr = Array.from(nextSet).slice(-MAX_STORED_READ_IDS);
      saveReadIds(nextArr);
      return nextArr;
    });
  }, []);

  const handleMarkAllRead = () => {
    markAsRead(allItems.map(i => i.id));
    playSound('interface.buttonSecondary');
  };

  const handleItemClick = (item: NotificationItem) => {
    markAsRead([item.id]);
    playSound('interface.buttonSecondary');
    setOpen(false);
    navigate(item.redirectTo);
  };

  return (
    <div ref={containerRef} className="relative">
      {/* Bell Trigger */}
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          playSound('interface.buttonSecondary');
          setOpen(prev => !prev);
        }}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={open}
        className={`relative w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
          open
            ? 'bg-[#EAF5EF] border-[#087F5B]/40 text-[#075C46]'
            : 'bg-white border-[#E8ECE8] text-[#737B75] hover:bg-[#F5F6F4] hover:text-[#171C19]'
        }`}
        title={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
      >
        <Bell size={17} />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-dot"
            className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#DC2626] ring-2 ring-white"
          />
        )}
      </button>

      {/* Dropdown Popover (portaled to document.body so sticky/transformed page headers never overlap it) */}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Notifications"
            style={{
              top: `${popoverCoords.top}px`,
              right: `${popoverCoords.right}px`,
              maxHeight: `calc(100vh - ${popoverCoords.top + 16}px)`,
            }}
            className="fixed w-[370px] sm:w-[440px] max-w-[calc(100vw-1.5rem)] bg-white rounded-xl border border-[#E8ECE8] shadow-xl z-[70] overflow-hidden flex flex-col"
          >
          {/* Popover Header */}
          <div className="px-4 py-3 border-b border-[#EDF0ED] flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#171C19]">Notifications</h3>
              <p className="text-[11px] text-[#737B75] font-mono tabular-nums">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'} · {allItems.length} total
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-[#075C46] bg-[#EAF5EF] hover:bg-[#087F5B] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <CheckCheck size={13} />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {/* Filter Tabs (sourced strictly from operational CRM pages) */}
          <div className="px-3 py-2 border-b border-[#EDF0ED] bg-[#F5F6F4]/60 space-y-2 shrink-0">
            <div className="flex items-center gap-1 p-0.5 bg-[#F5F6F4] border border-[#E8ECE8] rounded-lg overflow-x-auto scrollbar-none">
              {(
                [
                  { key: 'all', label: 'All', count: allItems.length },
                  { key: 'leads', label: 'Leads', count: leadItems.length },
                  { key: 'meetings', label: 'Meetings', count: meetingItems.length },
                  { key: 'deals', label: 'Deals', count: dealItems.length },
                  { key: 'logs', label: 'Msgs & Calls', count: logItems.length },
                ] as const
              ).map(tab => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    if (activeTab !== tab.key) playSound('interface.tabSelect');
                    setActiveTab(tab.key);
                  }}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 ${
                    activeTab === tab.key
                      ? 'bg-white text-[#171C19] shadow-xs font-semibold'
                      : 'text-[#737B75] hover:text-[#171C19]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono tabular-nums text-[10px] text-[#737B75]">{tab.count}</span>
                </button>
              ))}
            </div>

            {activeTab !== 'logs' && (
              <div className="flex items-center gap-1">
                {(
                  [
                    { key: 'all', label: 'All (Current + History)' },
                    { key: 'current', label: 'Current' },
                    { key: 'history', label: 'History' },
                  ] as const
                ).map(opt => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      if (scope !== opt.key) playSound('interface.tabSelect');
                      setScope(opt.key);
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      scope === opt.key
                        ? 'bg-white text-[#075C46] border border-[#087F5B]/30 font-semibold'
                        : 'text-[#737B75] hover:text-[#171C19]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Notification Items */}
          <div className="flex-1 min-h-0 max-h-[400px] overflow-y-auto divide-y divide-[#EDF0ED]">
            {visibleItems.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <p className="text-xs font-semibold text-[#171C19]">No notifications in this view</p>
                <p className="text-[11px] text-[#737B75] mt-1">
                  Updates from Leads, Meetings, Deals, Calls, and Messages will appear here.
                </p>
              </div>
            ) : (
              visibleItems.map(item => {
                const isUnread = !readIdSet.has(item.id);
                return (
                  <button
                    key={`${activeTab}:${item.id}`}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer flex items-start gap-2.5 group ${
                      isUnread ? 'bg-[#F5F6F4]/55 hover:bg-[#EAF5EF]/35' : 'bg-white hover:bg-[#F5F6F4]/60'
                    }`}
                  >
                    {/* Unread Red Dot */}
                    <span className="mt-1.5 w-2 h-2 shrink-0 flex items-center justify-center">
                      {isUnread && (
                        <span
                          aria-label="Unread"
                          className="w-2 h-2 rounded-full bg-[#DC2626]"
                        />
                      )}
                    </span>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`text-xs truncate transition-colors ${
                            isUnread
                              ? 'font-semibold text-[#171C19] group-hover:text-[#087F5B]'
                              : 'font-medium text-[#525B55] group-hover:text-[#171C19]'
                          }`}
                        >
                          {item.title}
                          {item.phoneLabel ? ` · ${item.phoneLabel}` : ''}
                        </p>
                        <span className="text-[10px] font-mono tabular-nums text-[#737B75] whitespace-nowrap shrink-0">
                          {formatTimeAgo(item.timestamp)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px] text-[#737B75] mt-0.5 flex-wrap">
                        <span className="font-medium text-[#171C19]">{item.categoryLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            item.stateType === 'current'
                              ? 'text-[#075C46] font-medium'
                              : item.stateType === 'failed'
                              ? 'text-[#C44D4D] font-medium'
                              : 'text-[#737B75]'
                          }
                        >
                          {item.stateText}
                        </span>
                      </div>

                      <p className="text-[11px] text-[#737B75] truncate mt-0.5">
                        {item.detailText}
                      </p>
                    </div>

                    <ChevronRight
                      size={14}
                      className="mt-1 text-[#9AA19B] group-hover:text-[#087F5B] group-hover:translate-x-0.5 transition-all shrink-0"
                    />
                  </button>
                );
              })
            )}
          </div>

          {/* Popover Quick Links */}
          <div className="px-4 py-2.5 border-t border-[#EDF0ED] bg-[#F5F6F4]/50 flex items-center justify-between gap-3 text-[11px] shrink-0">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/leads');
              }}
              className="font-medium text-[#075C46] hover:underline cursor-pointer whitespace-nowrap"
            >
              Open Leads →
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/meetings');
              }}
              className="font-medium text-[#075C46] hover:underline cursor-pointer whitespace-nowrap"
            >
              Open Meetings →
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/deals');
              }}
              className="font-medium text-[#075C46] hover:underline cursor-pointer whitespace-nowrap"
            >
              Open Deals →
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('/calls');
              }}
              className="font-medium text-[#737B75] hover:text-[#171C19] cursor-pointer whitespace-nowrap"
            >
              Open Calls →
            </button>
          </div>
        </div>,
          document.body
        )}
    </div>
  );
}
