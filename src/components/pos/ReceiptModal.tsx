'use client';

import { Printer, X, CheckCircle } from 'lucide-react';
import { OrderSummary } from '@/types/pos';
import { formatRupiah } from '@/data/mockProducts';

interface ReceiptModalProps {
  order: OrderSummary;
  outletName: string;
  onClose: () => void;
}

export function ReceiptModal({ order, outletName, onClose }: ReceiptModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:block print:bg-transparent print:p-0">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl print:w-[58mm] print:max-w-[58mm] print:rounded-none print:border-0 print:shadow-none">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 print:hidden">
          <div className="flex items-center gap-2 text-emerald-600">
            <CheckCircle className="h-5 w-5" />
            <span className="text-sm font-semibold">Transaksi Berhasil</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          id="thermal-receipt"
          className="space-y-4 p-6 text-sm text-slate-700 print:space-y-2 print:p-0 print:text-[11px] print:text-black"
        >
          <div className="text-center border-b border-dashed border-slate-300 pb-4">
            <h3 className="text-base font-bold text-slate-900">{outletName}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{order.orderNumber}</p>
            <p className="text-xs text-slate-500">
              {new Date(order.createdAt).toLocaleString('id-ID')}
            </p>
            {order.customerName && (
              <p className="text-xs font-medium text-slate-700 mt-1">
                Pelanggan: {order.customerName}
              </p>
            )}
          </div>

          <div className="space-y-2 border-b border-dashed border-slate-300 pb-4">
            {order.items.map((item) => (
              <div key={item.product.id} className="flex justify-between gap-2">
                <div>
                  <p className="font-medium text-slate-900 print:font-normal">
                    {item.product.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {item.quantity} x {formatRupiah(item.product.price)}
                  </p>
                  {item.note && (
                    <p className="text-xs italic text-slate-400">
                      Catatan: {item.note}
                    </p>
                  )}
                </div>
                <span className="font-medium text-slate-900 print:font-normal">
                  {formatRupiah(item.product.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Subtotal</span>
              <span>{formatRupiah(order.subtotal)}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-rose-600">
                <span>Diskon</span>
                <span>-{formatRupiah(order.discount)}</span>
              </div>
            )}
            {order.tax > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">Biaya Aplikasi</span>
                <span>{formatRupiah(order.tax)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-100 pt-1.5 text-sm font-bold text-slate-900 print:border-dashed print:border-black print:text-xs print:font-semibold">
              <span>Total</span>
              <span>{formatRupiah(order.total)}</span>
            </div>
            <div className="flex justify-between pt-1">
              <span className="text-slate-500 uppercase">
                Bayar ({order.paymentMethod})
              </span>
              <span>{formatRupiah(order.amountPaid)}</span>
            </div>
            {order.paymentMethod === 'cash' && (
              <div className="flex justify-between">
                <span className="text-slate-500">Kembalian</span>
                <span>{formatRupiah(order.change)}</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-2.5 border-t border-slate-100 bg-slate-50 px-5 py-3.5 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            Cetak Struk
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Pesanan Baru
          </button>
        </div>
      </div>
    </div>
  );
}
