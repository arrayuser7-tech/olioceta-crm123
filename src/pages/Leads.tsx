import React, { useState, useMemo, useEffect } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCRM } from '@/context/CRMContext';
import { LEADS_TABS, buildTabUrl, resolveTabWithFallback } from '@/utils/tabRouting';
import {
  StatusBadge,
  SearchInput,
  TabGroup,
  Modal,
  Toast,
  ConfirmDialog,
  EmptyState,
} from '@/components/ui';
import { SkeletonLines } from '@/components/ui/xevrion-loader-set';
import { staggerStyle, rowStaggerStyle } from '@/components/AnimatedNumber';
import {
  Plus,
  Download,
  Trash2,
  Eye,
  Phone,
  Mail,
  Calendar,
  Sparkles,
  Flame,
  Sun,
  Snowflake,
  Clock,
  Layers,
  ArrowUpRight,
  Filter,
  X,
  FileCheck,
  PhoneCall,
  FileText,
  CheckCircle2,
  Pencil,
} from 'lucide-react';
import type { Invoice, Lead, LeadSource, LeadStatus, LeadTemperature } from '@/types';
import { api } from '@/api/client';
import { formatDisplayDate, formatInvoiceMoney } from '@/utils/invoiceUtils';
import InvoiceBuilderModal from '@/components/invoices/InvoiceBuilderModal';
import MarkPaidConfirmDialog from '@/components/invoices/MarkPaidConfirmDialog';
import { playSound } from '@/services/audio/AudioManager';
import { useReactiveNow, filterLeadsByPeriod, getDateRange } from '@/utils/dateFilters';
import {
  LEAD_STATUS_OPTIONS,
  getTimeBasedLeadStatus,
  normalizeExplicitLeadStatus,
} from '@/utils/leadStatus';
import {
  findMatchingLead,
  doesActivityBelongToLead,
  doesAppointmentBelongToLead,
  doesDealBelongToLead,
  doesCallBelongToLead,
} from '@/utils/entityMatching';

function relativeTime(dateStr: string): string {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function formatSource(source: LeadSource): string {
  const map: Record<LeadSource, string> = {
    meta_ads: 'Meta Ads',
    google_ads: 'Google Ads',
    website: 'Website Form',
    direct_call: 'Direct Call',
    whatsapp: 'WhatsApp',
    manual: 'Manual Entry',
    referral: 'Referral',
  };
  return map[source] || source;
}

export default function Leads() {
  const { state, dispatch } = useCRM();
  const { tab: routeTab } = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const sourceParam = searchParams.get('source');
  const statusParam = searchParams.get('status');
  const stageParam = searchParams.get('stage');
  const filterParam = searchParams.get('filter');
  const periodParam = searchParams.get('period');

  const { activeTab, isInvalidRouteTab } = resolveTabWithFallback(
    LEADS_TABS,
    'all',
    routeTab,
  );

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string>(() => sourceParam || 'all');
  const [statusFilter, setStatusFilter] = useState<string>(() => statusParam || 'all');

  useEffect(() => {
    if (sourceParam) setSourceFilter(sourceParam);
    if (statusParam) setStatusFilter(statusParam);
  }, [sourceParam, statusParam]);

  // Modals & Drawers
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [leadToDelete, setLeadToDelete] = useState<Lead | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [leadInvoicesLoading, setLeadInvoicesLoading] = useState(false);
  const [invoiceBuilderOpen, setInvoiceBuilderOpen] = useState(false);
  const [editingLeadDraft, setEditingLeadDraft] = useState<Invoice | null>(null);
  const [markPaidTarget, setMarkPaidTarget] = useState<Invoice | null>(null);
  const [invoiceBusy, setInvoiceBusy] = useState(false);

  const leadInvoices = useMemo(
    () => (selectedLead?.id ? state.invoices.filter(inv => inv.leadId === selectedLead.id) : []),
    [state.invoices, selectedLead?.id],
  );

  const loadLeadInvoices = async (leadId: string) => {
    if (leadInvoices.length === 0) setLeadInvoicesLoading(true);
    try {
      const data = await api.getInvoices({ leadId });
      for (const inv of data) {
        dispatch({ type: 'UPSERT_INVOICE', invoice: inv });
      }
    } catch {
      // keep existing CRMContext invoices
    } finally {
      setLeadInvoicesLoading(false);
    }
  };

  useEffect(() => {
    if (selectedLead?.id) {
      void loadLeadInvoices(selectedLead.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLead?.id]);

  // New lead form state
  const [newLead, setNewLead] = useState<{
    name: string;
    email: string;
    phone: string;
    source: LeadSource;
    temperature: LeadTemperature;
    intent: string;
    notes: string;
  }>({
    name: '',
    email: '',
    phone: '',
    source: 'website',
    temperature: 'warm',
    intent: '',
    notes: '',
  });

  const now = useReactiveNow();

  // Period-scoped leads when navigated with ?period=...
  const periodScopedLeads = useMemo(() => {
    if (!periodParam) return state.leads;
    return filterLeadsByPeriod(state.leads, periodParam, now);
  }, [state.leads, periodParam, now]);

  // Tab definitions
  const tabs = [
    { key: 'all', label: 'All Leads', count: periodScopedLeads.length },
    { key: 'hot', label: 'Hot', count: periodScopedLeads.filter(l => l.temperature === 'hot').length },
    { key: 'warm', label: 'Warm', count: periodScopedLeads.filter(l => l.temperature === 'warm').length },
    { key: 'cold', label: 'Cold', count: periodScopedLeads.filter(l => l.temperature === 'cold').length },
    { key: 'new', label: 'New', count: periodScopedLeads.filter(l => l.status === 'new').length },
    { key: 'regular', label: 'Regular', count: periodScopedLeads.filter(l => l.status === 'regular').length },
  ];

  // Filtering
  const filteredLeads = useMemo(() => {
    return periodScopedLeads.filter(lead => {
      // Search
      const q = (searchQuery || '').trim().toLowerCase();
      const matchesSearch =
        !q ||
        (lead.name || '').toLowerCase().includes(q) ||
        (lead.email || '').toLowerCase().includes(q) ||
        (lead.phone || '').toLowerCase().includes(q) ||
        (lead.customerIntent || '').toLowerCase().includes(q);

      if (!matchesSearch) return false;

      // Tab filter
      if (activeTab === 'hot' && lead.temperature !== 'hot') return false;
      if (activeTab === 'warm' && lead.temperature !== 'warm') return false;
      if (activeTab === 'cold' && lead.temperature !== 'cold') return false;
      if (activeTab === 'new' && lead.status !== 'new') return false;
      if (activeTab === 'regular' && lead.status !== 'regular') return false;

      // Dropdown filters
      if (sourceFilter !== 'all' && lead.source !== sourceFilter) return false;
      if (statusFilter !== 'all' && lead.status !== statusFilter) return false;

      // URL search params specific filters
      if (stageParam && lead.pipelineStage !== stageParam) return false;
      if (filterParam === 'recent24h') {
        const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        if (new Date(lead.dateReceived) < oneDayAgo) return false;
      }

      return true;
    });
  }, [periodScopedLeads, searchQuery, activeTab, sourceFilter, statusFilter, stageParam, filterParam, now]);

  const handleAddLead = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLead.name.trim() || !newLead.phone.trim()) {
      playSound('notifications.actionUnavailable');
      setToastMessage('Name and phone number are required');
      return;
    }

    const existingSameContact = findMatchingLead(state.leads, {
      name: newLead.name.trim(),
      phone: newLead.phone.trim(),
    });
    if (existingSameContact) {
      playSound('notifications.actionUnavailable');
      setToastMessage(`A lead for ${existingSameContact.name} (${existingSameContact.phone}) already exists.`);
      return;
    }

    const nowIso = new Date().toISOString();
    const createdLead: Lead = {
      id: `lead-${Date.now()}`,
      name: newLead.name,
      email: newLead.email,
      phone: newLead.phone,
      source: newLead.source,
      status: getTimeBasedLeadStatus(nowIso),
      temperature: newLead.temperature,
      pipelineStage: 'leads',
      dateReceived: nowIso,
      lastActivity: nowIso,
      customerIntent: newLead.intent || 'General Inquiry',
      aiSummary: 'Manually created lead. Ready for initial contact.',
      aiQualification: 'Newly entered by team member.',
      notes: newLead.notes ? [newLead.notes] : [],
      firstTouchSource: newLead.source,
      lastTouchSource: newLead.source,
    };

    dispatch({ type: 'ADD_LEAD', lead: createdLead });
    playSound('leads.created');
    setIsAddModalOpen(false);
    setToastMessage(`Lead created: ${createdLead.name}`);
    setNewLead({
      name: '',
      email: '',
      phone: '',
      source: 'website',
      temperature: 'warm',
      intent: '',
      notes: '',
    });
  };

  const handleDeleteConfirm = () => {
    if (!leadToDelete) return;
    dispatch({ type: 'DELETE_LEAD', id: leadToDelete.id });
    playSound('leads.deleted');
    setToastMessage(`Lead ${leadToDelete.name} deleted`);
    setLeadToDelete(null);
    if (selectedLead?.id === leadToDelete.id) {
      setSelectedLead(null);
    }
  };

  const handleUpdateTemperature = (temp: LeadTemperature) => {
    if (!selectedLead) return;
    const updated = { ...selectedLead, temperature: temp };
    dispatch({ type: 'UPDATE_LEAD', lead: updated });
    setSelectedLead(updated);
    playSound('leads.stageChange');
    setToastMessage(`Updated ${updated.name} to ${temp.toUpperCase()}`);
  };

  const handleUpdateStatus = (status: LeadStatus) => {
    if (!selectedLead) return;
    const resolvedStatus = normalizeExplicitLeadStatus(status, selectedLead.dateReceived);
    const updated = { ...selectedLead, status: resolvedStatus };
    dispatch({ type: 'UPDATE_LEAD', lead: updated });
    setSelectedLead(updated);
    playSound('leads.saved');
    setToastMessage(`Status updated to ${resolvedStatus}`);
  };

  const handleExportCSV = () => {
    if (!state.leads || state.leads.length === 0) {
      playSound('notifications.actionUnavailable');
      setToastMessage('No leads to export.');
      return;
    }
    const headers = ['ID', 'Name', 'Phone', 'Email', 'Source', 'Status', 'Temperature', 'Pipeline Stage', 'Date Received'];
    const rows = state.leads.map(l => [
      `"${l.id}"`,
      `"${(l.name || '').replace(/"/g, '""')}"`,
      `"${(l.phone || '').replace(/"/g, '""')}"`,
      `"${(l.email || '').replace(/"/g, '""')}"`,
      `"${l.source || ''}"`,
      `"${l.status || ''}"`,
      `"${l.temperature || ''}"`,
      `"${l.pipelineStage || ''}"`,
      `"${l.dateReceived || ''}"`,
    ]);
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `leads_export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    playSound('analytics.reportExported');
    setToastMessage(`Exported ${state.leads.length} leads to CSV`);
  };

  if (isInvalidRouteTab) {
    return <Navigate to={buildTabUrl('/leads', 'all', searchParams)} replace />;
  }

  return (
    <div className="space-y-6">
      {/* Page Header Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4" style={staggerStyle(0, 260)}>
        <div>
          <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Leads & Customers</h2>
          <p className="text-sm text-surface-500 mt-0.5">
            Manage incoming prospects from all marketing and acquisition channels
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={handleExportCSV}
            className="btn-secondary text-xs sm:text-sm py-2"
          >
            <Download size={16} />
            <span>Export</span>
          </button>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="btn-primary text-xs sm:text-sm py-2"
          >
            <Plus size={16} />
            <span>Add Lead</span>
          </button>
        </div>
      </div>

      {/* Active Dashboard Filter Banner */}
      {(sourceParam || statusParam || stageParam || filterParam || periodParam) && (
        <div
          className="flex items-center justify-between p-3 px-4 rounded-xl bg-[#EAF5EF] border border-[#087F5B]/20 text-xs text-[#075C46] shadow-xs"
          style={staggerStyle(45, 240)}
        >
          <div className="flex items-center gap-2">
            <Filter size={14} className="text-[#087F5B]" />
            <span>
              Applied Dashboard Filter:{' '}
              <strong>
                {filterParam === 'recent24h'
                  ? 'Recent Inquiries (Last 24 Hours)'
                  : sourceParam
                  ? `Acquisition Source: ${formatSource(sourceParam as LeadSource)}`
                  : statusParam
                  ? `Status: ${statusParam.toUpperCase()}`
                  : stageParam
                  ? `Pipeline Stage: ${stageParam.replace(/_/g, ' ').toUpperCase()}`
                  : 'Filtered View'}
              </strong>
              {periodParam ? ` • Reporting Period: ${getDateRange(periodParam, now).label}` : ''}
            </span>
          </div>
          <button
            onClick={() => {
              playSound('interface.buttonSecondary');
              setSearchParams({}, { replace: true });
              setSourceFilter('all');
              setStatusFilter('all');
              navigate('/leads/all', { replace: true });
            }}
            className="text-xs font-semibold text-[#087F5B] hover:text-[#075C46] underline flex items-center gap-1 cursor-pointer"
          >
            <X size={13} />
            <span>Clear Filter & Show All</span>
          </button>
        </div>
      )}

      {/* Tabs and Filters */}
      <div
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-3 rounded-2xl border border-surface-200/60 shadow-xs"
        style={staggerStyle(80, 260)}
      >
        <TabGroup
          tabs={tabs}
          activeTab={activeTab}
          onChange={() => {}}
          getTabHref={(key) => buildTabUrl('/leads', key, searchParams)}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-full sm:w-64">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search name, phone, email..."
            />
          </div>

          <select
            value={sourceFilter}
            onChange={e => {
              setSourceFilter(e.target.value);
              playSound('charts.filter');
            }}
            className="input !w-auto text-xs py-2 bg-surface-50"
          >
            <option value="all">All Sources</option>
            <option value="meta_ads">Meta Ads</option>
            <option value="google_ads">Google Ads</option>
            <option value="website">Website Form</option>
            <option value="direct_call">Direct Call</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="referral">Referral</option>
            <option value="manual">Manual Entry</option>
          </select>

          <select
            value={statusFilter}
            onChange={e => {
              setStatusFilter(e.target.value);
              playSound('charts.filter');
            }}
            className="input !w-auto text-xs py-2 bg-surface-50"
          >
            <option value="all">All Statuses</option>
            {LEAD_STATUS_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Leads Table / Cards */}
      <div className="card !p-0 overflow-hidden shadow-xs" style={staggerStyle(145, 270)}>
        {state.isLoading && filteredLeads.length === 0 ? (
          <div className="p-6">
            <SkeletonLines label="Loading leads" lines={4} widths={["w-1/2", "w-full", "w-5/6", "w-2/3"]} />
          </div>
        ) : filteredLeads.length === 0 ? (
          <EmptyState
            icon={<Layers size={36} />}
            title="No leads found"
            description="No contacts match your current filters. Try resetting the search or filter options."
            action={
              <button
                onClick={() => {
                  playSound('interface.buttonSecondary');
                  setSearchQuery('');
                  setSourceFilter('all');
                  setStatusFilter('all');
                  navigate('/leads/all', { replace: true });
                }}
                className="btn-secondary mt-2 text-xs"
              >
                Reset Filters
              </button>
            }
          />
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Source</th>
                  <th>Status</th>
                  <th>Temperature</th>
                  <th>Received</th>
                  <th>Last Activity</th>
                  <th>Next Action</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.map((lead, idx) => (
                  <tr
                    key={lead.id}
                    onClick={() => setSelectedLead(lead)}
                    style={rowStaggerStyle(idx, 195, 22, 12, 220)}
                    className="hover:bg-primary-50/20 transition-colors"
                  >
                    <td>
                      <div>
                        <div className="font-semibold text-surface-900 text-sm flex items-center gap-1.5">
                          {lead.name || 'Unnamed Lead'}
                        </div>
                        <div className="text-xs text-surface-400 mt-0.5">
                          {[lead.phone, lead.email].filter(Boolean).join(' • ') || 'No contact info'}
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="inline-flex items-center text-xs font-medium text-surface-600 bg-surface-100 px-2 py-0.5 rounded-md">
                        {formatSource(lead.source)}
                      </span>
                    </td>
                    <td>
                      <StatusBadge status={lead.status} />
                    </td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        {lead.temperature === 'hot' && (
                          <span className="badge bg-red-50 text-red-600 flex items-center gap-1 font-medium">
                            <Flame size={12} className="fill-red-500" /> Hot
                          </span>
                        )}
                        {lead.temperature === 'warm' && (
                          <span className="badge bg-amber-50 text-amber-600 flex items-center gap-1 font-medium">
                            <Sun size={12} className="fill-amber-500" /> Warm
                          </span>
                        )}
                        {lead.temperature === 'cold' && (
                          <span className="badge bg-blue-50 text-blue-600 flex items-center gap-1 font-medium">
                            <Snowflake size={12} /> Cold
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="text-xs text-surface-500 whitespace-nowrap">
                        {new Date(lead.dateReceived).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                    </td>
                    <td>
                      <span className="text-xs text-surface-500 whitespace-nowrap flex items-center gap-1">
                        <Clock size={12} className="text-surface-400" />
                        {relativeTime(lead.lastActivity)}
                      </span>
                    </td>
                    <td className="max-w-[200px]">
                      <span className="text-xs text-surface-600 truncate block" title={lead.nextAction || 'None'}>
                        {lead.nextAction || '—'}
                      </span>
                    </td>
                    <td className="text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => setSelectedLead(lead)}
                          className="p-1.5 rounded-lg text-surface-400 hover:text-primary-600 hover:bg-surface-100 transition-colors"
                          title="View Details"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          onClick={() => setLeadToDelete(lead)}
                          className="p-1.5 rounded-lg text-surface-400 hover:text-danger-600 hover:bg-danger-50 transition-colors"
                          title="Delete Lead"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Lead Detail Modal */}
      {selectedLead && (
        <Modal
          open={!!selectedLead}
          onClose={() => setSelectedLead(null)}
          title={selectedLead.name}
          size="xl"
        >
          <div className="space-y-6">
            {/* Top Quick Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-surface-50 border border-surface-200/60">
              <div className="flex flex-wrap items-center gap-4 text-sm text-surface-700">
                {selectedLead.phone ? (
                  <a
                    href={`tel:${selectedLead.phone}`}
                    className="flex items-center gap-1.5 hover:text-primary-600 font-medium"
                  >
                    <Phone size={14} className="text-primary-500" />
                    {selectedLead.phone}
                  </a>
                ) : (
                  <span className="flex items-center gap-1.5 text-surface-400">
                    <Phone size={14} /> No phone
                  </span>
                )}
                {selectedLead.email ? (
                  <a
                    href={`mailto:${selectedLead.email}`}
                    className="flex items-center gap-1.5 hover:text-primary-600"
                  >
                    <Mail size={14} className="text-primary-500" />
                    {selectedLead.email}
                  </a>
                ) : (
                  <span className="flex items-center gap-1.5 text-surface-400">
                    <Mail size={14} /> No email
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-surface-400">Source:</span>
                <span className="text-xs font-semibold text-surface-800 bg-white px-2.5 py-1 rounded-md border border-surface-200">
                  {formatSource(selectedLead.source)}
                </span>
              </div>
            </div>

            {/* Split Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left Column: AI Insight & Activities */}
              <div className="space-y-4">
                {/* AI Summary Card */}
                <div className="p-4 rounded-xl bg-primary-50/50 border border-primary-100 space-y-2">
                  <div className="flex items-center gap-2 text-primary-700 font-medium text-sm">
                    <Sparkles size={16} />
                    <span>AI Qualification & Intent</span>
                  </div>
                  <p className="text-sm text-surface-700 leading-relaxed">
                    {selectedLead.aiSummary || 'AI has not generated a summary yet.'}
                  </p>
                  {selectedLead.customerIntent && (
                    <div className="pt-2 border-t border-primary-100 flex items-center justify-between text-xs">
                      <span className="text-surface-500">Declared Intent:</span>
                      <span className="font-semibold text-surface-800">{selectedLead.customerIntent}</span>
                    </div>
                  )}
                  {selectedLead.urgency && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-surface-500">Urgency:</span>
                      <span className={`font-semibold capitalize ${
                        selectedLead.urgency === 'high' ? 'text-red-600' : 'text-amber-600'
                      }`}>
                        {selectedLead.urgency}
                      </span>
                    </div>
                  )}
                </div>

                {/* Timeline */}
                <div className="border border-surface-200/70 rounded-xl p-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-surface-500 mb-3 flex items-center gap-1.5">
                    <Clock size={14} />
                    Activity Timeline
                  </h4>
                  <div className="space-y-3">
                    {(() => {
                      const matchedActivities = state.activities.filter(a =>
                        doesActivityBelongToLead(a, selectedLead)
                      );
                      if (matchedActivities.length === 0) {
                        return (
                          <p className="text-xs text-surface-400 italic">No past recorded activities for this lead.</p>
                        );
                      }
                      return matchedActivities.map(act => (
                        <div key={act.id} className="flex items-start gap-2.5 text-xs">
                          <div className="w-2 h-2 rounded-full bg-primary-500 mt-1.5 flex-shrink-0" />
                          <div className="flex-1">
                            <p className="text-surface-800 font-medium">{act.description}</p>
                            <span className="text-[10px] text-surface-400">
                              {new Date(act.date).toLocaleString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              </div>

              {/* Right Column: Controls & Notes */}
              <div className="space-y-4">
                {/* Manual Overrides */}
                <div className="border border-surface-200/70 rounded-xl p-4 space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-surface-500">
                    Lead Controls (Owner Override)
                  </h4>

                  <div>
                    <label className="text-xs text-surface-600 font-medium block mb-1.5">
                      Temperature Rating
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        onClick={() => handleUpdateTemperature('hot')}
                        className={`btn text-xs py-1.5 ${
                          selectedLead.temperature === 'hot'
                            ? 'bg-red-500 text-white font-medium'
                            : 'btn-secondary'
                        }`}
                      >
                        🔥 Hot
                      </button>
                      <button
                        onClick={() => handleUpdateTemperature('warm')}
                        className={`btn text-xs py-1.5 ${
                          selectedLead.temperature === 'warm'
                            ? 'bg-amber-500 text-white font-medium'
                            : 'btn-secondary'
                        }`}
                      >
                        ☀️ Warm
                      </button>
                      <button
                        onClick={() => handleUpdateTemperature('cold')}
                        className={`btn text-xs py-1.5 ${
                          selectedLead.temperature === 'cold'
                            ? 'bg-blue-500 text-white font-medium'
                            : 'btn-secondary'
                        }`}
                      >
                        ❄️ Cold
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-surface-600 font-medium block mb-1.5">
                      Status Stage
                    </label>
                    <select
                      value={selectedLead.status}
                      onChange={e => handleUpdateStatus(e.target.value as LeadStatus)}
                      className="input text-xs"
                    >
                      {LEAD_STATUS_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Internal Notes */}
                <div className="border border-surface-200/70 rounded-xl p-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-surface-500 mb-2">
                    Staff & Doctor Notes
                  </h4>
                  {selectedLead.notes && selectedLead.notes.length > 0 ? (
                    <ul className="space-y-2 text-xs text-surface-700">
                      {selectedLead.notes.map((note, idx) => (
                        <li key={idx} className="p-2.5 rounded-lg bg-surface-50 border border-surface-100">
                          {note}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-surface-400 italic">No notes added yet.</p>
                  )}
                </div>

                {/* Next Action Box */}
                <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/60">
                  <span className="text-xs font-semibold text-amber-800 block mb-0.5">Recommended Next Action:</span>
                  <p className="text-xs text-amber-900">{selectedLead.nextAction || 'None specified'}</p>
                </div>

                {/* Linked Page Records (Name + Phone Matched) */}
                {(() => {
                  const linkedMeetings = state.appointments.filter(
                    a => !a.isDeleted && doesAppointmentBelongToLead(a, selectedLead)
                  );
                  const linkedDeals = state.deals.filter(
                    d => !d.isDeleted && doesDealBelongToLead(d, selectedLead, state.appointments)
                  );
                  const linkedCalls = state.calls.filter(c => doesCallBelongToLead(c, selectedLead));
                  return (
                    <div className="border border-surface-200/70 rounded-xl p-4 space-y-2 bg-surface-50/50">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-surface-500">
                        Linked Operations (Name + Phone Verified)
                      </h4>
                      <div className="grid grid-cols-3 gap-2 text-center pt-1">
                        <div className="p-2 rounded-lg bg-white border border-surface-200/70">
                          <span className="text-[10px] text-surface-400 uppercase flex items-center justify-center gap-1">
                            <Calendar size={11} /> Meetings
                          </span>
                          <span className="text-sm font-bold font-mono text-surface-900 block mt-0.5">
                            {linkedMeetings.length}
                          </span>
                        </div>
                        <div className="p-2 rounded-lg bg-white border border-surface-200/70">
                          <span className="text-[10px] text-surface-400 uppercase flex items-center justify-center gap-1">
                            <FileCheck size={11} /> Deals
                          </span>
                          <span className="text-sm font-bold font-mono text-surface-900 block mt-0.5">
                            {linkedDeals.length}
                          </span>
                        </div>
                        <div className="p-2 rounded-lg bg-white border border-surface-200/70">
                          <span className="text-[10px] text-surface-400 uppercase flex items-center justify-center gap-1">
                            <PhoneCall size={11} /> Calls
                          </span>
                          <span className="text-sm font-bold font-mono text-surface-900 block mt-0.5">
                            {linkedCalls.length}
                          </span>
                        </div>
                      </div>
                      {linkedMeetings[0] && (
                        <p className="text-[11px] text-surface-600 pt-1">
                          Latest Meeting: <strong>{linkedMeetings[0].type}</strong> ({linkedMeetings[0].date} · {linkedMeetings[0].status})
                        </p>
                      )}
                      {linkedDeals[0] && (
                        <p className="text-[11px] text-surface-600">
                          Latest Deal: <strong className="uppercase">{linkedDeals[0].status}</strong> (${(linkedDeals[0].status === 'won' ? linkedDeals[0].contractValue : linkedDeals[0].potentialValue || 0).toLocaleString()})
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Invoice History Section */}
            <div className="border border-surface-200/70 rounded-xl p-4 space-y-3 bg-white">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-surface-500 flex items-center gap-1.5">
                  <FileText size={14} className="text-[#087F5B]" />
                  Invoice History ({leadInvoices.length})
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setEditingLeadDraft(null);
                    setInvoiceBuilderOpen(true);
                  }}
                  className="btn-primary text-xs py-1.5 px-3"
                >
                  <Plus size={13} /> Generate Invoice
                </button>
              </div>

              {leadInvoicesLoading ? (
                <p className="text-xs text-surface-400">Loading invoices...</p>
              ) : leadInvoices.length === 0 ? (
                <p className="text-xs text-surface-400 italic">
                  No invoices created for this lead yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {leadInvoices.map(inv => (
                    <div
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-surface-50 border border-surface-200/60 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-surface-900">
                            {inv.invoiceNumber || 'Draft (unassigned)'}
                          </span>
                          <StatusBadge status={inv.status} />
                        </div>
                        <p className="text-[11px] text-surface-500 mt-0.5">
                          Issued {formatDisplayDate(inv.issueDate)} · Due {formatDisplayDate(inv.dueDate)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-surface-900">
                          {formatInvoiceMoney(inv.totalAmount, inv.currency)}
                        </span>
                        {inv.status === 'draft' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLeadDraft(inv);
                              setInvoiceBuilderOpen(true);
                            }}
                            className="p-1.5 rounded-md text-surface-500 hover:text-primary-600 hover:bg-white border border-transparent hover:border-surface-200"
                            title="Continue Draft"
                          >
                            <Pencil size={13} />
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const blob = await api.fetchInvoicePdfBlob(
                                    inv,
                                    { logoUrl: state.settings.logoUrl, industry: state.settings.industry },
                                    true,
                                  );
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement('a');
                                  a.href = url;
                                  a.download = `${inv.invoiceNumber || 'invoice'}.pdf`;
                                  document.body.appendChild(a);
                                  a.click();
                                  document.body.removeChild(a);
                                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                                } catch (err: any) {
                                  setToastMessage(err?.message || 'Unable to download PDF.');
                                }
                              }}
                              className="p-1.5 rounded-md text-surface-500 hover:text-primary-600 hover:bg-white border border-transparent hover:border-surface-200"
                              title="Download PDF"
                            >
                              <Download size={13} />
                            </button>
                            {(inv.status === 'issued' || inv.status === 'overdue') && (
                              <button
                                type="button"
                                onClick={() => setMarkPaidTarget(inv)}
                                className="p-1.5 rounded-md text-[#087F5B] hover:bg-[#EAF5EF]"
                                title="Mark Paid"
                              >
                                <CheckCircle2 size={13} />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer Buttons */}
            <div className="flex justify-between items-center pt-4 border-t border-surface-100">
              <button
                onClick={() => {
                  setLeadToDelete(selectedLead);
                }}
                className="btn-danger text-xs py-2"
              >
                <Trash2 size={14} /> Delete Lead
              </button>
              <button onClick={() => setSelectedLead(null)} className="btn-secondary text-xs py-2">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Add Lead Modal */}
      <Modal
        open={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add New Lead"
        size="md"
      >
        <form onSubmit={handleAddLead} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-surface-700 block mb-1">Customer Full Name *</label>
            <input
              type="text"
              required
              value={newLead.name}
              onChange={e => setNewLead({ ...newLead, name: e.target.value })}
              placeholder="e.g. Eleanor Vance"
              className="input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-surface-700 block mb-1">Phone Number *</label>
              <input
                type="tel"
                required
                value={newLead.phone}
                onChange={e => setNewLead({ ...newLead, phone: e.target.value })}
                placeholder="+1 (555) 000-0000"
                className="input"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-surface-700 block mb-1">Email Address</label>
              <input
                type="email"
                value={newLead.email}
                onChange={e => setNewLead({ ...newLead, email: e.target.value })}
                placeholder="name@email.com"
                className="input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-surface-700 block mb-1">Acquisition Source</label>
              <select
                value={newLead.source}
                onChange={e => setNewLead({ ...newLead, source: e.target.value as LeadSource })}
                className="input"
              >
                <option value="website">Website Form</option>
                <option value="meta_ads">Meta Ads</option>
                <option value="google_ads">Google Ads</option>
                <option value="direct_call">Direct Call</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="manual">Manual Entry</option>
                <option value="referral">Referral</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-surface-700 block mb-1">Temperature</label>
              <select
                value={newLead.temperature}
                onChange={e => setNewLead({ ...newLead, temperature: e.target.value as LeadTemperature })}
                className="input"
              >
                <option value="hot">🔥 Hot</option>
                <option value="warm">☀️ Warm</option>
                <option value="cold">❄️ Cold</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-surface-700 block mb-1">Declared Intent / Service</label>
            <input
              type="text"
              value={newLead.intent}
              onChange={e => setNewLead({ ...newLead, intent: e.target.value })}
              placeholder="e.g. Teeth Whitening or Dental Implants"
              className="input"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-surface-700 block mb-1">Initial Notes</label>
            <textarea
              rows={3}
              value={newLead.notes}
              onChange={e => setNewLead({ ...newLead, notes: e.target.value })}
              placeholder="Any details the lead mentioned..."
              className="input"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-surface-100">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="btn-secondary text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary text-xs">
              Save Lead
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={!!leadToDelete}
        onClose={() => setLeadToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Lead"
        message={`Are you sure you want to delete ${leadToDelete?.name}? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
      />

      {/* Invoice Builder for Selected Lead */}
      {selectedLead && invoiceBuilderOpen && (
        <InvoiceBuilderModal
          open={invoiceBuilderOpen}
          onClose={() => {
            setInvoiceBuilderOpen(false);
            setEditingLeadDraft(null);
          }}
          lead={selectedLead}
          existingDraft={editingLeadDraft}
          onSaved={() => {}}
          onIssued={(issued) => {
            setToastMessage(`Invoice ${issued.invoiceNumber} issued.`);
          }}
        />
      )}

      {/* Permanent Mark Paid Confirmation */}
      <MarkPaidConfirmDialog
        invoice={markPaidTarget}
        isBusy={invoiceBusy}
        onConfirm={async (inv) => {
          setInvoiceBusy(true);
          try {
            const updated = await api.markInvoicePaid(inv.id);
            dispatch({ type: 'UPSERT_INVOICE', invoice: updated });
            setMarkPaidTarget(null);
            setToastMessage(`Invoice ${updated.invoiceNumber} marked as Paid.`);
          } catch (err: any) {
            setToastMessage(err?.message || 'Failed to mark invoice as paid.');
          } finally {
            setInvoiceBusy(false);
          }
        }}
        onClose={() => setMarkPaidTarget(null)}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
      )}
    </div>
  );
}
