import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  Trash2,
  CheckCircle2,
  SkipForward,
  Save,
  CalendarCheck2,
  Info,
} from 'lucide-react';
import { Modal } from '@/components/ui';
import ReceiptPrinterPreview from './ReceiptPrinterPreview';
import { api } from '@/api/client';
import { useCRM } from '@/context/CRMContext';
import type {
  Deal,
  Invoice,
  InvoiceBillingType,
  InvoiceRecurringInterval,
  Lead,
} from '@/types';
import {
  addDaysToIsoDate,
  computeInvoiceTotals,
  formatInvoiceMoney,
  getBusinessDateString,
} from '@/utils/invoiceUtils';
import { playSound } from '@/services/audio/AudioManager';

interface BuilderLineItem {
  description: string;
  quantity: string;
  unitPrice: string;
}

interface InvoiceBuilderModalProps {
  open: boolean;
  onClose: () => void;
  lead?: Lead | null;
  deal?: Deal | null;
  existingDraft?: Invoice | null;
  onSaved?: (invoice: Invoice) => void;
  onIssued?: (invoice: Invoice) => void;
}

const STEPS = [
  { key: 'client', label: 'Client', optional: false },
  { key: 'items', label: 'Services', optional: false },
  { key: 'adjustments', label: 'Tax & Discount', optional: true },
  { key: 'billing', label: 'Billing Type', optional: true },
  { key: 'dates', label: 'Dates & Terms', optional: false },
  { key: 'issuer', label: 'Issuer & Notes', optional: true },
  { key: 'preview', label: 'Preview', optional: false },
] as const;

const PAYMENT_TERMS_PRESETS = ['Due on Receipt', 'Net 7', 'Net 14', 'Net 30', 'Net 60'];

export default function InvoiceBuilderModal({
  open,
  onClose,
  lead,
  deal,
  existingDraft,
  onSaved,
  onIssued,
}: InvoiceBuilderModalProps) {
  const { state, dispatch } = useCRM();
  const settings = state.settings;
  const businessToday = useMemo(
    () => getBusinessDateString(settings.timezone),
    [settings.timezone],
  );

  const [stepIndex, setStepIndex] = useState(0);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [issuedResult, setIssuedResult] = useState<Invoice | null>(null);

  // Client snapshot
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientCompany, setClientCompany] = useState('');
  const [clientAddress, setClientAddress] = useState('');

  // Line items
  const [items, setItems] = useState<BuilderLineItem[]>([
    { description: '', quantity: '1', unitPrice: '' },
  ]);

  // Pricing adjustments
  const [currency, setCurrency] = useState(settings.currency || 'USD');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [taxRate, setTaxRate] = useState('0');

  // Billing terms (recurring is informational only)
  const [billingType, setBillingType] = useState<InvoiceBillingType>('one_time');
  const [recurringInterval, setRecurringInterval] =
    useState<InvoiceRecurringInterval>('monthly');

  // Dates & Terms — user MUST confirm before issuing!
  const [issueDate, setIssueDate] = useState(businessToday);
  const [dueDate, setDueDate] = useState(addDaysToIsoDate(businessToday, 14));
  const [paymentTerms, setPaymentTerms] = useState('Net 14');
  const [datesConfirmed, setDatesConfirmed] = useState(false);

  // Issuer snapshot & notes
  const [issuerName, setIssuerName] = useState(settings.businessName || '');
  const [issuerPhone, setIssuerPhone] = useState(settings.phone || '');
  const [issuerEmail, setIssuerEmail] = useState(settings.email || '');
  const [issuerAddress, setIssuerAddress] = useState(settings.address || '');
  const [issuerTaxId, setIssuerTaxId] = useState(settings.taxId || '');
  const [notes, setNotes] = useState('');

  const [savingDraft, setSavingDraft] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Stable idempotency key per draft session so repeated clicks never mint duplicate numbers
  const issueKeyRef = useRef<string>('');
  const initializedKeyRef = useRef<string>('');

  useEffect(() => {
    if (!open) {
      initializedKeyRef.current = '';
      return;
    }
    const initKey = `${existingDraft?.id || 'new'}-${lead?.id || ''}-${deal?.id || ''}`;
    if (initializedKeyRef.current === initKey) return;
    initializedKeyRef.current = initKey;

    issueKeyRef.current =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `issue-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    setIssuedResult(null);
    setErrorMsg(null);
    setSaveMessage(null);

    if (existingDraft) {
      setDraftId(existingDraft.id);
      setClientName(existingDraft.customerSnapshot?.name || '');
      setClientEmail(existingDraft.customerSnapshot?.email || '');
      setClientPhone(existingDraft.customerSnapshot?.phone || '');
      setClientCompany(existingDraft.customerSnapshot?.companyName || '');
      setClientAddress(existingDraft.customerSnapshot?.billingAddress || '');
      setItems(
        existingDraft.items && existingDraft.items.length > 0
          ? existingDraft.items.map(it => ({
              description: it.description,
              quantity: String(it.quantity),
              unitPrice: String(it.unitPrice),
            }))
          : [{ description: '', quantity: '1', unitPrice: '' }],
      );
      setCurrency(existingDraft.currency || settings.currency || 'USD');
      setDiscountAmount(String(existingDraft.discountAmount || 0));
      setTaxRate(String(existingDraft.taxRate || 0));
      setBillingType(existingDraft.billingType || 'one_time');
      setRecurringInterval(existingDraft.recurringInterval || 'monthly');
      setIssueDate(existingDraft.issueDate || businessToday);
      setDueDate(existingDraft.dueDate || addDaysToIsoDate(businessToday, 14));
      setPaymentTerms(existingDraft.paymentTerms || 'Net 14');
      // Require explicit confirmation before issuing existing drafts too
      setDatesConfirmed(false);
      setIssuerName(existingDraft.issuerSnapshot?.businessName || settings.businessName || '');
      setIssuerPhone(existingDraft.issuerSnapshot?.phone || settings.phone || '');
      setIssuerEmail(existingDraft.issuerSnapshot?.email || settings.email || '');
      setIssuerAddress(existingDraft.issuerSnapshot?.address || settings.address || '');
      setIssuerTaxId(existingDraft.issuerSnapshot?.taxId || settings.taxId || '');
      setNotes(existingDraft.notes || '');
      setStepIndex(existingDraft.items.length > 0 ? 6 : 0);
    } else {
      setDraftId(null);
      setClientName(lead?.name || deal?.customerName || '');
      setClientEmail(lead?.email || '');
      setClientPhone(lead?.phone || deal?.customerPhone || '');
      setClientCompany('');
      setClientAddress('');
      if (deal && deal.contractValue > 0) {
        setItems([
          {
            description: deal.aiSummary || lead?.customerIntent || `Contracted service — ${deal.customerName}`,
            quantity: '1',
            unitPrice: String(deal.contractValue),
          },
        ]);
      } else if (lead?.customerIntent) {
        setItems([{ description: lead.customerIntent, quantity: '1', unitPrice: '' }]);
      } else {
        setItems([{ description: '', quantity: '1', unitPrice: '' }]);
      }
      setCurrency(settings.currency || 'USD');
      setDiscountAmount('0');
      setTaxRate('0');
      setBillingType('one_time');
      setRecurringInterval('monthly');
      setIssueDate(businessToday);
      setDueDate(addDaysToIsoDate(businessToday, 14));
      setPaymentTerms('Net 14');
      setDatesConfirmed(false);
      setIssuerName(settings.businessName || '');
      setIssuerPhone(settings.phone || '');
      setIssuerEmail(settings.email || '');
      setIssuerAddress(settings.address || '');
      setIssuerTaxId(settings.taxId || '');
      setNotes('');
      setStepIndex(0);
    }
  }, [open, existingDraft, lead, deal, settings, businessToday]);

  const parsedItems = useMemo(
    () =>
      items
        .map(it => ({
          description: it.description.trim(),
          quantity: Number(it.quantity) || 0,
          unitPrice: Number(it.unitPrice) || 0,
        }))
        .filter(it => it.description.length > 0 || it.unitPrice > 0),
    [items],
  );

  const computedTotals = useMemo(
    () =>
      computeInvoiceTotals(
        parsedItems.map((it, idx) => ({
          ...it,
          position: idx,
          description: it.description || 'Service item',
          quantity: it.quantity > 0 ? it.quantity : 1,
          unitPrice: it.unitPrice >= 0 ? it.unitPrice : 0,
        })),
        Number(discountAmount) || 0,
        Number(taxRate) || 0,
      ),
    [parsedItems, discountAmount, taxRate],
  );

  const buildDraftPayload = (includeExplicitDates: boolean) => ({
    leadId: existingDraft?.leadId ?? lead?.id ?? deal?.leadId ?? null,
    dealId: existingDraft?.dealId ?? deal?.id ?? null,
    replacesInvoiceId: existingDraft?.replacesInvoiceId ?? null,
    currency: currency.trim().toUpperCase() || 'USD',
    taxRate: Math.min(100, Math.max(0, Number(taxRate) || 0)),
    discountAmount: Math.max(0, Number(discountAmount) || 0),
    billingType,
    recurringInterval: billingType === 'recurring' ? recurringInterval : null,
    // Before dates are confirmed/answered, let backend apply temporary business-timezone defaults
    ...(includeExplicitDates ? { issueDate, dueDate } : {}),
    paymentTerms: paymentTerms.trim() || 'Net 14',
    customerSnapshot: {
      name: clientName.trim() || 'Client',
      email: clientEmail.trim() || undefined,
      phone: clientPhone.trim() || undefined,
      companyName: clientCompany.trim() || undefined,
      billingAddress: clientAddress.trim() || undefined,
    },
    issuerSnapshot: {
      businessName: issuerName.trim() || settings.businessName || 'Business',
      logoUrl: settings.logoUrl,
      phone: issuerPhone.trim() || undefined,
      email: issuerEmail.trim() || undefined,
      address: issuerAddress.trim() || undefined,
      taxId: issuerTaxId.trim() || undefined,
    },
    notes: notes.trim() || null,
    items: parsedItems.map(it => ({
      description: it.description || 'Service item',
      quantity: it.quantity > 0 ? it.quantity : 1,
      unitPrice: it.unitPrice >= 0 ? it.unitPrice : 0,
    })),
  });

  const persistDraft = async (silent = false): Promise<Invoice | null> => {
    if (issuedResult) return issuedResult;
    setSavingDraft(true);
    setErrorMsg(null);
    try {
      const includeDates = datesConfirmed || stepIndex >= 4;
      const payload = buildDraftPayload(includeDates);

      let saved: Invoice;
      if (draftId) {
        saved = await api.updateInvoiceDraft(draftId, payload);
      } else {
        saved = await api.createInvoiceDraft(payload);
        setDraftId(saved.id);
        if (!datesConfirmed) {
          setIssueDate(saved.issueDate);
          setDueDate(saved.dueDate);
        }
      }
      setSaveMessage(silent ? 'Draft auto-saved' : 'Draft saved');
      dispatch({ type: 'UPSERT_INVOICE', invoice: saved });
      onSaved?.(saved);
      return saved;
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save draft.');
      return null;
    } finally {
      setSavingDraft(false);
    }
  };

  const handleNext = async () => {
    setErrorMsg(null);
    const current = STEPS[stepIndex];

    if (current.key === 'client' && !clientName.trim()) {
      setErrorMsg('Please enter the client name.');
      return;
    }
    if (current.key === 'items') {
      const valid = items.filter(it => it.description.trim().length > 0 && Number(it.quantity) > 0 && Number(it.unitPrice) >= 0);
      if (valid.length === 0) {
        setErrorMsg('Please add at least one service item with a description and price.');
        return;
      }
    }
    if (current.key === 'adjustments') {
      if ((Number(discountAmount) || 0) > computedTotals.subtotal) {
        setErrorMsg('Discount cannot exceed subtotal.');
        return;
      }
    }
    if (current.key === 'dates') {
      if (dueDate < issueDate) {
        setErrorMsg('Due date cannot be earlier than issue date.');
        return;
      }
      setDatesConfirmed(true);
    }

    await persistDraft(true);
    if (stepIndex < STEPS.length - 1) {
      setStepIndex(stepIndex + 1);
    }
  };

  const handleSkip = async () => {
    setErrorMsg(null);
    await persistDraft(true);
    if (stepIndex < STEPS.length - 1) {
      setStepIndex(stepIndex + 1);
    }
  };

  const handleBack = () => {
    setErrorMsg(null);
    if (stepIndex > 0) setStepIndex(stepIndex - 1);
  };

  const handleSaveAndClose = async () => {
    const saved = await persistDraft(false);
    if (saved) {
      playSound('leads.saved');
      onClose();
    }
  };

  const handleConfirmAndIssue = async () => {
    setErrorMsg(null);
    if (!datesConfirmed) {
      setErrorMsg('Please confirm the issue date and due date before issuing.');
      setStepIndex(4);
      return;
    }
    if (dueDate < issueDate) {
      setErrorMsg('Due date cannot be earlier than issue date.');
      setStepIndex(4);
      return;
    }
    if (parsedItems.length === 0) {
      setErrorMsg('Please add at least one line item before issuing.');
      setStepIndex(1);
      return;
    }
    if ((Number(discountAmount) || 0) > computedTotals.subtotal) {
      setErrorMsg('Discount cannot exceed subtotal.');
      setStepIndex(2);
      return;
    }

    setIssuing(true);
    try {
      const savedDraft = await persistDraft(true);
      if (!savedDraft) {
        setIssuing(false);
        return;
      }

      const issued = await api.issueInvoice(savedDraft.id, {
        confirmDates: true,
        issueDate,
        dueDate,
        idempotencyKey: issueKeyRef.current,
      });

      setIssuedResult(issued);
      setSaveMessage(`Issued ${issued.invoiceNumber}`);
      dispatch({ type: 'UPSERT_INVOICE', invoice: issued });
      playSound('pipeline.dealWon');
      onIssued?.(issued);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to issue invoice.');
    } finally {
      setIssuing(false);
    }
  };

  const handleDownloadPdf = async (inv: Invoice) => {
    try {
      const blob = await api.fetchInvoicePdfBlob(
        inv,
        { logoUrl: settings.logoUrl, industry: settings.industry },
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
      setErrorMsg(err?.message || 'Failed to download PDF.');
    }
  };

  const currentStep = STEPS[stepIndex];
  const previewInvoice = issuedResult || {
    id: draftId || undefined,
    status: 'draft' as const,
    invoiceNumber: null,
    currency: currency || 'USD',
    issueDate,
    dueDate,
    paymentTerms,
    billingType,
    recurringInterval: billingType === 'recurring' ? recurringInterval : null,
    subtotal: computedTotals.subtotal,
    taxRate: computedTotals.taxRate,
    taxAmount: computedTotals.taxAmount,
    discountAmount: computedTotals.discountAmount,
    totalAmount: computedTotals.totalAmount,
    customerSnapshot: {
      name: clientName || 'Client',
      email: clientEmail || undefined,
      phone: clientPhone || undefined,
      companyName: clientCompany || undefined,
      billingAddress: clientAddress || undefined,
    },
    issuerSnapshot: {
      businessName: issuerName || settings.businessName || 'Business',
      logoUrl: settings.logoUrl,
      phone: issuerPhone || undefined,
      email: issuerEmail || undefined,
      address: issuerAddress || undefined,
      taxId: issuerTaxId || undefined,
    },
    notes,
    items: computedTotals.items,
  };

  const applyPaymentTermsPreset = (term: string) => {
    setPaymentTerms(term);
    if (term === 'Due on Receipt') {
      setDueDate(issueDate);
    } else if (term === 'Net 7') {
      setDueDate(addDaysToIsoDate(issueDate, 7));
    } else if (term === 'Net 14') {
      setDueDate(addDaysToIsoDate(issueDate, 14));
    } else if (term === 'Net 30') {
      setDueDate(addDaysToIsoDate(issueDate, 30));
    } else if (term === 'Net 60') {
      setDueDate(addDaysToIsoDate(issueDate, 60));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        issuedResult
          ? `Invoice ${issuedResult.invoiceNumber}`
          : existingDraft?.replacesInvoiceId
          ? 'Create Replacement Invoice'
          : draftId
          ? 'Edit Draft Invoice'
          : 'Generate Invoice'
      }
      size={stepIndex === 6 || issuedResult ? 'md' : 'lg'}
    >
      <div className={issuedResult || stepIndex === 6 ? 'space-y-2.5' : 'space-y-4'}>
        {/* Progress Pills (Hidden after issued) */}
        {!issuedResult && (
          <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-[#EDF0ED]">
            {STEPS.map((s, idx) => {
              const isActive = idx === stepIndex;
              const isPast = idx < stepIndex;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  className={`text-[11px] px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#087F5B] text-white'
                      : isPast
                      ? 'bg-[#EAF5EF] text-[#075C46] hover:bg-[#d8eee3]'
                      : 'bg-[#F5F6F4] text-[#737B75] hover:bg-[#E8ECE8]'
                  }`}
                >
                  {idx + 1}. {s.label}
                </button>
              );
            })}
            {saveMessage && (
              <span className="ml-auto text-[11px] text-[#087F5B] font-medium">
                {savingDraft ? 'Saving...' : saveMessage}
              </span>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-lg bg-[#FAEEEE] border border-[#C44D4D]/25 text-xs text-[#C44D4D]">
            {errorMsg}
          </div>
        )}

        {/* Step Content */}
        {issuedResult ? (
          <div className="space-y-2.5">
            <div className="px-3 py-2 rounded-lg bg-[#EAF5EF] border border-[#087F5B]/20 text-xs text-[#075C46] flex items-center gap-2">
              <CheckCircle2 size={14} className="flex-shrink-0" />
              <span>
                Invoice <strong className="font-mono">{issuedResult.invoiceNumber}</strong> issued and locked.
              </span>
            </div>
            <ReceiptPrinterPreview
              invoice={issuedResult}
              status={issuedResult.status}
              fallbackLogoUrl={settings.logoUrl}
              industry={settings.industry}
              skipAnimation={false}
              printTriggerKey={issuedResult.invoiceNumber || issuedResult.id}
              onDownloadPdf={() => handleDownloadPdf(issuedResult)}
            />
            <div className="flex justify-end pt-2 border-t border-[#EDF0ED]">
              <button type="button" onClick={onClose} className="btn-secondary text-xs py-1.5 px-4">
                Done
              </button>
            </div>
          </div>
        ) : currentStep.key === 'client' ? (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-semibold text-[#171C19]">Who is this invoice for?</h4>
              <p className="text-xs text-[#737B75] mt-0.5">
                These details are snapshotted onto the invoice so future lead edits never alter historical records.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-[#454D47] block mb-1">Client Name *</label>
                <input
                  className="input text-sm"
                  value={clientName}
                  onChange={e => setClientName(e.target.value)}
                  placeholder="Full name"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#454D47] block mb-1">Company (optional)</label>
                <input
                  className="input text-sm"
                  value={clientCompany}
                  onChange={e => setClientCompany(e.target.value)}
                  placeholder="Company or organization"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#454D47] block mb-1">Email</label>
                <input
                  className="input text-sm"
                  type="email"
                  value={clientEmail}
                  onChange={e => setClientEmail(e.target.value)}
                  placeholder="client@company.com"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#454D47] block mb-1">Phone</label>
                <input
                  className="input text-sm"
                  value={clientPhone}
                  onChange={e => setClientPhone(e.target.value)}
                  placeholder="+1 (555) 000-0000"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-[#454D47] block mb-1">Billing Address (optional)</label>
              <textarea
                rows={2}
                className="input text-sm"
                value={clientAddress}
                onChange={e => setClientAddress(e.target.value)}
                placeholder="Street address, city, state, postal code"
              />
            </div>
          </div>
        ) : currentStep.key === 'items' ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-[#171C19]">What services or items are you billing for?</h4>
                <p className="text-xs text-[#737B75] mt-0.5">
                  Add one or more line items. Totals are recalculated server-side.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setItems([...items, { description: '', quantity: '1', unitPrice: '' }])}
                className="btn-secondary text-xs py-1.5 px-3 flex-shrink-0"
              >
                <Plus size={14} /> Add Item
              </button>
            </div>

            <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
              {items.map((item, idx) => (
                <div key={idx} className="p-3 rounded-xl border border-[#E8ECE8] bg-[#F5F6F4]/60 space-y-2.5">
                  <div className="flex items-start gap-2">
                    <textarea
                      rows={2}
                      className="input text-xs flex-1 bg-white"
                      placeholder="Service description (long descriptions wrap cleanly on the invoice & PDF)"
                      value={item.description}
                      onChange={e => {
                        const next = [...items];
                        next[idx] = { ...next[idx], description: e.target.value };
                        setItems(next);
                      }}
                    />
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setItems(items.filter((_, i) => i !== idx))}
                        className="p-2 rounded-lg text-[#737B75] hover:text-[#C44D4D] hover:bg-[#FAEEEE] transition-colors cursor-pointer"
                        title="Remove item"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2.5 items-center">
                    <div>
                      <label className="text-[10px] text-[#737B75] uppercase font-medium block mb-0.5">Qty</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        className="input text-xs bg-white font-mono"
                        value={item.quantity}
                        onChange={e => {
                          const next = [...items];
                          next[idx] = { ...next[idx], quantity: e.target.value };
                          setItems(next);
                        }}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[#737B75] uppercase font-medium block mb-0.5">Unit Price ({currency})</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="input text-xs bg-white font-mono"
                        value={item.unitPrice}
                        onChange={e => {
                          const next = [...items];
                          next[idx] = { ...next[idx], unitPrice: e.target.value };
                          setItems(next);
                        }}
                      />
                    </div>
                    <div className="text-right pt-4">
                      <span className="text-xs font-mono font-semibold text-[#171C19]">
                        {formatInvoiceMoney((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0), currency)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end text-xs font-medium text-[#5B635D]">
              Subtotal: <span className="font-mono font-bold text-[#171C19] ml-2">{formatInvoiceMoney(computedTotals.subtotal, currency)}</span>
            </div>
          </div>
        ) : currentStep.key === 'adjustments' ? (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-semibold text-[#171C19]">Any discount, tax, or currency changes?</h4>
              <p className="text-xs text-[#737B75] mt-0.5">
                Leave at 0 if not applicable. Final amounts are always verified server-side.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-medium text-[#454D47] block mb-1">Currency</label>
                <select
                  className="input text-sm font-mono"
                  value={currency}
                  onChange={e => setCurrency(e.target.value)}
                >
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                  <option value="CAD">CAD</option>
                  <option value="AUD">AUD</option>
                  <option value="BDT">BDT</option>
                  <option value="INR">INR</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-[#454D47] block mb-1">Discount Amount</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="input text-sm font-mono"
                  value={discountAmount}
                  onChange={e => setDiscountAmount(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#454D47] block mb-1">Tax Rate (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  className="input text-sm font-mono"
                  value={taxRate}
                  onChange={e => setTaxRate(e.target.value)}
                />
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#F5F6F4] border border-[#E8ECE8] space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#737B75]">Subtotal</span>
                <span className="font-mono">{formatInvoiceMoney(computedTotals.subtotal, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737B75]">Discount</span>
                <span className="font-mono">−{formatInvoiceMoney(computedTotals.discountAmount, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737B75]">Tax ({computedTotals.taxRate}%)</span>
                <span className="font-mono">{formatInvoiceMoney(computedTotals.taxAmount, currency)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#DDE2DD] text-sm font-bold text-[#075C46]">
                <span>Total</span>
                <span className="font-mono">{formatInvoiceMoney(computedTotals.totalAmount, currency)}</span>
              </div>
            </div>
          </div>
        ) : currentStep.key === 'billing' ? (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-semibold text-[#171C19]">Is this a one-time or recurring invoice?</h4>
              <p className="text-xs text-[#737B75] mt-0.5">
                Recurring cadence is recorded as informational terms only.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setBillingType('one_time')}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  billingType === 'one_time'
                    ? 'border-[#087F5B] bg-[#EAF5EF]'
                    : 'border-[#E8ECE8] bg-white hover:bg-[#F5F6F4]'
                }`}
              >
                <div className="text-sm font-semibold text-[#171C19]">One-time Invoice</div>
                <p className="text-xs text-[#737B75] mt-1">Single billing cycle for this service or deal.</p>
              </button>
              <button
                type="button"
                onClick={() => setBillingType('recurring')}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  billingType === 'recurring'
                    ? 'border-[#087F5B] bg-[#EAF5EF]'
                    : 'border-[#E8ECE8] bg-white hover:bg-[#F5F6F4]'
                }`}
              >
                <div className="text-sm font-semibold text-[#171C19]">Recurring Terms (Info Only)</div>
                <p className="text-xs text-[#737B75] mt-1">Displays recurring schedule on the invoice document only.</p>
              </button>
            </div>

            {billingType === 'recurring' && (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-[#454D47] block mb-1">Recurring Interval</label>
                  <select
                    className="input text-sm"
                    value={recurringInterval}
                    onChange={e => setRecurringInterval(e.target.value as InvoiceRecurringInterval)}
                  >
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>
                <div className="p-3 rounded-lg bg-[#FBF4E8] border border-[#B7791F]/25 text-xs text-[#7A5416] flex items-start gap-2">
                  <Info size={14} className="flex-shrink-0 mt-0.5" />
                  <span>
                    Informational only: automatic recurring invoice generation and payment collection are not enabled.
                  </span>
                </div>
              </div>
            )}
          </div>
        ) : currentStep.key === 'dates' ? (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-semibold text-[#171C19]">Confirm issue date, due date, and payment terms</h4>
              <p className="text-xs text-[#737B75] mt-0.5">
                Draft defaults use your business timezone ({settings.timezone || 'UTC'}). Please confirm both dates before issuing.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PAYMENT_TERMS_PRESETS.map(term => (
                <button
                  key={term}
                  type="button"
                  onClick={() => applyPaymentTermsPreset(term)}
                  className={`text-xs px-3 py-1 rounded-full border cursor-pointer transition-colors ${
                    paymentTerms === term
                      ? 'bg-[#EAF5EF] border-[#087F5B] text-[#075C46] font-semibold'
                      : 'bg-white border-[#E8ECE8] text-[#5B635D] hover:bg-[#F5F6F4]'
                  }`}
                >
                  {term}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-medium text-[#454D47] block mb-1">Issue Date *</label>
                <input
                  type="date"
                  className="input text-sm font-mono"
                  value={issueDate}
                  onChange={e => setIssueDate(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#454D47] block mb-1">Due Date *</label>
                <input
                  type="date"
                  min={issueDate}
                  className="input text-sm font-mono"
                  value={dueDate}
                  onChange={e => setDueDate(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[#454D47] block mb-1">Payment Terms</label>
                <input
                  className="input text-sm"
                  value={paymentTerms}
                  onChange={e => setPaymentTerms(e.target.value)}
                  placeholder="e.g. Net 14"
                />
              </div>
            </div>
            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[#E8ECE8] bg-[#F5F6F4] cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={datesConfirmed}
                onChange={e => setDatesConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#087F5B]"
              />
              <span className="text-[#171C19]">
                <strong className="inline-flex items-center gap-1">
                  <CalendarCheck2 size={13} className="text-[#087F5B]" /> I confirm the issue date ({issueDate}) and due date ({dueDate}) are correct.
                </strong>
                <span className="block text-[11px] text-[#737B75] mt-0.5">
                  The invoice number (e.g. INV-{issueDate.slice(0, 4)}-0001) will be assigned only when you click Confirm & Generate PDF.
                </span>
              </span>
            </label>
          </div>
        ) : currentStep.key === 'issuer' ? (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-semibold text-[#171C19]">Business sender details & optional notes</h4>
              <p className="text-xs text-[#737B75] mt-0.5">
                Prefilled from Business Settings and snapshotted onto this invoice.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-[#454D47] block mb-1">Business Name</label>
                <input className="input text-sm" value={issuerName} onChange={e => setIssuerName(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium text-[#454D47] block mb-1">Tax ID (optional)</label>
                <input className="input text-sm font-mono" value={issuerTaxId} onChange={e => setIssuerTaxId(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium text-[#454D47] block mb-1">Business Email</label>
                <input className="input text-sm" value={issuerEmail} onChange={e => setIssuerEmail(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium text-[#454D47] block mb-1">Business Phone</label>
                <input className="input text-sm" value={issuerPhone} onChange={e => setIssuerPhone(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-[#454D47] block mb-1">Business Address</label>
              <input className="input text-sm" value={issuerAddress} onChange={e => setIssuerAddress(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-[#454D47] block mb-1">Notes / Payment Instructions (optional)</label>
              <textarea
                rows={3}
                className="input text-sm"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Thank you for your business. Bank details or instructions..."
              />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {!datesConfirmed && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[#B7791F]/30 bg-[#FBF4E8] cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={datesConfirmed}
                  onChange={e => setDatesConfirmed(e.target.checked)}
                  className="mt-0.5 accent-[#087F5B]"
                />
                <span className="text-[#6B4A14]">
                  Confirm temporary dates before issuing: Issue <strong>{issueDate}</strong> · Due <strong>{dueDate}</strong>
                </span>
              </label>
            )}
            <ReceiptPrinterPreview
              invoice={previewInvoice}
              status="draft"
              fallbackLogoUrl={settings.logoUrl}
              industry={settings.industry}
              skipAnimation={true}
              datesConfirmed={datesConfirmed}
              saveStatusLabel={savingDraft ? 'Saving...' : saveMessage || 'Total'}
              isBusy={issuing || savingDraft}
              onEdit={() => setStepIndex(0)}
              onSaveDraft={handleSaveAndClose}
              onConfirmAndIssue={handleConfirmAndIssue}
            />
          </div>
        )}

        {/* Navigation Footer (steps 0..5) */}
        {!issuedResult && currentStep.key !== 'preview' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-[#EDF0ED]">
            <div className="flex items-center gap-2">
              {stepIndex > 0 && (
                <button
                  type="button"
                  onClick={handleBack}
                  disabled={savingDraft}
                  className="btn-secondary text-xs py-2 px-3.5"
                >
                  <ArrowLeft size={14} /> Back
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveAndClose}
                disabled={savingDraft}
                className="btn-secondary text-xs py-2 px-3.5"
              >
                <Save size={14} /> Save Draft
              </button>
            </div>

            <div className="flex items-center gap-2">
              {currentStep.optional && (
                <button
                  type="button"
                  onClick={handleSkip}
                  disabled={savingDraft}
                  className="btn-secondary text-xs py-2 px-3.5"
                >
                  <SkipForward size={14} /> Skip
                </button>
              )}
              <button
                type="button"
                onClick={handleNext}
                disabled={savingDraft}
                className="btn-primary text-xs py-2 px-4"
              >
                <span>{savingDraft ? 'Saving...' : 'Continue'}</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
