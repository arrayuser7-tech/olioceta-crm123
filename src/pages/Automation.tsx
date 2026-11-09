import React, { useState } from 'react';
import { useCRM } from '@/context/CRMContext';
import {
  StatusBadge,
  TabGroup,
  Modal,
  KPICard,
  EmptyState,
} from '@/components/ui';
import {
  Zap,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  Activity,
  ArrowRight,
  Info,
} from 'lucide-react';
import type { Automation } from '@/types';

export default function Automation() {
  const { state } = useCRM();

  const [selectedAutomation, setSelectedAutomation] = useState<Automation | null>(null);

  // Compute aggregate statistics
  const totalExecs = state.automations.reduce((sum, a) => sum + a.totalExecutions, 0);
  const totalSuccess = state.automations.reduce((sum, a) => sum + a.successfulExecutions, 0);
  const totalFailed = state.automations.reduce((sum, a) => sum + a.failedExecutions, 0);
  const overallSuccessRate = totalExecs > 0 ? ((totalSuccess / totalExecs) * 100).toFixed(1) : '100';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Automation Health & Monitoring</h2>
          <p className="text-sm text-surface-500 mt-0.5">
            Operational dashboard tracking external workflow performance (Make.com & Vapi)
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-100 border border-surface-200 text-xs text-surface-600 font-medium">
          <ShieldCheck size={14} className="text-success-600" />
          <span>All External Orchestrations Active</span>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          title="Total Workflow Triggers"
          value={totalExecs.toLocaleString()}
          subtitle="Past 30 days across all automations"
          icon={<Zap size={20} />}
        />
        <KPICard
          title="Successful Executions"
          value={totalSuccess.toLocaleString()}
          subtitle={`${overallSuccessRate}% overall reliability rate`}
          icon={<CheckCircle2 size={20} />}
          className="border-success-200 bg-success-50/20"
        />
        <KPICard
          title="Failed Executions"
          value={totalFailed}
          subtitle="Non-delivery or carrier rejections"
          icon={<AlertTriangle size={20} />}
          className={totalFailed > 0 ? 'border-warning-200 bg-warning-50/20' : ''}
        />
        <KPICard
          title="Active Automations"
          value={state.automations.filter(a => a.status === 'active').length}
          subtitle="Monitored in real-time"
          icon={<Activity size={20} />}
        />
      </div>

      {/* Notice Banner: Monitoring Only */}
      <div className="p-4 rounded-2xl bg-primary-50/60 border border-primary-100 flex items-start gap-3">
        <Info size={18} className="text-primary-600 flex-shrink-0 mt-0.5" />
        <div className="text-xs text-primary-900 leading-relaxed">
          <strong>Read-Only Operational View:</strong> Workflows run securely on external infrastructure managed by Olioceta. To prevent accidental disruption to automated lead responses or telephony routing, workflows and AI prompt parameters are managed by your account engineer.
        </div>
      </div>

      {/* Automations Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {state.automations.map(auto => {
          const successPct = auto.totalExecutions > 0
            ? Math.round((auto.successfulExecutions / auto.totalExecutions) * 100)
            : 100;
          return (
            <div
              key={auto.id}
              onClick={() => setSelectedAutomation(auto)}
              className="card hover:border-primary-300 transition-all cursor-pointer shadow-xs space-y-4"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-surface-900">{auto.name}</h4>
                  <p className="text-xs text-surface-500 mt-1 line-clamp-2 leading-relaxed">
                    {auto.description}
                  </p>
                </div>
                <StatusBadge status={auto.status} />
              </div>

              {/* Stats Bar */}
              <div className="p-3 rounded-xl bg-surface-50 border border-surface-100 grid grid-cols-3 gap-2 text-center">
                <div>
                  <span className="text-[10px] text-surface-400 block uppercase">Total</span>
                  <span className="text-xs font-bold text-surface-800">{auto.totalExecutions}</span>
                </div>
                <div>
                  <span className="text-[10px] text-surface-400 block uppercase">Success</span>
                  <span className="text-xs font-bold text-success-600">{auto.successfulExecutions}</span>
                </div>
                <div>
                  <span className="text-[10px] text-surface-400 block uppercase">Failed</span>
                  <span className={`text-xs font-bold ${auto.failedExecutions > 0 ? 'text-danger-600' : 'text-surface-400'}`}>
                    {auto.failedExecutions}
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
                  View Logs <ArrowRight size={12} />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Failure Notifications Log Card */}
      <div className="card space-y-4 shadow-xs">
        <div className="flex items-center gap-2 pb-3 border-b border-surface-100">
          <AlertTriangle size={18} className="text-warning-600" />
          <h3 className="text-sm font-semibold text-surface-900">
            Recent Delivery Alerts & Exception Notices (Plain English)
          </h3>
        </div>

        <div className="space-y-2.5">
          {state.automations
            .flatMap(a => a.recentExecutions.filter(e => e.status === 'failed'))
            .map(exec => (
              <div
                key={exec.id}
                className="p-3.5 rounded-xl bg-danger-50/50 border border-danger-200/60 flex items-start gap-3"
              >
                <div className="w-2 h-2 rounded-full bg-danger-500 mt-1.5 flex-shrink-0" />
                <div className="flex-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-danger-900">{exec.message}</span>
                    <span className="text-surface-400">
                      {new Date(exec.date).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  {exec.relatedCustomer && (
                    <span className="text-[11px] text-danger-700 mt-0.5 block">
                      Target Customer: {exec.relatedCustomer}
                    </span>
                  )}
                </div>
              </div>
            ))}
        </div>
      </div>

      {/* Automation Detail Modal with Full Execution History */}
      {selectedAutomation && (
        <Modal
          open={!!selectedAutomation}
          onClose={() => setSelectedAutomation(null)}
          title={`Automation: ${selectedAutomation.name}`}
          size="lg"
        >
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-surface-50 border border-surface-200 flex justify-between items-center">
              <div>
                <span className="text-xs text-surface-400 block">External Engine</span>
                <span className="text-sm font-semibold text-surface-900">
                  Make.com Scenario / Vapi Webhook
                </span>
              </div>
              <StatusBadge status={selectedAutomation.status} />
            </div>

            <p className="text-xs text-surface-600 leading-relaxed">
              {selectedAutomation.description}
            </p>

            {/* Execution History Table */}
            <div className="border border-surface-200 rounded-xl overflow-hidden">
              <div className="p-3 bg-surface-50 border-b border-surface-200 text-xs font-semibold text-surface-700">
                Recent Trigger Executions
              </div>
              <div className="divide-y divide-surface-100 max-h-60 overflow-y-auto">
                {selectedAutomation.recentExecutions.map(exec => (
                  <div key={exec.id} className="p-3 text-xs flex items-center justify-between gap-3 hover:bg-surface-50">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${
                        exec.status === 'success' ? 'bg-success-500' : 'bg-danger-500'
                      }`} />
                      <div>
                        <p className="font-medium text-surface-900">{exec.message}</p>
                        {exec.relatedCustomer && (
                          <span className="text-[11px] text-surface-400">
                            Patient: {exec.relatedCustomer}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-[11px] text-surface-400 whitespace-nowrap">
                      {new Date(exec.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button onClick={() => setSelectedAutomation(null)} className="btn-secondary text-xs py-2">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
