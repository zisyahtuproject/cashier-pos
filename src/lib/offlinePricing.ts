import type { CashierCompany, CartItem, OrderPreview } from '@/types/pos';

// Disalin persis dari api-pos/src/utils/orderPricing.js & revenueShare.js
export const SHARE_STEP = 500;

export const round2 = (n: number): number =>
  Math.round(Number((n * 100).toPrecision(12))) / 100;

export const roundShare = (raw: number): number => {
  const value = round2(Number(raw) || 0);
  if (value <= 0) return 0;
  return Math.max(SHARE_STEP, Math.floor(value / SHARE_STEP + 0.5) * SHARE_STEP);
};

export function formatFeeRateLabel(feeRate?: string | number | null): string {
  const rate = Number(feeRate) || 0;
  if (rate <= 0) return 'Biaya Aplikasi';
  const pct = round2(rate * 100);
  return `Biaya Aplikasi (${pct}%)`;
}

// Pratinjau server: tax_percent null berarti tanpa pajak, jadi 0 (bukan persen company tersimpan).
export function toOrderPreview(
  res: Partial<Record<keyof OrderPreview, unknown>>
): OrderPreview {
  return {
    subtotal: Number(res.subtotal ?? 0),
    discount_amount: Number(res.discount_amount ?? 0),
    tax_amount: Number(res.tax_amount ?? 0),
    system_fee_amount: Number(res.system_fee_amount ?? 0),
    grand_total: Number(res.grand_total ?? 0),
    tax_percent: Number(res.tax_percent ?? 0),
  };
}

export function calculateOfflinePreview(
  cart: CartItem[],
  company?: CashierCompany | null
): OrderPreview {
  const percent = company?.is_tax ? Number(company.tax_percent) || 0 : 0;
  if (cart.length === 0) {
    return {
      subtotal: 0,
      discount_amount: 0,
      tax_amount: 0,
      system_fee_amount: 0,
      grand_total: 0,
      tax_percent: percent,
    };
  }

  let subtotal = 0;
  let discountTotal = 0;
  const rate = Number(company?.fee_rate) || 0; // null = tanpa biaya
  let rawShare = 0;

  for (const item of cart) {
    const qty = Number(item.quantity) || 0;
    const unitPrice = Number(item.product.unitPrice ?? item.product.price ?? 0);
    const discount = Number(item.product.unitDiscount ?? 0);
    subtotal += unitPrice * qty;
    discountTotal += discount * qty;
    rawShare += unitPrice * rate * qty;
  }

  const net = subtotal - discountTotal;
  const tax = percent ? round2((net * percent) / 100) : 0;
  const fee = roundShare(rawShare);

  return {
    subtotal: round2(subtotal),
    discount_amount: round2(discountTotal),
    tax_amount: tax,
    system_fee_amount: fee,
    grand_total: round2(net + tax + fee),
    tax_percent: percent,
  };
}
