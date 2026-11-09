import { useState, useCallback, useMemo } from 'react';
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
import {
  GripVertical, User, ArrowRight, ChevronDown, BarChart3, TrendingUp,
  Clock, Phone, Calendar, Handshake, CheckCircle2, History, Sparkles,
  MapPin, Check,
} from 'lucide-react';
import { useCRM } from '@/context/CRMContext';
import type { Lead, PipelineStage, Appointment, Deal } from '@/types';

// ─── Stage definitions ───
const STAGES: { key: PipelineStage; label: string; borderColor: string; pillColor: string }[] = [
  { key: 'leads',          label: 'Leads',          borderColor: 'border-t-[#9AA19B]',  pillColor: 'bg-[#F5F6F4] text-[#737B75]' },
  { key: 'contacted',      label: 'Contacted',      borderColor: 'border-t-[#4778A8]',  pillColor: 'bg-[#EEF3F8] text-[#4778A8]' },
  { key: 'responded',      label: 'Responded',      borderColor: 'border-t-[#B7791F]',  pillColor: 'bg-[#FBF4E8] text-[#B7791F]' },
  { key: 'follow_up',      label: 'Follow-up',      borderColor: 'border-t-[#737B75]',  pillColor: 'bg-[#F5F6F4] text-[#171C19]' },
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
  isDragging?: boolean;
  onClick?: () => void;
}

function LeadCardContent({ lead, stageKey, isDragging, onClick }: CardProps) {
  const isCurrent = lead.pipelineStage === stageKey;

  return (
    <div
      onClick={onClick}
      className={`rounded-xl border transition-all cursor-pointer p-3.5 select-none ${
        isDragging
          ? 'shadow-xl rotate-1 scale-102 bg-white border-[#087F5B]'
          : isCurrent
          ? 'bg-white border-[#E8ECE8] shadow-[0_1px_3px_rgba(23,28,25,0.03)] hover:border-[#087F5B]/50'
          : 'bg-[#F5F6F4]/60 border-[#EDF0ED] opacity-75 hover:opacity-100 hover:border-[#E8ECE8]'
      }`}
    >
      <div className="flex items-start gap-2">
        <div className="mt-0.5 text-[#9AA19B] shrink-0 cursor-grab hover:text-[#171C19]" title="Drag card">
          <GripVertical size={14} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1 mb-1">
            <p className="text-xs font-semibold text-[#171C19] truncate">{lead.name}</p>
            {isCurrent ? (
              <span className="text-[10px] font-semibold bg-[#EAF5EF] text-[#075C46] px-1.5 py-0.2 rounded border border-[#087F5B]/20 shrink-0">
                Current
              </span>
            ) : (
              <span className="text-[10px] text-[#737B75] bg-white border border-[#E8ECE8] px-1.5 py-0.2 rounded shrink-0 flex items-center gap-0.5">
                <History size={10} /> History
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            <span className="text-[10px] text-[#737B75] bg-white border border-[#E8ECE8] px-1.5 py-0.2 rounded font-medium">
              {sourceLabel(lead.source)}
            </span>
            <StatusBadge status={lead.temperature} />
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#737B75] pt-1 border-t border-[#EDF0ED]">
            <span className="font-mono text-[10px] text-[#9AA19B]">{relativeTime(lead.lastActivity)}</span>
            {lead.nextAction && (
              <span className="text-[10px] text-[#087F5B] truncate max-w-[120px]" title={lead.nextAction}>
                {lead.nextAction}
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
  onCardClick,
}: {
  lead: Lead;
  stageKey: PipelineStage;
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
        onClick={() => onCardClick(lead)}
      />
    </div>
  );
}

// Droppable Column
function StageColumn({
  stage,
  leads,
  onCardClick,
}: {
  stage: (typeof STAGES)[0];
  leads: Lead[];
  onCardClick: (lead: Lead) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.key });
  const currentCount = leads.filter(l => l.pipelineStage === stage.key).length;

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col min-w-[250px] flex-1 rounded-xl border-t-3 ${stage.borderColor} ${
        isOver ? 'bg-[#EAF5EF]/40 ring-1 ring-[#087F5B]' : 'bg-[#F5F6F4]/50 border border-[#E8ECE8]'
      } transition-colors`}
    >
      <div className="p-3.5 pb-2.5 flex items-center justify-between border-b border-[#EDF0ED]/70">
        <h3 className="text-xs font-semibold text-[#171C19]">{stage.label}</h3>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-mono font-semibold bg-white text-[#171C19] border border-[#E8ECE8] px-2 py-0.5 rounded-full" title="Total present in this stage">
            {leads.length}
          </span>
          {currentCount > 0 && (
            <span className="text-[10px] text-[#087F5B] font-medium" title="Currently at this stage">
              ({currentCount} active)
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2 max-h-[calc(100vh-320px)] scrollbar-thin">
        {leads.length === 0 ? (
          <div className="text-center py-10 text-[#9AA19B] text-xs">
            No contacts in this stage
          </div>
        ) : (
          leads.map(lead => (
            <SortableCard
              key={`${lead.id}:::${stage.key}`}
              lead={lead}
              stageKey={stage.key}
              onCardClick={onCardClick}
            />
          ))
        )}
      </div>
    </div>
  );
}

// ─── Main Pipeline Component ───
export default function Pipeline() {
  const { state, dispatch } = useCRM();
  const [activeDndId, setActiveDndId] = useState<string | null>(null);
  const [mobileStage, setMobileStage] = useState<PipelineStage>('leads');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' } | null>(null);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    })
  );

  // Group leads into each column where they appear
  // A lead appears in stage.key if:
  // 1. pipelineStage === stage.key (current stage)
  // 2. OR stageHistory includes stage.key (historical presence)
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
      const history = lead.stageHistory || [lead.pipelineStage];

      STAGES.forEach(stage => {
        const isCurrent = lead.pipelineStage === stage.key;
        const hasPassed = history.includes(stage.key);

        if (isCurrent || hasPassed) {
          map[stage.key].push(lead);
        }
      });
    });

    return map;
  }, [state.leads]);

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
      setToast({ message: `${lead.name} moved to ${stageLabel}`, type: 'success' });
    },
    [state.leads, dispatch]
  );

  return (
    <div className="space-y-5 pb-8">
      {/* ─── Header ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[#EDF0ED]">
        <div>
          <h2 className="text-xl font-semibold text-[#171C19] tracking-[-0.02em]">
            Sales Pipeline
          </h2>
          <p className="text-xs text-[#737B75] mt-0.5">
            Full customer lifecycle journey. Contacts remain visible across historical stages passed.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-[#737B75] bg-white border border-[#E8ECE8] px-3 py-1.5 rounded-lg shadow-xs font-medium">
            {state.leads.length} Total Unique Leads
          </span>
        </div>
      </div>

      {/* ═══ Desktop Kanban Board ═══ */}
      <div className="hidden lg:block">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="flex gap-3 overflow-x-auto pb-3">
            {STAGES.map(stage => (
              <StageColumn
                key={stage.key}
                stage={stage}
                leads={leadsByStage[stage.key]}
                onCardClick={setSelectedLead}
              />
            ))}
          </div>

          <DragOverlay>
            {activeLead ? (
              <LeadCardContent
                lead={activeLead}
                stageKey={activeStageKey}
                isDragging
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      {/* ═══ Mobile View ═══ */}
      <div className="lg:hidden space-y-3">
        {/* Stage Selector Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {STAGES.map(stage => {
            const count = leadsByStage[stage.key].length;
            const isActive = mobileStage === stage.key;
            return (
              <button
                key={stage.key}
                onClick={() => setMobileStage(stage.key)}
                className={`shrink-0 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#087F5B] text-white shadow-xs'
                    : 'bg-white text-[#737B75] border border-[#E8ECE8]'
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
            <div className="p-8 text-center text-xs text-[#9AA19B] bg-white rounded-xl border border-[#E8ECE8]">
              No contacts present in {STAGES.find(s => s.key === mobileStage)?.label}
            </div>
          ) : (
            leadsByStage[mobileStage].map(lead => {
              const isCurrent = lead.pipelineStage === mobileStage;
              const otherStages = STAGES.filter(s => s.key !== lead.pipelineStage);

              return (
                <div
                  key={`${lead.id}:::${mobileStage}`}
                  onClick={() => setSelectedLead(lead)}
                  className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-xs space-y-3 cursor-pointer"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-semibold text-[#171C19]">{lead.name}</p>
                      <p className="text-xs text-[#737B75]">{sourceLabel(lead.source)} • {lead.phone}</p>
                    </div>
                    {isCurrent ? (
                      <span className="badge bg-[#EAF5EF] text-[#075C46] border border-[#087F5B]/20">Current</span>
                    ) : (
                      <span className="badge bg-[#F5F6F4] text-[#737B75]">History</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#EDF0ED]" onClick={e => e.stopPropagation()}>
                    <StatusBadge status={lead.temperature} />
                    <select
                      value=""
                      onChange={e => {
                        if (e.target.value) {
                          handleMobileMove(lead.id, e.target.value as PipelineStage);
                        }
                      }}
                      className="text-xs bg-[#F5F6F4] border border-[#E8ECE8] rounded-lg px-2 py-1 font-medium text-[#171C19]"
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

      {/* ─── Pipeline Analytics & Velocity Strip ─── */}
      <div className="bg-white rounded-xl border border-[#E8ECE8] p-4 shadow-[0_1px_3px_rgba(23,28,25,0.02)]">
        <div className="flex items-center justify-between pb-3 border-b border-[#EDF0ED]">
          <span className="text-xs font-semibold text-[#171C19] flex items-center gap-1.5">
            <BarChart3 size={15} className="text-[#087F5B]" />
            Pipeline Velocity & Stage Retention
          </span>
          <span className="text-[11px] text-[#737B75]">Average 14.2 days lead-to-won</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-3">
          {STAGES.map((s, idx) => {
            const count = leadsByStage[s.key].length;
            const activeCount = state.leads.filter(l => l.pipelineStage === s.key).length;
            return (
              <div key={s.key} className="p-2.5 rounded-lg bg-[#F5F6F4] border border-[#E8ECE8]">
                <span className="text-[10px] uppercase font-semibold text-[#737B75] block truncate">{s.label}</span>
                <p className="text-lg font-bold font-mono text-[#171C19] mt-0.5">{count}</p>
                <span className="text-[10px] text-[#737B75]">{activeCount} currently active</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* ─── LEAD DETAIL MODAL (Clicking any card in any column) ─── */}
      {selectedLead && (
        <Modal
          open={!!selectedLead}
          onClose={() => setSelectedLead(null)}
          title={`Lead Journey: ${selectedLead.name}`}
          size="xl"
        >
          <div className="space-y-5">
            {/* Contact quick strip */}
            <div className="p-4 rounded-xl bg-[#F5F6F4] border border-[#E8ECE8] flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs text-[#737B75] block">Phone & Email</span>
                <span className="text-sm font-semibold text-[#171C19]">{selectedLead.phone} • {selectedLead.email}</span>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={selectedLead.temperature} />
                <span className="text-xs font-semibold text-[#075C46] bg-[#EAF5EF] border border-[#087F5B]/20 px-2.5 py-1 rounded-full">
                  Current: {selectedLead.pipelineStage.replace('_', ' ').toUpperCase()}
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
                  const history = selectedLead.stageHistory || [selectedLead.pipelineStage];
                  const hasPassed = history.includes(st.key);
                  const isCurrent = selectedLead.pipelineStage === st.key;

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
                  {selectedLead.aiSummary || 'Patient in regular follow-up stage.'}
                </p>
                {selectedLead.customerIntent && (
                  <p className="text-xs text-[#737B75] pt-2 border-t border-[#087F5B]/10">
                    <strong>Declared Intent:</strong> {selectedLead.customerIntent}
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
                      {state.appointments.filter(a => a.leadId === selectedLead.id).length} scheduled
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#EDF0ED]">
                    <span className="text-[#737B75]">Related Deals:</span>
                    <span className="font-medium">
                      {state.deals.filter(d => d.leadId === selectedLead.id).length} recorded
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[#737B75]">Acquisition Source:</span>
                    <span className="font-medium">{sourceLabel(selectedLead.source)}</span>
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
