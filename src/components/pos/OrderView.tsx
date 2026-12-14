'use client';

import { useState } from 'react';
import {
  Search,
  ClipboardList,
  Filter,
  ChevronDown,
  UtensilsCrossed,
  Check,
  Package,
  PlayCircle,
} from 'lucide-react';
import { formatRupiah } from '@/data/mockProducts';
import {
  BusinessMode,
  CartItem,
  Category,
  OrderStatus,
  OrderSummary,
  Product,
} from '@/types/pos';

interface OrderViewProps {
  businessMode: BusinessMode;
  products: Product[];
  categories: Category[];
  cart: CartItem[];
  history: OrderSummary[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedCategory: string;
  onSelectCategory: (id: string) => void;
  onAddToCart: (product: Product) => void;
  onCycleOrderStatus: (orderId: string) => void;
  onResumeHoldOrder: (orderId: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}

export function OrderView({
  businessMode,
  products,
  categories,
  cart,
  history,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onSelectCategory,
  onAddToCart,
  onCycleOrderStatus,
  onResumeHoldOrder,
  searchInputRef,
}: OrderViewProps) {
  const [orderStatusFilter, setOrderStatusFilter] = useState<'All' | OrderStatus>('All');
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const filteredOrders =
    orderStatusFilter === 'All'
      ? history
      : history.filter((o) => (o.status || 'Finished') === orderStatusFilter);

  const filteredProducts = products.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    const matchCat = selectedCategory === 'all' || p.categoryId === selectedCategory;
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.categoryName.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  const filterOptions: ('All' | OrderStatus)[] =
    businessMode === 'fnb'
      ? ['All', 'Hold', 'Cooking', 'On Delivery', 'Finished']
      : ['All', 'Hold', 'Finished'];

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Order List */}
      <div className="mb-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            {businessMode === 'fnb' ? 'Order List' : 'Hold & Recent Orders'}
          </h2>
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowFilterMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-blue-300 hover:text-blue-600"
            >
              <Filter className="h-3.5 w-3.5" />
              <span>
                Filter{orderStatusFilter !== 'All' ? `: ${orderStatusFilter}` : ''}
              </span>
            </button>
            {showFilterMenu && (
              <div className="absolute right-0 z-20 mt-1.5 w-36 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                {filterOptions.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setOrderStatusFilter(st);
                      setShowFilterMenu(false);
                    }}
                    className={`block w-full rounded-lg px-3 py-1.5 text-left text-xs font-medium ${
                      orderStatusFilter === st
                        ? 'bg-blue-50 text-blue-600'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-1">
          {filteredOrders.map((ord) => {
            const status = ord.status || 'Finished';
            const badgeStyle =
              status === 'Hold'
                ? 'bg-amber-50 text-amber-700'
                : status === 'Cooking'
                  ? 'bg-rose-50 text-rose-600'
                  : status === 'On Delivery'
                    ? 'bg-blue-50 text-blue-600'
                    : 'bg-emerald-50 text-emerald-600';
            const itemCount = ord.items.reduce((s, i) => s + i.quantity, 0);
            const isExpanded = expandedOrderId === ord.id;

            return (
              <div
                key={ord.id}
                className="w-56 shrink-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs"
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <ClipboardList className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {ord.customerName || 'Pelanggan'}
                    </span>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-blue-600">
                    {businessMode === 'fnb'
                      ? ord.tableNumber || 'Direct'
                      : ord.orderNumber}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  {status === 'Hold' ? (
                    <button
                      type="button"
                      onClick={() => onResumeHoldOrder(ord.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-100"
                    >
                      <PlayCircle className="h-3 w-3" />
                      Lanjutkan
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onCycleOrderStatus(ord.id)}
                      title="Klik untuk ubah status"
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold ${badgeStyle}`}
                    >
                      {status}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedOrderId(isExpanded ? null : ord.id)
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-blue-600"
                  >
                    <span>{itemCount} Items</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </div>
                {isExpanded && (
                  <div className="mt-2.5 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                    {ord.items.map((it) => (
                      <div key={it.product.id} className="flex justify-between">
                        <span className="truncate">
                          {it.quantity}x {it.product.name}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Order Menu */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">Order Menu</h2>
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari menu / SKU (tekan /)..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        {/* Category Tabs */}
        <div className="mb-4 flex gap-5 overflow-x-auto border-b border-slate-200">
          {categories.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`shrink-0 border-b-2 pb-2.5 text-sm font-medium transition ${
                  active
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>

        {/* Product Grid */}
        <div className="flex-1 overflow-y-auto pr-1">
          {filteredProducts.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white text-slate-400">
              <Package className="mb-2 h-8 w-8" />
              <p className="text-sm font-medium">Produk tidak ditemukan</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4">
              {filteredProducts.map((product) => {
                const inCart = cart.find((c) => c.product.id === product.id);
                const outOfStock = product.stock <= 0;

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => onAddToCart(product)}
                    className={`group relative flex flex-col justify-between rounded-2xl border bg-white p-3 text-left transition ${
                      inCart
                        ? 'border-blue-500 ring-2 ring-blue-100'
                        : 'border-slate-200 hover:border-blue-300 hover:shadow-sm'
                    } ${outOfStock ? 'cursor-not-allowed opacity-50' : ''}`}
                  >
                    {inCart && (
                      <span className="absolute right-2.5 top-2.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-white shadow-sm">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}

                    <div className="mb-3 flex h-28 w-full items-center justify-center overflow-hidden rounded-xl bg-slate-50 text-blue-600">
                      {product.image ? (
                        <img
                          src={product.image}
                          alt={product.name}
                          className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                      ) : (
                        <UtensilsCrossed className="h-9 w-9 opacity-70 transition group-hover:scale-105" />
                      )}
                    </div>

                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="line-clamp-1 text-sm font-semibold text-slate-900">
                          {product.name}
                        </h3>
                        <span className="shrink-0 text-sm font-bold text-blue-600">
                          {formatRupiah(product.price)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
                        <span>{product.categoryName}</span>
                        <span>Stok: {product.stock}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
