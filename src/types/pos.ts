export type OrderMethodCode =
  | 'ORDER_DIRECT'
  | 'ORDER_DINE_IN'
  | 'ORDER_TAKEAWAY';

export type PaymentMethod = 'cash' | 'qris' | 'card';

export interface LookupOption {
  lookup_item_id: string;
  lookup_string: string;
  lookup_caption: string;
}

export interface CashierOutlet {
  outlet_id: string;
  outlet_name: string;
  company_id: string;
  has_tables: boolean;
  has_order_methods: boolean;
}

export interface CashierCompany {
  company_id?: string;
  company_name?: string;
  fee_rate: string | null;
  is_tax?: boolean;
  tax_percent?: number | string | null;
}

export interface RbacMenuData {
  user?: {
    user_id?: string;
    full_name?: string;
    name?: string;
    email?: string;
  };
  roles?: unknown[];
  outlets?: CashierOutlet[];
  companies?: CashierCompany[];
}

export interface OrderOptionsData {
  order_methods: LookupOption[];
  payment_methods: LookupOption[];
  payment_statuses: LookupOption[];
  fulfillment_statuses?: LookupOption[];
}

export interface RestaurantTable {
  table_id: string;
  outlet_id?: string;
  table_number: string;
}

export interface Category {
  id: string;
  name: string;
}

export interface Product {
  id: string; // product_id
  sku: string; // product_code
  name: string; // product_name
  unitPrice?: number; // unit_price
  unitDiscount?: number; // unit_discount
  price: number; // unit_price - unit_discount
  stock: number | null; // 0 = tidak bisa dipilih; API tidak mengirim null
  categoryId: string;
  categoryName: string;
  detail?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  note?: string;
}

export interface OrderPreview {
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  system_fee_amount: number;
  grand_total: number;
  tax_percent?: number;
}

export interface ReceiptLineItem {
  id: string;
  name: string;
  unitPrice: number;
  quantity: number;
  subtotalPrice: number;
  note?: string;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  createdAt: string;
  outletName?: string;
  cashierName?: string | null;
  customerName?: string | null;
  orderMethod?: string | null;
  tableNumber?: string | null;
  items: ReceiptLineItem[];
  subtotal: number;
  discount: number;
  tax: number;
  systemFee: number;
  total: number;
  paymentMethod: string;
  paymentStatusCode?: string;
  fulfillmentStatusCode?: string;
  amountPaid: number;
  change: number;
  isCashierOrder?: boolean;
  cancelReason?: string | null;
  isOfflinePending?: boolean;
}
