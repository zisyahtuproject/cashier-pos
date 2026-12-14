export type OrderType = 'dine-in' | 'takeaway' | 'direct';

export type PaymentMethod = 'cash' | 'qris' | 'transfer';

export type OrderStatus = 'Hold' | 'Cooking' | 'On Delivery' | 'Finished';

export type BusinessMode = 'fnb' | 'retail';

export type DiscountType = 'nominal' | 'percent';

export interface Category {
  id: string;
  name: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  price: number;
  stock: number;
  categoryId: string;
  categoryName: string;
  image?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  note?: string;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  createdAt: string;
  orderType: OrderType;
  tableNumber?: string;
  status?: OrderStatus;
  customerName?: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  change: number;
}

export interface PosSettings {
  outletName: string;
  cashierName: string;
  businessMode: BusinessMode;
  serviceFee: number;
  taxPercent: number;
  bannerText: string;
  showBanner: boolean;
  requireVoidConfirm: boolean;
}

export interface ShiftState {
  isOpen: boolean;
  openedAt: string;
  openingCash: number;
}
