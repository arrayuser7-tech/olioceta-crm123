# Olioceta Invoice Design

## Design direction
A premium, calm invoice with a warm cream paper background, soft ivory content surface, muted sage accents, and charcoal typography. The layout should feel editorial and considered rather than like a generic accounting template.

## Brand mark
- Use a compact rounded-square monogram with a lowercase italic **o**.
- Wordmark: **OLIOCETA**, set in a refined serif with generous letter spacing.
- Descriptor: **AI MARKETING & BUSINESS GROWTH** in small uppercase lettering.
- The mark is a clean, self-contained SVG/CSS-style treatment and can later be replaced by the official Olioceta logo asset without changing the layout.

## Palette
| Role | Color |
|---|---|
| Main paper | `#F7F3E9` |
| Content surface | `#FFFDF7` |
| Primary text | `#242820` |
| Muted text | `#77796E` |
| Sage accent | `#78836B` |
| Deep sage | `#4F5B47` |
| Soft table fill | `#EEEE E4` |

## Typography
- Editorial serif for the wordmark, invoice title, total, and note heading.
- Clean sans-serif for labels, metadata, descriptions, and amounts.
- Small uppercase labels use tracking to create hierarchy without visual clutter.

## Layout
1. Thin deep-sage top rule.
2. Brand mark and wordmark on the left; invoice title and invoice number on the right.
3. Three-column details area: Billed to, Issued by, and Invoice details.
4. Spacious line-item table with a softly tinted header.
5. Right-aligned subtotal, tax, and visually emphasized total.
6. Warm sage-tinted thank-you/payment note.
7. Minimal footer with contact details.

## Responsive and print behavior
- Desktop: centered invoice sheet with generous margins and a restrained shadow.
- Mobile: single-column header, compact details grid, and reduced table spacing.
- Print: remove the outer background and shadow so the invoice prints cleanly.

## Content placeholders to replace
- Client name, billing address, and email.
- Invoice number, issue date, and due date.
- Service descriptions, quantities, rates, tax, and total.
- Payment instructions and business contact details.

## Important implementation note
The sample line items and amounts are illustrative placeholders based on a possible Olioceta service invoice. Confirm the actual scope, billing period, tax treatment, payment method, and client details before sending. The HTML is self-contained and uses an inline text-based logo treatment, so it does not depend on external image assets.
