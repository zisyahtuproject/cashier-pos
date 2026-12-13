'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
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
  LogIn,
  LogOut,
  Wifi,
  WifiOff,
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
import { LoginModal } from '@/components/pos/LoginModal';
import { apiFetch, getAuthToken } from '@/lib/api';

const OUTLET_NAME = 'Zisyahtu POS';

export default function CashierPage() {
  const [products, setProducts] = useState<Product[]>(MOCK_PRODUCTS);
  const [categories, setCategories] = useState<Category[]>(MOCK_CATEGORIES);
  const [isApiConnected, setIsApiConnected] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [showLogin, setShowLogin] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderType, setOrderType] = useState<OrderType>('direct');
  const [customerName, setCustomerName] = useState('');
  const [discountInput, setDiscountInput] = useState('');
  const [showPayment, setShowPayment] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<OrderSummary | null>(null);
  const [history, setHistory] = useState<OrderSummary[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const loadProductsFromApi = useCallback(async () => {
    const token = getAuthToken();
    setIsLoggedIn(Boolean(token));
    if (!token) {
      setIsApiConnected(false);
      setProducts(MOCK_PRODUCTS);
      setCategories(MOCK_CATEGORIES);
      return;
    }

    try {
      const res = await apiFetch<{ data?: Record<string, unknown>[] }>(
        '/products'
      );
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
        const uniqueCats: Category[] = [
          { id: 'all', name: 'Semua' },
          ...Array.from(
            new Map(
              mapped.map((p) => [p.categoryId, { id: p.categoryId, name: p.categoryName }])
            ).values()
          ),
        ];
        setProducts(mapped);
        setCategories(uniqueCats);
      }
      setIsApiConnected(true);
    } catch {
      setIsApiConnected(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const token = getAuthToken();
    if (!token) return;

    apiFetch<{ data?: Record<string, unknown>[] }>('/products')
      .then((res) => {
        if (!active) return;
        setIsLoggedIn(true);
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
        setIsLoggedIn(true);
        setIsApiConnected(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('pos_token');
    localStorage.removeItem('pos_user');
    setIsLoggedIn(false);
    setIsApiConnected(false);
    setProducts(MOCK_PRODUCTS);
    setCategories(MOCK_CATEGORIES);
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat =
        selectedCategory === 'all' || p.categoryId === selectedCategory;
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [products, searchQuery, selectedCategory]);

  const addToCart = (product: Product) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map((i) =>
          i.product.id === product.id
            ? { ...i, quantity: i.quantity + 1 }
            : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty > item.product.stock) return item;
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const updateNote = (productId: string, note: string) => {
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId ? { ...item, note } : item
      )
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setCustomerName('');
    setDiscountInput('');
  };

  const subtotal = useMemo(
    () =>
      cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    [cart]
  );

  const discount = Math.min(
    subtotal,
    Number(discountInput.replace(/\D/g, '')) || 0
  );
  const tax = 0;
  const total = Math.max(0, subtotal - discount + tax);

  const handleConfirmPayment = async (
    method: PaymentMethod,
    amountPaid: number,
    change: number
  ) => {
    const orderNumber = `INV-${String(history.length + 1).padStart(4, '0')}`;
    const newOrder: OrderSummary = {
      id: `ord-${Date.now()}`,
      orderNumber,
      createdAt: new Date().toISOString(),
      orderType,
      customerName: customerName.trim() || undefined,
      items: cart,
      subtotal,
      discount,
      tax,
      total,
      paymentMethod: method,
      amountPaid,
      change,
    };

    if (isApiConnected) {
      try {
        const storedUser = JSON.parse(
          localStorage.getItem('pos_user') || '{}'
        );
        if (storedUser.company_id && storedUser.outlet_id) {
          await apiFetch('/orders', {
            method: 'POST',
            body: JSON.stringify({
              company_id: storedUser.company_id,
              outlet_id: storedUser.outlet_id,
              order_number: orderNumber,
              subtotal,
              discount_amount: discount,
              tax_amount: tax,
              grand_total: total,
              payment_method: method === 'transfer' ? 'card' : method,
              items: cart.map((i) => ({
                product_id: i.product.id,
                quantity: i.quantity,
                price: i.product.price,
                notes: i.note,
              })),
            }),
          });
        }
      } catch {
        // Tetap tampilkan struk lokal jika API gagal sementara
      }
    }

    setHistory((prev) => [newOrder, ...prev]);
    setShowPayment(false);
    setActiveReceipt(newOrder);
    clearCart();
  };

  return (
    <div className="flex h-screen flex-col bg-slate-100 text-slate-900">
      {/* Top Navbar */}
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight text-slate-900">
              {OUTLET_NAME}
            </h1>
            <p className="text-xs text-slate-500">Halaman Kasir</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative w-64 sm:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari produk atau SKU..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <span
            className={`hidden md:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
              isApiConnected
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {isApiConnected ? (
              <>
                <Wifi className="h-3.5 w-3.5" />
                API Terhubung
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5" />
                Mode Mock
              </>
            )}
          </span>

          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <History className="h-4 w-4" />
            <span className="hidden sm:inline">Riwayat</span>
            {history.length > 0 && (
              <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-xs font-semibold text-blue-700">
                {history.length}
              </span>
            )}
          </button>

          {isLoggedIn ? (
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowLogin(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              <LogIn className="h-4 w-4" />
              <span className="hidden sm:inline">Login</span>
            </button>
          )}
        </div>
      </header>

      {/* Main 2-Column Workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Catalog */}
        <main className="flex flex-1 flex-col overflow-hidden p-4 sm:p-5">
          {/* Categories */}
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium transition ${
                  selectedCategory === cat.id
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Product Grid */}
          <div className="flex-1 overflow-y-auto pr-1">
            {filteredProducts.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center text-slate-400">
                <Package className="h-10 w-10 mb-2 opacity-50" />
                <p className="text-sm">Produk tidak ditemukan</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {filteredProducts.map((product) => {
                  const outOfStock = product.stock <= 0;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => addToCart(product)}
                      className={`group flex flex-col justify-between rounded-2xl border bg-white p-3.5 text-left transition ${
                        outOfStock
                          ? 'cursor-not-allowed border-slate-200 opacity-50'
                          : 'border-slate-200 hover:border-blue-400 hover:shadow-md active:scale-[0.98]'
                      }`}
                    >
                      <div>
                        <div className="mb-2.5 flex items-center justify-between">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {product.categoryName}
                          </span>
                          <span
                            className={`text-[11px] font-medium ${
                              outOfStock ? 'text-rose-600' : 'text-slate-400'
                            }`}
                          >
                            {outOfStock ? 'Habis' : `Stok: ${product.stock}`}
                          </span>
                        </div>
                        <h3 className="line-clamp-2 text-sm font-semibold text-slate-900">
                          {product.name}
                        </h3>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {product.sku}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between pt-2 border-t border-slate-100">
                        <span className="text-sm font-bold text-blue-600">
                          {formatRupiah(product.price)}
                        </span>
                        {!outOfStock && (
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition">
                            <Plus className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </main>

        {/* Right: Cart & Checkout */}
        <aside className="flex w-80 sm:w-96 flex-col border-l border-slate-200 bg-white">
          <div className="border-b border-slate-100 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5 text-blue-600" />
                <h2 className="font-semibold text-slate-900">Pesanan</h2>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-xs font-medium text-rose-600 hover:underline"
                >
                  Kosongkan
                </button>
              )}
            </div>

            {/* Order Type */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
              {(
                [
                  { id: 'direct', label: 'Langsung' },
                  { id: 'dine-in', label: 'Dine-in' },
                  { id: 'takeaway', label: 'Takeaway' },
                ] as { id: OrderType; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setOrderType(t.id)}
                  className={`rounded-lg py-1.5 text-xs font-medium transition ${
                    orderType === t.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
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
              placeholder="Nama pelanggan / meja (opsional)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>

          {/* Cart Items */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {cart.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-slate-400">
                <ShoppingCart className="h-10 w-10 mb-2 opacity-30" />
                <p className="text-sm font-medium">Keranjang kosong</p>
                <p className="text-xs mt-0.5">
                  Klik produk di sebelah kiri untuk menambahkan
                </p>
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.product.id}
                  className="rounded-xl border border-slate-200 p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.product.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatRupiah(item.product.price)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.product.id)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.product.id, -1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center text-sm font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.product.id, 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="text-sm font-bold text-slate-900">
                      {formatRupiah(item.product.price * item.quantity)}
                    </span>
                  </div>

                  <input
                    type="text"
                    value={item.note ?? ''}
                    onChange={(e) => updateNote(item.product.id, e.target.value)}
                    placeholder="Catatan item..."
                    className="w-full rounded-lg bg-slate-50 px-2.5 py-1 text-xs text-slate-600 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              ))
            )}
          </div>

          {/* Summary & Checkout */}
          <div className="border-t border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Diskon (Rp)</span>
              <input
                type="text"
                inputMode="numeric"
                value={discountInput}
                onChange={(e) =>
                  setDiscountInput(e.target.value.replace(/\D/g, ''))
                }
                placeholder="0"
                className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-right text-xs font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1 text-sm">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span>{formatRupiah(subtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>Diskon</span>
                  <span>-{formatRupiah(discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-slate-900 pt-1.5 border-t border-slate-200">
                <span>Total</span>
                <span>{formatRupiah(total)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={cart.length === 0}
              onClick={() => setShowPayment(true)}
              className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Bayar Sekarang
            </button>
          </div>
        </aside>
      </div>

      {/* Payment Modal */}
      {showPayment && (
        <PaymentModal
          total={total}
          onClose={() => setShowPayment(false)}
          onConfirm={handleConfirmPayment}
        />
      )}

      {/* Receipt Modal */}
      {activeReceipt && (
        <ReceiptModal
          order={activeReceipt}
          outletName={OUTLET_NAME}
          onClose={() => setActiveReceipt(null)}
        />
      )}

      {/* History Modal */}
      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Riwayat Transaksi Sesi Ini
              </h2>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto p-5 space-y-2.5">
              {history.length === 0 ? (
                <p className="text-center text-sm text-slate-400 py-8">
                  Belum ada transaksi.
                </p>
              ) : (
                history.map((ord) => (
                  <div
                    key={ord.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {ord.orderNumber}{' '}
                        {ord.customerName ? `- ${ord.customerName}` : ''}
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(ord.createdAt).toLocaleTimeString('id-ID')} •{' '}
                        <span className="uppercase">{ord.paymentMethod}</span> •{' '}
                        {ord.items.reduce((s, i) => s + i.quantity, 0)} item
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-slate-900">
                        {formatRupiah(ord.total)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowHistory(false);
                          setActiveReceipt(ord);
                        }}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Struk
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Login Modal */}
      {showLogin && (
        <LoginModal
          onClose={() => setShowLogin(false)}
          onSuccess={() => {
            setShowLogin(false);
            loadProductsFromApi();
          }}
        />
      )}
    </div>
  );
}
