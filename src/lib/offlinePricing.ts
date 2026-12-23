import type { CashierCompany, CartItem, OrderPreview, Product } from '@/types/pos';

// Disalin persis dari api-pos/src/utils/orderPricing.js (priceOrder) & revenueShare.js
export const SHARE_STEP = 500;

export const round2 = (n: number): number =>
  Math.round(Number((n * 100).toPrecision(12))) / 100;

// Biaya aplikasi tidak berdiri sendiri: total dibulatkan ke 500 terdekat (tengah naik), selalu di atas dasar.
const roundTotal = (base: number, rawShare: number): number => {
  if (rawShare <= 0) return base;
  const total =
    Math.floor(round2(base + rawShare) / SHARE_STEP + 0.5) * SHARE_STEP;
  return total > base
    ? total
    : (Math.floor(base / SHARE_STEP) + 1) * SHARE_STEP;
};

export function formatFeeRateLabel(feeRate?: string | number | null): string {
  const rate = Number(feeRate) || 0;
  if (rate <= 0) return 'Biaya Aplikasi';
  const pct = round2(rate * 100);
  return `Biaya Aplikasi (${pct}%)`;
}

const unitPriceOf = (product: Product): number =>
  Number(product.unitPrice ?? product.price ?? 0);

// Diskon per unit tidak negatif dan tidak melebihi harga.
const unitDiscountOf = (product: Product): number =>
  Math.min(
    Math.max(0, Number(product.unitDiscount ?? 0)),
    unitPriceOf(product)
  );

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
    const unitPrice = unitPriceOf(item.product);
    const discount = unitDiscountOf(item.product);
    subtotal += unitPrice * qty;
    discountTotal += discount * qty;
    rawShare += round2(unitPrice) * rate * qty;
  }

  const net = subtotal - discountTotal;
  // Pecahan pajak dibuang; pembulatan 6 desimal dulu supaya galat float tidak mengubah 1683 menjadi 1682.
  const tax = percent
    ? Math.floor(Math.round(((net * percent) / 100) * 1e6) / 1e6)
    : 0;
  const base = round2(net + tax);
  const total = roundTotal(base, rawShare);

  return {
    subtotal: round2(subtotal),
    discount_amount: round2(discountTotal),
    tax_amount: tax,
    system_fee_amount: round2(total - base),
    grand_total: total,
    tax_percent: percent,
  };
}

// Harga, diskon, dan nama di keranjang mengikuti katalog terbaru. Array yang sama bila tidak ada perubahan.
export function syncCartPrices(
  cart: CartItem[],
  products: Product[]
): CartItem[] {
  const latest = new Map(products.map((p) => [p.id, p]));
  let changed = false;
  const next = cart.map((item) => {
    const product = latest.get(item.product.id);
    if (
      !product ||
      (product.name === item.product.name &&
        unitPriceOf(product) === unitPriceOf(item.product) &&
        unitDiscountOf(product) === unitDiscountOf(item.product))
    ) {
      return item;
    }
    changed = true;
    return { ...item, product };
  });
  return changed ? next : cart;
}

// false = total dihitung dari harga yang berbeda dengan yang dipegang keranjang.
export function matchesCart(totals: OrderPreview, cart: CartItem[]): boolean {
  const local = calculateOfflinePreview(cart, null);
  return (
    local.subtotal === totals.subtotal &&
    local.discount_amount === totals.discount_amount
  );
}

// Penjualan offline sesuai struk (ADR-0014): server memakai nilai ini apa adanya.
export function toOfflineSale(
  payload: Record<string, unknown>,
  cart: CartItem[],
  totals: OrderPreview,
  createdAt: string
): Record<string, unknown> {
  return {
    ...payload,
    tax_percent: totals.tax_percent ?? 0,
    offline: {
      client_created_at: createdAt,
      system_fee_amount: totals.system_fee_amount,
    },
    items: cart.map((c) => ({
      product_id: c.product.id,
      quantity: c.quantity,
      unit_price: unitPriceOf(c.product),
      unit_discount: unitDiscountOf(c.product),
      product_name: c.product.name.slice(0, 150),
      ...(c.note?.trim() ? { notes: c.note.trim() } : {}),
    })),
  };
}
