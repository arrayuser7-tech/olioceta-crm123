import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import {
  FileText,
  Plus,
  Download,
  Eye,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  RefreshCw,
} from 'lucide-react';
import {
  INVOICES_TABS,
  buildTabUrl,
  resolveTabWithFallback,
} from '@/utils/tabRouting';
import {
  StatusBadge,
  TabGroup,
  SearchInput,
  Modal,
  Toast,
  EmptyState,
  ConfirmDialog,
  KPICard,
} from '@/components/ui';
import { SkeletonLines } from '@/components/ui/xevrion-loader-set';
import { staggerStyle, rowStaggerStyle } from '@/components/AnimatedNumber';
import { api } from '@/api/client';
import { useCRM } from '@/context/CRMContext';
import type { Invoice, InvoiceStatus } from '@/types';
import {
  formatDisplayDate,
  formatInvoiceMoney,
} from '@/utils/invoiceUtils';
import InvoiceBuilderModal from '@/components/invoices/InvoiceBuilderModal';
import ReceiptPrinterPreview from '@/components/invoices/ReceiptPrinterPreview';
import MarkPaidConfirmDialog from '@/components/invoices/MarkPaidConfirmDialog';
import { playSound } from '@/services/audio/AudioManager';

export default function Invoices() {
  const { state, dispatch } = useCRM();
  const { tab: routeTab } = useParams<{ tab?: string }>();
  const [searchParams] = useSearchParams();
  const statusParam = searchParams.get('status');

  const { activeTab, isInvalidRouteTab } = resolveTabWithFallback(
    INVOICES_TABS,
    'all',
    routeTab,
    statusParam,
  );

  const invoices = state.invoices;
  const [isLoading, setIsLoading] = useState(state.invoices.length === 0);
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error'>('success');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modals
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<Invoice | null>(null);
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [markPaidTarget, setMarkPaidTarget] = useState<Invoice | null>(null);
  const [draftToDelete, setDraftToDelete] = useState<Invoice | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Invoice | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [replaceMode, setReplaceMode] = useState(false);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToastType(type);
    setToastMessage(message);
  }, []);

  const loadInvoices = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const data = await api.getInvoices();
      dispatch({ type: 'SET_INVOICES', invoices: data });
    } catch (err: any) {
      if (!silent) showToast(err?.message || 'Failed to load invoices.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [dispatch, showToast]);

  useEffect(() => {
    void loadInvoices(state.invoices.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counts = useMemo(() => {
    const map: Record<string, number> = {
      all: invoices.length,
      draft: 0,
      issued: 0,
      paid: 0,
      overdue: 0,
      cancelled: 0,
    };
    for (const inv of invoices) {
      if (inv.status in map) map[inv.status]++;
    }
    return map;
  }, [invoices]);

  const summaryMetrics = useMemo(() => {
    let outstanding = 0;
    let paidTotal = 0;
    let overdueTotal = 0;
    for (const inv of invoices) {
      if (inv.status === 'issued') outstanding += inv.totalAmount;
      if (inv.status === 'overdue') {
        outstanding += inv.totalAmount;
        overdueTotal += inv.totalAmount;
      }
      if (inv.status === 'paid') paidTotal += inv.totalAmount;
    }
    return { outstanding, paidTotal, overdueTotal };
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter(inv => {
      if (activeTab !== 'all' && inv.status !== activeTab) return false;
      if (!q) return true;
      const hay = [
        inv.invoiceNumber || '',
        inv.customerSnapshot?.name || '',
        inv.customerSnapshot?.email || '',
        inv.customerSnapshot?.companyName || '',
        ...inv.items.map(i => i.description),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [invoices, activeTab, searchQuery]);

  const tabs = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'draft', label: 'Drafts', count: counts.draft },
    { key: 'issued', label: 'Issued', count: counts.issued },
    { key: 'paid', label: 'Paid', count: counts.paid },
    { key: 'overdue', label: 'Overdue', count: counts.overdue },
    { key: 'cancelled', label: 'Cancelled', count: counts.cancelled },
  ];

  const handleDownloadPdf = async (inv: Invoice) => {
    setBusyId(inv.id);
    try {
      const blob = await api.fetchInvoicePdfBlob(
        inv,
        { logoUrl: state.settings.logoUrl, industry: state.settings.industry },
        true,
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${inv.invoiceNumber || `draft-${inv.id.slice(0, 8)}`}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      playSound('analytics.reportExported');
    } catch (err: any) {
      showToast(err?.message || 'Unable to download PDF.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmMarkPaid = async (inv: Invoice) => {
    setBusyId(inv.id);
    try {
      const updated = await api.markInvoicePaid(inv.id);
      dispatch({ type: 'UPSERT_INVOICE', invoice: updated });
      if (viewingInvoice?.id === updated.id) setViewingInvoice(updated);
      setMarkPaidTarget(null);
      playSound('pipeline.dealWon');
      showToast(`Invoice ${updated.invoiceNumber} marked as Paid and added to Total Revenue.`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to mark invoice as paid.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDraft = async () => {
    if (!draftToDelete) return;
    setBusyId(draftToDelete.id);
    try {
      await api.deleteInvoiceDraft(draftToDelete.id);
      dispatch({ type: 'REMOVE_INVOICE', id: draftToDelete.id });
      if (viewingInvoice?.id === draftToDelete.id) setViewingInvoice(null);
      showToast('Draft deleted.');
      setDraftToDelete(null);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete draft.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelOrReplaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setBusyId(cancelTarget.id);
    try {
      if (replaceMode) {
        const replacement = await api.replaceInvoice(
          cancelTarget.id,
          cancelReason.trim() || 'Replaced with corrected invoice',
        );
        dispatch({ type: 'UPSERT_INVOICE', invoice: replacement });
        void loadInvoices(true);
        setViewingInvoice(null);
        setCancelTarget(null);
        setCancelReason('');
        setReplaceMode(false);
        setEditingDraft(replacement);
        setBuilderOpen(true);
        showToast('Original invoice cancelled. Edit the replacement draft and issue when ready.');
      } else {
        const cancelled = await api.cancelInvoice(
          cancelTarget.id,
          cancelReason.trim() || undefined,
        );
        dispatch({ type: 'UPSERT_INVOICE', invoice: cancelled });
        if (viewingInvoice?.id === cancelled.id) setViewingInvoice(cancelled);
        setCancelTarget(null);
        setCancelReason('');
        showToast(`Invoice ${cancelled.invoiceNumber || 'draft'} cancelled.`);
      }
    } catch (err: any) {
      showToast(err?.message || 'Operation failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (isInvalidRouteTab) {
    return <Navigate to={buildTabUrl('/invoices', 'all', searchParams, ['status'])} replace />;
  }

  const currency = state.settings.currency || 'USD';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4" style={staggerStyle(0, 260)}>
        <div>
          <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Invoices</h2>
          <p className="text-sm text-surface-500 mt-0.5">
            Draft, issue, download, and track client billing documents
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingDraft(null);
            setBuilderOpen(true);
          }}
          className="btn-primary text-xs sm:text-sm py-2"
        >
          <Plus size={16} />
          <span>New Invoice</span>
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" style={staggerStyle(50, 240)}>
        <KPICard
          title="Outstanding"
          value={formatInvoiceMoney(summaryMetrics.outstanding, currency)}
          subtitle={`${counts.issued + counts.overdue} open invoice${counts.issued + counts.overdue === 1 ? '' : 's'}`}
          icon={<FileText size={18} />}
        />
        <KPICard
          title="Collected (Paid)"
          value={formatInvoiceMoney(summaryMetrics.paidTotal, currency)}
          subtitle={`${counts.paid} paid invoice${counts.paid === 1 ? '' : 's'}`}
          icon={<CheckCircle2 size={18} />}
        />
        <KPICard
          title="Overdue"
          value={formatInvoiceMoney(summaryMetrics.overdueTotal, currency)}
          subtitle={`${counts.overdue} overdue · ${counts.draft} draft${counts.draft === 1 ? '' : 's'}`}
          icon={<XCircle size={18} />}
        />
      </div>

      {/* Tabs & Search */}
      <div
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-3 rounded-2xl border border-surface-200/60 shadow-xs"
        style={staggerStyle(95, 240)}
      >
        <TabGroup
          tabs={tabs}
          activeTab={activeTab}
          onChange={() => {}}
          getTabHref={key => buildTabUrl('/invoices', key, searchParams, ['status'])}
        />
        <div className="w-full sm:w-72">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search invoice #, client, service..."
          />
        </div>
      </div>

      {/* Table */}
      <div className="card !p-0 overflow-hidden shadow-xs" style={staggerStyle(140, 250)}>
        {isLoading && filteredInvoices.length === 0 ? (
          <div className="p-6">
            <SkeletonLines label="Loading invoices" lines={4} widths={['w-1/3', 'w-full', 'w-5/6', 'w-2/3']} />
          </div>
        ) : filteredInvoices.length === 0 ? (
          <EmptyState
            icon={<FileText size={36} />}
            title="No invoices found"
            description={
              activeTab === 'all'
                ? 'Create your first invoice here, from a Won deal, or inside any Lead details drawer.'
                : `No ${activeTab} invoices match your current filter.`
            }
            action={
              <button
                type="button"
                onClick={() => {
                  setEditingDraft(null);
                  setBuilderOpen(true);
                }}
                className="btn-primary mt-2 text-xs"
              >
                <Plus size={14} /> New Invoice
              </button>
            }
          />
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Client</th>
                  <th>Status</th>
                  <th>Issue Date</th>
                  <th>Due Date</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.map((inv, idx) => (
                  <tr
                    key={inv.id}
                    onClick={() => {
                      if (inv.status === 'draft') {
                        setEditingDraft(inv);
                        setBuilderOpen(true);
                      } else {
                        setViewingInvoice(inv);
                      }
                    }}
                    style={rowStaggerStyle(idx, 180, 20, 12, 220)}
                    className="hover:bg-primary-50/20 transition-colors cursor-pointer"
                  >
                    <td>
                      <div className="font-mono text-xs font-semibold text-surface-900">
                        {inv.invoiceNumber || (
                          <span className="text-surface-400 italic font-sans font-normal">
                            Draft (unassigned)
                          </span>
                        )}
                      </div>
                      {inv.replacesInvoiceId && (
                        <span className="text-[10px] text-[#087F5B]">Replacement</span>
                      )}
                    </td>
                    <td>
                      <div className="text-sm font-medium text-surface-900">
                        {inv.customerSnapshot?.name || 'Client'}
                      </div>
                      <div className="text-xs text-surface-400 truncate max-w-[200px]">
                        {inv.customerSnapshot?.companyName ||
                          inv.customerSnapshot?.email ||
                          inv.customerSnapshot?.phone ||
                          ''}
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={inv.status as InvoiceStatus} />
                    </td>
                    <td className="text-xs text-surface-600 whitespace-nowrap">
                      {formatDisplayDate(inv.issueDate)}
                    </td>
                    <td className="text-xs text-surface-600 whitespace-nowrap">
                      {formatDisplayDate(inv.dueDate)}
                    </td>
                    <td className="text-right font-mono text-sm font-semibold text-surface-900 whitespace-nowrap">
                      {formatInvoiceMoney(inv.totalAmount, inv.currency)}
                    </td>
                    <td className="text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        {inv.status === 'draft' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDraft(inv);
                                setBuilderOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-surface-400 hover:text-primary-600 hover:bg-surface-100 transition-colors"
                              title="Edit Draft"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDraftToDelete(inv)}
                              className="p-1.5 rounded-lg text-surface-400 hover:text-danger-600 hover:bg-danger-50 transition-colors"
                              title="Delete Draft"
                            >
                              <Trash2 size={15} />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setViewingInvoice(inv)}
                              className="p-1.5 rounded-lg text-surface-400 hover:text-primary-600 hover:bg-surface-100 transition-colors"
                              title="View Invoice"
                            >
                              <Eye size={15} />
                            </button>
                            <button
                              type="button"
                              disabled={busyId === inv.id}
                              onClick={() => handleDownloadPdf(inv)}
                              className="p-1.5 rounded-lg text-surface-400 hover:text-primary-600 hover:bg-surface-100 transition-colors"
                              title="Download PDF"
                            >
                              <Download size={15} />
                            </button>
                            {(inv.status === 'issued' || inv.status === 'overdue') && (
                              <button
                                type="button"
                                disabled={busyId === inv.id}
                                onClick={() => setMarkPaidTarget(inv)}
                                className="p-1.5 rounded-lg text-surface-400 hover:text-[#087F5B] hover:bg-[#EAF5EF] transition-colors"
                                title="Mark Paid"
                              >
                                <CheckCircle2 size={15} />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Builder Modal (New or Draft Edit) */}
      <InvoiceBuilderModal
        open={builderOpen}
        onClose={() => {
          setBuilderOpen(false);
          setEditingDraft(null);
        }}
        existingDraft={editingDraft}
        onSaved={() => {}}
        onIssued={(issued) => {
          showToast(`Invoice ${issued.invoiceNumber} issued.`);
        }}
      />

      {/* Issued / Paid / Overdue / Cancelled Viewer (static, no reprint animation) */}
      {viewingInvoice && (
        <Modal
          open={!!viewingInvoice}
          onClose={() => setViewingInvoice(null)}
          title={viewingInvoice.invoiceNumber || 'Invoice'}
          size="md"
        >
          <ReceiptPrinterPreview
            invoice={viewingInvoice}
            status={viewingInvoice.status}
            fallbackLogoUrl={state.settings.logoUrl}
            industry={state.settings.industry}
            skipAnimation={true}
            isBusy={busyId === viewingInvoice.id}
            onDownloadPdf={() => handleDownloadPdf(viewingInvoice)}
            onMarkPaid={() => setMarkPaidTarget(viewingInvoice)}
            onCancel={() => {
              setReplaceMode(false);
              setCancelReason('');
              setCancelTarget(viewingInvoice);
            }}
            onReplace={() => {
              setReplaceMode(true);
              setCancelReason('');
              setCancelTarget(viewingInvoice);
            }}
          />
        </Modal>
      )}

      {/* Permanent Mark Paid Confirmation */}
      <MarkPaidConfirmDialog
        invoice={markPaidTarget}
        isBusy={Boolean(markPaidTarget && busyId === markPaidTarget.id)}
        onConfirm={handleConfirmMarkPaid}
        onClose={() => setMarkPaidTarget(null)}
      />

      {/* Delete Draft Confirmation */}
      <ConfirmDialog
        open={!!draftToDelete}
        onClose={() => setDraftToDelete(null)}
        onConfirm={handleDeleteDraft}
        title="Delete Draft Invoice"
        message="Delete this unissued draft? No invoice number has been assigned yet."
        confirmLabel="Delete Draft"
        variant="danger"
      />

      {/* Cancel / Cancel & Replace Modal */}
      {cancelTarget && (
        <Modal
          open={!!cancelTarget}
          onClose={() => {
            setCancelTarget(null);
            setReplaceMode(false);
            setCancelReason('');
          }}
          title={replaceMode ? 'Cancel & Replace Invoice' : 'Cancel Invoice'}
          size="sm"
        >
          <form onSubmit={handleCancelOrReplaceSubmit} className="space-y-4">
            <p className="text-xs text-[#454D47] leading-relaxed">
              {replaceMode
                ? `Invoice ${cancelTarget.invoiceNumber || ''} will be marked Cancelled (preserving history) and a new unnumbered replacement draft will open with copied items.`
                : `Invoice ${cancelTarget.invoiceNumber || ''} will be marked Cancelled. This cannot be undone.`}
            </p>
            <div>
              <label className="text-xs font-medium text-[#454D47] block mb-1">
                Reason (optional)
              </label>
              <textarea
                rows={2}
                className="input text-xs"
                value={cancelReason}
                onChange={e => setCancelReason(e.target.value)}
                placeholder="e.g. Updated billing quantity or corrected client details"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#EDF0ED]">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="btn-secondary text-xs py-2 px-4"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={busyId === cancelTarget.id}
                className={replaceMode ? 'btn-primary text-xs py-2 px-4' : 'btn-danger text-xs py-2 px-4'}
              >
                {replaceMode ? <RefreshCw size={14} /> : <XCircle size={14} />}
                <span>{replaceMode ? 'Cancel & Create Draft' : 'Cancel Invoice'}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {toastMessage && (
        <Toast
          message={toastMessage}
          type={toastType}
          onClose={() => setToastMessage(null)}
        />
      )}
    </div>
  );
}
