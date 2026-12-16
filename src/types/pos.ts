export type OrderType = 'dine-in' | 'takeaway' | 'direct';

export type PaymentMethod = 'cash' | 'qris' | 'card';

export interface Category {
  id: string;
  name: string;
}

export interface Product {
  id: string;
  sku: string; // maps to product_code
  name: string; // maps to product_name
  price: number;
  stock: number;
  categoryId: string; // maps to product_type
  categoryName: string;
  detail?: string;
  isActive?: boolean;
  image?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  note?: string; // maps to items[].notes
}

export interface OrderSummary {
  id: string;
  orderNumber: string; // maps to order_number
  createdAt: string;
  orderType: OrderType;
  tableId?: string; // maps to table_id
  customerName?: string;
  items: CartItem[];
  subtotal: number;
  discount: number; // maps to discount_amount
  tax: number; // maps to tax_amount
  total: number; // maps to grand_total
  paymentMethod: PaymentMethod; // 'cash' | 'qris' | 'card'
  amountPaid: number;
  change: number;
}
