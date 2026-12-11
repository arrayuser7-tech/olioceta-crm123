import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, ChevronRight } from 'lucide-react';
import { useCRM } from '../context/CRMContext';
import type { Lead, PipelineStage } from '../types';
import { parseLocalDate } from '../utils/dateFilters';
import { formatProviderLabel, sanitizeProviderText } from '../utils/providerLabels';
import { playSound } from '@/services/audio/AudioManager';

const STORAGE_KEY = 'crm_notifications_read_v1';
const MAX_STORED_READ_IDS = 1000;

const STAGE_LABELS: Record<PipelineStage, string> = {
  leads: 'Current Lead',
  contacted: 'Msg Sent',
  responded: 'Responded',
  follow_up: 'Follow-up',
  meeting_booked: 'Meeting Booked',
  deal_won: 'Deal Won',
};

const SOURCE_LABELS: Record<string, string> = {
  meta_ads: 'Meta Ads',
  google_ads: 'Google Ads',
  website: 'Website',
  direct_call: 'Direct Call',
  whatsapp: 'WhatsApp',
  manual: 'Manual',
  referral: 'Referral',
};

type NotificationTab = 'all' | 'leads' | 'contacted' | 'follow_up' | 'logs';
type PipelineScope = 'all' | 'current' | 'history';

interface NotificationItem {
  id: string;
  tab: Exclude<NotificationTab, 'all'>;
  kind: 'lead' | 'call' | 'automation' | 'activity';
  title: string;
  categoryLabel: string;
  stateType: 'current' | 'history' | 'failed';
  stateText: string;
  trailText?: string;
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

function buildLeadNotification(
  lead: Lead,
  targetStage?: 'leads' | 'contacted' | 'follow_up',
): NotificationItem {
  const trail =
    Array.isArray(lead.stageHistory) && lead.stageHistory.length > 0
      ? lead.stageHistory
      : [lead.pipelineStage];
  const trailText = trail.map(s => STAGE_LABELS[s] || s).join(' → ');
  const currentStageLabel = STAGE_LABELS[lead.pipelineStage] || lead.pipelineStage;
  const srcLabel = SOURCE_LABELS[lead.source] || lead.source || 'Lead';
  const timestamp = lead.lastActivity || lead.dateReceived;

  const isCurrentInTarget = targetStage
    ? lead.pipelineStage === targetStage
    : lead.pipelineStage === 'leads' ||
      lead.pipelineStage === 'contacted' ||
      lead.pipelineStage === 'follow_up';

  const stageCategory = targetStage
    ? STAGE_LABELS[targetStage]
    : lead.pipelineStage === 'leads'
    ? 'New Lead'
    : currentStageLabel;

  const stateText = targetStage
    ? isCurrentInTarget
      ? `Current · ${srcLabel}`
      : `History · Now ${currentStageLabel}`
    : isCurrentInTarget
    ? `Current · ${srcLabel}`
    : `History · Now ${currentStageLabel}`;

  const redirectTo =
    targetStage === 'contacted' || targetStage === 'follow_up'
      ? '/pipeline'
      : lead.pipelineStage === 'leads'
      ? '/leads'
      : '/pipeline';

  return {
    id: `lead:${lead.id}:${lead.pipelineStage}:${timestamp}`,
    tab: targetStage || (lead.pipelineStage === 'contacted' ? 'contacted' : lead.pipelineStage === 'follow_up' ? 'follow_up' : 'leads'),
    kind: 'lead',
    title: lead.name || 'Unnamed Lead',
    categoryLabel: stageCategory,
    stateType: isCurrentInTarget ? 'current' : 'history',
    stateText,
    trailText,
    detailText:
      lead.nextAction ||
      lead.aiSummary ||
      lead.customerIntent ||
      `${srcLabel} inquiry`,
    timestamp,
    ts: getSafeTimestamp(timestamp),
    redirectTo,
  };
}

export default function NotificationCenter() {
  const { state } = useCRM();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<NotificationTab>('all');
  const [scope, setScope] = useState<PipelineScope>('all');
  const [readIds, setReadIds] = useState<string[]>(() => loadReadIds());
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const readIdSet = useMemo(() => new Set(readIds), [readIds]);

  // Pipeline buckets (Current + History) matching Pipeline board
  const pipelineBuckets = useMemo(() => {
    const forStage = (stage: 'leads' | 'contacted' | 'follow_up') => {
      const items: NotificationItem[] = [];
      state.leads.forEach(lead => {
        const trail =
          Array.isArray(lead.stageHistory) && lead.stageHistory.length > 0
            ? lead.stageHistory
            : [lead.pipelineStage];
        if (lead.pipelineStage === stage || trail.includes(stage)) {
          items.push(buildLeadNotification(lead, stage));
        }
      });
      return items.sort((a, b) => b.ts - a.ts);
    };

    return {
      leads: forStage('leads'),
      contacted: forStage('contacted'),
      follow_up: forStage('follow_up'),
    };
  }, [state.leads]);

  // Logs & Telemetry items (Voice Provider, Number Provider, Workflow Automation, Activities)
  const logItems = useMemo<NotificationItem[]>(() => {
    const items: NotificationItem[] = [];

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

    state.activities.forEach(act => {
      const linkedLead = state.leads.find(l => l.id === act.leadId);
      let redirectTo = '/leads';
      if (act.type === 'call') redirectTo = '/calls';
      else if (act.type === 'appointment') redirectTo = '/meetings';
      else if (act.type === 'deal') redirectTo = '/deals';
      else if (act.type === 'status_change' || act.type === 'message') redirectTo = '/pipeline';

      items.push({
        id: `act:${act.id}`,
        tab: 'logs',
        kind: 'activity',
        title: linkedLead?.name || 'Pipeline Update',
        categoryLabel: (act.type || 'activity').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
        stateType: 'history',
        stateText: 'Activity Log',
        detailText: sanitizeProviderText(act.description),
        timestamp: act.date,
        ts: getSafeTimestamp(act.date),
        redirectTo,
      });
    });

    return items.sort((a, b) => b.ts - a.ts);
  }, [state.calls, state.automations, state.activities, state.leads]);

  // Unified list across all pipeline leads + logs (used for "All" tab & unread count)
  const allItems = useMemo<NotificationItem[]>(() => {
    const leadItems = state.leads.map(lead => buildLeadNotification(lead));
    return [...leadItems, ...logItems].sort((a, b) => b.ts - a.ts);
  }, [state.leads, logItems]);

  // Unread items count determines whether the header Bell red dot appears
  const unreadCount = useMemo(() => {
    return allItems.reduce((count, item) => (readIdSet.has(item.id) ? count : count + 1), 0);
  }, [allItems, readIdSet]);

  const visibleItems = useMemo(() => {
    let base: NotificationItem[];
    if (activeTab === 'leads') base = pipelineBuckets.leads;
    else if (activeTab === 'contacted') base = pipelineBuckets.contacted;
    else if (activeTab === 'follow_up') base = pipelineBuckets.follow_up;
    else if (activeTab === 'logs') base = logItems;
    else base = allItems;

    if (activeTab !== 'logs' && scope !== 'all') {
      base = base.filter(item =>
        scope === 'current' ? item.stateType === 'current' : item.stateType !== 'current',
      );
    }
    return base;
  }, [activeTab, scope, pipelineBuckets, logItems, allItems]);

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
    // Mark clicked item (and any matching lead stage aliases if needed) as read
    markAsRead([item.id]);
    playSound('interface.buttonSecondary');
    setOpen(false);
    navigate(item.redirectTo);
  };

  return (
    <div ref={containerRef} className="relative">
      {/* Bell Trigger */}
      <button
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

      {/* Dropdown Popover */}
      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 mt-2 w-[370px] sm:w-[440px] max-w-[calc(100vw-1.5rem)] bg-white rounded-xl border border-[#E8ECE8] shadow-xl z-50 overflow-hidden"
        >
          {/* Popover Header */}
          <div className="px-4 py-3 border-b border-[#EDF0ED] flex items-center justify-between gap-3">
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

          {/* Filter Tabs */}
          <div className="px-3 py-2 border-b border-[#EDF0ED] bg-[#F5F6F4]/60 space-y-2">
            <div className="flex items-center gap-1 p-0.5 bg-[#F5F6F4] border border-[#E8ECE8] rounded-lg overflow-x-auto scrollbar-none">
              {(
                [
                  { key: 'all', label: 'All', count: allItems.length },
                  { key: 'leads', label: 'Current Lead', count: pipelineBuckets.leads.length },
                  { key: 'contacted', label: 'Msg Sent', count: pipelineBuckets.contacted.length },
                  { key: 'follow_up', label: 'Follow-up', count: pipelineBuckets.follow_up.length },
                  { key: 'logs', label: 'Calls & Logs', count: logItems.length },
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
          <div className="max-h-[400px] overflow-y-auto divide-y divide-[#EDF0ED]">
            {visibleItems.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <p className="text-xs font-semibold text-[#171C19]">No notifications in this view</p>
                <p className="text-[11px] text-[#737B75] mt-1">
                  New leads, pipeline updates, calls, and workflow logs will appear here.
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

                      {item.trailText && (
                        <p className="text-[10px] text-[#525B55] truncate mt-0.5">
                          {item.trailText}
                        </p>
                      )}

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
          <div className="px-4 py-2.5 border-t border-[#EDF0ED] bg-[#F5F6F4]/50 flex items-center justify-between gap-3 text-[11px]">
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
                navigate('/pipeline');
              }}
              className="font-medium text-[#075C46] hover:underline cursor-pointer whitespace-nowrap"
            >
              Open Pipeline →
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
        </div>
      )}
    </div>
  );
}
