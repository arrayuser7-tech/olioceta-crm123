import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib';
import type { Invoice } from '../types';
import {
  formatDisplayDate,
  formatInvoiceMoney,
  formatRecurringLabel,
} from './invoiceUtils';

const PAGE_WIDTH = 612; // US Letter width (pt)
const PAGE_HEIGHT = 792; // US Letter height (pt)
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

// Exact Olioceta Editorial Palette (from HTML reference)
const CREAM = rgb(0.969, 0.953, 0.914); // #F7F3E9
const IVORY = rgb(1.0, 0.992, 0.969); // #FFFDF7
const INK = rgb(0.141, 0.157, 0.125); // #242820
const MUTED = rgb(0.467, 0.475, 0.431); // #77796E
const LINE = rgb(0.906, 0.882, 0.831); // #E7E1D4
const SAGE = rgb(0.471, 0.514, 0.42); // #78836B
const DARK_SAGE = rgb(0.31, 0.357, 0.278); // #4F5B47
const SOFT = rgb(0.933, 0.933, 0.894); // #EEEEE4
const CANCEL_RED = rgb(0.561, 0.176, 0.176); // #8F2D2D
const CANCEL_BG = rgb(0.976, 0.929, 0.929); // #F9EDED

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const LOGO_FETCH_TIMEOUT_MS = 3500;

export interface InvoicePdfBrandingFallback {
  logoUrl?: string;
  industry?: string;
}

function decodeBase64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Replaces characters outside WinAnsiEncoding so standard PDF fonts never throw.
 */
function safeText(input?: string | null): string {
  if (!input) return '';
  return String(input)
    .replace(/\u2014|\u2013/g, '-')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2022|\u00B7/g, '·')
    .replace(/\u2026/g, '...')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, '');
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const sanitized = safeText(text);
  if (!sanitized) return [''];
  const paragraphs = sanitized.split('\n');
  const lines: string[] = [];

  const hardSplit = (word: string) => {
    let chunk = '';
    for (const ch of word) {
      if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidth && chunk) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk += ch;
      }
    }
    if (chunk) lines.push(chunk);
  };

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (font.widthOfTextAtSize(current, fontSize) > maxWidth) {
          hardSplit(current);
        } else {
          lines.push(current);
        }
        current = words[i];
      }
    }
    if (font.widthOfTextAtSize(current, fontSize) > maxWidth) {
      hardSplit(current);
    } else {
      lines.push(current);
    }
  }

  return lines.length > 0 ? lines : [''];
}

function isBlockedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) {
    return true;
  }
  if (h === '0.0.0.0' || h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

async function tryEmbedBusinessLogo(
  doc: PDFDocument,
  logoUrl?: string | null,
): Promise<PDFImage | null> {
  if (!logoUrl || typeof logoUrl !== 'string') return null;
  const trimmed = logoUrl.trim();
  if (!trimmed) return null;

  let bytes: Uint8Array | null = null;
  try {
    if (trimmed.startsWith('data:image/')) {
      const match = /^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=\s]+)$/i.exec(trimmed);
      if (!match) return null;
      bytes = decodeBase64ToBytes(match[2]);
    } else if (/^https?:\/\//i.test(trimmed)) {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      if (isBlockedHostname(parsed.hostname)) return null;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), LOGO_FETCH_TIMEOUT_MS);
      try {
        const res = await fetch(trimmed, {
          signal: controller.signal,
          redirect: 'follow',
        });
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        if (arr.byteLength === 0 || arr.byteLength > MAX_LOGO_BYTES) return null;
        bytes = new Uint8Array(arr);
      } finally {
        clearTimeout(timer);
      }
    }
  } catch {
    return null;
  }

  if (!bytes || bytes.length < 16 || bytes.length > MAX_LOGO_BYTES) return null;

  const isPng =
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

  try {
    if (isPng) return await doc.embedPng(bytes);
    if (isJpeg) return await doc.embedJpg(bytes);
  } catch {
    return null;
  }
  return null;
}

function drawRoundedRectPath(
  page: PDFPage,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  options: { fillColor?: ReturnType<typeof rgb>; borderColor?: ReturnType<typeof rgb>; borderWidth?: number },
) {
  const r = Math.min(radius, width / 2, height / 2);
  const k = 0.55228475;
  const c = r * k;
  const path = [
    `M ${x + r} ${y}`,
    `L ${x + width - r} ${y}`,
    `C ${x + width - r + c} ${y} ${x + width} ${y + r - c} ${x + width} ${y + r}`,
    `L ${x + width} ${y + height - r}`,
    `C ${x + width} ${y + height - r + c} ${x + width - r + c} ${y + height} ${x + width - r} ${y + height}`,
    `L ${x + r} ${y + height}`,
    `C ${x + r - c} ${y + height} ${x} ${y + height - r + c} ${x} ${y + height - r}`,
    `L ${x} ${y + r}`,
    `C ${x} ${y + r - c} ${x + r - c} ${y} ${x + r} ${y}`,
    'Z',
  ].join(' ');
  page.drawSvgPath(path, {
    x: 0,
    y: PAGE_HEIGHT,
    color: options.fillColor,
    borderColor: options.borderColor,
    borderWidth: options.borderWidth,
  });
}

function paintCreamBackground(page: PDFPage) {
  page.drawRectangle({
    x: 0,
    y: 0,
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    color: CREAM,
  });
  page.drawRectangle({
    x: 0,
    y: PAGE_HEIGHT - 5,
    width: PAGE_WIDTH,
    height: 5,
    color: DARK_SAGE,
  });
}

function splitItemTitleAndNote(rawDescription: string): { title: string; note?: string } {
  const clean = safeText(rawDescription || 'Service item').trim();
  const nlIdx = clean.indexOf('\n');
  if (nlIdx > 0) {
    return {
      title: clean.slice(0, nlIdx).trim() || 'Service item',
      note: clean.slice(nlIdx + 1).trim() || undefined,
    };
  }
  return { title: clean || 'Service item' };
}

function formatSpacedUpper(text: string): string {
  return safeText(text).toUpperCase().split('').join(' ');
}

export async function generateInvoicePdfBytes(
  invoice: Invoice,
  fallback?: InvoicePdfBrandingFallback,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const businessName = safeText(invoice.issuerSnapshot?.businessName || 'Olioceta').trim() || 'Olioceta';
  doc.setTitle(safeText(`Invoice ${invoice.invoiceNumber || 'Draft'}`));
  doc.setAuthor(businessName);
  doc.setSubject(safeText(`Invoice for ${invoice.customerSnapshot?.name || 'Client'}`));
  doc.setCreationDate(new Date());

  const fontSans = await doc.embedFont(StandardFonts.Helvetica);
  const fontSansBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontSerif = await doc.embedFont(StandardFonts.TimesRoman);
  const fontSerifItalic = await doc.embedFont(StandardFonts.TimesRomanItalic);

  const logoUrl = invoice.issuerSnapshot?.logoUrl || fallback?.logoUrl || undefined;
  const embeddedLogo = await tryEmbedBusinessLogo(doc, logoUrl);

  const pages: PDFPage[] = [];
  let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  pages.push(page);
  paintCreamBackground(page);

  const drawTextRight = (
    text: string,
    rightX: number,
    baselineY: number,
    size: number,
    font: PDFFont,
    color = INK,
  ) => {
    const clean = safeText(text);
    const w = font.widthOfTextAtSize(clean, size);
    page.drawText(clean, { x: rightX - w, y: baselineY, size, font, color });
  };

  let y = PAGE_HEIGHT - 54;

  // ─── HEADER: Brand logo + wordmark (left) | Eyebrow + Invoice + # (right) ───
  const logoSize = 40;
  const logoTopY = y + 10;
  drawRoundedRectPath(page, MARGIN, PAGE_HEIGHT - logoTopY, logoSize, logoSize, 11, {
    fillColor: embeddedLogo ? IVORY : CREAM,
    borderColor: DARK_SAGE,
    borderWidth: 1.2,
  });

  if (embeddedLogo) {
    const pad = 4;
    const avail = logoSize - pad * 2;
    const dims = embeddedLogo.scaleToFit(avail, avail);
    page.drawImage(embeddedLogo, {
      x: MARGIN + (logoSize - dims.width) / 2,
      y: logoTopY - logoSize + (logoSize - dims.height) / 2,
      width: dims.width,
      height: dims.height,
    });
  } else {
    const monogram = (businessName[0] || 'o').toLowerCase();
    const mw = fontSerifItalic.widthOfTextAtSize(monogram, 24);
    page.drawText(monogram, {
      x: MARGIN + (logoSize - mw) / 2,
      y: logoTopY - logoSize + 11.5,
      size: 24,
      font: fontSerifItalic,
      color: DARK_SAGE,
    });
  }

  const brandTextX = MARGIN + logoSize + 12;
  const wordmark = businessName.toUpperCase();
  const displayWordmark = wordmark.length <= 16 ? wordmark.split('').join(' ') : wordmark;
  page.drawText(safeText(displayWordmark), {
    x: brandTextX,
    y: logoTopY - 19,
    size: 15,
    font: fontSerif,
    color: INK,
  });

  const rawTagline =
    fallback?.industry?.trim() ||
    (businessName.toLowerCase().includes('olioceta')
      ? 'AI MARKETING & BUSINESS GROWTH'
      : '');
  if (rawTagline) {
    page.drawText(safeText(rawTagline.toUpperCase()), {
      x: brandTextX,
      y: logoTopY - 32,
      size: 6.5,
      font: fontSans,
      color: MUTED,
    });
  }

  // Right heading block
  drawTextRight('PAYMENT DOCUMENT', PAGE_WIDTH - MARGIN, logoTopY - 4, 7.5, fontSansBold, DARK_SAGE);
  drawTextRight('Invoice', PAGE_WIDTH - MARGIN, logoTopY - 36, 34, fontSerif, INK);
  const numLabel = invoice.invoiceNumber
    ? `INVOICE # ${invoice.invoiceNumber}`
    : 'DRAFT PREVIEW · UNASSIGNED';
  drawTextRight(numLabel, PAGE_WIDTH - MARGIN, logoTopY - 51, 8.5, fontSans, MUTED);

  // Subtle status badge under invoice number for issued/paid/overdue/cancelled
  if (invoice.status && invoice.status !== 'draft') {
    const statusText = invoice.status.toUpperCase();
    const stColor = invoice.status === 'cancelled' ? CANCEL_RED : invoice.status === 'overdue' ? rgb(0.68, 0.27, 0.22) : DARK_SAGE;
    drawTextRight(statusText, PAGE_WIDTH - MARGIN, logoTopY - 63, 7, fontSansBold, stColor);
  }

  y = logoTopY - 78;

  // Cancelled notice banner if applicable
  if (invoice.status === 'cancelled') {
    const reasonText = invoice.cancellationReason
      ? `CANCELLED - ${safeText(invoice.cancellationReason)}`
      : 'CANCELLED - This invoice is no longer payable.';
    const cLines = wrapText(reasonText, fontSansBold, 8.5, CONTENT_WIDTH - 24);
    const bannerH = cLines.length * 12 + 12;
    page.drawRectangle({
      x: MARGIN,
      y: y - bannerH,
      width: CONTENT_WIDTH,
      height: bannerH,
      color: CANCEL_BG,
      borderColor: CANCEL_RED,
      borderWidth: 0.6,
    });
    let cy = y - 14;
    for (const line of cLines) {
      page.drawText(line, { x: MARGIN + 12, y: cy, size: 8.5, font: fontSansBold, color: CANCEL_RED });
      cy -= 12;
    }
    y -= bannerH + 14;
  }

  // Hairline rule below header
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: PAGE_WIDTH - MARGIN, y },
    thickness: 0.8,
    color: LINE,
  });
  y -= 24;

  // ─── 3-COLUMN DETAILS: Billed To | Issued By | Invoice Details ───
  const colGap = 20;
  const col1W = CONTENT_WIDTH * 0.39;
  const col2W = CONTENT_WIDTH * 0.32;
  const col3W = CONTENT_WIDTH - col1W - col2W - colGap * 2;
  const col1X = MARGIN;
  const col2X = MARGIN + col1W + colGap;
  const col3X = col2X + col2W + colGap;

  const detailsTopY = y;

  // Col 1: Billed To
  page.drawText('BILLED TO', { x: col1X, y: detailsTopY, size: 7, font: fontSansBold, color: SAGE });
  let c1Y = detailsTopY - 15;
  const clientName = safeText(invoice.customerSnapshot?.name || 'Client');
  for (const line of wrapText(clientName, fontSansBold, 10.5, col1W)) {
    page.drawText(line, { x: col1X, y: c1Y, size: 10.5, font: fontSansBold, color: INK });
    c1Y -= 13;
  }
  const clientDetails = [
    invoice.customerSnapshot?.companyName,
    invoice.customerSnapshot?.billingAddress,
    invoice.customerSnapshot?.email,
    invoice.customerSnapshot?.phone,
  ].filter(Boolean) as string[];
  for (const detail of clientDetails) {
    for (const line of wrapText(detail, fontSans, 8.8, col1W)) {
      page.drawText(line, { x: col1X, y: c1Y, size: 8.8, font: fontSans, color: MUTED });
      c1Y -= 12.5;
    }
  }

  // Col 2: Issued By
  page.drawText('ISSUED BY', { x: col2X, y: detailsTopY, size: 7, font: fontSansBold, color: SAGE });
  let c2Y = detailsTopY - 15;
  for (const line of wrapText(businessName, fontSansBold, 10.5, col2W)) {
    page.drawText(line, { x: col2X, y: c2Y, size: 10.5, font: fontSansBold, color: INK });
    c2Y -= 13;
  }
  const issuerDetails = [
    invoice.issuerSnapshot?.address,
    invoice.issuerSnapshot?.phone,
    invoice.issuerSnapshot?.email,
    invoice.issuerSnapshot?.taxId ? `Tax ID: ${invoice.issuerSnapshot.taxId}` : undefined,
  ].filter(Boolean) as string[];
  for (const detail of issuerDetails) {
    for (const line of wrapText(detail, fontSans, 8.8, col2W)) {
      page.drawText(line, { x: col2X, y: c2Y, size: 8.8, font: fontSans, color: MUTED });
      c2Y -= 12.5;
    }
  }

  // Col 3: Invoice Details
  page.drawText('INVOICE DETAILS', { x: col3X, y: detailsTopY, size: 7, font: fontSansBold, color: SAGE });
  let c3Y = detailsTopY - 15;
  const metaPairs: Array<[string, string]> = [
    ['Issue date', formatDisplayDate(invoice.issueDate)],
    ['Due date', formatDisplayDate(invoice.dueDate)],
  ];
  if (invoice.paymentTerms) {
    metaPairs.push(['Terms', safeText(invoice.paymentTerms)]);
  }
  if (invoice.paidAt) {
    metaPairs.push(['Paid on', formatDisplayDate(invoice.paidAt.slice(0, 10))]);
  }
  for (const [label, val] of metaPairs) {
    page.drawText(safeText(label), { x: col3X, y: c3Y, size: 8.2, font: fontSans, color: MUTED });
    c3Y -= 11;
    const valLines = wrapText(val, fontSansBold, 9, col3W);
    for (const vl of valLines) {
      page.drawText(vl, { x: col3X, y: c3Y, size: 9, font: fontSansBold, color: INK });
      c3Y -= 11.5;
    }
    c3Y -= 5;
  }

  y = Math.min(c1Y, c2Y, c3Y) - 22;

  // ─── LINE ITEMS TABLE ───
  const descX = MARGIN + 10;
  const descW = CONTENT_WIDTH * 0.52;
  const qtyRightX = MARGIN + CONTENT_WIDTH * 0.67;
  const rateRightX = MARGIN + CONTENT_WIDTH * 0.82;
  const amtRightX = PAGE_WIDTH - MARGIN - 10;

  const drawTableHeader = () => {
    page.drawRectangle({
      x: MARGIN,
      y: y - 24,
      width: CONTENT_WIDTH,
      height: 24,
      color: SOFT,
    });
    const ty = y - 15;
    page.drawText('DESCRIPTION', { x: descX, y: ty, size: 7.2, font: fontSansBold, color: DARK_SAGE });
    drawTextRight('QTY', qtyRightX, ty, 7.2, fontSansBold, DARK_SAGE);
    drawTextRight('RATE', rateRightX, ty, 7.2, fontSansBold, DARK_SAGE);
    drawTextRight('AMOUNT', amtRightX, ty, 7.2, fontSansBold, DARK_SAGE);
    y -= 24;
  };

  const ensureSpace = (neededHeight: number, redrawTableHeader = false) => {
    if (y - neededHeight < 72) {
      page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      pages.push(page);
      paintCreamBackground(page);
      y = PAGE_HEIGHT - 48;
      drawTextRight(
        `${invoice.invoiceNumber || 'DRAFT'} (cont.)`,
        PAGE_WIDTH - MARGIN,
        y,
        8.5,
        fontSans,
        MUTED,
      );
      y -= 18;
      if (redrawTableHeader) {
        drawTableHeader();
      }
    }
  };

  drawTableHeader();

  const items = invoice.items || [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const { title, note } = splitItemTitleAndNote(item.description || 'Service item');
    const titleLines = wrapText(title, fontSansBold, 9.8, descW);
    const noteLines = note ? wrapText(note, fontSans, 8.4, descW) : [];
    const textHeight = titleLines.length * 13 + (noteLines.length > 0 ? noteLines.length * 11.5 + 3 : 0);
    const rowHeight = Math.max(36, textHeight + 20);

    ensureSpace(rowHeight + 10, true);

    let ly = y - 17;
    for (const tl of titleLines) {
      page.drawText(tl, { x: descX, y: ly, size: 9.8, font: fontSansBold, color: INK });
      ly -= 13;
    }
    if (noteLines.length > 0) {
      ly -= 2;
      for (const nl of noteLines) {
        page.drawText(nl, { x: descX, y: ly, size: 8.4, font: fontSans, color: MUTED });
        ly -= 11.5;
      }
    }

    const numY = y - 17;
    drawTextRight(String(item.quantity), qtyRightX, numY, 9.2, fontSans, INK);
    drawTextRight(formatInvoiceMoney(item.unitPrice, invoice.currency), rateRightX, numY, 9.2, fontSans, INK);
    drawTextRight(formatInvoiceMoney(item.total, invoice.currency), amtRightX, numY, 9.4, fontSansBold, INK);

    y -= rowHeight;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_WIDTH - MARGIN, y },
      thickness: 0.7,
      color: LINE,
    });
  }

  // ─── RIGHT-ALIGNED SUMMARY TOTALS ───
  y -= 20;
  ensureSpace(120, false);

  const summaryW = 215;
  const summaryLeftX = PAGE_WIDTH - MARGIN - summaryW;

  const drawSumRow = (label: string, val: string) => {
    page.drawText(safeText(label), { x: summaryLeftX, y, size: 9.2, font: fontSans, color: MUTED });
    drawTextRight(val, PAGE_WIDTH - MARGIN, y, 9.2, fontSans, MUTED);
    y -= 17;
  };

  drawSumRow('Subtotal', formatInvoiceMoney(invoice.subtotal, invoice.currency));
  if (invoice.discountAmount > 0) {
    drawSumRow('Discount', `-${formatInvoiceMoney(invoice.discountAmount, invoice.currency)}`);
  }
  drawSumRow(
    invoice.taxRate > 0 ? `Tax (${+Number(invoice.taxRate).toFixed(2)}%)` : 'Tax',
    formatInvoiceMoney(invoice.taxAmount, invoice.currency),
  );

  y -= 4;
  page.drawLine({
    start: { x: summaryLeftX, y },
    end: { x: PAGE_WIDTH - MARGIN, y },
    thickness: 0.8,
    color: LINE,
  });
  y -= 22;

  page.drawText('Total due', { x: summaryLeftX, y: y + 2, size: 11.5, font: fontSansBold, color: INK });
  drawTextRight(
    formatInvoiceMoney(invoice.totalAmount, invoice.currency),
    PAGE_WIDTH - MARGIN,
    y,
    20,
    fontSerif,
    DARK_SAGE,
  );
  y -= 32;

  // ─── EDITORIAL NOTE BOX ───
  const noteParts: string[] = [];
  if (invoice.notes && invoice.notes.trim()) {
    noteParts.push(invoice.notes.trim());
  } else {
    noteParts.push(
      `Thank you for trusting ${businessName} to support your business growth. Please complete payment by the due date using the payment details agreed with your contact.`,
    );
  }
  if (invoice.billingType === 'recurring' && invoice.recurringInterval) {
    noteParts.push(
      `Billing terms: ${formatRecurringLabel(invoice.billingType, invoice.recurringInterval)}. Automatic recurring invoicing and payment collection are not enabled.`,
    );
  }
  const noteBody = noteParts.join('\n');
  const noteLines = wrapText(noteBody, fontSans, 8.8, CONTENT_WIDTH - 42);
  const noteBoxH = noteLines.length * 13 + 38;

  ensureSpace(noteBoxH + 14, false);

  page.drawRectangle({
    x: MARGIN,
    y: y - noteBoxH,
    width: CONTENT_WIDTH,
    height: noteBoxH,
    color: SOFT,
  });
  page.drawRectangle({
    x: MARGIN,
    y: y - noteBoxH,
    width: 3,
    height: noteBoxH,
    color: SAGE,
  });

  page.drawText(safeText(`A note from ${businessName}`), {
    x: MARGIN + 18,
    y: y - 20,
    size: 13.5,
    font: fontSerif,
    color: INK,
  });
  let ny = y - 35;
  for (const nl of noteLines) {
    page.drawText(nl, { x: MARGIN + 18, y: ny, size: 8.8, font: fontSans, color: MUTED });
    ny -= 13;
  }

  // ─── FOOTER ON EVERY PAGE ───
  const totalPages = pages.length;
  const footerContact = [
    invoice.issuerSnapshot?.email,
    invoice.issuerSnapshot?.phone,
    totalPages > 1 ? '' : '',
  ]
    .filter(Boolean)
    .join(' · ');

  for (let i = 0; i < totalPages; i++) {
    const p = pages[i];
    p.drawLine({
      start: { x: MARGIN, y: 48 },
      end: { x: PAGE_WIDTH - MARGIN, y: 48 },
      thickness: 0.7,
      color: LINE,
    });
    const leftFooter = formatSpacedUpper(businessName).replace(/ /g, '') === 'OLIOCETA'
      ? `${wordmark}  ·  Growth, thoughtfully automated.`
      : `${wordmark}  ·  Issued by ${businessName}`;
    p.drawText(safeText(leftFooter), {
      x: MARGIN,
      y: 31,
      size: 7.5,
      font: fontSansBold,
      color: DARK_SAGE,
    });
    const rightParts = [
      footerContact,
      totalPages > 1 ? `Page ${i + 1} of ${totalPages}` : '',
    ].filter(Boolean);
    const rightText = safeText(rightParts.join('  ·  ') || `Page ${i + 1} of ${totalPages}`);
    const rw = fontSans.widthOfTextAtSize(rightText, 7.5);
    p.drawText(rightText, {
      x: PAGE_WIDTH - MARGIN - rw,
      y: 31,
      size: 7.5,
      font: fontSans,
      color: MUTED,
    });
  }

  return doc.save();
}

export async function generateInvoicePdfBlob(
  invoice: Invoice,
  fallback?: InvoicePdfBrandingFallback,
): Promise<Blob> {
  const bytes = await generateInvoicePdfBytes(invoice, fallback);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}
