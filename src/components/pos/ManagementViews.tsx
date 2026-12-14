'use client';

import { useState } from 'react';
import { Minus, Plus, Printer, Search } from 'lucide-react';
import { formatRupiah } from '@/data/mockProducts';
import {
  Category,
  OrderSummary,
  PaymentMethod,
  PosSettings,
  Product,
  ShiftState,
} from '@/types/pos';
import { NavSection } from './Sidebar';

interface ManagementViewsProps {
  activeNav: Exclude<NavSection, 'order'>;
  products: Product[];
  categories: Category[];
  history: OrderSummary[];
  settings: PosSettings;
  shift: ShiftState;
  onUpdateSettings: (patch: Partial<PosSettings>) => void;
  onToggleShift: (openingCash?: number) => void;
  onGoToOrder: () => void;
  onViewReceipt: (order: OrderSummary) => void;
  onAddProduct: (p: Omit<Product, 'id' | 'sku'>) => void;
  onAddCategory: (name: string) => void;
  onAdjustStock: (productId: string, delta: number) => void;
}

export function ManagementViews({
  activeNav,
  products,
  categories,
  history,
  settings,
  shift,
  onUpdateSettings,
  onToggleShift,
  onGoToOrder,
  onViewReceipt,
  onAddProduct,
  onAddCategory,
  onAdjustStock,
}: ManagementViewsProps) {
  const [txSearch, setTxSearch] = useState('');
  const [newProdName, setNewProdName] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdStock, setNewProdStock] = useState('20');
  const [newProdCat, setNewProdCat] = useState(
    categories.find((c) => c.id !== 'all')?.id || 'beverage'
  );
  const [newProdImage, setNewProdImage] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [openingCashInput, setOpeningCashInput] = useState(
    String(shift.openingCash || 200000)
  );

  const completedOrders = history.filter((h) => h.status !== 'Hold');
  const totalRevenue = completedOrders.reduce((s, o) => s + o.total, 0);
  const cashSales = completedOrders
    .filter((o) => o.paymentMethod === 'cash')
    .reduce((s, o) => s + o.total, 0);

  if (activeNav === 'dashboard') {
    return (
      <div className="space-y-5 overflow-y-auto">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">
              Total Pendapatan
            </p>
            <p className="mt-1 text-2xl font-bold text-blue-600">
              {formatRupiah(totalRevenue)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Total Pesanan</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {completedOrders.length}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Total Produk</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {products.length}
            </p>
          </div>
        </div>

        {/* Shift / Tutup Kasir */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-base font-bold text-slate-900">
            Manajemen Shift Kasir
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs text-slate-500">Status Shift</p>
              <p className="mt-1 text-sm font-bold text-blue-600">
                {shift.isOpen ? 'Shift Aktif' : 'Shift Tutup'}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs text-slate-500">Kas Awal</p>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {formatRupiah(shift.openingCash)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs text-slate-500">
                Estimasi Kas di Laci (Tunai)
              </p>
              <p className="mt-1 text-sm font-bold text-emerald-600">
                {formatRupiah(shift.openingCash + cashSales)}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {!shift.isOpen && (
              <input
                type="number"
                value={openingCashInput}
                onChange={(e) => setOpeningCashInput(e.target.value)}
                placeholder="Kas awal (Rp)"
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            )}
            <button
              type="button"
              onClick={() =>
                onToggleShift(Number(openingCashInput) || 0)
              }
              className={`rounded-xl px-4 py-2 text-sm font-semibold text-white ${
                shift.isOpen
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {shift.isOpen ? 'Tutup Shift Kasir' : 'Buka Shift Kasir'}
            </button>
            <button
              type="button"
              onClick={onGoToOrder}
              className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
            >
              Buat Pesanan Baru
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (activeNav === 'transactions') {
    const q = txSearch.trim().toLowerCase();
    const list = completedOrders.filter(
      (o) =>
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        (o.customerName || '').toLowerCase().includes(q)
    );
    return (
      <div className="flex-1 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">
            Riwayat Transaksi
          </h2>
          <div className="relative w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={txSearch}
              onChange={(e) => setTxSearch(e.target.value)}
              placeholder="Cari ID / pelanggan..."
              className="w-full rounded-xl border border-slate-200 py-1.5 pl-9 pr-3 text-xs outline-none focus:border-blue-500"
            />
          </div>
        </div>
        <div className="space-y-3">
          {list.map((ord) => (
            <div
              key={ord.id}
              className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3.5"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {ord.orderNumber} — {ord.customerName || 'Pelanggan'}
                </p>
                <p className="text-xs text-slate-500">
                  {ord.tableNumber || 'Direct'} •{' '}
                  {ord.paymentMethod.toUpperCase()} •{' '}
                  {new Date(ord.createdAt).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-blue-600">
                  {formatRupiah(ord.total)}
                </span>
                <button
                  type="button"
                  onClick={() => onViewReceipt(ord)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-600"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Struk
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (activeNav === 'statistics') {
    return (
      <div className="flex-1 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="mb-4 text-base font-bold text-slate-900">
          Statistik Penjualan
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {(['cash', 'qris', 'transfer'] as PaymentMethod[]).map((m) => {
            const count = completedOrders.filter(
              (h) => h.paymentMethod === m
            ).length;
            const sum = completedOrders
              .filter((h) => h.paymentMethod === m)
              .reduce((s, h) => s + h.total, 0);
            return (
              <div
                key={m}
                className="rounded-xl border border-slate-100 bg-slate-50 p-4"
              >
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Metode {m}
                </p>
                <p className="mt-1 text-lg font-bold text-blue-600">
                  {formatRupiah(sum)}
                </p>
                <p className="text-xs text-slate-500">{count} transaksi</p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (activeNav === 'products') {
    return (
      <div className="flex-1 space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-bold text-slate-900">Kelola Produk</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newProdName.trim() || !newProdPrice) return;
            const cat = categories.find((c) => c.id === newProdCat);
            onAddProduct({
              name: newProdName.trim(),
              price: Number(newProdPrice),
              stock: Number(newProdStock) || 0,
              categoryId: newProdCat,
              categoryName: cat?.name || 'Umum',
              image: newProdImage.trim() || undefined,
            });
            setNewProdName('');
            setNewProdPrice('');
            setNewProdImage('');
          }}
          className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-5"
        >
          <input
            type="text"
            placeholder="Nama produk"
            value={newProdName}
            onChange={(e) => setNewProdName(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
          />
          <input
            type="number"
            placeholder="Harga"
            value={newProdPrice}
            onChange={(e) => setNewProdPrice(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
          />
          <select
            value={newProdCat}
            onChange={(e) => setNewProdCat(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
          >
            {categories
              .filter((c) => c.id !== 'all')
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
          <input
            type="url"
            placeholder="URL Gambar (opsional)"
            value={newProdImage}
            onChange={(e) => setNewProdImage(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            + Tambah
          </button>
        </form>
        <div className="space-y-2">
          {products.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-2.5 text-sm"
            >
              <div>
                <span className="font-semibold text-slate-900">{p.name}</span>
                <span className="ml-2 text-xs text-slate-400">
                  ({p.categoryName})
                </span>
              </div>
              <span className="font-bold text-blue-600">
                {formatRupiah(p.price)}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (activeNav === 'categories') {
    return (
      <div className="flex-1 space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-bold text-slate-900">Kategori</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newCatName.trim()) return;
            onAddCategory(newCatName.trim());
            setNewCatName('');
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            placeholder="Nama kategori baru..."
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Tambah
          </button>
        </form>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {categories.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-semibold text-slate-800"
            >
              {c.name}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (activeNav === 'inventory') {
    return (
      <div className="flex-1 space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-bold text-slate-900">Stok Inventori</h2>
        {products.map((p) => (
          <div
            key={p.id}
            className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-2.5 text-sm"
          >
            <span className="font-medium text-slate-900">{p.name}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onAdjustStock(p.id, -1)}
                className="rounded-lg border border-slate-200 p-1 hover:bg-slate-100"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-10 text-center font-bold text-blue-600">
                {p.stock}
              </span>
              <button
                type="button"
                onClick={() => onAdjustStock(p.id, 1)}
                className="rounded-lg border border-slate-200 p-1 hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (activeNav === 'settings') {
    return (
      <div className="flex-1 space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-bold text-slate-900">
          Pengaturan Umum &amp; Mode Bisnis
        </h2>
        <div className="max-w-md space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Mode Bisnis
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdateSettings({ businessMode: 'fnb' })}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  settings.businessMode === 'fnb'
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                F&amp;B / Resto (Meja &amp; Dapur)
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ businessMode: 'retail' })}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  settings.businessMode === 'retail'
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Retail / Toko (Direct)
              </button>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Nama Brand / Outlet
            </label>
            <input
              type="text"
              value={settings.outletName}
              onChange={(e) =>
                onUpdateSettings({ outletName: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Nama Kasir
            </label>
            <input
              type="text"
              value={settings.cashierName}
              onChange={(e) =>
                onUpdateSettings({ cashierName: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Biaya Layanan (Rp)
              </label>
              <input
                type="number"
                value={settings.serviceFee}
                onChange={(e) =>
                  onUpdateSettings({ serviceFee: Number(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Pajak / PPN (%)
              </label>
              <input
                type="number"
                value={settings.taxPercent}
                onChange={(e) =>
                  onUpdateSettings({ taxPercent: Number(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Teks Pengumuman
            </label>
            <input
              type="text"
              value={settings.bannerText}
              onChange={(e) =>
                onUpdateSettings({
                  bannerText: e.target.value,
                  showBanner: true,
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>
    );
  }

  if (activeNav === 'security') {
    return (
      <div className="flex-1 space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-bold text-slate-900">Keamanan POS</h2>
        <label className="flex items-center gap-3 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={settings.requireVoidConfirm}
            onChange={(e) =>
              onUpdateSettings({ requireVoidConfirm: e.target.checked })
            }
            className="h-4 w-4 accent-blue-600"
          />
          Konfirmasi sebelum menghapus seluruh keranjang pesanan
        </label>
      </div>
    );
  }

  return (
    <div className="flex-1 space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
      <h2 className="text-base font-bold text-slate-900">
        Pusat Bantuan &amp; Shortcut Keyboard
      </h2>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          Tekan <kbd className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold">/</kbd> untuk fokus ke kolom pencarian menu/SKU.
        </li>
        <li>
          Tekan <kbd className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold">F2</kbd> untuk langsung membuka modal pembayaran (Create Order).
        </li>
        <li>
          Tekan <kbd className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold">Esc</kbd> untuk menutup modal yang sedang terbuka.
        </li>
        <li>
          Gunakan tombol <strong>Hold</strong> untuk menyimpan pesanan sementara dan melanjutkannya nanti.
        </li>
      </ul>
    </div>
  );
}
