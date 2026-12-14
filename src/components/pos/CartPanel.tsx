'use client';

import {
  Plus,
  Minus,
  Trash2,
  X,
  UtensilsCrossed,
  PauseCircle,
} from 'lucide-react';
import { formatRupiah } from '@/data/mockProducts';
import { BusinessMode, CartItem, DiscountType } from '@/types/pos';

interface CartPanelProps {
  cart: CartItem[];
  businessMode: BusinessMode;
  customerName: string;
  onCustomerNameChange: (v: string) => void;
  selectedTable: string;
  onSelectedTableChange: (v: string) => void;
  nextOrderNumber: string;
  totalItems: number;
  subtotal: number;
  discountType: DiscountType;
  onDiscountTypeChange: (t: DiscountType) => void;
  discountInput: string;
  onDiscountInputChange: (v: string) => void;
  discountAmount: number;
  serviceFee: number;
  taxPercent: number;
  taxAmount: number;
  total: number;
  onUpdateQty: (productId: string, delta: number) => void;
  onUpdateNote: (productId: string, note: string) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onHoldOrder: () => void;
  onCreateOrder: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function CartPanel({
  cart,
  businessMode,
  customerName,
  onCustomerNameChange,
  selectedTable,
  onSelectedTableChange,
  nextOrderNumber,
  totalItems,
  subtotal,
  discountType,
  onDiscountTypeChange,
  discountInput,
  onDiscountInputChange,
  discountAmount,
  serviceFee,
  taxPercent,
  taxAmount,
  total,
  onUpdateQty,
  onUpdateNote,
  onRemoveItem,
  onClearCart,
  onHoldOrder,
  onCreateOrder,
  mobileOpen,
  onCloseMobile,
}: CartPanelProps) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`fixed inset-y-0 right-0 z-40 flex w-80 shrink-0 flex-col border-l border-slate-200 bg-white transition-transform xl:w-96 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">New Order</h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onClearCart}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              title="Reset pesanan"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Customer & Table Info */}
        <div className="grid grid-cols-2 gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className={businessMode === 'retail' ? 'col-span-2' : ''}>
            <label className="mb-1 block text-xs font-medium text-slate-400">
              Customer
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => onCustomerNameChange(e.target.value)}
              placeholder="Nama pelanggan"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-blue-500"
            />
          </div>
          {businessMode === 'fnb' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Table
              </label>
              <select
                value={selectedTable}
                onChange={(e) => onSelectedTableChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-blue-500"
              >
                {Array.from({ length: 12 }, (_, i) => `Table ${i + 1}`).map(
                  (t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  )
                )}
                <option value="Take Away">Take Away</option>
              </select>
            </div>
          )}
          <div>
            <p className="text-xs font-medium text-slate-400">Order Items</p>
            <p className="mt-0.5 text-sm font-bold text-slate-900">
              {totalItems}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-400">Order ID</p>
            <p className="mt-0.5 text-sm font-bold text-slate-900">
              {nextOrderNumber}
            </p>
          </div>
        </div>

        {/* Cart Items */}
        <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-3.5">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-slate-400">
              <UtensilsCrossed className="mb-2 h-8 w-8 opacity-40" />
              <p className="text-sm font-medium">Belum ada pesanan</p>
              <p className="text-xs">Klik menu di sebelah kiri untuk memilih</p>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.product.id}
                className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5"
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-blue-50 text-blue-600">
                    {item.product.image ? (
                      <img
                        src={item.product.image}
                        alt={item.product.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <UtensilsCrossed className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {item.product.name}
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.product.id, -1)}
                        className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center text-xs font-bold text-slate-900">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.product.id, 1)}
                        className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.product.id)}
                      className="text-slate-300 hover:text-rose-500"
                      title="Hapus item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-sm font-bold text-blue-600">
                      {formatRupiah(item.product.price * item.quantity)}
                    </span>
                  </div>
                </div>
                <input
                  type="text"
                  value={item.note || ''}
                  onChange={(e) => onUpdateNote(item.product.id, e.target.value)}
                  placeholder="Catatan item (opsional)..."
                  className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700 outline-none focus:border-blue-400"
                />
              </div>
            ))
          )}
        </div>

        {/* Order Summary */}
        <div className="border-t border-slate-100 px-5 py-4">
          <h3 className="mb-2.5 text-sm font-bold text-slate-900">
            Order Summary
          </h3>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-500">
              <span>Sub Total</span>
              <span className="font-semibold text-slate-800">
                {formatRupiah(subtotal)}
              </span>
            </div>
            {serviceFee > 0 && (
              <div className="flex justify-between text-slate-500">
                <span>Service fee</span>
                <span className="font-semibold text-slate-800">
                  {formatRupiah(cart.length > 0 ? serviceFee : 0)}
                </span>
              </div>
            )}
            {taxPercent > 0 && (
              <div className="flex justify-between text-slate-500">
                <span>PPN ({taxPercent}%)</span>
                <span className="font-semibold text-slate-800">
                  {formatRupiah(taxAmount)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-slate-500">
              <div className="flex items-center gap-1.5">
                <span>Discount</span>
                <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => onDiscountTypeChange('nominal')}
                    className={`rounded px-1.5 py-0.5 font-semibold ${
                      discountType === 'nominal'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    Rp
                  </button>
                  <button
                    type="button"
                    onClick={() => onDiscountTypeChange('percent')}
                    className={`rounded px-1.5 py-0.5 font-semibold ${
                      discountType === 'percent'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    %
                  </button>
                </div>
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={discountInput}
                onChange={(e) => onDiscountInputChange(e.target.value)}
                placeholder="0"
                className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-right text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
              />
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>Potongan</span>
                <span className="font-semibold">
                  -{formatRupiah(discountAmount)}
                </span>
              </div>
            )}
          </div>

          <div className="my-3 flex items-center justify-between border-t border-slate-100 pt-3">
            <span className="text-sm font-bold text-slate-900">
              Total Amount
            </span>
            <span className="text-lg font-bold text-blue-600">
              {formatRupiah(total)}
            </span>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={onHoldOrder}
              title="Simpan pesanan sementara"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-3 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
            >
              <PauseCircle className="h-4 w-4" />
              <span>Hold</span>
            </button>
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={onCreateOrder}
              className="flex-1 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
            >
              Create Order (F2)
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
