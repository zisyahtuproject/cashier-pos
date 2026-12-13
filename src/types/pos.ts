export type OrderType = 'dine-in' | 'takeaway' | 'direct';

export type PaymentMethod = 'cash' | 'qris' | 'transfer';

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
