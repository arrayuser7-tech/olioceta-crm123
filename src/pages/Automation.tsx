import React, { useState } from 'react';
import { useCRM } from '@/context/CRMContext';
import {
  StatusBadge,
  Modal,
  KPICard,
} from '@/components/ui';
import { AnimatedNumber, staggerStyle } from '@/components/AnimatedNumber';
import { sanitizeProviderText } from '@/utils/providerLabels';
import {
  Zap,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Activity,
  ArrowRight,
  Info,
  Radio,
  Send,
  Target,
} from 'lucide-react';
import type { Automation } from '@/types';

// Tailored configuration specifications for each automation
const AUTOMATION_SPECS: Record<string, {
  trigger: string;
  action: string;
  channel: string;
  timing: string;
  target: string;
  integration: string;
}> = {
  'auto-001': {
    trigger: 'New lead form submitted from Meta Ads or Website',
    action: 'Initiates automated AI conversational qualification phone call',
    channel: 'AI Voice Telephony (Outbound)',
    timing: 'Instant (within 5 minutes of submission)',
    target: 'New prospective client inquiries',
    integration: 'Workflow automation webhook + Voice provider orchestration',
  },
  'auto-002': {
    trigger: 'Incoming phone call placed to business phone line',
    action: 'Answers questions, handles FAQs, qualifies intent, and schedules consultations',
    channel: 'Telephony & AI Voice Agent (Inbound)',
    timing: 'Real-time (24/7 continuous availability)',
    target: 'All inbound callers & client inquiries',
    integration: 'Number provider gateway + Voice provider conversational engine',
  },
  'auto-003': {
    trigger: 'Unanswered or missed telephone call to the business',
    action: 'Sends instant WhatsApp message offering immediate callback or booking link',
    channel: 'Messaging Provider API',
    timing: 'Immediate (within 60 seconds of missed call)',
    target: 'Missed callers with valid mobile numbers',
    integration: 'Workflow automation + Messaging provider API',
  },
  'auto-004': {
    trigger: 'Confirmed appointment scheduled in calendar',
    action: 'Dispatches reminder notifications and preparation details',
    channel: 'Multi-channel (SMS & WhatsApp)',
    timing: '24 hours and 2 hours prior to scheduled start time',
    target: 'Clients with upcoming scheduled appointments',
    integration: 'Calendar webhook + Number & Messaging providers',
  },
  'auto-005': {
    trigger: 'Prospect has not responded within 48 hours of initial touchpoint',
    action: 'Sends helpful follow-up message with booking availability and information',
    channel: 'WhatsApp & SMS',
    timing: '48 hours following first outreach',
    target: 'Unresponsive prospective clients',
    integration: 'Workflow automation scheduler',
  },
  'auto-006': {
    trigger: 'Appointment marked as completed in CRM',
    action: 'Sends personalized thank-you message with direct review link',
    channel: 'SMS & WhatsApp',
    timing: '2 hours post consultation completion',
    target: 'Satisfied clients with completed appointments',
    integration: 'Workflow automation + Review link trigger',
  },
};

export default function Automation() {
  const { state } = useCRM();

  const [selectedAutomation, setSelectedAutomation] = useState<Automation | null>(null);

  // Compute aggregate statistics (without failed executions metrics)
  const totalExecs = state.automations.reduce((sum, a) => sum + a.totalExecutions, 0);
  const totalSuccess = state.automations.reduce((sum, a) => sum + a.successfulExecutions, 0);
  const overallSuccessRate = totalExecs > 0 ? ((totalSuccess / totalExecs) * 100).toFixed(1) : '100';

  const selectedSpec = selectedAutomation
    ? AUTOMATION_SPECS[selectedAutomation.id] || {
        trigger: 'System event trigger',
        action: selectedAutomation.description,
        channel: 'Automated Cloud Protocol',
        timing: 'Real-time on trigger',
        target: 'Active CRM contacts',
        integration: 'Cloud workflow engine',
      }
    : null;

  const activeCount = state.automations.filter(a => a.status === 'active').length;
  const overallSuccessRateNum = totalExecs > 0 ? Number(((totalSuccess / totalExecs) * 100).toFixed(1)) : 100;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4" style={staggerStyle(0, 260)}>
        <div>
          <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Automation Health & Monitoring</h2>
          <p className="text-sm text-surface-500 mt-0.5">
            Operational dashboard tracking external workflow performance and reliability
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-100 border border-surface-200 text-xs text-surface-600 font-medium">
          <ShieldCheck size={14} className="text-success-600" />
          <span>All External Orchestrations Active</span>
        </div>
      </div>

      {/* KPIs — Positive Operational Metrics Only */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          title="Total Workflow Triggers"
          value={<AnimatedNumber value={totalExecs} delay={85} duration={460} />}
          subtitle="Past 30 days across all automations"
          icon={<Zap size={20} />}
          style={staggerStyle(70, 250)}
        />
        <KPICard
          title="Successful Executions"
          value={<AnimatedNumber value={totalSuccess} delay={135} duration={460} />}
          subtitle="Completed automated actions"
          icon={<CheckCircle2 size={20} />}
          className="border-success-200 bg-success-50/20"
          style={staggerStyle(120, 250)}
        />
        <KPICard
          title="System Reliability"
          value={
            <AnimatedNumber
              value={overallSuccessRateNum}
              delay={185}
              duration={440}
              formatter={(v) => `${v.toFixed(1)}%`}
            />
          }
          subtitle="Uptime and delivery accuracy"
          icon={<ShieldCheck size={20} />}
          className="border-primary-200 bg-primary-50/20"
          style={staggerStyle(170, 250)}
        />
        <KPICard
          title="Active Automations"
          value={<AnimatedNumber value={activeCount} delay={235} duration={400} />}
          subtitle="Monitored 24/7 in real-time"
          icon={<Activity size={20} />}
          style={staggerStyle(220, 250)}
        />
      </div>

      {/* Notice Banner: Monitoring Only */}
      <div
        className="p-4 rounded-2xl bg-primary-50/60 border border-primary-100 flex items-start gap-3"
        style={staggerStyle(265, 250)}
      >
        <Info size={18} className="text-primary-600 flex-shrink-0 mt-0.5" />
        <div className="text-xs text-primary-900 leading-relaxed">
          <strong>Read-Only Operational View:</strong> Workflows run securely on dedicated managed cloud infrastructure. To prevent accidental disruption to automated lead responses or telephony routing, workflows and AI prompt parameters are managed by your technical operations team.
        </div>
      </div>

      {/* Automations Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {state.automations.map((auto, idx) => {
          const successPct = auto.totalExecutions > 0
            ? Math.round((auto.successfulExecutions / auto.totalExecutions) * 100)
            : 100;

          return (
            <div
              key={auto.id}
              onClick={() => setSelectedAutomation(auto)}
              style={staggerStyle(300 + idx * 50, 250)}
              className="card hover:border-primary-300 transition-all cursor-pointer shadow-xs space-y-4"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-surface-900">{sanitizeProviderText(auto.name)}</h4>
                  <p className="text-xs text-surface-500 mt-1 line-clamp-2 leading-relaxed">
                    {sanitizeProviderText(auto.description)}
                  </p>
                </div>
                <StatusBadge status={auto.status} />
              </div>

              {/* Stats Bar without failed executions */}
              <div className="p-3 rounded-xl bg-surface-50 border border-surface-100 grid grid-cols-2 gap-2 text-center">
                <div>
                  <span className="text-[10px] text-surface-400 block uppercase font-medium">Total Triggers</span>
                  <span className="text-xs font-bold text-surface-800 font-mono">
                    <AnimatedNumber value={auto.totalExecutions} delay={320 + idx * 50} duration={420} />
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-surface-400 block uppercase font-medium">Successful</span>
                  <span className="text-xs font-bold text-success-600 font-mono">
                    <AnimatedNumber value={auto.successfulExecutions} delay={320 + idx * 50} duration={420} />
                  </span>
                </div>
              </div>

              {/* Reliability Progress */}
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-surface-500">Reliability</span>
                  <span className="font-semibold text-surface-800">{successPct}%</span>
                </div>
                <div className="h-1.5 w-full bg-surface-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary-600 rounded-full"
                    style={{ width: `${successPct}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-surface-400 pt-2 border-t border-surface-100">
                <span>Last run: {auto.lastRun ? new Date(auto.lastRun).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent'}</span>
                <span className="text-primary-600 font-medium flex items-center gap-1 hover:underline">
                  View Details <ArrowRight size={12} />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Automation Detail Modal with Detailed Specifications (No raw logs or executions) */}
      {selectedAutomation && selectedSpec && (
        <Modal
          open={!!selectedAutomation}
          onClose={() => setSelectedAutomation(null)}
          title={`Automation: ${sanitizeProviderText(selectedAutomation.name)}`}
          size="lg"
        >
          <div className="space-y-5">
            {/* Engine & Status Banner */}
            <div className="p-4 rounded-xl bg-surface-50 border border-surface-200 flex justify-between items-center">
              <div>
                <span className="text-xs text-surface-400 block font-medium">Managed Workflow Engine</span>
                <span className="text-sm font-semibold text-surface-900">
                  {selectedSpec.integration}
                </span>
              </div>
              <StatusBadge status={selectedAutomation.status} />
            </div>

            {/* Description */}
            <div className="text-xs text-surface-700 leading-relaxed p-3.5 bg-primary-50/40 border border-primary-100 rounded-xl">
              <span className="font-semibold text-primary-900 block mb-0.5">Workflow Purpose</span>
              {sanitizeProviderText(selectedAutomation.description)}
            </div>

            {/* Technical & Operational Specifications */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-surface-700 uppercase tracking-wider">
                Automation Configuration Details
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {/* Trigger */}
                <div className="p-3 bg-white border border-surface-200 rounded-xl space-y-1">
                  <span className="text-[11px] font-semibold text-surface-500 flex items-center gap-1.5">
                    <Radio size={13} className="text-primary-600" />
                    Trigger Condition
                  </span>
                  <p className="text-surface-900 font-medium leading-snug">
                    {selectedSpec.trigger}
                  </p>
                </div>

                {/* Action */}
                <div className="p-3 bg-white border border-surface-200 rounded-xl space-y-1">
                  <span className="text-[11px] font-semibold text-surface-500 flex items-center gap-1.5">
                    <Zap size={13} className="text-amber-500" />
                    Executed Action
                  </span>
                  <p className="text-surface-900 font-medium leading-snug">
                    {selectedSpec.action}
                  </p>
                </div>

                {/* Channel */}
                <div className="p-3 bg-white border border-surface-200 rounded-xl space-y-1">
                  <span className="text-[11px] font-semibold text-surface-500 flex items-center gap-1.5">
                    <Send size={13} className="text-blue-500" />
                    Channel & Protocol
                  </span>
                  <p className="text-surface-900 font-medium leading-snug">
                    {selectedSpec.channel}
                  </p>
                </div>

                {/* Timing */}
                <div className="p-3 bg-white border border-surface-200 rounded-xl space-y-1">
                  <span className="text-[11px] font-semibold text-surface-500 flex items-center gap-1.5">
                    <Clock size={13} className="text-purple-500" />
                    Execution Timing
                  </span>
                  <p className="text-surface-900 font-medium leading-snug">
                    {selectedSpec.timing}
                  </p>
                </div>

                {/* Target Audience */}
                <div className="p-3 bg-white border border-surface-200 rounded-xl space-y-1">
                  <span className="text-[11px] font-semibold text-surface-500 flex items-center gap-1.5">
                    <Target size={13} className="text-emerald-600" />
                    Target Audience
                  </span>
                  <p className="text-surface-900 font-medium leading-snug">
                    {selectedSpec.target}
                  </p>
                </div>

                {/* Reliability Summary */}
                <div className="p-3 bg-white border border-surface-200 rounded-xl space-y-1">
                  <span className="text-[11px] font-semibold text-surface-500 flex items-center gap-1.5">
                    <ShieldCheck size={13} className="text-success-600" />
                    Operational Health
                  </span>
                  <p className="text-success-700 font-medium leading-snug">
                    {selectedAutomation.successfulExecutions} completed runs ({selectedAutomation.totalExecutions > 0 ? Math.round((selectedAutomation.successfulExecutions / selectedAutomation.totalExecutions) * 100) : 100}% reliability)
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-surface-100">
              <span className="text-[11px] text-surface-400">
                Last executed: {selectedAutomation.lastRun ? new Date(selectedAutomation.lastRun).toLocaleString() : 'Recently active'}
              </span>
              <button
                onClick={() => setSelectedAutomation(null)}
                className="btn-secondary text-xs py-2 px-4 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
