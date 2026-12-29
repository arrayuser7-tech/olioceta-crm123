import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from 'framer-motion';
import { cn } from '@/lib/utils';
import type { Invoice, InvoiceStatus } from '@/types';
import {
  formatDisplayDate,
  formatInvoiceMoney,
  formatRecurringLabel,
} from '@/utils/invoiceUtils';

/* -------------------------------------------------------------------------- */
/*  Types & ReceiptPrinter Physics (faithful to reference code)               */
/* -------------------------------------------------------------------------- */

export interface ReceiptPrinterPreviewProps {
  invoice: Partial<Invoice> & {
    currency: string;
    issueDate: string;
    dueDate: string;
    subtotal: number;
    taxRate: number;
    taxAmount: number;
    discountAmount: number;
    totalAmount: number;
    items: Array<{
      id?: string;
      description: string;
      quantity: number;
      unitPrice: number;
      total: number;
    }>;
  };
  status?: InvoiceStatus;
  datesConfirmed?: boolean;
  /** Business logo fallback from Settings when snapshot lacks logoUrl */
  fallbackLogoUrl?: string | null;
  /** Business industry/tagline fallback from Settings */
  industry?: string | null;
  /**
   * When true, mounts immediately at full rest with no printing animation
   * or reprint controls (used when viewing already-generated invoices).
   */
  skipAnimation?: boolean;
  /** Change this key (e.g. when newly issued) to feed the receipt out once */
  printTriggerKey?: string;
  onEdit?: () => void;
  onSaveDraft?: () => void;
  onConfirmAndIssue?: () => void;
  onDownloadPdf?: () => void;
  onMarkPaid?: () => void;
  onCancel?: () => void;
  onReplace?: () => void;
  isBusy?: boolean;
  saveStatusLabel?: string | null;
  className?: string;
}

type Phase = 'idle' | 'printing' | 'printed' | 'torn';

const TEAR = 74; // px of pulling before the paper gives
const HOLD = 0.24; // how much it follows until then
const REST = { y: 20, r: -1.8 };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const TEETH_DOWN =
  'conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg)';
const TEETH_UP =
  'conic-gradient(from 135deg at top,#0000,#000 1deg 89deg,#0000 90deg)';

/** Stepped thermal motor feed (smooth, brisk ~1.1s, pure GPU transform) */
const LINES = 18;
const feed = (() => {
  const at = [0];
  const times = [0];
  const weight = Array.from(
    { length: LINES },
    (_, i) => 1 + ((i * 7) % 5) * 0.12 + (i === 4 || i === 10 || i === 14 ? 0.7 : 0),
  );
  const sum = weight.reduce((a, b) => a + b, 0);
  let t = 0;
  weight.forEach((w, i) => {
    at.push((i + 1) / LINES, (i + 1) / LINES);
    times.push(
      (t + Math.min(0.62, w * 0.62)) / sum,
      i === LINES - 1 ? 1 : (t + w) / sum,
    );
    t += w;
  });
  return { at, times };
})();

/* -------------------------------------------------------------------------- */
/*  Component                                                                 */
/* -------------------------------------------------------------------------- */

export default function ReceiptPrinterPreview({
  invoice,
  status,
  datesConfirmed = true,
  fallbackLogoUrl,
  industry,
  skipAnimation = true,
  printTriggerKey,
  onEdit,
  onSaveDraft,
  onConfirmAndIssue,
  onDownloadPdf,
  onMarkPaid,
  onCancel,
  onReplace,
  isBusy = false,
  saveStatusLabel,
  className,
}: ReceiptPrinterPreviewProps) {
  const reduce = useReducedMotion();
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);

  const effectiveStatus: InvoiceStatus = status || invoice.status || 'draft';
  const isDraft = effectiveStatus === 'draft';
  const isFinalIssued =
    effectiveStatus === 'issued' || effectiveStatus === 'overdue';
  const canReplace =
    effectiveStatus === 'issued' ||
    effectiveStatus === 'overdue' ||
    effectiveStatus === 'cancelled';

  const shouldSkipAnim = Boolean(skipAnimation) || Boolean(reduce);
  const [phase, setPhase] = useState<Phase>(() =>
    shouldSkipAnim ? 'printed' : 'idle',
  );
  const now = useRef<Phase>(shouldSkipAnim ? 'printed' : 'idle');
  const go = useCallback((p: Phase) => {
    now.current = p;
    setPhase(p);
  }, []);

  const money = useCallback(
    (v: number) =>
      formatInvoiceMoney(Number.isFinite(v) ? v : 0, invoice.currency || 'USD'),
    [invoice.currency],
  );
  const plain = (v: number) => (Number.isFinite(v) ? v : 0).toFixed(2);

  const refCode = invoice.invoiceNumber || 'DRAFT';
  const seed = useMemo(
    () => [...refCode].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7),
    [refCode],
  );

  // Rolling LCD total
  const amount = useMotionValue(invoice.totalAmount || 0);
  const amountText = useTransform(amount, (v) => money(v));
  useEffect(() => {
    const target = Number.isFinite(invoice.totalAmount) ? invoice.totalAmount : 0;
    if (shouldSkipAnim) {
      amount.set(target);
      return;
    }
    const ctrl = animate(amount, target, {
      duration: 0.3,
      ease: [0.23, 1, 0.32, 1],
    });
    return () => ctrl.stop();
  }, [invoice.totalAmount, amount, shouldSkipAnim]);

  /* ---- Paper Motion Values (GPU transform only) ---- */
  const fed = useMotionValue(shouldSkipAnim ? 1 : 0);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const r = useMotionValue(0);
  const grip = useMotionValue(0);
  const paper = useTransform(
    [fed, x, y, r],
    ([f, dx, dy, deg]: number[]) =>
      `translate3d(${dx.toFixed(2)}px, calc(${((f - 1) * 100).toFixed(2)}% + ${dy.toFixed(2)}px), 0) rotate(${deg.toFixed(2)}deg)`,
  );

  const playedKeyRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (shouldSkipAnim) {
      fed.stop();
      x.stop();
      y.stop();
      r.stop();
      fed.set(1);
      x.set(0);
      y.set(0);
      r.set(0);
      go('printed');
      return;
    }
    const key = printTriggerKey || refCode;
    if (playedKeyRef.current === key) return;
    playedKeyRef.current = key;

    fed.stop();
    x.stop();
    y.stop();
    r.stop();
    fed.set(0);
    x.set(0);
    y.set(0);
    r.set(0);
    go('printing');
    const ctrl = animate(fed, feed.at, {
      duration: 1.15,
      times: feed.times,
      ease: 'linear',
      onComplete: () => go('printed'),
    });
    return () => ctrl.stop();
  }, [shouldSkipAnim, printTriggerKey, refCode, fed, x, y, r, go]);

  const settle = (vx = 0, vy = 0) => {
    const s = reduce
      ? { duration: 0 }
      : { type: 'spring' as const, duration: 0.5, bounce: 0.22 };
    animate(y, REST.y, { ...s, velocity: vy });
    animate(x, 0, { ...s, velocity: vx });
    animate(r, REST.r, s);
  };

  // Purely visual pull-to-tear (never mutates financial status)
  const tear = () => {
    go('torn');
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.([8, 14, 12]);
    }
  };

  /* ---- Pull-to-Tear Drag Physics ---- */
  const drag = useRef<{
    id: number;
    sx: number;
    sy: number;
    bx: number;
    by: number;
    dx: number;
    dy: number;
    free: boolean;
    held: number;
  } | null>(null);

  const follow = () => {
    const d = drag.current;
    if (!d) return;
    if (!d.free) {
      const pull = d.dy < 0 ? d.dy * 0.06 : d.dy * HOLD;
      y.set(pull);
      x.set(d.dx * 0.03);
      r.set(clamp(-d.dx * 0.014 * clamp(d.dy / TEAR, 0, 1), -2.4, 2.4));
    } else {
      const g = grip.get();
      y.set(d.by + d.dy - g * d.held);
      x.set(d.bx + d.dx * (1 - g * 0.97));
      r.set(clamp(d.dx * 0.035, -9, 9) * (1 - g) + r.get() * g);
    }
  };

  useMotionValueEvent(grip, 'change', follow);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (
      (phase !== 'printed' && phase !== 'torn') ||
      drag.current ||
      (e.pointerType === 'mouse' && e.button !== 0)
    ) {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    [x, y, r].forEach((m) => m.stop());
    grip.stop();
    grip.set(0);
    drag.current = {
      id: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      bx: x.get(),
      by: phase === 'torn' ? y.get() : 0,
      dx: 0,
      dy: 0,
      free: phase === 'torn',
      held: 0,
    };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.dx = e.clientX - d.sx;
    d.dy = e.clientY - d.sy;
    if (!d.free && d.dy > TEAR) {
      d.held = d.dy * (1 - HOLD);
      d.free = true;
      grip.set(1);
      if (reduce) grip.set(0);
      else animate(grip, 0, { type: 'spring', duration: 0.3, bounce: 0.2 });
      tear();
    }
    follow();
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    grip.stop();
    if (d.free) {
      settle(x.getVelocity(), y.getVelocity());
      return;
    }
    const s = { type: 'spring' as const, duration: 0.36, bounce: 0.28 };
    animate(y, 0, s);
    animate(x, 0, s);
    animate(r, 0, s);
  };

  // LED & live status copy inside recessed LCD
  const ledColorClass =
    phase === 'printing'
      ? 'bg-[#ffc14d] shadow-[0_0_8px_#ffc14d]'
      : effectiveStatus === 'overdue'
      ? 'bg-[#ff6b6b] shadow-[0_0_8px_#ff6b6b]'
      : effectiveStatus === 'cancelled'
      ? 'bg-[#94a39a]'
      : effectiveStatus === 'draft'
      ? 'bg-[#ffc14d] shadow-[0_0_8px_#ffc14d]'
      : 'bg-[#53e08d] shadow-[0_0_8px_#53e08d]';

  const lcdStatus =
    phase === 'printing'
      ? 'Printing'
      : phase === 'torn'
      ? effectiveStatus === 'paid'
        ? 'Paid'
        : 'Detached'
      : isDraft
      ? 'Draft ready'
      : effectiveStatus.charAt(0).toUpperCase() + effectiveStatus.slice(1);

  // Cream main button — NO reprint or Print invoice on generated invoices
  const actionLabel = isDraft
    ? isBusy
      ? 'Generating PDF...'
      : 'Confirm & Generate PDF'
    : phase === 'printing'
    ? 'Printing'
    : isBusy
    ? 'Downloading...'
    : 'Download PDF';

  const primaryDisabled =
    isBusy ||
    phase === 'printing' ||
    (isDraft &&
      Boolean(onConfirmAndIssue) &&
      (!datesConfirmed || invoice.items.length === 0)) ||
    (!isDraft && !onDownloadPdf);

  const handlePress = () => {
    if (primaryDisabled) return;
    if (isDraft) onConfirmAndIssue?.();
    else onDownloadPdf?.();
  };

  // Tactile 3D emerald button row (replaces demo tip buttons; NO View PDF)
  const secondaryButtons: Array<{
    key: string;
    label: string;
    onClick: () => void;
    disabled?: boolean;
    active?: boolean;
  }> = [];

  if (isDraft) {
    if (onEdit) {
      secondaryButtons.push({
        key: 'edit',
        label: 'Edit',
        onClick: onEdit,
        disabled: isBusy,
      });
    }
    if (onSaveDraft) {
      secondaryButtons.push({
        key: 'save',
        label: 'Save Draft',
        onClick: onSaveDraft,
        disabled: isBusy,
        active: saveStatusLabel?.toLowerCase().includes('saved') ?? false,
      });
    }
  } else {
    if (isFinalIssued && onMarkPaid) {
      secondaryButtons.push({
        key: 'paid',
        label: 'Mark Paid',
        onClick: onMarkPaid,
        disabled: isBusy,
        active: true,
      });
    }
    if (canReplace && onReplace) {
      secondaryButtons.push({
        key: 'replace',
        label: 'Cancel & Replace',
        onClick: onReplace,
        disabled: isBusy,
      });
    }
  }

  // Brand & Settings logo resolution
  const businessName = (
    invoice.issuerSnapshot?.businessName || 'Olioceta'
  ).trim();
  const logoSrc =
    invoice.issuerSnapshot?.logoUrl || fallbackLogoUrl || undefined;
  const showLogoImage = Boolean(logoSrc && failedLogoUrl !== logoSrc);
  const monogram = (businessName[0] || 'o').toLowerCase();

  const tagline = useMemo(() => {
    if (industry && industry.trim()) return industry.trim().toUpperCase();
    if (businessName.toLowerCase().includes('olioceta')) {
      return 'AI MARKETING & BUSINESS GROWTH';
    }
    return '';
  }, [industry, businessName]);

  const out = phase === 'printed' || phase === 'torn';
  const cut = phase === 'torn';
  const rule = 'my-2 border-t border-dashed border-[#4f5b47]/25';
  const line = 'flex justify-between gap-3 items-baseline';

  return (
    <div className={cn('w-full flex flex-col items-center', className)}>
      <div
        className={cn(
          'relative w-full max-w-[356px] sm:max-w-[376px] select-none',
          cut && 'pb-8',
        )}
      >
        {/* ------------------------------ Printer ------------------------------ */}
        <motion.div
          className="relative z-10 rounded-[28px] bg-[linear-gradient(180deg,#2f6b52,#1d4a38_46%,#143427)] p-3.5 pb-7 text-[#eaf5ee] shadow-[inset_0_1.5px_0_rgba(255,255,255,0.38),inset_0_-3px_6px_rgba(0,0,0,0.4),0_20px_32px_-20px_rgba(12,44,32,0.82)] print:hidden"
          animate={{
            y: phase === 'printing' && !reduce ? [0, 0.5, 0] : 0,
          }}
          transition={
            phase === 'printing'
              ? { duration: 0.24, repeat: Infinity, ease: 'linear' }
              : { duration: 0.1 }
          }
        >
          {/* Recessed LCD */}
          <div className="flex h-[60px] items-center justify-between gap-2 rounded-[16px] bg-[#0c1712] px-4 shadow-[inset_0_2px_7px_rgba(0,0,0,0.9),0_1px_0_rgba(255,255,255,0.16)]">
            <div className="min-w-0">
              <p className="text-[11px] leading-tight text-[#a9cdb8]">
                {saveStatusLabel && phase !== 'printing' ? saveStatusLabel : 'Total'}
              </p>
              <motion.p className="text-[22px] sm:text-[24px] font-semibold leading-7 tracking-[-0.035em] tabular-nums text-[#d6fbe4] truncate">
                {amountText}
              </motion.p>
            </div>
            <p
              role="status"
              className="flex items-center gap-2 text-[12px] text-[#a9cdb8] whitespace-nowrap flex-shrink-0"
            >
              {lcdStatus}
              <span
                aria-hidden
                className={cn('size-2 rounded-full transition-colors duration-200', ledColorClass)}
              />
            </p>
          </div>

          {/* Tactile 3D Emerald Buttons Row */}
          {secondaryButtons.length > 0 && (
            <div className="mt-2.5 flex items-center gap-1.5">
              {secondaryButtons.map((btn) => (
                <button
                  key={btn.key}
                  type="button"
                  disabled={btn.disabled}
                  onClick={btn.onClick}
                  className={cn(
                    'h-9.5 flex-1 rounded-[11px] px-2 text-[12.5px] font-semibold outline-none transition-[background-color,color,transform,box-shadow,opacity] duration-100 focus-visible:ring-2 focus-visible:ring-white enabled:active:translate-y-[1.5px] disabled:opacity-50 cursor-pointer whitespace-nowrap',
                    btn.active
                      ? 'translate-y-[1px] bg-[#0f2a1f] text-[#d6fbe4] shadow-[inset_0_2px_4px_rgba(0,0,0,0.6),0_1px_0_rgba(255,255,255,0.14)] [text-shadow:0_0_8px_rgba(110,240,165,0.4)]'
                      : 'bg-[#3b7a60] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_2.5px_0_#0e271c] enabled:active:shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_0.5px_0_#0e271c]',
                  )}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          )}

          {/* Tactile Cream Primary Button (smooth opacity+y, no blur lag) */}
          <button
            type="button"
            onClick={handlePress}
            disabled={primaryDisabled}
            className={cn(
              'relative mt-2.5 h-[44px] w-full overflow-hidden rounded-[14px] bg-[linear-gradient(180deg,#fff8e8,#efe2c4)] text-[14px] font-semibold tracking-[-0.015em] text-[#1d3a2d] shadow-[inset_0_1px_0_#fff,0_3px_0_#0e271c,0_8px_14px_-6px_rgba(0,0,0,0.45)] outline-none transition-[transform,box-shadow,opacity] duration-100 active:translate-y-[2px] active:shadow-[inset_0_1px_0_#fff,0_1px_0_#0e271c,0_4px_8px_-4px_rgba(0,0,0,0.45)] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#1d4a38] disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer',
              phase === 'printing' && 'cursor-default',
            )}
          >
            <AnimatePresence initial={false} mode="wait">
              <motion.span
                key={actionLabel}
                className={cn(
                  'grid place-items-center px-3 whitespace-nowrap',
                  phase === 'printing' && 'text-[#1d3a2d]/65',
                )}
                initial={{ opacity: 0, y: reduce ? 0 : 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: reduce ? 0 : -6 }}
                transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
              >
                {actionLabel}
              </motion.span>
            </AnimatePresence>
          </button>

          {/* Slot, with the cream stub that stays behind after tearing */}
          <div
            aria-hidden
            className="absolute inset-x-5 bottom-[11px] h-[10px] rounded-full bg-[#050b08] shadow-[inset_0_2px_4px_#000,0_1px_0_rgba(255,255,255,0.22)]"
          >
            {cut && (
              <span
                className="absolute inset-x-[15px] top-[5px] h-[7px] bg-[#f7f3e9]"
                style={{
                  mask: `${TEETH_DOWN} 50%/9px 100%`,
                  WebkitMask: `${TEETH_DOWN} 50%/9px 100%`,
                }}
              />
            )}
          </div>
        </motion.div>

        {/* ------------------------------- Paper ------------------------------- */}
        <div
          className={cn(
            'relative -mt-[15px] px-[22px] sm:px-[28px] print:mt-0 print:px-0',
            !cut && 'overflow-hidden',
          )}
        >
          <motion.div
            role="group"
            aria-label={`Invoice from ${businessName}`}
            aria-hidden={!out && phase === 'idle'}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            style={{
              transform: paper,
              transformOrigin: '50% 0%',
            }}
            className={cn(
              out && 'cursor-grab active:cursor-grabbing',
              phase === 'printing' && 'will-change-transform',
            )}
          >
            <div className="shadow-[0_12px_26px_-14px_rgba(36,40,32,0.3)] print:shadow-none">
              {/* Until it is torn there is more paper on the roll */}
              {!cut && (
                <span
                  aria-hidden
                  className="absolute inset-x-0 -top-12 h-[49px] bg-[#f7f3e9]"
                />
              )}

              <div
                className="relative bg-[linear-gradient(180deg,#f3efe4,#f7f3e9_22%,#fffdf7_65%,#f7f3e9)] px-4 sm:px-5 pb-6 pt-5 font-sans text-[11px] leading-[15px] text-[#242820]"
                style={
                  cut
                    ? {
                        mask: `${TEETH_UP} top/9px 51% repeat-x,${TEETH_DOWN} bottom/9px 51% repeat-x`,
                        WebkitMask: `${TEETH_UP} top/9px 51% repeat-x,${TEETH_DOWN} bottom/9px 51% repeat-x`,
                      }
                    : {
                        mask: `${TEETH_DOWN} 50%/9px 100%`,
                        WebkitMask: `${TEETH_DOWN} 50%/9px 100%`,
                      }
                }
              >
                {/* Brand Logo (from Settings) + Wordmark */}
                <div className="flex flex-col items-center text-center">
                  <div className="w-9 h-9 rounded-[10px] border-[1.25px] border-[#4f5b47] bg-[#fffdf7] flex items-center justify-center overflow-hidden p-0.5 mb-1.5">
                    {showLogoImage ? (
                      <img
                        src={logoSrc!}
                        alt={businessName}
                        className="w-full h-full object-contain"
                        onError={() => setFailedLogoUrl(logoSrc || null)}
                      />
                    ) : (
                      <span className="font-serif italic text-[22px] leading-none text-[#4f5b47]">
                        {monogram}
                      </span>
                    )}
                  </div>
                  <p className="font-serif text-[15px] tracking-[0.18em] uppercase text-[#242820] leading-tight">
                    {businessName}
                  </p>
                  {tagline && (
                    <p className="mt-0.5 text-[7.5px] tracking-[0.16em] uppercase text-[#77796e]">
                      {tagline}
                    </p>
                  )}
                </div>

                <div className={rule} />

                {/* Invoice Ref & Dates */}
                <p className={line}>
                  <span className="font-mono text-[10.5px] font-bold text-[#242820]">
                    {invoice.invoiceNumber ? invoice.invoiceNumber : 'DRAFT PREVIEW'}
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#4f5b47]">
                    {effectiveStatus}
                  </span>
                </p>
                <p className={cn(line, 'text-[10px] text-[#77796e] mt-0.5')}>
                  <span>Issued {formatDisplayDate(invoice.issueDate)}</span>
                  <span>Due {formatDisplayDate(invoice.dueDate)}</span>
                </p>

                {effectiveStatus === 'cancelled' && (
                  <div className="my-2 border border-dashed border-[#a63a3a]/50 bg-[#f9eded] px-2 py-1 text-[9.5px] text-[#8f2d2d] break-words">
                    <strong>CANCELLED</strong>
                    {invoice.cancellationReason ? `: ${invoice.cancellationReason}` : ''}
                  </div>
                )}

                {isDraft && !datesConfirmed && (
                  <div className="my-2 border border-dashed border-[#b7791f]/50 bg-[#fbf4e8] px-2 py-1 text-[9.5px] text-[#7a5416]">
                    Confirm issue & due dates before issuing.
                  </div>
                )}

                <div className={rule} />

                {/* Bill To */}
                <div className="text-[10px] leading-[14px] break-words">
                  <p className="text-[8px] font-bold uppercase tracking-[0.16em] text-[#78836b]">
                    Billed to
                  </p>
                  <p className="font-semibold text-[#242820] text-[11px]">
                    {invoice.customerSnapshot?.name || 'Client'}
                  </p>
                  {invoice.customerSnapshot?.companyName && (
                    <p className="text-[#77796e]">{invoice.customerSnapshot.companyName}</p>
                  )}
                  {(invoice.customerSnapshot?.email || invoice.customerSnapshot?.phone) && (
                    <p className="text-[#77796e] break-all">
                      {[invoice.customerSnapshot?.email, invoice.customerSnapshot?.phone]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>

                <div className={rule} />

                {/* Line Items */}
                <div className="space-y-1 text-[10.5px]">
                  {invoice.items.length === 0 ? (
                    <p className="italic text-[#77796e]">No items added yet</p>
                  ) : (
                    invoice.items.map((item, idx) => {
                      const descLine = (item.description || 'Service item').split('\n')[0];
                      return (
                        <div key={item.id || idx} className={line}>
                          <span className="min-w-0 flex-1 break-words text-[#242820] leading-[14px]">
                            {item.quantity} × {descLine}
                          </span>
                          <span className="tabular-nums font-mono text-[10.5px] text-[#242820] flex-shrink-0">
                            {plain(item.total)}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className={rule} />

                {/* Totals */}
                <div className="space-y-0.5 text-[10.5px] text-[#77796e]">
                  <p className={line}>
                    <span>Subtotal</span>
                    <span className="tabular-nums font-mono">{plain(invoice.subtotal)}</span>
                  </p>
                  {invoice.discountAmount > 0 && (
                    <p className={line}>
                      <span>Discount</span>
                      <span className="tabular-nums font-mono">
                        -{plain(invoice.discountAmount)}
                      </span>
                    </p>
                  )}
                  <p className={line}>
                    <span>Tax {+Number(invoice.taxRate || 0).toFixed(2)}%</span>
                    <span className="tabular-nums font-mono">{plain(invoice.taxAmount)}</span>
                  </p>
                  <p className={cn(line, 'pt-1 border-t border-[#e7e1d4] mt-1 items-baseline')}>
                    <span className="text-[11.5px] font-bold text-[#242820]">Total due</span>
                    <span className="font-serif text-[19px] text-[#4f5b47] tabular-nums leading-none">
                      {money(invoice.totalAmount)}
                    </span>
                  </p>
                </div>

                {/* Informational Recurring Terms Note */}
                {invoice.billingType === 'recurring' && invoice.recurringInterval && (
                  <p className="mt-2 border-t border-dashed border-[#4f5b47]/20 pt-1.5 text-[9px] leading-[12px] text-[#77796e]">
                    {formatRecurringLabel(invoice.billingType, invoice.recurringInterval)}. No automatic billing.
                  </p>
                )}

                {/* Barcode */}
                <svg
                  viewBox="0 0 220 26"
                  preserveAspectRatio="none"
                  className="mt-3 h-[26px] w-full"
                  aria-hidden
                >
                  {Array.from({ length: 55 }, (_, i) => (
                    <rect
                      key={i}
                      x={i * 4}
                      width={[1.3, 2.6, 1.3, 3.2, 0, 2][(i * 13 + seed + ((i * i) % 7)) % 6]}
                      height={26}
                      fill="#242820"
                    />
                  ))}
                </svg>
                <p className="mt-1.5 text-center text-[9.5px] text-[#77796e] break-words">
                  {invoice.invoiceNumber
                    ? `${invoice.invoiceNumber} · ${businessName}`
                    : 'Draft Preview · Not yet issued'}
                </p>
              </div>
            </div>
          </motion.div>

          {/* Slot shadow over top edge of exiting paper */}
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-x-[22px] sm:inset-x-[28px] top-0 h-[14px] bg-[linear-gradient(180deg,rgba(40,32,16,0.38),rgba(40,32,16,0))] transition-opacity duration-150 print:hidden',
              (phase === 'idle' || cut) && 'opacity-0',
            )}
          />
        </div>
      </div>

      {/* Subtle secondary cancel link below printer (issued / overdue only) */}
      {!isDraft && isFinalIssued && onCancel && (
        <div className="mt-2 flex items-center justify-center text-xs print:hidden">
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="text-[#C44D4D] hover:underline font-medium cursor-pointer disabled:opacity-50"
          >
            Cancel invoice
          </button>
        </div>
      )}
    </div>
  );
}

export const ReceiptPrinter = ReceiptPrinterPreview;
