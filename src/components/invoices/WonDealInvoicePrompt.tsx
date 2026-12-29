import { Award, FileText } from 'lucide-react';
import { Modal } from '@/components/ui';
import type { Deal } from '@/types';
import { formatInvoiceMoney } from '@/utils/invoiceUtils';

interface WonDealInvoicePromptProps {
  deal: Deal | null;
  currency?: string;
  isBusy?: boolean;
  onGenerate: (deal: Deal) => void;
  onIgnore: (deal: Deal) => void;
}

export default function WonDealInvoicePrompt({
  deal,
  currency = 'USD',
  isBusy = false,
  onGenerate,
  onIgnore,
}: WonDealInvoicePromptProps) {
  if (!deal) return null;

  return (
    <Modal
      open={!!deal}
      onClose={() => {
        if (!isBusy) onIgnore(deal);
      }}
      title="Deal Won"
      size="sm"
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3.5 p-4 rounded-xl bg-[#EAF5EF] border border-[#087F5B]/20">
          <div className="w-10 h-10 rounded-xl bg-[#087F5B] text-white flex items-center justify-center flex-shrink-0">
            <Award size={20} />
          </div>
          <div className="space-y-1 min-w-0">
            <p className="text-sm font-semibold text-[#171C19]">
              Congratulations! This deal has been won.
            </p>
            <p className="text-xs text-[#454D47] leading-relaxed">
              Would you like to generate an invoice for this client?
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-[#E8ECE8] bg-[#F5F6F4] p-3 text-xs space-y-1">
          <div className="flex justify-between gap-2">
            <span className="text-[#737B75]">Client</span>
            <span className="font-semibold text-[#171C19] truncate">{deal.customerName}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#737B75]">Contract Value</span>
            <span className="font-mono font-bold text-[#075C46]">
              {formatInvoiceMoney(deal.contractValue || 0, currency)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#EDF0ED]">
          <button
            type="button"
            onClick={() => onIgnore(deal)}
            disabled={isBusy}
            className="btn-secondary text-xs py-2 px-4"
          >
            Ignore for Now
          </button>
          <button
            type="button"
            onClick={() => onGenerate(deal)}
            disabled={isBusy}
            className="btn-primary text-xs py-2 px-4"
          >
            <FileText size={14} />
            <span>Generate Invoice</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
