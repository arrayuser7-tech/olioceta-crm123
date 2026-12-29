import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Modal } from '@/components/ui';
import type { Invoice } from '@/types';
import { formatInvoiceMoney } from '@/utils/invoiceUtils';

interface MarkPaidConfirmDialogProps {
  invoice: Invoice | null;
  isBusy?: boolean;
  onConfirm: (invoice: Invoice) => void;
  onClose: () => void;
}

export default function MarkPaidConfirmDialog({
  invoice,
  isBusy = false,
  onConfirm,
  onClose,
}: MarkPaidConfirmDialogProps) {
  if (!invoice) return null;

  return (
    <Modal
      open={!!invoice}
      onClose={() => {
        if (!isBusy) onClose();
      }}
      title="Confirm Mark as Paid"
      size="sm"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FBF4E8] border border-[#B7791F]/25">
          <AlertTriangle size={18} className="text-[#B7791F] flex-shrink-0 mt-0.5" />
          <div className="text-xs text-[#6B4A14] leading-relaxed space-y-1">
            <p className="font-semibold text-[#171C19]">
              This action is permanent and cannot be undone.
            </p>
            <p>
              Once marked as <strong>Paid</strong>, this invoice cannot be reverted, cancelled, or changed to overdue.
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-[#E8ECE8] bg-[#F5F6F4] p-3 text-xs space-y-1">
          <div className="flex justify-between gap-2">
            <span className="text-[#737B75]">Invoice</span>
            <span className="font-mono font-semibold text-[#171C19]">
              {invoice.invoiceNumber || 'Invoice'}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#737B75]">Client</span>
            <span className="font-medium text-[#171C19] truncate">
              {invoice.customerSnapshot?.name || 'Client'}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#737B75]">Total Paid</span>
            <span className="font-mono font-bold text-[#075C46]">
              {formatInvoiceMoney(invoice.totalAmount, invoice.currency)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#EDF0ED]">
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="btn-secondary text-xs py-2 px-4"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(invoice)}
            disabled={isBusy}
            className="btn-primary text-xs py-2 px-4"
          >
            <CheckCircle2 size={14} />
            <span>{isBusy ? 'Saving...' : 'Yes, Mark as Paid'}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
