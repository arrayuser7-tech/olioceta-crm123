import type { InvoiceItem } from '../types';

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  // Use toPrecision(12) before scaling so binary float artifacts like 49.974999999999994
  // normalize to 49.975 and round half-up to 49.98, matching PostgreSQL NUMERIC.
  const normalized = Number(value.toPrecision(12));
  const sign = normalized < 0 ? -1 : 1;
  const scaled = Math.floor(Math.abs(normalized) * 100 + 0.5 + 1e-12);
  return (sign * scaled) / 100;
}

export function resolveSafeTimezone(timezone?: string | null): string {
  const tz = (timezone || 'UTC').trim() || 'UTC';
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return tz;
  } catch {
    return 'UTC';
  }
}

/**
 * Formats a Date into YYYY-MM-DD in the specified IANA business timezone.
 */
export function getBusinessDateString(
  timezone?: string | null,
  referenceDate: Date = new Date(),
): string {
  const safeTz = resolveSafeTimezone(timezone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(referenceDate);

  const year = parts.find(p => p.type === 'year')?.value || '1970';
  const month = parts.find(p => p.type === 'month')?.value || '01';
  const day = parts.find(p => p.type === 'day')?.value || '01';
  return `${year}-${month}-${day}`;
}

export function getBusinessYear(
  timezone?: string | null,
  referenceDate: Date = new Date(),
): number {
  const dateStr = getBusinessDateString(timezone, referenceDate);
  return Number(dateStr.slice(0, 4)) || referenceDate.getUTCFullYear();
}

/**
 * Pure calendar arithmetic on YYYY-MM-DD strings (immune to DST shifts).
 */
export function addDaysToIsoDate(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!match) return isoDate;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  dt.setUTCDate(dt.getUTCDate() + Math.trunc(days));
  return dt.toISOString().slice(0, 10);
}

export function isValidIsoDate(value?: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return false;
  const [y, m, d] = value.trim().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export interface ComputedInvoiceTotals {
  items: InvoiceItem[];
  subtotal: number;
  discountAmount: number;
  taxRate: number;
  taxableAmount: number;
  taxAmount: number;
  totalAmount: number;
}

export function computeInvoiceTotals(
  rawItems: Array<{
    id?: string;
    invoiceId?: string;
    position?: number;
    description: string;
    quantity: number;
    unitPrice: number;
  }>,
  rawDiscountAmount: number = 0,
  rawTaxRate: number = 0,
): ComputedInvoiceTotals {
  const items: InvoiceItem[] = rawItems.map((item, idx) => {
    const quantity = roundMoney(Number(item.quantity) || 0);
    const unitPrice = roundMoney(Number(item.unitPrice) || 0);
    const total = roundMoney(quantity * unitPrice);
    return {
      id: item.id,
      invoiceId: item.invoiceId,
      position: item.position ?? idx,
      description: String(item.description || '').trim(),
      quantity,
      unitPrice,
      total,
    };
  });

  const subtotal = roundMoney(items.reduce((sum, it) => sum + it.total, 0));
  const discountAmount = roundMoney(Math.max(0, Number(rawDiscountAmount) || 0));
  const taxRate = roundMoney(Math.min(100, Math.max(0, Number(rawTaxRate) || 0)));
  const taxableAmount = roundMoney(Math.max(0, subtotal - discountAmount));
  const taxAmount = roundMoney(taxableAmount * (taxRate / 100));
  const totalAmount = roundMoney(taxableAmount + taxAmount);

  return {
    items,
    subtotal,
    discountAmount,
    taxRate,
    taxableAmount,
    taxAmount,
    totalAmount,
  };
}

export function formatInvoiceMoney(amount: number, currency: string = 'USD'): string {
  const code = (currency || 'USD').trim().toUpperCase();
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number.isFinite(amount) ? amount : 0);
  } catch {
    return `${code} ${(Number.isFinite(amount) ? amount : 0).toFixed(2)}`;
  }
}

export function formatDisplayDate(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatRecurringLabel(
  billingType?: string | null,
  interval?: string | null,
): string {
  if (billingType !== 'recurring' || !interval) return 'One-time invoice';
  const cap = interval.charAt(0).toUpperCase() + interval.slice(1);
  return `Recurring (${cap}) — informational terms only`;
}
