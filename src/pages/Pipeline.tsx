import { useState, useCallback, useMemo, useRef, useLayoutEffect, type UIEvent, type WheelEvent, type TouchEvent } from 'react';
import {
  DndContext,
  closestCenter,
  DragOverlay,
  useSensor,
  useSensors,
  PointerSensor,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { StatusBadge, Toast, Modal } from '@/components/ui';
import { AnimatedNumber, staggerStyle, rowStaggerStyle } from '@/components/AnimatedNumber';
import {
  GripVertical, History, Check, ArrowRight, Sparkles,
} from 'lucide-react';
import { useCRM } from '@/context/CRMContext';
import type { Appointment, Lead, PipelineStage } from '@/types';
import { playSound } from '@/services/audio/AudioManager';
import {
  doesAppointmentBelongToLead,
  doesDealBelongToLead,
} from '@/utils/entityMatching';
import {
  getEffectiveAppointmentStatus,
  getLeadAppointmentSummary,
  isAppointmentRescheduled,
  type LeadMeetingState,
} from '@/utils/appointmentLifecycle';
import { useReactiveNow } from '@/utils/dateFilters';

// ─── Stage definitions ───
const STAGES: { key: PipelineStage; label: string; borderColor: string; pillColor: string }[] = [
  { key: 'leads',          label: 'Leads',          borderColor: 'border-t-[#737B75]',  pillColor: 'bg-[#F5F6F4] text-[#737B75]' },
  { key: 'contacted',      label: 'Contacted',      borderColor: 'border-t-[#2C6291]',  pillColor: 'bg-[#EEF3F8] text-[#2C6291]' },
  { key: 'responded',      label: 'Responded',      borderColor: 'border-t-[#B7791F]',  pillColor: 'bg-[#FBF4E8] text-[#B7791F]' },
  { key: 'follow_up',      label: 'Follow-up',      borderColor: 'border-t-[#525B55]',  pillColor: 'bg-[#F5F6F4] text-[#171C19]' },
  { key: 'meeting_booked', label: 'Meeting Booked', borderColor: 'border-t-[#087F5B]',  pillColor: 'bg-[#EAF5EF] text-[#075C46]' },
  { key: 'deal_won',       label: 'Deal Won',       borderColor: 'border-t-[#16865D]',  pillColor: 'bg-[#EAF5EF] text-[#087F5B]' },
];

function relativeTime(dateStr: string): string {
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

function sourceLabel(source: string): string {
  const labels: Record<string, string> = {
    meta_ads: 'Meta Ads',
    google_ads: 'Google Ads',
    website: 'Website',
    direct_call: 'Direct Call',
    whatsapp: 'WhatsApp',
    manual: 'Manual',
    referral: 'Referral',
  };
  return labels[source] || source;
}

// ─── Lead Card Component ───
interface CardProps {
  lead: Lead;
  stageKey: PipelineStage;
  meetingState?: LeadMeetingState;
  primaryAppointment?: Appointment | null;
  isDragging?: boolean;
  onClick?: () => void;
}

function getMeetingPillInfo(
  stageKey: PipelineStage,
  meetingState?: LeadMeetingState,
): { label: string; className: string } | null {
  if (!meetingState || meetingState === 'none') return null;
  if (meetingState === 'rescheduled') {
    return {
      label: 'Rescheduled',
      className: 'bg-[#EEF3F8] text-[#2C6291] border border-[#2C6291]/30',
    };
  }
  if (meetingState === 'cancelled') {
    return {
      label: 'Cancelled Meeting',
      className: 'bg-[#FAEEEE] text-[#C44D4D] border border-[#C44D4D]/30',
    };
  }
  if (meetingState === 'no_show') {
    return {
      label: 'No-Show',
      className: 'bg-[#FAEEEE] text-[#C44D4D] border border-[#C44D4D]/30',
    };
  }
  if (meetingState === 'in_progress' && stageKey === 'meeting_booked') {
    return {
      label: 'In Progress',
      className: 'bg-[#FBF4E8] text-[#B7791F] border border-[#B7791F]/30',
    };
  }
  if (meetingState === 'completed' && stageKey === 'meeting_booked') {
    return {
      label: 'Completed',
      className: 'bg-[#EAF5EF] text-[#075C46] border border-[#087F5B]/30',
    };
  }
  if (meetingState === 'booked' && stageKey === 'meeting_booked') {
    return {
      label: 'Booked',
      className: 'bg-[#EAF5EF] text-[#075C46] border border-[#087F5B]/30',
    };
  }
  return null;
}

function getCardNextActionText(
  lead: Lead,
  meetingState?: LeadMeetingState,
  primaryAppointment?: Appointment | null,
): string | undefined {
  if (meetingState === 'in_progress' && primaryAppointment) {
    return `In Progress: ${primaryAppointment.date} ${primaryAppointment.time}`;
  }
  if (meetingState === 'rescheduled' && primaryAppointment) {
    return `Rescheduled: ${primaryAppointment.date} ${primaryAppointment.time}`;
  }
  if (meetingState === 'cancelled' && primaryAppointment) {
    return `Cancelled (${primaryAppointment.date} ${primaryAppointment.time})`;
  }
  if (meetingState === 'no_show' && primaryAppointment) {
    return `No-Show (${primaryAppointment.date} ${primaryAppointment.time})`;
  }
  return lead.nextAction;
}

function LeadCardContent({
  lead,
  stageKey,
  meetingState,
  primaryAppointment,
  isDragging,
  onClick,
}: CardProps) {
  const isCurrent = lead.pipelineStage === stageKey;
  const meetingPill = getMeetingPillInfo(stageKey, meetingState);
  const footerAction = getCardNextActionText(lead, meetingState, primaryAppointment);

  return (
    <div
      onClick={onClick}
      className={`rounded-xl transition-all cursor-pointer p-3.5 select-none ${
        isDragging
          ? 'shadow-2xl rotate-1 scale-102 bg-white border-2 border-[#087F5B]'
          : isCurrent
          ? 'bg-white border-2 border-[#CCD3CC] shadow-xs hover:border-[#087F5B] hover:shadow-md'
          : 'bg-[#F5F6F4]/90 border-2 border-[#D8DDD8] opacity-80 hover:opacity-100 hover:border-[#CCD3CC] hover:shadow-xs'
      }`}
    >
      <div className="flex items-start gap-2">
        <div className="mt-0.5 text-[#737B75] shrink-0 cursor-grab hover:text-[#171C19]" title="Drag opportunity">
          <GripVertical size={14} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1 mb-1">
            <p className="text-xs font-semibold text-[#171C19] truncate">{lead.name}</p>
            {isCurrent ? (
              <span className="text-[10px] font-semibold bg-[#EAF5EF] text-[#075C46] px-1.5 py-0.2 rounded border border-[#087F5B]/30 shrink-0">
                Current
              </span>
            ) : (
              <span className="text-[10px] text-[#737B75] bg-white border border-[#CCD3CC] px-1.5 py-0.2 rounded shrink-0 flex items-center gap-0.5 font-medium">
                <History size={10} /> History
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            <span className="text-[10px] text-[#171C19] bg-[#F5F6F4] border border-[#CCD3CC] px-1.5 py-0.2 rounded font-medium">
              {sourceLabel(lead.source)}
            </span>
            <StatusBadge status={lead.temperature} />
            {meetingPill && (
              <span className={`text-[10px] font-semibold px-1.5 py-0.2 rounded ${meetingPill.className}`}>
                {meetingPill.label}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#737B75] pt-1.5 border-t border-[#CCD3CC]">
            <span className="font-mono text-[10px] text-[#737B75]">{relativeTime(lead.lastActivity)}</span>
            {footerAction && (
              <span
                className={`text-[10px] font-medium truncate max-w-[140px] ${
                  meetingState === 'cancelled' || meetingState === 'no_show'
                    ? 'text-[#C44D4D]'
                    : meetingState === 'in_progress'
                    ? 'text-[#B7791F]'
                    : meetingState === 'rescheduled'
                    ? 'text-[#2C6291]'
                    : 'text-[#087F5B]'
                }`}
                title={footerAction}
              >
                {footerAction}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// Draggable Sortable Card
function SortableCard({
  lead,
  stageKey,
  meetingState,
  primaryAppointment,
  onCardClick,
}: {
  lead: Lead;
  stageKey: PipelineStage;
  meetingState?: LeadMeetingState;
  primaryAppointment?: Appointment | null;
  onCardClick: (lead: Lead) => void;
}) {
  const dndId = `${lead.id}:::${stageKey}`;
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: dndId });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <LeadCardContent
        lead={lead}
        stageKey={stageKey}
        meetingState={meetingState}
        primaryAppointment={primaryAppointment}
        onClick={() => onCardClick(lead)}
      />
    </div>
  );
}

// Droppable Column
function StageColumn({
  stage,
  leads,
  meetingSummaries,
  onCardClick,
  columnIndex,
}: {
  stage: (typeof STAGES)[0];
  leads: Lead[];
  meetingSummaries: Record<string, { state: LeadMeetingState; primaryAppointment: Appointment | null }>;
  onCardClick: (lead: Lead) => void;
  columnIndex: number;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.key });
  const currentCount = leads.filter(l => l.pipelineStage === stage.key).length;

  return (
    <div
      ref={setNodeRef}
      style={staggerStyle(140 + columnIndex * 55, 260)}
      className={`flex flex-col w-[300px] min-w-[300px] shrink-0 rounded-xl border-t-4 ${stage.borderColor} ${
        isOver ? 'bg-[#EAF5EF]/40 ring-2 ring-[#087F5B]' : 'bg-[#F5F6F4]/90 border-2 border-[#CCD3CC]'
      } transition-colors shadow-sm`}
    >
      {/* Sticky Column Header (lead, contacted, meetings, deals...) - stays pinned at top during scroll */}
      <div className="sticky top-0 z-10 bg-white p-3.5 pb-2.5 flex items-center justify-between border-b-2 border-[#CCD3CC] shrink-0 rounded-t-lg shadow-[0_2px_6px_rgba(23,28,25,0.06)]">
        <h3 className="text-xs font-bold text-[#171C19] uppercase tracking-wide">{stage.label}</h3>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-mono font-semibold bg-[#F5F6F4] text-[#171C19] border border-[#CCD3CC] px-2 py-0.5 rounded-full" title="Total present in this stage">
            {leads.length}
          </span>
          {currentCount > 0 && (
            <span className="text-[10px] text-[#087F5B] font-semibold" title="Currently at this stage">
              ({currentCount} active)
            </span>
          )}
        </div>
      </div>

      {/* Cards container: all cards flow naturally down */}
      <div className="flex-1 p-2.5 space-y-2.5 pb-4">
        {leads.length === 0 ? (
          <div className="text-center py-12 text-[#9AA19B] text-xs font-medium">
            No contacts in this stage
          </div>
        ) : (
          leads.map(lead => {
            const summary = meetingSummaries[lead.id];
            return (
              <SortableCard
                key={`${lead.id}:::${stage.key}`}
                lead={lead}
                stageKey={stage.key}
                meetingState={summary?.state}
                primaryAppointment={summary?.primaryAppointment}
                onCardClick={onCardClick}
              />
            );
          })
        )}
      </div>
    </div>
  );
}

// ─── Main Pipeline Component ───
export default function Pipeline() {
  const { state, dispatch } = useCRM();
  const liveNow = useReactiveNow('minute');
  const nowMs = liveNow.getTime();
  const [activeDndId, setActiveDndId] = useState<string | null>(null);
  const [mobileStage, setMobileStage] = useState<PipelineStage>('leads');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' } | null>(null);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [isHeaderHidden, setIsHeaderHidden] = useState(false);
  const [isHeaderFloating, setIsHeaderFloating] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(148);

  const headerRef = useRef<HTMLDivElement | null>(null);
  const headerHeightRef = useRef(148);
  const headerModeRef = useRef<'docked' | 'natural' | 'hidden' | 'floating'>('docked');
  const naturalEaseUntilRef = useRef(0);
  const lastDesktopScrollTopRef = useRef(0);
  const lastMobileScrollTopRef = useRef(0);
  const mobileScrollRef = useRef<HTMLDivElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;

    const updateHeight = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0 && h !== headerHeightRef.current) {
        headerHeightRef.current = h;
        setHeaderHeight(h);
      }
    };

    updateHeight();
    if (!el.style.transform) {
      el.style.transform = 'translate3d(0, 0, 0)';
    }

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateHeight);
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, []);

  const applyHeaderTransform = useCallback(
    (y: number, animate: boolean) => {
      const el = headerRef.current;
      if (!el) return;
      el.style.transition = animate
        ? 'transform 210ms cubic-bezier(0.22, 1, 0.36, 1)'
        : 'none';
      el.style.transform = `translate3d(0, ${y}px, 0)`;
    },
    []
  );

  const revealHeader = useCallback(
    (currentTop: number) => {
      const nextFloating = currentTop > 6;
      if (headerModeRef.current === 'floating' || (headerModeRef.current === 'docked' && !nextFloating)) {
        return;
      }
      headerModeRef.current = nextFloating ? 'floating' : 'docked';
      applyHeaderTransform(0, true);
      setIsHeaderHidden(false);
      setIsHeaderFloating(nextFloating);
    },
    [applyHeaderTransform]
  );

  const handlePipelineScroll = useCallback(
    (e: UIEvent<HTMLDivElement>, lastTopRef: { current: number }) => {
      if (activeDndId) return;

      const currentTop = Math.max(0, e.currentTarget.scrollTop);
      const prevTop = lastTopRef.current;
      const delta = currentTop - prevTop;
      const h = headerHeightRef.current;

      if (currentTop <= 2) {
        lastTopRef.current = currentTop;
        if (headerModeRef.current !== 'docked') {
          headerModeRef.current = 'docked';
          applyHeaderTransform(0, true);
          setIsHeaderHidden(false);
          setIsHeaderFloating(false);
        }
        return;
      }

      // Ignore pure horizontal scrolling or sub-pixel jitter
      if (Math.abs(delta) < 3) return;
      lastTopRef.current = currentTop;

      if (delta > 0) {
        // Scrolling down
        if (currentTop < h) {
          const wasFloating = headerModeRef.current === 'floating';
          if (wasFloating) {
            naturalEaseUntilRef.current = performance.now() + 160;
          }
          const shouldEase = performance.now() < naturalEaseUntilRef.current;
          headerModeRef.current = 'natural';
          applyHeaderTransform(-currentTop, shouldEase);
          setIsHeaderHidden(false);
          setIsHeaderFloating(false);
        } else if (headerModeRef.current !== 'hidden') {
          headerModeRef.current = 'hidden';
          applyHeaderTransform(-(h + 10), true);
          setIsHeaderHidden(true);
          setIsHeaderFloating(false);
        }
      } else {
        // Scrolling up from anywhere reveals the header immediately
        revealHeader(currentTop);
      }
    },
    [activeDndId, applyHeaderTransform, revealHeader]
  );

  const handlePipelineWheel = useCallback(
    (e: WheelEvent<HTMLDivElement>) => {
      if (activeDndId) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;

      if (e.deltaY < -4 && headerModeRef.current !== 'floating' && headerModeRef.current !== 'docked') {
        revealHeader(e.currentTarget.scrollTop);
      }
    },
    [activeDndId, revealHeader]
  );

  const handleMobileTouchStart = useCallback((e: TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  }, []);

  const handleMobileTouchMove = useCallback(
    (e: TouchEvent<HTMLDivElement>) => {
      if (touchStartYRef.current === null) return;
      if (headerModeRef.current === 'floating' || headerModeRef.current === 'docked') return;
      const currentY = e.touches[0]?.clientY;
      if (currentY === undefined) return;
      if (currentY - touchStartYRef.current > 10) {
        revealHeader(e.currentTarget.scrollTop);
      }
    },
    [revealHeader]
  );

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    })
  );

  const meetingSummaries = useMemo(() => {
    const map: Record<string, { state: LeadMeetingState; primaryAppointment: Appointment | null }> = {};
    for (const lead of state.leads) {
      const summary = getLeadAppointmentSummary(lead, state.appointments, state.activities, nowMs);
      map[lead.id] = {
        state: summary.state,
        primaryAppointment: summary.primaryAppointment,
      };
    }
    return map;
  }, [state.leads, state.appointments, state.activities, nowMs]);

  // Group leads into each column where they appear, cross-verified against live Meetings data
  const leadsByStage: Record<PipelineStage, Lead[]> = useMemo(() => {
    const map: Record<PipelineStage, Lead[]> = {
      leads: [],
      contacted: [],
      responded: [],
      follow_up: [],
      meeting_booked: [],
      deal_won: [],
    };

    state.leads.forEach(lead => {
      if (lead.isDeleted) return;
      const history = lead.stageHistory || [lead.pipelineStage];
      const meetingState = meetingSummaries[lead.id]?.state || 'none';
      const hasLiveActiveOrCompletedMeeting =
        meetingState === 'booked' ||
        meetingState === 'in_progress' ||
        meetingState === 'rescheduled' ||
        meetingState === 'completed';
      const onlyCancelledOrNoShow =
        meetingState === 'cancelled' || meetingState === 'no_show';

      STAGES.forEach(stage => {
        if (stage.key === 'meeting_booked') {
          if (onlyCancelledOrNoShow) {
            return;
          }
          if (lead.pipelineStage === 'meeting_booked' || history.includes('meeting_booked') || hasLiveActiveOrCompletedMeeting) {
            map.meeting_booked.push(lead);
          }
          return;
        }

        const isCurrent = lead.pipelineStage === stage.key;
        const hasPassed = history.includes(stage.key);
        const movedToFollowUpAfterCancel = stage.key === 'follow_up' && onlyCancelledOrNoShow && lead.pipelineStage !== 'deal_won';

        if (isCurrent || hasPassed || movedToFollowUpAfterCancel) {
          map[stage.key].push(lead);
        }
      });
    });

    return map;
  }, [state.leads, meetingSummaries]);

  const avgLeadToWonDays = useMemo(() => {
    const wonDeals = state.deals.filter(d => !d.isDeleted && d.status === 'won');
    const durations: number[] = [];
    for (const deal of wonDeals) {
      const lead = state.leads.find(
        l => !l.isDeleted && doesDealBelongToLead(deal, l, state.appointments)
      );
      if (!lead) continue;
      const startMs = new Date(lead.dateReceived).getTime();
      const endMs = new Date(deal.closedDate || deal.createdDate).getTime();
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
        durations.push((endMs - startMs) / (1000 * 60 * 60 * 24));
      }
    }
    if (durations.length === 0) return 0;
    return Number((durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(1));
  }, [state.deals, state.leads, state.appointments]);

  const activeSelectedLead = useMemo(() => {
    if (!selectedLead) return null;
    const live = state.leads.find(l => l.id === selectedLead.id);
    if (!live || live.isDeleted) return null;
    return live;
  }, [selectedLead, state.leads]);

  const activeLead = useMemo(() => {
    if (!activeDndId) return null;
    const leadId = activeDndId.split(':::')[0];
    return state.leads.find(l => l.id === leadId) || null;
  }, [activeDndId, state.leads]);

  const activeStageKey = useMemo(() => {
    if (!activeDndId) return 'leads' as PipelineStage;
    return (activeDndId.split(':::')[1] as PipelineStage) || 'leads';
  }, [activeDndId]);

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveDndId(event.active.id as string);
  }, []);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      setActiveDndId(null);
      const { active, over } = event;
      if (!over) return;

      const fullActiveId = active.id as string;
      const leadId = fullActiveId.split(':::')[0];
      const overId = over.id as string;

      let targetStage: PipelineStage | null = null;

      // Check if dropped directly on a column
      if (STAGES.some(s => s.key === overId)) {
        targetStage = overId as PipelineStage;
      } else if (overId.includes(':::')) {
        // Dropped over a card in a column
        targetStage = overId.split(':::')[1] as PipelineStage;
      }

      if (!targetStage) return;

      const currentLead = state.leads.find(l => l.id === leadId);
      if (!currentLead || currentLead.pipelineStage === targetStage) return;

      const stageLabel = STAGES.find(s => s.key === targetStage)?.label || targetStage;

      // Update lead stage and preserve history
      dispatch({ type: 'UPDATE_LEAD_STAGE', id: leadId, stage: targetStage });
      playSound(targetStage === 'deal_won' ? 'pipeline.dealWon' : 'pipeline.drop');
      setToast({ message: `${currentLead.name} progressed to ${stageLabel}`, type: 'success' });
    },
    [state.leads, dispatch]
  );

  const handleMobileMove = useCallback(
    (leadId: string, stage: PipelineStage) => {
      const lead = state.leads.find(l => l.id === leadId);
      if (!lead || lead.pipelineStage === stage) return;

      const stageLabel = STAGES.find(s => s.key === stage)?.label || stage;
      dispatch({ type: 'UPDATE_LEAD_STAGE', id: leadId, stage });
      playSound(stage === 'deal_won' ? 'pipeline.dealWon' : 'pipeline.drop');
      setToast({ message: `${lead.name} moved to ${stageLabel}`, type: 'success' });
    },
    [state.leads, dispatch]
  );

  return (
    <div className="relative flex-1 min-h-0 h-full w-full overflow-hidden">
      {/* ─── GPU-Composited Scroll-Direction Header (zero board reflow on scroll) ─── */}
      <div
        ref={headerRef}
        className={`absolute top-0 left-0 right-0 z-20 bg-[#F5F6F4] pb-3 will-change-transform ${
          isHeaderHidden ? 'pointer-events-none' : 'pointer-events-auto'
        } ${
          isHeaderFloating
            ? 'shadow-[0_8px_20px_-8px_rgba(23,28,25,0.14)] border-b border-[#CCD3CC]/70'
            : ''
        }`}
        aria-hidden={isHeaderHidden}
      >
        <div className="space-y-2">
        {/* Title Row */}
        <div className="flex items-center justify-between gap-3" style={staggerStyle(0, 250)}>
          <div>
            <h2 className="text-xl font-semibold text-[#171C19] tracking-[-0.02em]">
              Sales Pipeline
            </h2>
            <p className="text-xs text-[#737B75] mt-0.5 hidden sm:block">
              Full customer lifecycle journey. Contacts remain visible across historical stages passed.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-[#737B75] bg-white border border-[#CCD3CC] px-3 py-1.5 rounded-lg shadow-xs font-medium">
              <AnimatedNumber value={state.leads.length} delay={60} duration={400} /> Total Unique Leads
            </span>
          </div>
        </div>

        {/* Header Analytics Strip (6 stat tiles + lead-to-won velocity right-aligned) */}
        <div
          className="bg-white rounded-xl border-2 border-[#CCD3CC] px-3 py-2 shadow-xs min-h-[72px] max-h-[88px] flex items-center justify-between gap-3 overflow-x-auto scrollbar-thin"
          style={staggerStyle(55, 250)}
        >
          <div className="flex items-center gap-2.5 shrink-0 flex-nowrap">
            {STAGES.map((s, idx) => {
              const count = leadsByStage[s.key].length;
              const activeCount = state.leads.filter(l => l.pipelineStage === s.key).length;
              return (
                <div
                  key={s.key}
                  style={staggerStyle(80 + idx * 40, 240)}
                  className="px-3 py-1.5 rounded-lg bg-[#F5F6F4] border border-[#CCD3CC] shrink-0 min-w-[125px] flex flex-col justify-center"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase font-semibold text-[#737B75] tracking-wider truncate">
                      {s.label}
                    </span>
                    <span className="text-[10px] text-[#737B75] shrink-0 font-normal">
                      {activeCount} active
                    </span>
                  </div>
                  <p className="text-base font-bold font-mono text-[#171C19] leading-tight mt-0.5">
                    <AnimatedNumber value={count} delay={95 + idx * 40} duration={400} />
                  </p>
                </div>
              );
            })}
          </div>

          <div className="shrink-0 pl-3 border-l border-[#CCD3CC] text-right flex flex-col justify-center" style={staggerStyle(330, 240)}>
            <span className="text-[10px] font-semibold text-[#737B75] uppercase tracking-wider block">
              Average lead-to-won
            </span>
            <span className="text-sm font-bold text-[#087F5B] font-mono whitespace-nowrap">
              <AnimatedNumber value={avgLeadToWonDays} delay={345} duration={420} formatter={(v) => `${v.toFixed(1)} days`} />
            </span>
          </div>
        </div>
        </div>
      </div>

      {/* ═══ Desktop Kanban Board (Fills 100% space, never resizes during header transition) ═══ */}
      <div className="hidden lg:flex h-full w-full overflow-hidden">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          {/* Outer scroll container: unified scroll for the entire pipeline */}
          <div
            onScroll={e => handlePipelineScroll(e, lastDesktopScrollTopRef)}
            onWheel={handlePipelineWheel}
            className="w-full h-full overflow-auto pb-4 scrollbar-thin"
          >
            {/* Inner flex container: top padding reserves header space at scrollTop=0 with zero layout shift */}
            <div
              style={{ paddingTop: headerHeight }}
              className="inline-flex gap-3.5 min-w-full min-h-full items-stretch pb-6"
            >
              {STAGES.map((stage, idx) => (
                <StageColumn
                  key={stage.key}
                  stage={stage}
                  leads={leadsByStage[stage.key]}
                  meetingSummaries={meetingSummaries}
                  onCardClick={setSelectedLead}
                  columnIndex={idx}
                />
              ))}
            </div>
          </div>

          <DragOverlay zIndex={50}>
            {activeLead ? (
              <LeadCardContent
                lead={activeLead}
                stageKey={activeStageKey}
                meetingState={meetingSummaries[activeLead.id]?.state}
                primaryAppointment={meetingSummaries[activeLead.id]?.primaryAppointment}
                isDragging
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      {/* ═══ Mobile View ═══ */}
      <div className="lg:hidden h-full w-full overflow-hidden">
        <div
          ref={mobileScrollRef}
          onScroll={e => handlePipelineScroll(e, lastMobileScrollTopRef)}
          onWheel={handlePipelineWheel}
          onTouchStart={handleMobileTouchStart}
          onTouchMove={handleMobileTouchMove}
          className="w-full h-full overflow-y-auto pb-4"
        >
          <div style={{ paddingTop: headerHeight }} className="space-y-2.5">
            {/* Stage Selector Tabs (sticks to top once header scrolls off) */}
            <div className="sticky top-0 z-10 bg-[#F5F6F4] flex gap-1.5 overflow-x-auto pb-2 pt-0.5 scrollbar-none">
              {STAGES.map(stage => {
                const count = leadsByStage[stage.key].length;
                const isActive = mobileStage === stage.key;
                return (
                  <button
                    key={stage.key}
                    onClick={() => {
                      if (mobileStage !== stage.key) playSound('interface.tabSelect');
                      setMobileStage(stage.key);
                      lastMobileScrollTopRef.current = 0;
                      if (mobileScrollRef.current) mobileScrollRef.current.scrollTop = 0;
                      revealHeader(0);
                    }}
                    className={`shrink-0 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#087F5B] text-white shadow-xs'
                        : 'bg-white text-[#737B75] border-2 border-[#CCD3CC]'
                    }`}
                  >
                    {stage.label} ({count})
                  </button>
                );
              })}
            </div>

            {/* Mobile Stage Cards */}
            <div className="space-y-2.5">
          {leadsByStage[mobileStage].length === 0 ? (
            <div className="p-8 text-center text-xs text-[#9AA19B] bg-white rounded-xl border-2 border-[#CCD3CC]">
              No contacts present in {STAGES.find(s => s.key === mobileStage)?.label}
            </div>
          ) : (
            leadsByStage[mobileStage].map((lead, idx) => {
              const isCurrent = lead.pipelineStage === mobileStage;
              const otherStages = STAGES.filter(s => s.key !== lead.pipelineStage);
              const meetingSummary = meetingSummaries[lead.id];
              const mobilePill = getMeetingPillInfo(mobileStage, meetingSummary?.state);

              return (
                <div
                  key={`${lead.id}:::${mobileStage}`}
                  onClick={() => setSelectedLead(lead)}
                  style={rowStaggerStyle(idx, 140, 26, 10, 220)}
                  className="bg-white rounded-xl border-2 border-[#CCD3CC] p-4 shadow-xs space-y-3 cursor-pointer hover:border-[#087F5B] transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#171C19]">{lead.name}</p>
                      <p className="text-xs text-[#737B75]">{sourceLabel(lead.source)} • {lead.phone}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {mobilePill && (
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${mobilePill.className}`}>
                          {mobilePill.label}
                        </span>
                      )}
                      {isCurrent ? (
                        <span className="badge bg-[#EAF5EF] text-[#075C46] border border-[#087F5B]/30 font-semibold">Current</span>
                      ) : (
                        <span className="badge bg-[#F5F6F4] text-[#737B75] border border-[#CCD3CC]">History</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#CCD3CC]" onClick={e => e.stopPropagation()}>
                    <StatusBadge status={lead.temperature} />
                    <select
                      value=""
                      onChange={e => {
                        if (e.target.value) {
                          handleMobileMove(lead.id, e.target.value as PipelineStage);
                        }
                      }}
                      className="text-xs bg-[#F5F6F4] border border-[#CCD3CC] rounded-lg px-2 py-1 font-medium text-[#171C19]"
                    >
                      <option value="">Move to stage...</option>
                      {otherStages.map(s => (
                        <option key={s.key} value={s.key}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })
          )}
            </div>
          </div>
        </div>
      </div>

      {/* ─── LEAD DETAIL MODAL (Clicking any card in any column) ─── */}
      {activeSelectedLead && (
        <Modal
          open={!!activeSelectedLead}
          onClose={() => setSelectedLead(null)}
          title={`Lead Journey: ${activeSelectedLead.name}`}
          size="xl"
        >
          <div className="space-y-5">
            {/* Contact quick strip */}
            <div className="p-4 rounded-xl bg-[#F5F6F4] border border-[#E8ECE8] flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs text-[#737B75] block">Phone & Email</span>
                <span className="text-sm font-semibold text-[#171C19]">
                  {[activeSelectedLead.phone, activeSelectedLead.email].filter(Boolean).join(' • ') || 'No contact info'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={activeSelectedLead.temperature} />
                <span className="text-xs font-semibold text-[#075C46] bg-[#EAF5EF] border border-[#087F5B]/20 px-2.5 py-1 rounded-full">
                  Current: {(activeSelectedLead.pipelineStage || 'leads').replace(/_/g, ' ').toUpperCase()}
                </span>
              </div>
            </div>

            {/* Complete Stage History Journey */}
            <div className="border border-[#E8ECE8] rounded-xl p-4 bg-white">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#737B75] block mb-3">
                Lifecycle Journey Passed Through
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {STAGES.map((st, i) => {
                  const history = activeSelectedLead.stageHistory || [activeSelectedLead.pipelineStage];
                  const hasPassed = history.includes(st.key);
                  const isCurrent = activeSelectedLead.pipelineStage === st.key;

                  return (
                    <div key={st.key} className="flex items-center gap-1.5">
                      <div
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 border ${
                          isCurrent
                            ? 'bg-[#087F5B] text-white border-[#087F5B] shadow-xs'
                            : hasPassed
                            ? 'bg-[#EAF5EF] text-[#075C46] border-[#087F5B]/30'
                            : 'bg-[#F5F6F4] text-[#9AA19B] border-[#EDF0ED]'
                        }`}
                      >
                        {hasPassed && <Check size={12} />}
                        <span>{st.label}</span>
                      </div>
                      {i < STAGES.length - 1 && <ArrowRight size={12} className="text-[#9AA19B]" />}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* AI Insights & Timeline */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#EAF5EF]/40 border border-[#087F5B]/20 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#075C46] uppercase">
                  <Sparkles size={13} />
                  <span>AI Summary & Stated Intent</span>
                </div>
                <p className="text-xs text-[#171C19] leading-relaxed">
                  {activeSelectedLead.aiSummary || 'Patient in regular follow-up stage.'}
                </p>
                {activeSelectedLead.customerIntent && (
                  <p className="text-xs text-[#737B75] pt-2 border-t border-[#087F5B]/10">
                    <strong>Declared Intent:</strong> {activeSelectedLead.customerIntent}
                  </p>
                )}
              </div>

              {/* Linked Appointments / Deals */}
              <div className="p-4 rounded-xl border border-[#E8ECE8] space-y-2">
                <span className="text-xs font-semibold text-[#737B75] uppercase block">
                  Associated Operations
                </span>
                <div className="space-y-1.5 text-xs text-[#171C19]">
                  <div className="flex justify-between py-1 border-b border-[#EDF0ED]">
                    <span className="text-[#737B75]">Appointments:</span>
                    <span className="font-medium">
                      {state.appointments.filter(a => !a.isDeleted && doesAppointmentBelongToLead(a, activeSelectedLead)).length} recorded
                    </span>
                  </div>
                  {state.appointments
                    .filter(a => !a.isDeleted && doesAppointmentBelongToLead(a, activeSelectedLead))
                    .slice(0, 3)
                    .map(apt => {
                      const effectiveStatus = getEffectiveAppointmentStatus(apt, nowMs);
                      const resched = isAppointmentRescheduled(apt, state.activities, nowMs);
                      return (
                        <div key={apt.id} className="flex items-center justify-between gap-2 text-[11px] bg-[#F5F6F4] px-2.5 py-1.5 rounded-lg border border-[#E8ECE8]">
                          <span className="truncate font-medium">
                            {apt.type} · {apt.date} {apt.time}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 capitalize ${
                            effectiveStatus === 'cancelled' || effectiveStatus === 'no_show'
                              ? 'bg-[#FAEEEE] text-[#C44D4D]'
                              : effectiveStatus === 'in_progress'
                              ? 'bg-[#FBF4E8] text-[#B7791F]'
                              : resched
                              ? 'bg-[#EEF3F8] text-[#2C6291]'
                              : 'bg-[#EAF5EF] text-[#075C46]'
                          }`}>
                            {resched ? 'Rescheduled' : effectiveStatus.replace(/_/g, ' ')}
                          </span>
                        </div>
                      );
                    })}
                  <div className="flex justify-between py-1 border-b border-[#EDF0ED]">
                    <span className="text-[#737B75]">Related Deals:</span>
                    <span className="font-medium">
                      {state.deals.filter(d => !d.isDeleted && doesDealBelongToLead(d, activeSelectedLead, state.appointments)).length} recorded
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[#737B75]">Acquisition Source:</span>
                    <span className="font-medium">{sourceLabel(activeSelectedLead.source)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#EDF0ED]">
              <button
                onClick={() => setSelectedLead(null)}
                className="btn-secondary text-xs py-2 px-4"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}
