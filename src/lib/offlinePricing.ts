import { CartItem, OrderPreview } from '@/types/pos';

// Disalin persis dari api-pos/src/utils/orderPricing.js & revenueShare.js
export const TAX_RATE = 0;
export const APP_FEE_RATE = 0.01;
export const SHARE_STEP = 500;

export const round2 = (n: number): number =>
  Math.round(Number((n * 100).toPrecision(12))) / 100;

export const roundShare = (raw: number): number => {
  const value = round2(Number(raw) || 0);
  if (value <= 0) return 0;
  return Math.max(SHARE_STEP, Math.floor(value / SHARE_STEP + 0.5) * SHARE_STEP);
};

export function calculateOfflinePreview(
  cart: CartItem[],
  feeRate?: string | null
): OrderPreview {
  if (cart.length === 0) {
    return {
      subtotal: 0,
      discount_amount: 0,
      tax_amount: 0,
      system_fee_amount: 0,
      grand_total: 0,
    };
  }

  let subtotal = 0;
  let discountTotal = 0;
  const rate = APP_FEE_RATE;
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
  const tax = 0;
  const fee = roundShare(rawShare);

  return {
    subtotal: round2(subtotal),
    discount_amount: round2(discountTotal),
    tax_amount: tax,
    system_fee_amount: fee,
    grand_total: round2(net + tax + fee),
  };
}
