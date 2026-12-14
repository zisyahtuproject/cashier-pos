'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Megaphone,
  Menu,
  ShoppingBag,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { MOCK_CATEGORIES, MOCK_PRODUCTS } from '@/data/mockProducts';
import {
  CartItem,
  Category,
  DiscountType,
  OrderStatus,
  OrderSummary,
  OrderType,
  PaymentMethod,
  PosSettings,
  Product,
  ShiftState,
} from '@/types/pos';
import { PaymentModal } from '@/components/pos/PaymentModal';
import { ReceiptModal } from '@/components/pos/ReceiptModal';
import { NAV_LABELS, NavSection, Sidebar } from '@/components/pos/Sidebar';
import { CartPanel } from '@/components/pos/CartPanel';
import { OrderView } from '@/components/pos/OrderView';
import { ManagementViews } from '@/components/pos/ManagementViews';
import { apiFetch } from '@/lib/api';

const DEFAULT_SETTINGS: PosSettings = {
  outletName: 'Zora',
  cashierName: 'Kasir Zora',
  businessMode: 'fnb',
  serviceFee: 2000,
  taxPercent: 0,
  bannerText:
    'Stok susu sedang menipis. Harap konfirmasi ke dapur sebelum menerima pesanan berbasis susu.',
  showBanner: true,
  requireVoidConfirm: true,
};

const DEFAULT_SHIFT: ShiftState = {
  isOpen: true,
  openedAt: new Date().toISOString(),
  openingCash: 200000,
};

const INITIAL_ORDERS: OrderSummary[] = [
  {
    id: 'ord-init-1',
    orderNumber: '#042',
    createdAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
    orderType: 'dine-in',
    tableNumber: 'Table No.9',
    status: 'Cooking',
    customerName: 'Fizi',
    items: [
      { product: MOCK_PRODUCTS[0], quantity: 2 },
      { product: MOCK_PRODUCTS[3], quantity: 1 },
    ],
    subtotal: 76000,
    discount: 0,
    tax: 2000,
    total: 78000,
    paymentMethod: 'qris',
    amountPaid: 78000,
    change: 0,
  },
  {
    id: 'ord-init-2',
    orderNumber: '#043',
    createdAt: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
    orderType: 'dine-in',
    tableNumber: 'Table No.8',
    status: 'Cooking',
    customerName: 'Leonanta',
    items: [
      { product: MOCK_PRODUCTS[4], quantity: 1 },
      { product: MOCK_PRODUCTS[6], quantity: 2 },
    ],
    subtotal: 62000,
    discount: 0,
    tax: 2000,
    total: 64000,
    paymentMethod: 'cash',
    amountPaid: 100000,
    change: 36000,
  },
];

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function CashierPage() {
  const [hydrated, setHydrated] = useState(false);
  const [activeNav, setActiveNav] = useState<NavSection>('order');
  const [products, setProducts] = useState<Product[]>(MOCK_PRODUCTS);
  const [categories, setCategories] = useState<Category[]>(MOCK_CATEGORIES);
  const [history, setHistory] = useState<OrderSummary[]>(INITIAL_ORDERS);
  const [settings, setSettings] = useState<PosSettings>(DEFAULT_SETTINGS);
  const [shift, setShift] = useState<ShiftState>(DEFAULT_SHIFT);
  const [isApiConnected, setIsApiConnected] = useState(false);

  // Mobile drawers
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  // Order & Cart state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [selectedTable, setSelectedTable] = useState('Table 11');
  const [discountType, setDiscountType] = useState<DiscountType>('nominal');
  const [discountInput, setDiscountInput] = useState('');
  const [showPayment, setShowPayment] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<OrderSummary | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Hydrate from localStorage
  useEffect(() => {
    setProducts(readStorage('zora_products', MOCK_PRODUCTS));
    setCategories(readStorage('zora_categories', MOCK_CATEGORIES));
    setHistory(readStorage('zora_history', INITIAL_ORDERS));
    setSettings(readStorage('zora_settings', DEFAULT_SETTINGS));
    setShift(readStorage('zora_shift', DEFAULT_SHIFT));
    setHydrated(true);
  }, []);

  // Persist to localStorage
  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem('zora_products', JSON.stringify(products));
  }, [products, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem('zora_categories', JSON.stringify(categories));
  }, [categories, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem('zora_history', JSON.stringify(history));
  }, [history, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem('zora_settings', JSON.stringify(settings));
  }, [settings, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem('zora_shift', JSON.stringify(shift));
  }, [shift, hydrated]);

  // Optional API sync
  useEffect(() => {
    let active = true;
    apiFetch<{ data?: Record<string, unknown>[] }>('/products')
      .then((res) => {
        if (!active) return;
        const rawList = Array.isArray(res) ? res : res.data || [];
        if (rawList.length > 0) {
          const mapped: Product[] = rawList.map((item) => {
            const catName = String(item.category || 'Umum');
            return {
              id: String(item.id),
              sku: String(item.sku || '-'),
              name: String(item.product_name || item.name || 'Produk'),
              price: Number(item.price || 0),
              stock: Number(item.stock ?? 99),
              categoryId: catName.toLowerCase(),
              categoryName: catName,
            };
          });
          setProducts(mapped);
        }
        setIsApiConnected(true);
      })
      .catch(() => {
        if (!active) return;
        setIsApiConnected(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';

      if (e.key === '/' && !isInput && activeNav === 'order') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F2' && cart.length > 0 && !showPayment) {
        e.preventDefault();
        setShowPayment(true);
      } else if (e.key === 'Escape') {
        setShowPayment(false);
        setActiveReceipt(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeNav, cart.length, showPayment]);

  const nextOrderNumber = useMemo(() => {
    const num = 45 + Math.max(0, history.length - INITIAL_ORDERS.length);
    return `#${String(num).padStart(3, '0')}`;
  }, [history.length]);

  const subtotal = useMemo(
    () =>
      cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    [cart]
  );

  const discountAmount = useMemo(() => {
    const parsed = Number(discountInput.replace(/\D/g, ''));
    if (Number.isNaN(parsed) || parsed <= 0) return 0;
    if (discountType === 'percent') {
      const pct = Math.min(100, parsed);
      return Math.round((subtotal * pct) / 100);
    }
    return Math.min(parsed, subtotal);
  }, [discountInput, discountType, subtotal]);

  const activeServiceFee = cart.length > 0 ? settings.serviceFee : 0;
  const taxAmount = useMemo(() => {
    if (cart.length === 0 || settings.taxPercent <= 0) return 0;
    return Math.round(
      ((subtotal - discountAmount) * settings.taxPercent) / 100
    );
  }, [cart.length, subtotal, discountAmount, settings.taxPercent]);

  const total = Math.max(
    0,
    subtotal - discountAmount + activeServiceFee + taxAmount
  );
  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const addToCart = (product: Product) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.product.id !== productId) return c;
          const nextQty = c.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > c.product.stock) return c;
          return { ...c, quantity: nextQty };
        })
        .filter((c): c is CartItem => c !== null)
    );
  };

  const updateNote = (productId: string, note: string) => {
    setCart((prev) =>
      prev.map((c) => (c.product.id === productId ? { ...c, note } : c))
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((c) => c.product.id !== productId));
  };

  const clearCart = () => {
    if (
      cart.length > 0 &&
      settings.requireVoidConfirm &&
      !window.confirm('Kosongkan pesanan saat ini?')
    ) {
      return;
    }
    setCart([]);
    setCustomerName('');
    setDiscountInput('');
  };

  const handleHoldOrder = () => {
    if (cart.length === 0) return;
    const orderType: OrderType =
      settings.businessMode === 'retail'
        ? 'direct'
        : selectedTable === 'Take Away'
          ? 'takeaway'
          : 'dine-in';
    const holdOrder: OrderSummary = {
      id: `ord-hold-${Date.now()}`,
      orderNumber: nextOrderNumber,
      createdAt: new Date().toISOString(),
      orderType,
      tableNumber:
        settings.businessMode === 'retail'
          ? 'Direct'
          : selectedTable === 'Take Away'
            ? 'Take Away'
            : `Table No.${selectedTable.replace('Table ', '')}`,
      status: 'Hold',
      customerName: customerName.trim() || 'Draft',
      items: cart,
      subtotal,
      discount: discountAmount,
      tax: activeServiceFee + taxAmount,
      total,
      paymentMethod: 'cash',
      amountPaid: 0,
      change: 0,
    };
    setHistory((prev) => [holdOrder, ...prev]);
    setCart([]);
    setCustomerName('');
    setDiscountInput('');
  };

  const handleResumeHoldOrder = (orderId: string) => {
    const target = history.find((o) => o.id === orderId);
    if (!target) return;
    setCart(target.items);
    setCustomerName(target.customerName === 'Draft' ? '' : target.customerName || '');
    setHistory((prev) => prev.filter((o) => o.id !== orderId));
  };

  const handlePaymentConfirm = (
    paymentMethod: PaymentMethod,
    amountPaid: number
  ) => {
    const orderType: OrderType =
      settings.businessMode === 'retail'
        ? 'direct'
        : selectedTable === 'Take Away'
          ? 'takeaway'
          : 'dine-in';

    const order: OrderSummary = {
      id: `ord-${Date.now()}`,
      orderNumber: nextOrderNumber,
      createdAt: new Date().toISOString(),
      orderType,
      tableNumber:
        settings.businessMode === 'retail'
          ? 'Direct'
          : selectedTable === 'Take Away'
            ? 'Take Away'
            : `Table No.${selectedTable.replace('Table ', '')}`,
      status: settings.businessMode === 'fnb' ? 'Cooking' : 'Finished',
      customerName: customerName.trim() || 'Pelanggan',
      items: cart,
      subtotal,
      discount: discountAmount,
      tax: activeServiceFee + taxAmount,
      total,
      paymentMethod,
      amountPaid,
      change: Math.max(0, amountPaid - total),
    };

    setProducts((prev) =>
      prev.map((p) => {
        const bought = cart.find((c) => c.product.id === p.id);
        return bought
          ? { ...p, stock: Math.max(0, p.stock - bought.quantity) }
          : p;
      })
    );

    setHistory((prev) => [order, ...prev]);
    setShowPayment(false);
    setActiveReceipt(order);
    setCart([]);
    setCustomerName('');
    setDiscountInput('');
  };

  const cycleOrderStatus = (orderId: string) => {
    const nextMap: Record<OrderStatus, OrderStatus> = {
      Hold: 'Cooking',
      Cooking: 'On Delivery',
      'On Delivery': 'Finished',
      Finished: 'Cooking',
    };
    setHistory((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? { ...o, status: nextMap[o.status || 'Cooking'] }
          : o
      )
    );
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-100 text-slate-900">
      <Sidebar
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        outletName={settings.outletName}
        cashierName={settings.cashierName}
        isShiftOpen={shift.isOpen}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Center Content */}
      <main className="flex flex-1 flex-col overflow-hidden p-4 sm:p-5">
        {/* Top Breadcrumb & Mobile Toggles */}
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="text-xs font-semibold tracking-wide text-slate-400">
              <span>{NAV_LABELS[activeNav].group}</span>
              <span className="mx-2">/</span>
              <span className="text-slate-700">
                {NAV_LABELS[activeNav].label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                isApiConnected
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-blue-50 text-blue-700'
              }`}
            >
              {isApiConnected ? (
                <>
                  <Wifi className="h-3.5 w-3.5" />
                  API Connected
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" />
                  Offline Mode
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => setMobileCartOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white lg:hidden"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>{totalItems}</span>
            </button>
          </div>
        </div>

        {/* Announcement Banner */}
        {settings.showBanner && (
          <div className="mb-5 flex items-center justify-between rounded-2xl bg-gradient-to-r from-blue-50 to-blue-100/80 px-4 py-3 text-sm text-blue-900 ring-1 ring-blue-200/70">
            <div className="flex items-center gap-3">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
                <Megaphone className="h-4 w-4" />
              </div>
              <p className="font-medium">{settings.bannerText}</p>
            </div>
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, showBanner: false }))}
              className="rounded-lg p-1 text-blue-700 hover:bg-blue-200/60"
              aria-label="Tutup pengumuman"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {activeNav === 'order' ? (
          <OrderView
            businessMode={settings.businessMode}
            products={products}
            categories={categories}
            cart={cart}
            history={history}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            onAddToCart={addToCart}
            onCycleOrderStatus={cycleOrderStatus}
            onResumeHoldOrder={handleResumeHoldOrder}
            searchInputRef={searchInputRef}
          />
        ) : (
          <ManagementViews
            activeNav={activeNav}
            products={products}
            categories={categories}
            history={history}
            settings={settings}
            shift={shift}
            onUpdateSettings={(patch) =>
              setSettings((s) => ({ ...s, ...patch }))
            }
            onToggleShift={(openingCash) =>
              setShift((prev) =>
                prev.isOpen
                  ? { ...prev, isOpen: false }
                  : {
                      isOpen: true,
                      openedAt: new Date().toISOString(),
                      openingCash: openingCash ?? prev.openingCash,
                    }
              )
            }
            onGoToOrder={() => setActiveNav('order')}
            onViewReceipt={(ord) => setActiveReceipt(ord)}
            onAddProduct={(p) =>
              setProducts((prev) => [
                {
                  ...p,
                  id: `prod-${Date.now()}`,
                  sku: `SKU-${String(prev.length + 1).padStart(3, '0')}`,
                },
                ...prev,
              ])
            }
            onAddCategory={(name) => {
              const id = name.toLowerCase().replace(/\s+/g, '-');
              if (categories.some((c) => c.id === id)) return;
              setCategories((prev) => [...prev, { id, name }]);
            }}
            onAdjustStock={(productId, delta) =>
              setProducts((prev) =>
                prev.map((item) =>
                  item.id === productId
                    ? { ...item, stock: Math.max(0, item.stock + delta) }
                    : item
                )
              )
            }
          />
        )}
      </main>

      <CartPanel
        cart={cart}
        businessMode={settings.businessMode}
        customerName={customerName}
        onCustomerNameChange={setCustomerName}
        selectedTable={selectedTable}
        onSelectedTableChange={setSelectedTable}
        nextOrderNumber={nextOrderNumber}
        totalItems={totalItems}
        subtotal={subtotal}
        discountType={discountType}
        onDiscountTypeChange={setDiscountType}
        discountInput={discountInput}
        onDiscountInputChange={setDiscountInput}
        discountAmount={discountAmount}
        serviceFee={settings.serviceFee}
        taxPercent={settings.taxPercent}
        taxAmount={taxAmount}
        total={total}
        onUpdateQty={updateQty}
        onUpdateNote={updateNote}
        onRemoveItem={removeFromCart}
        onClearCart={clearCart}
        onHoldOrder={handleHoldOrder}
        onCreateOrder={() => setShowPayment(true)}
        mobileOpen={mobileCartOpen}
        onCloseMobile={() => setMobileCartOpen(false)}
      />

      {showPayment && (
        <PaymentModal
          total={total}
          onClose={() => setShowPayment(false)}
          onConfirm={handlePaymentConfirm}
        />
      )}

      {activeReceipt && (
        <ReceiptModal
          order={activeReceipt}
          outletName={settings.outletName}
          onClose={() => setActiveReceipt(null)}
        />
      )}
    </div>
  );
}
