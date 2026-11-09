import React, { useState, useMemo } from 'react';
import { useCRM } from '@/context/CRMContext';
import {
  StatusBadge,
  TabGroup,
  Modal,
  Toast,
  KPICard,
  EmptyState,
} from '@/components/ui';
import {
  DollarSign,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  Sparkles,
  Phone,
  FileCheck,
  Building,
  HelpCircle,
  ArrowRight,
} from 'lucide-react';
import type { Deal, DealStatus } from '@/types';

function fmt(n: number): string {
  return '$' + n.toLocaleString('en-US');
}

export default function Deals() {
  const { state, dispatch } = useCRM();

  const [activeTab, setActiveTab] = useState<string>('pending');
  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Decision Modal Sub-states
  const [decisionMode, setDecisionMode] = useState<'view' | 'confirm_won' | 'confirm_lost'>('view');
  const [contractValueInput, setContractValueInput] = useState<number>(0);
  const [cashCollectedInput, setCashCollectedInput] = useState<number>(0);
  const [lossReasonInput, setLossReasonInput] = useState<string>('');
  const [followUpDateInput, setFollowUpDateInput] = useState<string>('');

  // Top KPIs
  const totalPipelinePotential = useMemo(() => {
    return state.deals
      .filter(d => d.status === 'pending')
      .reduce((sum, d) => sum + (d.potentialValue || 0), 0);
  }, [state.deals]);

  const totalClosedWonContract = useMemo(() => {
    return state.deals
      .filter(d => d.status === 'won')
      .reduce((sum, d) => sum + (d.contractValue || 0), 0);
  }, [state.deals]);

  const totalCashCollected = useMemo(() => {
    return state.deals
      .filter(d => d.status === 'won')
      .reduce((sum, d) => sum + (d.cashCollected || 0), 0);
  }, [state.deals]);

  const pendingCount = useMemo(() => {
    return state.deals.filter(d => d.status === 'pending').length;
  }, [state.deals]);

  const tabs = [
    { key: 'all', label: 'All Deals', count: state.deals.length },
    { key: 'pending', label: 'Pending Owner Action', count: pendingCount },
    { key: 'won', label: 'Deals Won', count: state.deals.filter(d => d.status === 'won').length },
    { key: 'lost', label: 'Deals Lost', count: state.deals.filter(d => d.status === 'lost').length },
  ];

  const filteredDeals = useMemo(() => {
    if (activeTab === 'all') return state.deals;
    return state.deals.filter(d => d.status === activeTab);
  }, [state.deals, activeTab]);

  const handleOpenDeal = (deal: Deal) => {
    setSelectedDeal(deal);
    setDecisionMode('view');
    setContractValueInput(deal.contractValue || deal.potentialValue || 0);
    setCashCollectedInput(deal.cashCollected || 0);
    setLossReasonInput(deal.lossReason || '');
    setFollowUpDateInput(deal.followUpDate || '');
  };

  const handleMarkWon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeal) return;

    const updated: Deal = {
      ...selectedDeal,
      status: 'won',
      contractValue: Number(contractValueInput),
      cashCollected: Number(cashCollectedInput),
      closedDate: new Date().toISOString().split('T')[0],
    };

    dispatch({ type: 'UPDATE_DEAL', deal: updated });
    setSelectedDeal(updated);
    setDecisionMode('view');
    setToastMessage(`Deal for ${updated.customerName} marked as WON ($${updated.contractValue})`);
  };

  const handleMarkLost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeal) return;

    const updated: Deal = {
      ...selectedDeal,
      status: 'lost',
      lossReason: lossReasonInput || 'Price or competitor decision',
      closedDate: new Date().toISOString().split('T')[0],
    };

    dispatch({ type: 'UPDATE_DEAL', deal: updated });
    setSelectedDeal(updated);
    setDecisionMode('view');
    setToastMessage(`Deal marked as LOST`);
  };

  const handleUpdateFollowUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeal) return;

    const updated: Deal = {
      ...selectedDeal,
      followUpDate: followUpDateInput,
    };

    dispatch({ type: 'UPDATE_DEAL', deal: updated });
    setSelectedDeal(updated);
    setToastMessage(`Follow-up date scheduled for ${followUpDateInput}`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Sales Decisions & Deals</h2>
        <p className="text-sm text-surface-500 mt-0.5">
          Owner decision center: confirm closed contracts, track actual cash collected, or record loss reasons
        </p>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          title="Pending Pipeline Potential"
          value={fmt(totalPipelinePotential)}
          subtitle={`${pendingCount} decisions awaiting owner review`}
          icon={<Clock size={20} />}
          className="border-warning-200 bg-warning-50/20"
        />
        <KPICard
          title="Closed-Won Contract Value"
          value={fmt(totalClosedWonContract)}
          subtitle="Signed commitments & agreements"
          icon={<FileCheck size={20} />}
        />
        <KPICard
          title="Actual Cash Collected"
          value={fmt(totalCashCollected)}
          subtitle="Cleared bank revenue (not estimates)"
          icon={<DollarSign size={20} />}
          className="border-success-200 bg-success-50/20"
        />
        <KPICard
          title="Lost Opportunities"
          value={state.deals.filter(d => d.status === 'lost').length}
          subtitle="Documented with loss reasons"
          icon={<XCircle size={20} />}
        />
      </div>

      {/* Tab bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-3 rounded-2xl border border-surface-200/60 shadow-xs">
        <TabGroup tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />
        <div className="text-xs text-surface-500 px-2">
          {pendingCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-warning-700 font-semibold bg-warning-50 px-2.5 py-1 rounded-full border border-warning-200">
              <span className="w-2 h-2 rounded-full bg-warning-500 animate-pulse" />
              {pendingCount} requires attention
            </span>
          )}
        </div>
      </div>

      {/* Deals List */}
      <div className="card !p-0 overflow-hidden shadow-xs">
        {filteredDeals.length === 0 ? (
          <EmptyState
            icon={<FileCheck size={36} />}
            title="No deals in this category"
            description="There are currently no sales opportunities matching your selected tab."
          />
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Contract Value</th>
                  <th>Cash Collected</th>
                  <th>Status</th>
                  <th>Created Date</th>
                  <th>AI Deal Summary</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredDeals.map(deal => {
                  const isPending = deal.status === 'pending';
                  return (
                    <tr
                      key={deal.id}
                      onClick={() => handleOpenDeal(deal)}
                      className={`${
                        isPending ? 'bg-amber-50/30 hover:bg-amber-50/60' : 'hover:bg-primary-50/20'
                      }`}
                    >
                      <td>
                        <div className="flex items-center gap-2">
                          {isPending && (
                            <span className="w-2 h-2 rounded-full bg-warning-500 flex-shrink-0" />
                          )}
                          <div>
                            <span className="font-semibold text-surface-900 text-sm block">
                              {deal.customerName}
                            </span>
                            {deal.followUpDate && (
                              <span className="text-[11px] text-surface-400">
                                Follow-up: {deal.followUpDate}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="font-bold text-surface-900 text-sm">
                          {deal.status === 'won'
                            ? fmt(deal.contractValue)
                            : deal.potentialValue
                            ? `${fmt(deal.potentialValue)} (est)`
                            : '—'}
                        </span>
                      </td>
                      <td>
                        <span className="font-semibold text-success-700 text-sm">
                          {deal.cashCollected ? fmt(deal.cashCollected) : '$0'}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          {isPending ? (
                            <span className="badge bg-warning-100 text-warning-800 font-medium flex items-center gap-1">
                              <AlertCircle size={12} /> Pending Decision
                            </span>
                          ) : (
                            <StatusBadge status={deal.status} />
                          )}
                        </div>
                      </td>
                      <td>
                        <span className="text-xs text-surface-500">{deal.createdDate}</span>
                      </td>
                      <td className="max-w-[280px]">
                        <span className="text-xs text-surface-600 truncate block">
                          {deal.aiSummary || 'No AI summary generated'}
                        </span>
                      </td>
                      <td className="text-right" onClick={e => e.stopPropagation()}>
                        <button
                          onClick={() => handleOpenDeal(deal)}
                          className={`btn text-xs py-1.5 px-3 ${
                            isPending
                              ? 'bg-warning-500 text-white hover:bg-warning-600 font-medium'
                              : 'btn-secondary'
                          }`}
                        >
                          {isPending ? 'Review & Decide' : 'View Details'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Deal Review / Decision Modal */}
      {selectedDeal && (
        <Modal
          open={!!selectedDeal}
          onClose={() => setSelectedDeal(null)}
          title={`Sales Review: ${selectedDeal.customerName}`}
          size="xl"
        >
          <div className="space-y-6">
            {/* Top Banner */}
            <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              selectedDeal.status === 'pending'
                ? 'bg-amber-50/70 border-amber-200'
                : selectedDeal.status === 'won'
                ? 'bg-success-50/70 border-success-200'
                : 'bg-surface-50 border-surface-200'
            }`}>
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-surface-500">
                  Current Status
                </span>
                <h4 className="text-base font-semibold text-surface-900 mt-0.5">
                  {selectedDeal.status === 'pending'
                    ? 'Pending Owner Sales Decision'
                    : selectedDeal.status === 'won'
                    ? 'Closed Won Contract'
                    : 'Deal Closed Lost'}
                </h4>
              </div>

              <div className="flex items-center gap-4 text-right">
                <div>
                  <span className="text-[11px] text-surface-500 block">Contract Value</span>
                  <span className="text-lg font-bold text-surface-900">
                    {selectedDeal.status === 'won'
                      ? fmt(selectedDeal.contractValue)
                      : fmt(selectedDeal.potentialValue || 0)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-surface-500 block">Cash Collected</span>
                  <span className="text-lg font-bold text-success-700">
                    {fmt(selectedDeal.cashCollected || 0)}
                  </span>
                </div>
              </div>
            </div>

            {/* AI Summary and Customer Context */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-primary-50/40 border border-primary-100 space-y-2">
                <div className="flex items-center gap-1.5 text-primary-700 font-medium text-xs uppercase tracking-wider">
                  <Sparkles size={14} />
                  <span>AI Sales Insights & Summary</span>
                </div>
                <p className="text-xs text-surface-700 leading-relaxed">
                  {selectedDeal.aiSummary || 'Patient showed strong interest during the consultation.'}
                </p>
              </div>

              <div className="p-4 rounded-xl border border-surface-200/70 space-y-2">
                <span className="text-xs font-semibold text-surface-500 uppercase tracking-wider block">
                  Associated Records
                </span>
                <div className="space-y-1.5 text-xs text-surface-700">
                  <div className="flex justify-between py-1 border-b border-surface-100">
                    <span className="text-surface-500">Lead Record:</span>
                    <span className="font-medium text-surface-900">{selectedDeal.customerName}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-surface-100">
                    <span className="text-surface-500">Appointment ID:</span>
                    <span className="font-mono text-surface-800">{selectedDeal.appointmentId || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-surface-500">Record Created:</span>
                    <span>{selectedDeal.createdDate}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Decision Controls: Switch based on state */}
            {decisionMode === 'view' && selectedDeal.status === 'pending' && (
              <div className="p-5 rounded-2xl bg-surface-50 border border-surface-200 space-y-4">
                <div>
                  <h4 className="text-sm font-semibold text-surface-900">Make Final Decision</h4>
                  <p className="text-xs text-surface-500 mt-0.5">
                    As business owner, choose whether to close this deal as won, record it as lost, or schedule a follow-up.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => setDecisionMode('confirm_won')}
                    className="btn bg-success-600 text-white hover:bg-success-700 text-xs py-2 px-4 font-medium"
                  >
                    <CheckCircle2 size={16} /> Mark Won & Enter Amount
                  </button>
                  <button
                    onClick={() => setDecisionMode('confirm_lost')}
                    className="btn bg-danger-50 text-danger-700 hover:bg-danger-100 border border-danger-200 text-xs py-2 px-4"
                  >
                    <XCircle size={16} /> Mark Lost
                  </button>
                </div>

                {/* Follow up defer section */}
                <form onSubmit={handleUpdateFollowUp} className="pt-3 border-t border-surface-200 flex flex-wrap items-center gap-3">
                  <span className="text-xs font-medium text-surface-700">Or defer decision to:</span>
                  <input
                    type="date"
                    value={followUpDateInput}
                    onChange={e => setFollowUpDateInput(e.target.value)}
                    className="input text-xs !w-auto py-1.5"
                  />
                  <button type="submit" className="btn-secondary text-xs py-1.5">
                    Save Follow-Up
                  </button>
                </form>
              </div>
            )}

            {/* Sub-form: Won Confirmation */}
            {decisionMode === 'confirm_won' && (
              <form onSubmit={handleMarkWon} className="p-5 rounded-2xl bg-success-50/60 border border-success-200 space-y-4">
                <h4 className="text-sm font-semibold text-success-900">Confirm Deal as WON</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-surface-700 block mb-1">
                      Closed-Won Contract Value ($) *
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={contractValueInput}
                      onChange={e => setContractValueInput(Number(e.target.value))}
                      className="input"
                    />
                    <p className="text-[11px] text-surface-500 mt-1">
                      Total agreed service contract value.
                    </p>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-surface-700 block mb-1">
                      Actual Cash Collected ($) *
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={cashCollectedInput}
                      onChange={e => setCashCollectedInput(Number(e.target.value))}
                      className="input"
                    />
                    <p className="text-[11px] text-surface-500 mt-1">
                      Cash already paid / deposit cleared in bank.
                    </p>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDecisionMode('view')}
                    className="btn-secondary text-xs"
                  >
                    Back
                  </button>
                  <button type="submit" className="btn bg-success-600 text-white hover:bg-success-700 text-xs">
                    Confirm & Save Won Deal
                  </button>
                </div>
              </form>
            )}

            {/* Sub-form: Lost Confirmation */}
            {decisionMode === 'confirm_lost' && (
              <form onSubmit={handleMarkLost} className="p-5 rounded-2xl bg-danger-50/60 border border-danger-200 space-y-4">
                <h4 className="text-sm font-semibold text-danger-900">Mark Deal as LOST</h4>
                <div>
                  <label className="text-xs font-semibold text-surface-700 block mb-1">
                    Reason for Loss *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={lossReasonInput}
                    onChange={e => setLossReasonInput(e.target.value)}
                    placeholder="e.g. Chose competitor closer to residence, price was beyond patient budget..."
                    className="input text-xs"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDecisionMode('view')}
                    className="btn-secondary text-xs"
                  >
                    Back
                  </button>
                  <button type="submit" className="btn-danger text-xs">
                    Confirm Deal Lost
                  </button>
                </div>
              </form>
            )}

            {/* Won / Lost Read-only notes */}
            {selectedDeal.status === 'lost' && (
              <div className="p-3.5 rounded-xl bg-danger-50/50 border border-danger-200/60">
                <span className="text-xs font-semibold text-danger-800 block mb-1">Recorded Loss Reason:</span>
                <p className="text-xs text-danger-900">{selectedDeal.lossReason || 'None documented'}</p>
              </div>
            )}

            <div className="flex justify-end pt-3 border-t border-surface-100">
              <button onClick={() => setSelectedDeal(null)} className="btn-secondary text-xs py-2">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Toast */}
      {toastMessage && (
        <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
      )}
    </div>
  );
}
