import React, { useState, useMemo } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCRM } from '@/context/CRMContext';
import { DEALS_TABS, buildTabUrl, resolveTabWithFallback } from '@/utils/tabRouting';
import {
  StatusBadge,
  TabGroup,
  Modal,
  Toast,
  KPICard,
  EmptyState,
} from '@/components/ui';
import { SkeletonLines } from '@/components/ui/xevrion-loader-set';
import { AnimatedNumber, staggerStyle, rowStaggerStyle } from '@/components/AnimatedNumber';
import {
  AlertCircle,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  FileCheck,
  Plus,
  Edit3,
  RotateCcw,
  Filter,
  X,
  Search,
  UserPlus,
  Phone,
  Calendar,
} from 'lucide-react';
import type { Deal, DealStatus } from '@/types';
import {
  getTotalWonRevenue,
  getWonDeals,
  getPendingPipelineValue,
  getConversionRate,
  formatCurrency as fmt,
} from '@/utils/crmCalculations';
import { playSound } from '@/services/audio/AudioManager';
import { useReactiveNow, filterDealsByPeriod, filterLeadsByPeriod, getDateRange } from '@/utils/dateFilters';
import {
  findMatchingLead,
  resolveDealPhone,
  doesAppointmentBelongToLead,
} from '@/utils/entityMatching';
import { api } from '@/api/client';
import WonDealInvoicePrompt from '@/components/invoices/WonDealInvoicePrompt';
import InvoiceBuilderModal from '@/components/invoices/InvoiceBuilderModal';

export default function Deals() {
  const { state, dispatch } = useCRM();
  const { tab: routeTab } = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const statusParam = searchParams.get('status');
  const periodParam = searchParams.get('period');

  const { activeTab, isInvalidRouteTab } = resolveTabWithFallback(
    DEALS_TABS,
    'pending',
    routeTab,
    statusParam,
  );

  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [wonPromptDeal, setWonPromptDeal] = useState<Deal | null>(null);
  const [invoiceDeal, setInvoiceDeal] = useState<Deal | null>(null);
  const [invoiceDecisionBusy, setInvoiceDecisionBusy] = useState(false);

  // Decision Modal Sub-states: 'view' | 'confirm_won' | 'edit_won' | 'confirm_lost'
  const [decisionMode, setDecisionMode] = useState<'view' | 'confirm_won' | 'edit_won' | 'confirm_lost'>('view');
  const [contractValueInput, setContractValueInput] = useState<number>(0);
  const [lossReasonInput, setLossReasonInput] = useState<string>('');
  const [followUpDateInput, setFollowUpDateInput] = useState<string>('');

  // Create Deal Modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [dealCustomerMode, setDealCustomerMode] = useState<'existing' | 'new'>('existing');
  const [dealLeadSearch, setDealLeadSearch] = useState('');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerEmail, setNewCustomerEmail] = useState('');
  const [newSelectedLeadId, setNewSelectedLeadId] = useState('');
  const [newSelectedAppointmentId, setNewSelectedAppointmentId] = useState('');
  const [newStatus, setNewStatus] = useState<DealStatus>('won');
  const [newValueInput, setNewValueInput] = useState<number>(1000);
  const [newAiSummary, setNewAiSummary] = useState('');

  const now = useReactiveNow();

  // Period-scoped deals & leads when navigated with ?period=...
  const periodScopedDeals = useMemo(() => {
    if (!periodParam) return state.deals;
    return filterDealsByPeriod(state.deals, periodParam, now);
  }, [state.deals, periodParam, now]);

  const periodScopedLeads = useMemo(() => {
    if (!periodParam) return state.leads;
    return filterLeadsByPeriod(state.leads, periodParam, now);
  }, [state.leads, periodParam, now]);

  // Canonical calculations directly from centralized state (period-aware)
  const totalPipelinePotential = useMemo(() => getPendingPipelineValue(periodScopedDeals), [periodScopedDeals]);
  const totalClosedWonRevenue = useMemo(() => getTotalWonRevenue(periodScopedDeals), [periodScopedDeals]);
  const wonDeals = useMemo(() => getWonDeals(periodScopedDeals), [periodScopedDeals]);
  const wonCount = wonDeals.length;
  const lostCount = useMemo(() => periodScopedDeals.filter(d => d.status === 'lost').length, [periodScopedDeals]);
  const pendingCount = useMemo(() => periodScopedDeals.filter(d => d.status === 'pending').length, [periodScopedDeals]);
  const conversionRate = useMemo(() => getConversionRate(wonCount, periodScopedLeads.length), [wonCount, periodScopedLeads.length]);

  const tabs = [
    { key: 'all', label: 'All Deals', count: periodScopedDeals.length },
    { key: 'pending', label: 'Pending Owner Action', count: pendingCount },
    { key: 'won', label: 'Deals Won', count: wonCount },
    { key: 'lost', label: 'Deals Lost', count: lostCount },
  ];

  const filteredDeals = useMemo(() => {
    if (activeTab === 'all') return periodScopedDeals;
    return periodScopedDeals.filter(d => d.status === activeTab);
  }, [periodScopedDeals, activeTab]);

  const matchingLeadsForDeal = useMemo(() => {
    const activeLeads = state.leads.filter(l => !l.isDeleted);
    const q = dealLeadSearch.trim().toLowerCase();
    if (!q) return activeLeads.slice(0, 8);
    return activeLeads.filter(l =>
      (l.name || '').toLowerCase().includes(q) ||
      (l.phone || '').toLowerCase().includes(q) ||
      (l.email || '').toLowerCase().includes(q)
    );
  }, [state.leads, dealLeadSearch]);

  const selectedExistingLead = useMemo(
    () => state.leads.find(l => !l.isDeleted && l.id === newSelectedLeadId) || null,
    [state.leads, newSelectedLeadId]
  );

  const selectedLeadAppointments = useMemo(() => {
    if (!selectedExistingLead) return [];
    return state.appointments.filter(
      a => !a.isDeleted && doesAppointmentBelongToLead(a, selectedExistingLead)
    );
  }, [state.appointments, selectedExistingLead]);

  const handleOpenDeal = (deal: Deal) => {
    setSelectedDeal(deal);
    setDecisionMode('view');
    setContractValueInput(deal.contractValue || deal.potentialValue || 0);
    setLossReasonInput(deal.lossReason || '');
    setFollowUpDateInput(deal.followUpDate || '');
  };

  // Mark Won or Edit Won Contract Value
  const handleSaveWon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeal) return;

    const wasAlreadyWon = selectedDeal.status === 'won';
    const val = Number(contractValueInput) || 0;
    const updated: Deal = {
      ...selectedDeal,
      status: 'won',
      contractValue: val,
      lossReason: undefined,
      closedDate: selectedDeal.closedDate || new Date().toISOString().split('T')[0],
    };

    dispatch({ type: 'UPDATE_DEAL', deal: updated });
    setSelectedDeal(updated);
    setDecisionMode('view');
    playSound('pipeline.dealWon');
    setToastMessage(`Deal for ${updated.customerName} saved as WON (${fmt(updated.contractValue)})`);

    if (!wasAlreadyWon) {
      setWonPromptDeal(updated);
    }
  };

  // Mark Deal as Lost
  const handleMarkLost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeal) return;

    const updated: Deal = {
      ...selectedDeal,
      status: 'lost',
      contractValue: 0,
      lossReason: lossReasonInput || 'Price or competitor decision',
      closedDate: new Date().toISOString().split('T')[0],
    };

    dispatch({ type: 'UPDATE_DEAL', deal: updated });
    setSelectedDeal(updated);
    setDecisionMode('view');
    playSound('pipeline.dealLost');
    setToastMessage(`Deal for ${updated.customerName} marked as LOST`);
  };

  // Change Deal to Pending
  const handleChangeToPending = () => {
    if (!selectedDeal) return;

    const updated: Deal = {
      ...selectedDeal,
      status: 'pending',
      contractValue: 0,
      potentialValue: selectedDeal.potentialValue || selectedDeal.contractValue || 1500,
      lossReason: undefined,
      closedDate: undefined,
    };

    dispatch({ type: 'UPDATE_DEAL', deal: updated });
    setSelectedDeal(updated);
    setDecisionMode('view');
    playSound('pipeline.dealUpdated');
    setToastMessage(`Deal for ${updated.customerName} reopened as PENDING`);
  };

  // Save Follow-up date
  const handleUpdateFollowUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeal) return;

    const updated: Deal = {
      ...selectedDeal,
      followUpDate: followUpDateInput,
    };

    dispatch({ type: 'UPDATE_DEAL', deal: updated });
    setSelectedDeal(updated);
    playSound('pipeline.dealUpdated');
    setToastMessage(`Follow-up scheduled for ${followUpDateInput}`);
  };

  // Create New Deal (Strict Name + Phone / verified Lead & Meeting linking — never name-only)
  const handleCreateDealSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    let resolvedLeadId = '';
    let resolvedAppointmentId: string | undefined = undefined;
    let customerName = '';
    let customerPhone = '';

    if (dealCustomerMode === 'existing') {
      if (!selectedExistingLead) {
        playSound('notifications.actionUnavailable');
        setToastMessage('Please select an existing lead or choose "Create New Customer".');
        return;
      }
      resolvedLeadId = selectedExistingLead.id;
      customerName = selectedExistingLead.name;
      customerPhone = selectedExistingLead.phone || '';
      if (newSelectedAppointmentId) {
        resolvedAppointmentId = newSelectedAppointmentId;
      } else if (selectedLeadAppointments.length > 0) {
        resolvedAppointmentId = selectedLeadAppointments[0].id;
      }
    } else {
      if (!newCustomerName.trim() || !newCustomerPhone.trim()) {
        playSound('notifications.actionUnavailable');
        setToastMessage('Full Name and Phone Number are required so deals connect accurately.');
        return;
      }
      const cleanName = newCustomerName.trim();
      const cleanPhone = newCustomerPhone.trim();
      const matchedLead = findMatchingLead(state.leads, { name: cleanName, phone: cleanPhone });
      if (matchedLead) {
        resolvedLeadId = matchedLead.id;
        customerName = matchedLead.name;
        customerPhone = matchedLead.phone || cleanPhone;
        const linkedApt = state.appointments.find(
          a => !a.isDeleted && doesAppointmentBelongToLead(a, matchedLead)
        );
        if (linkedApt) resolvedAppointmentId = linkedApt.id;
      } else {
        // Leave leadId empty so backend atomically creates & returns the new Lead for this Name + Phone
        customerName = cleanName;
        customerPhone = cleanPhone;
      }
    }

    const isWon = newStatus === 'won';
    const val = Number(newValueInput) || 0;

    const createdDeal: Deal = {
      id: `deal-${Date.now()}`,
      leadId: resolvedLeadId,
      appointmentId: resolvedAppointmentId,
      customerName,
      customerPhone: customerPhone || undefined,
      status: newStatus,
      contractValue: isWon ? val : 0,
      potentialValue: isWon ? 0 : val,
      createdDate: new Date().toISOString().split('T')[0],
      closedDate: isWon ? new Date().toISOString().split('T')[0] : undefined,
      aiSummary: newAiSummary.trim() || `${newStatus.toUpperCase()} sales record created manually.`,
    };

    dispatch({ type: 'ADD_DEAL', deal: createdDeal });
    playSound(isWon ? 'pipeline.dealWon' : 'pipeline.dealCreated');
    setIsCreateModalOpen(false);
    setDealLeadSearch('');
    setNewCustomerName('');
    setNewCustomerPhone('');
    setNewCustomerEmail('');
    setNewSelectedLeadId('');
    setNewSelectedAppointmentId('');
    setNewValueInput(1000);
    setNewAiSummary('');
    setToastMessage(
      `New deal created for ${createdDeal.customerName} (${createdDeal.status === 'won' ? fmt(createdDeal.contractValue) : createdDeal.status})`
    );
    if (isWon) {
      setWonPromptDeal(createdDeal);
    }
  };

  if (isInvalidRouteTab) {
    return <Navigate to={buildTabUrl('/deals', 'pending', searchParams, ['status'])} replace />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4" style={staggerStyle(0, 260)}>
        <div>
          <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Sales Decisions & Deals</h2>
          <p className="text-sm text-surface-500 mt-0.5">
            Owner decision center: confirm closed contracts, finalize revenue values, or document loss reasons
          </p>
        </div>
        <button
          onClick={() => {
            setDealCustomerMode('existing');
            setDealLeadSearch('');
            setNewCustomerName('');
            setNewCustomerPhone('');
            setNewCustomerEmail('');
            setNewSelectedLeadId('');
            setNewSelectedAppointmentId('');
            setNewStatus('won');
            setNewValueInput(1000);
            setNewAiSummary('');
            setIsCreateModalOpen(true);
          }}
          className="btn-primary text-xs sm:text-sm py-2 px-3.5 shrink-0"
        >
          <Plus size={15} />
          <span>New Deal</span>
        </button>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          title="Pending Pipeline Potential"
          value={<AnimatedNumber value={totalPipelinePotential} delay={85} duration={460} formatter={fmt} />}
          subtitle={`${pendingCount} decisions awaiting owner review`}
          icon={<Clock size={20} />}
          className="border-warning-200 bg-warning-50/20"
          style={staggerStyle(70, 260)}
        />
        <KPICard
          title="Total Revenue Generated"
          value={<AnimatedNumber value={totalClosedWonRevenue} delay={135} duration={460} formatter={fmt} />}
          subtitle={`${wonCount} closed-won signed contracts`}
          icon={<FileCheck size={20} />}
          className="border-success-200 bg-success-50/20"
          style={staggerStyle(120, 260)}
        />
        <KPICard
          title="Won Deals Count"
          value={<AnimatedNumber value={wonCount} delay={185} duration={420} />}
          subtitle={`Conversion rate ${conversionRate}%`}
          icon={<CheckCircle2 size={20} />}
          style={staggerStyle(170, 260)}
        />
        <KPICard
          title="Lost Opportunities"
          value={<AnimatedNumber value={lostCount} delay={235} duration={420} />}
          subtitle="Documented with loss reasons"
          icon={<XCircle size={20} />}
          style={staggerStyle(220, 260)}
        />
      </div>

      {/* Active Filter Banner */}
      {(statusParam || periodParam) && (
        <div
          className="flex items-center justify-between p-3 px-4 rounded-xl bg-[#EAF5EF] border border-[#087F5B]/20 text-xs text-[#075C46] shadow-xs"
          style={staggerStyle(240, 240)}
        >
          <div className="flex items-center gap-2">
            <Filter size={14} className="text-[#087F5B]" />
            <span>
              Applied Dashboard Filter: <strong>{statusParam ? `${statusParam.toUpperCase()} Deals` : 'Filtered Deals'}</strong> {periodParam ? `• Period: ${getDateRange(periodParam, now).label}` : ''}
            </span>
          </div>
          <button
            onClick={() => {
              playSound('interface.buttonSecondary');
              navigate('/deals/all', { replace: true });
            }}
            className="text-xs font-semibold text-[#087F5B] hover:text-[#075C46] underline flex items-center gap-1 cursor-pointer"
          >
            <X size={13} />
            <span>Clear Filter & Show All</span>
          </button>
        </div>
      )}

      {/* Tab bar */}
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-3 rounded-2xl border border-surface-200/60 shadow-xs"
        style={staggerStyle(265, 250)}
      >
        <TabGroup
          tabs={tabs}
          activeTab={activeTab}
          onChange={() => {}}
          getTabHref={(key) => buildTabUrl('/deals', key, searchParams, ['status'])}
        />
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
      <div className="card !p-0 overflow-hidden shadow-xs" style={staggerStyle(315, 260)}>
        {state.isLoading && filteredDeals.length === 0 ? (
          <div className="p-6">
            <SkeletonLines label="Loading deals" lines={4} widths={["w-1/2", "w-full", "w-5/6", "w-3/4"]} />
          </div>
        ) : filteredDeals.length === 0 ? (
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
                  <th>Status</th>
                  <th>Created Date</th>
                  <th>AI Deal Summary</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredDeals.map((deal, idx) => {
                  const isPending = deal.status === 'pending';
                  const isWon = deal.status === 'won';
                  const dealPhone = resolveDealPhone(deal, state.leads, state.appointments);
                  return (
                    <tr
                      key={deal.id}
                      onClick={() => handleOpenDeal(deal)}
                      style={rowStaggerStyle(idx, 355, 24, 12, 220)}
                      className={`cursor-pointer ${
                        isPending
                          ? 'bg-amber-50/30 hover:bg-amber-50/60'
                          : isWon
                          ? 'hover:bg-primary-50/20'
                          : 'hover:bg-surface-50'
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
                            {dealPhone && (
                              <span className="text-[11px] text-surface-500 font-mono block">
                                {dealPhone}
                              </span>
                            )}
                            {deal.followUpDate && (
                              <span className="text-[11px] text-surface-400">
                                Follow-up: {deal.followUpDate}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`font-bold text-sm ${isWon ? 'text-primary-700 font-mono' : 'text-surface-900'}`}>
                          {isWon
                            ? fmt(deal.contractValue)
                            : deal.potentialValue
                            ? `${fmt(deal.potentialValue)} (est)`
                            : '—'}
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
                          {isPending ? 'Review & Decide' : 'Manage Deal'}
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
          title={`Sales Deal: ${selectedDeal.customerName}`}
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

              <div className="text-right">
                <span className="text-[11px] text-surface-500 block">
                  {selectedDeal.status === 'won' ? 'Finalized Contract Value' : 'Potential Value'}
                </span>
                <span className={`text-xl font-bold font-mono ${
                  selectedDeal.status === 'won' ? 'text-primary-700' : 'text-surface-900'
                }`}>
                  {selectedDeal.status === 'won'
                    ? fmt(selectedDeal.contractValue)
                    : fmt(selectedDeal.potentialValue || 0)}
                </span>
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
                  {selectedDeal.aiSummary || 'Patient showed strong interest during consultation.'}
                </p>
              </div>

              <div className="p-4 rounded-xl border border-surface-200/70 space-y-2">
                <span className="text-xs font-semibold text-surface-500 uppercase tracking-wider block">
                  Associated Records
                </span>
                {(() => {
                  const matchedLead = findMatchingLead(state.leads, {
                    leadId: selectedDeal.leadId,
                    name: selectedDeal.customerName,
                    phone: selectedDeal.customerPhone,
                  });
                  const dealPhone = resolveDealPhone(selectedDeal, state.leads, state.appointments);
                  const linkedApt = selectedDeal.appointmentId
                    ? state.appointments.find(a => a.id === selectedDeal.appointmentId && !a.isDeleted)
                    : matchedLead
                    ? state.appointments.find(a => !a.isDeleted && doesAppointmentBelongToLead(a, matchedLead))
                    : undefined;

                  return (
                    <div className="space-y-1.5 text-xs text-surface-700">
                      <div className="flex justify-between py-1 border-b border-surface-100">
                        <span className="text-surface-500">Customer Name:</span>
                        <span className="font-medium text-surface-900">{matchedLead?.name || selectedDeal.customerName}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-surface-100">
                        <span className="text-surface-500">Phone Number:</span>
                        <span className="font-mono font-medium text-surface-900 flex items-center gap-1">
                          <Phone size={11} className="text-primary-600" />
                          {dealPhone || 'No phone linked'}
                        </span>
                      </div>
                      {linkedApt && (
                        <div className="flex justify-between py-1 border-b border-surface-100">
                          <span className="text-surface-500">Linked Meeting:</span>
                          <span className="font-medium text-surface-800 flex items-center gap-1">
                            <Calendar size={11} className="text-primary-600" />
                            {linkedApt.type} ({linkedApt.date})
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between py-1 border-b border-surface-100">
                        <span className="text-surface-500">Deal Record ID:</span>
                        <span className="font-mono text-surface-800">{selectedDeal.id}</span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-surface-500">Created Date:</span>
                        <span>{selectedDeal.createdDate}</span>
                      </div>
                      {selectedDeal.closedDate && (
                        <div className="flex justify-between py-1 border-t border-surface-100">
                          <span className="text-surface-500">Closed Date:</span>
                          <span className="font-medium">{selectedDeal.closedDate}</span>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Decision Controls: PENDING State */}
            {decisionMode === 'view' && selectedDeal.status === 'pending' && (
              <div className="p-5 rounded-2xl bg-surface-50 border border-surface-200 space-y-4">
                <div>
                  <h4 className="text-sm font-semibold text-surface-900">Make Final Decision</h4>
                  <p className="text-xs text-surface-500 mt-0.5">
                    As business owner, finalize this contract as won, record as lost, or schedule a follow-up.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => {
                      setContractValueInput(selectedDeal.potentialValue || 1200);
                      setDecisionMode('confirm_won');
                    }}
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

            {/* Controls: WON State (Allows editing value or changing status) */}
            {decisionMode === 'view' && selectedDeal.status === 'won' && (
              <div className="p-5 rounded-2xl bg-surface-50 border border-surface-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-semibold text-surface-900">Manage Won Deal</h4>
                    <p className="text-xs text-surface-500 mt-0.5">
                      Edit the finalized contract value or update deal status if necessary.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => {
                        setContractValueInput(selectedDeal.contractValue);
                        setDecisionMode('edit_won');
                      }}
                      className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
                    >
                      <Edit3 size={14} /> Edit Value
                    </button>
                    <button
                      onClick={() => setDecisionMode('confirm_lost')}
                      className="btn bg-danger-50 text-danger-700 hover:bg-danger-100 border border-danger-200 text-xs py-1.5 px-3"
                    >
                      <XCircle size={14} /> Change to Lost
                    </button>
                    <button
                      onClick={handleChangeToPending}
                      className="btn-ghost text-xs py-1.5 px-3 flex items-center gap-1"
                    >
                      <RotateCcw size={14} /> Reopen as Pending
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Controls: LOST State (Allows reopening) */}
            {decisionMode === 'view' && selectedDeal.status === 'lost' && (
              <div className="p-5 rounded-2xl bg-surface-50 border border-surface-200 space-y-4">
                <div className="p-3.5 rounded-xl bg-danger-50/50 border border-danger-200/60 mb-3">
                  <span className="text-xs font-semibold text-danger-800 block mb-1">Recorded Loss Reason:</span>
                  <p className="text-xs text-danger-900">{selectedDeal.lossReason || 'None documented'}</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-surface-500">Need to reactivate this opportunity?</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setContractValueInput(selectedDeal.potentialValue || 1200);
                        setDecisionMode('confirm_won');
                      }}
                      className="btn bg-success-600 text-white hover:bg-success-700 text-xs py-1.5 px-3"
                    >
                      <CheckCircle2 size={14} /> Mark as Won
                    </button>
                    <button
                      onClick={handleChangeToPending}
                      className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1"
                    >
                      <RotateCcw size={14} /> Reopen as Pending
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Sub-form: Won Confirmation & Edit Value */}
            {(decisionMode === 'confirm_won' || decisionMode === 'edit_won') && (
              <form onSubmit={handleSaveWon} className="p-5 rounded-2xl bg-success-50/60 border border-success-200 space-y-4">
                <h4 className="text-sm font-semibold text-success-900">
                  {decisionMode === 'edit_won' ? 'Update Finalized Contract Value' : 'Confirm Deal as WON'}
                </h4>
                <div>
                  <label className="text-xs font-semibold text-surface-700 block mb-1">
                    Closed-Won Contract Value ($) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step={1}
                    value={contractValueInput}
                    onChange={e => setContractValueInput(Number(e.target.value))}
                    className="input max-w-sm"
                  />
                  <p className="text-[11px] text-surface-500 mt-1">
                    Final agreed contract value. Updates generated revenue across the entire CRM immediately.
                  </p>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDecisionMode('view')}
                    className="btn-secondary text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn bg-success-600 text-white hover:bg-success-700 text-xs">
                    Save Won Contract Value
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
                    placeholder="e.g. Budget constraints, chose competitor, timing delayed..."
                    className="input text-xs"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDecisionMode('view')}
                    className="btn-secondary text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-danger text-xs">
                    Confirm Deal Lost
                  </button>
                </div>
              </form>
            )}

            <div className="flex justify-end pt-3 border-t border-surface-100">
              <button onClick={() => setSelectedDeal(null)} className="btn-secondary text-xs py-2">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Create New Deal Modal */}
      {isCreateModalOpen && (
        <Modal
          open={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          title="Create New Sales Deal"
          size="lg"
        >
          <form onSubmit={handleCreateDealSubmit} className="space-y-4">
            {/* Customer Selection Mode */}
            <div className="p-3 rounded-xl bg-surface-50 border border-surface-200/70">
              <span className="text-xs font-semibold text-surface-900 block mb-2">
                Customer Assignment (Name + Phone Verified)
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (dealCustomerMode !== 'existing') playSound('interface.tabSelect');
                    setDealCustomerMode('existing');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border text-center transition-all cursor-pointer ${
                    dealCustomerMode === 'existing'
                      ? 'bg-white border-[#087F5B] text-[#075C46] font-semibold shadow-xs'
                      : 'border-surface-200 text-surface-500 hover:bg-white'
                  }`}
                >
                  Option 1: Select Existing Lead
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (dealCustomerMode !== 'new') playSound('interface.tabSelect');
                    setDealCustomerMode('new');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border text-center transition-all cursor-pointer ${
                    dealCustomerMode === 'new'
                      ? 'bg-white border-[#087F5B] text-[#075C46] font-semibold shadow-xs'
                      : 'border-surface-200 text-surface-500 hover:bg-white'
                  }`}
                >
                  Option 2: Create New Customer
                </button>
              </div>
            </div>

            {dealCustomerMode === 'existing' ? (
              <div className="space-y-2.5">
                <label className="text-xs font-medium text-surface-600 block">
                  Search & Select Lead *
                </label>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
                  <input
                    type="text"
                    value={dealLeadSearch}
                    onChange={e => setDealLeadSearch(e.target.value)}
                    placeholder="Type name, phone or email..."
                    className="input pl-9 text-xs"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto border border-surface-200 rounded-lg divide-y divide-surface-100 bg-white">
                  {matchingLeadsForDeal.map(l => {
                    const isSelected = newSelectedLeadId === l.id;
                    return (
                      <div
                        key={l.id}
                        onClick={() => {
                          setNewSelectedLeadId(l.id);
                          setNewSelectedAppointmentId('');
                        }}
                        className={`p-2.5 flex items-center justify-between text-xs cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#EAF5EF] font-semibold text-[#075C46]' : 'hover:bg-surface-50'
                        }`}
                      >
                        <div>
                          <span className="block text-surface-900">{l.name}</span>
                          <span className="text-[11px] text-surface-500 font-mono">
                            {[l.phone, l.email].filter(Boolean).join(' • ') || 'No contact info'}
                          </span>
                        </div>
                        <StatusBadge status={l.status} />
                      </div>
                    );
                  })}
                  {matchingLeadsForDeal.length === 0 && (
                    <div className="p-3 text-center text-xs text-surface-400">
                      No matching leads found. Switch to "Create New Customer" to enter Name + Phone.
                    </div>
                  )}
                </div>

                {selectedExistingLead && selectedLeadAppointments.length > 0 && (
                  <div>
                    <label className="text-xs font-medium text-surface-600 block mb-1">
                      Link Associated Meeting (Optional)
                    </label>
                    <select
                      value={newSelectedAppointmentId}
                      onChange={e => setNewSelectedAppointmentId(e.target.value)}
                      className="input text-xs"
                    >
                      <option value="">Auto-link latest meeting ({selectedLeadAppointments[0].type} • {selectedLeadAppointments[0].date})</option>
                      {selectedLeadAppointments.map(apt => (
                        <option key={apt.id} value={apt.id}>
                          {apt.type} — {apt.date} at {apt.time} ({apt.status})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3 p-3.5 rounded-xl border border-[#087F5B]/30 bg-[#EAF5EF]/20">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#075C46]">
                  <UserPlus size={14} />
                  <span>New Customer Information (Both Name & Phone Required)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-surface-700 block mb-1">
                      Customer / Patient Name *
                    </label>
                    <input
                      type="text"
                      required={dealCustomerMode === 'new'}
                      placeholder="e.g. Michael Scott"
                      value={newCustomerName}
                      onChange={e => setNewCustomerName(e.target.value)}
                      className="input text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-surface-700 block mb-1">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      required={dealCustomerMode === 'new'}
                      placeholder="+1 (555) 000-0000"
                      value={newCustomerPhone}
                      onChange={e => setNewCustomerPhone(e.target.value)}
                      className="input text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-surface-600 block mb-1">
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    placeholder="name@email.com"
                    value={newCustomerEmail}
                    onChange={e => setNewCustomerEmail(e.target.value)}
                    className="input text-xs"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-surface-700 block mb-1">
                  Deal Status *
                </label>
                <select
                  value={newStatus}
                  onChange={e => setNewStatus(e.target.value as DealStatus)}
                  className="input cursor-pointer"
                >
                  <option value="won">Won (Finalized Contract)</option>
                  <option value="pending">Pending (Awaiting Decision)</option>
                  <option value="lost">Lost</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-surface-700 block mb-1">
                  {newStatus === 'won' ? 'Contract Value ($) *' : 'Potential Value ($)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={newValueInput}
                  onChange={e => setNewValueInput(Number(e.target.value))}
                  className="input"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-surface-700 block mb-1">
                AI Summary / Deal Notes
              </label>
              <textarea
                rows={2}
                placeholder="Details about requested services, package, or decision timeline..."
                value={newAiSummary}
                onChange={e => setNewAiSummary(e.target.value)}
                className="input text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-surface-100">
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="btn-secondary text-xs"
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary text-xs">
                Create Deal
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Won Deal -> Invoice Prompt */}
      <WonDealInvoicePrompt
        deal={wonPromptDeal}
        currency={state.settings.currency || 'USD'}
        isBusy={invoiceDecisionBusy}
        onGenerate={(deal) => {
          setWonPromptDeal(null);
          setSelectedDeal(null);
          setInvoiceDeal(deal);
        }}
        onIgnore={async (deal) => {
          setInvoiceDecisionBusy(true);
          try {
            await api.setDealInvoiceDecision(deal.id, 'ignored');
            setToastMessage(`Invoice skipped for now for ${deal.customerName}. You can generate one anytime from Leads or Invoices.`);
          } catch {
            // Deal may still be syncing; keep UX non-blocking
            setToastMessage(`Invoice skipped for now for ${deal.customerName}.`);
          } finally {
            setInvoiceDecisionBusy(false);
            setWonPromptDeal(null);
          }
        }}
      />

      {/* Conversational Invoice Builder & Receipt Preview */}
      {invoiceDeal && (
        <InvoiceBuilderModal
          open={!!invoiceDeal}
          onClose={() => setInvoiceDeal(null)}
          deal={invoiceDeal}
          lead={state.leads.find(l => l.id === invoiceDeal.leadId) || null}
          onIssued={(issued) => {
            setToastMessage(`Invoice ${issued.invoiceNumber} issued for ${invoiceDeal.customerName}.`);
          }}
        />
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
      )}
    </div>
  );
}
