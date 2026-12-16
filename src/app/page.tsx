'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Store,
  History,
  X,
  Package,
  Check,
  Printer,
  Moon,
  Sun,
} from 'lucide-react';
import {
  MOCK_CATEGORIES,
  MOCK_PRODUCTS,
  formatRupiah,
} from '@/data/mockProducts';
import {
  Category,
  CartItem,
  OrderSummary,
  OrderType,
  PaymentMethod,
  Product,
} from '@/types/pos';
import { PaymentModal } from '@/components/pos/PaymentModal';
import { ReceiptModal } from '@/components/pos/ReceiptModal';
import { apiFetch } from '@/lib/api';

const OUTLET_NAME = 'Zora App';

export default function CashierPage() {
  const [products, setProducts] = useState<Product[]>(MOCK_PRODUCTS);
  const [categories, setCategories] = useState<Category[]>(MOCK_CATEGORIES);
  const [isApiConnected, setIsApiConnected] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderType, setOrderType] = useState<OrderType>('direct');
  const [customerName, setCustomerName] = useState('');
  const [showPayment, setShowPayment] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<OrderSummary | null>(null);
  const [history, setHistory] = useState<OrderSummary[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [historyDateFilter, setHistoryDateFilter] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Load history & theme from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('zora_pos_history');
      if (saved) setHistory(JSON.parse(saved));
      const savedTheme = localStorage.getItem('zora_dark_mode');
      if (savedTheme === 'true') {
        setDarkMode(true);
        document.documentElement.classList.add('dark');
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      try {
        localStorage.setItem('zora_dark_mode', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Save history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('zora_pos_history', JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  // Fetch products from api-pos (/products)
  useEffect(() => {
    let active = true;

    apiFetch<{ data?: Record<string, unknown>[] }>('/products')
      .then((res) => {
        if (!active) return;
        const rawList = Array.isArray(res) ? res : res.data || [];
        if (rawList.length > 0) {
          const mapped: Product[] = rawList
            .filter((item) => item.is_active !== false)
            .map((item) => {
              const catName = String(
                item.category_name || item.category || item.product_type || 'Umum'
              );
              return {
                id: String(item.id),
                sku: String(item.product_code || item.sku || '-'),
                name: String(item.product_name || item.name || 'Produk'),
                price: Number(item.price || 0),
                stock: Number(item.stock ?? 99),
                categoryId: catName.toLowerCase(),
                categoryName: catName,
                detail: item.detail ? String(item.detail) : undefined,
                isActive: item.is_active !== false,
              };
            });
          const uniqueCats: Category[] = [
            { id: 'all', name: 'Semua' },
            ...Array.from(
              new Map(
                mapped.map((p) => [
                  p.categoryId,
                  { id: p.categoryId, name: p.categoryName },
                ])
              ).values()
            ),
          ];
          setProducts(mapped);
          setCategories(uniqueCats);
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

  // Keyboard shortcuts: / to search, F2 to pay, Esc to close modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if (e.key === '/' && !isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F2' && cart.length > 0 && !showPayment) {
        e.preventDefault();
        setShowPayment(true);
      } else if (e.key === 'Escape') {
        setShowPayment(false);
        setShowHistory(false);
        setActiveReceipt(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cart.length, showPayment]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat =
        selectedCategory === 'all' || p.categoryId === selectedCategory;
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [products, selectedCategory, searchQuery]);

  const subtotal = useMemo(
    () =>
      cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    [cart]
  );

  const appFee = useMemo(() => {
    if (subtotal <= 0) return 0;
    return Math.ceil((subtotal * 0.01) / 500) * 500;
  }, [subtotal]);

  const total = Math.max(0, subtotal + appFee);

  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const HISTORY_PAGE_SIZE = 5;
  const filteredHistory = useMemo(() => {
    if (!historyDateFilter) return history;
    return history.filter((ord) => {
      const d = new Date(ord.createdAt);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}` === historyDateFilter;
    });
  }, [history, historyDateFilter]);

  const totalHistoryPages = Math.max(
    1,
    Math.ceil(filteredHistory.length / HISTORY_PAGE_SIZE)
  );
  const paginatedHistory = useMemo(() => {
    const start = (historyPage - 1) * HISTORY_PAGE_SIZE;
    return filteredHistory.slice(start, start + HISTORY_PAGE_SIZE);
  }, [filteredHistory, historyPage]);

  const addToCart = (product: Product) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map((c) =>
          c.product.id === product.id
            ? { ...c, quantity: c.quantity + 1 }
            : c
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
    setCart([]);
    setCustomerName('');
  };

  const handlePaymentConfirm = (
    paymentMethod: PaymentMethod,
    amountPaid: number
  ) => {
    const order: OrderSummary = {
      id: `ord-${Date.now()}`,
      orderNumber: `ORD-${String(history.length + 1).padStart(4, '0')}`,
      createdAt: new Date().toISOString(),
      orderType,
      customerName: customerName.trim() || undefined,
      items: cart,
      subtotal,
      discount: 0,
      tax: appFee,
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
    clearCart();
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Header (No Sidebar) */}
      <header className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
            <Store className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold leading-tight text-slate-900 dark:text-white">
              {OUTLET_NAME}
            </h1>
            <p className="hidden truncate text-[11px] text-slate-500 sm:block dark:text-slate-400">
              Zhisyahtu Order, Recipe, &amp; Analytics
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleDarkMode}
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            title={darkMode ? 'Mode Terang' : 'Mode Gelap'}
            aria-label="Toggle dark mode"
          >
            {darkMode ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <History className="h-4 w-4" />
            <span className="hidden sm:inline">Riwayat</span>
            {history.length > 0 && (
              <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                {history.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white md:hidden"
          >
            <ShoppingCart className="h-4 w-4" />
            <span>{totalItems}</span>
          </button>
        </div>
      </header>

      {/* Main 2-Column Workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Catalog */}
        <main className="flex flex-1 flex-col overflow-hidden p-4 sm:p-5">
          {/* Search & Category Filter */}
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari produk atau kode SKU (/)..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1 sm:pb-0">
              {categories.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      active
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Product Grid */}
          <div className="flex-1 overflow-y-auto pr-1">
            {filteredProducts.length === 0 ? (
              <div className="flex h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white text-slate-400">
                <Package className="mb-2 h-8 w-8" />
                <p className="text-sm font-medium">Produk tidak ditemukan</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredProducts.map((product) => {
                  const inCart = cart.find((c) => c.product.id === product.id);
                  const outOfStock = product.stock <= 0;

                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => addToCart(product)}
                      className={`group relative flex flex-col justify-between rounded-2xl border p-3.5 text-left backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 ${
                        inCart
                          ? 'border-blue-500 bg-blue-50/40 shadow-md shadow-blue-500/10 ring-2 ring-blue-200/70 dark:bg-blue-950/30 dark:ring-blue-500/30'
                          : 'border-slate-200/80 bg-white/60 shadow-sm hover:border-blue-300 hover:bg-white/80 hover:shadow-md dark:border-slate-800/80 dark:bg-slate-900/60 dark:hover:border-blue-500/40 dark:hover:bg-slate-900/80'
                      } ${outOfStock ? 'cursor-not-allowed opacity-50' : ''}`}
                    >
                      {inCart && (
                        <span className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-white shadow-xs">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      )}

                      <div>
                        <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                          {product.sku}
                        </span>
                        <h3 className="mt-2 line-clamp-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {product.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-400">
                          {product.categoryName}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
                        <span className="text-sm font-bold text-blue-600 dark:text-blue-400">
                          {formatRupiah(product.price)}
                        </span>
                        <span className="text-[11px] font-medium text-slate-400 dark:text-slate-400">
                          Stok: {product.stock}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </main>

        {/* Right: Cart & Checkout (Drawer on Mobile, Fixed Panel on Tablet & Desktop) */}
        {mobileCartOpen && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/40 md:hidden"
            onClick={() => setMobileCartOpen(false)}
          />
        )}
        <aside
          className={`fixed inset-y-0 right-0 z-40 flex w-80 max-w-[90vw] shrink-0 flex-col border-l border-slate-200 bg-white transition-transform md:static md:w-80 md:translate-x-0 lg:w-96 dark:border-slate-800 dark:bg-slate-900 ${
            mobileCartOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Pesanan ({totalItems})
              </h2>
            </div>
            <div className="flex items-center gap-3">
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-xs font-medium text-rose-600 hover:underline"
                >
                  Kosongkan
                </button>
              )}
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 md:hidden"
                aria-label="Tutup keranjang"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Order Type & Customer */}
          <div className="space-y-2.5 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-semibold dark:bg-slate-800">
              {(
                [
                  { id: 'direct', label: 'Direct' },
                  { id: 'dine-in', label: 'Dine-in' },
                  { id: 'takeaway', label: 'Takeaway' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setOrderType(t.id)}
                  className={`rounded-lg py-1.5 transition ${
                    orderType === t.id
                      ? 'bg-white text-blue-600 shadow-xs dark:bg-slate-700 dark:text-blue-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Nama pelanggan (opsional)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {/* Cart Items */}
          <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-3.5">
            {cart.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-slate-400">
                <ShoppingCart className="mb-2 h-8 w-8 opacity-40" />
                <p className="text-sm font-medium">Keranjang kosong</p>
                <p className="text-xs">Klik produk di sebelah kiri</p>
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.product.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {item.product.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatRupiah(item.product.price)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.product.id)}
                      className="text-slate-300 hover:text-rose-500"
                      title="Hapus"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQty(item.product.id, -1)}
                        className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center text-xs font-bold text-slate-900 dark:text-slate-100">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.product.id, 1)}
                        className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                      {formatRupiah(item.product.price * item.quantity)}
                    </span>
                  </div>

                  <input
                    type="text"
                    value={item.note || ''}
                    onChange={(e) =>
                      updateNote(item.product.id, e.target.value)
                    }
                    placeholder="Catatan item..."
                    className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700 outline-none focus:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
              ))
            )}
          </div>

          {/* Summary & Pay */}
          <div className="border-t border-slate-100 px-5 py-4 dark:border-slate-800">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>Subtotal</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {formatRupiah(subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>Biaya Aplikasi (1%)</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {formatRupiah(appFee)}
                </span>
              </div>
            </div>

            <div className="my-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Total
              </span>
              <span className="text-lg font-bold text-blue-600 dark:text-blue-400">
                {formatRupiah(total)}
              </span>
            </div>

            <button
              type="button"
              disabled={cart.length === 0}
              onClick={() => setShowPayment(true)}
              className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
            >
              Bayar
            </button>
          </div>
        </aside>
      </div>

      {/* History Modal */}
      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-white/60 bg-white/85 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/85">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Riwayat Transaksi
              </h3>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Date Filter */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Tanggal:
                </label>
                <input
                  type="date"
                  value={historyDateFilter}
                  onChange={(e) => {
                    setHistoryDateFilter(e.target.value);
                    setHistoryPage(1);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
                {historyDateFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryDateFilter('');
                      setHistoryPage(1);
                    }}
                    className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    Reset
                  </button>
                )}
              </div>
              <span className="text-xs text-slate-400">
                {filteredHistory.length} transaksi
              </span>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
              {paginatedHistory.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  Belum ada transaksi
                </p>
              ) : (
                paginatedHistory.map((ord) => (
                  <div
                    key={ord.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {ord.orderNumber}
                        {ord.customerName ? ` — ${ord.customerName}` : ''}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {ord.paymentMethod.toUpperCase()} •{' '}
                        {new Date(ord.createdAt).toLocaleDateString('id-ID')}{' '}
                        {new Date(ord.createdAt).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-blue-600 dark:text-blue-400">
                        {formatRupiah(ord.total)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowHistory(false);
                          setActiveReceipt(ord);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Struk
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Pagination */}
            {totalHistoryPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs dark:border-slate-800">
                <button
                  type="button"
                  disabled={historyPage <= 1}
                  onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                >
                  Sebelumnya
                </button>
                <span className="font-medium text-slate-500 dark:text-slate-400">
                  Halaman {historyPage} dari {totalHistoryPages}
                </span>
                <button
                  type="button"
                  disabled={historyPage >= totalHistoryPages}
                  onClick={() =>
                    setHistoryPage((p) => Math.min(totalHistoryPages, p + 1))
                  }
                  className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                >
                  Berikutnya
                </button>
              </div>
            )}
          </div>
        </div>
      )}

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
          outletName={OUTLET_NAME}
          onClose={() => setActiveReceipt(null)}
        />
      )}
    </div>
  );
}
