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
  const displayOutlet = order.outletName || outletName;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs print:static print:block print:bg-transparent print:p-0">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900 print:w-[58mm] print:max-w-[58mm] print:rounded-none print:border-0 print:bg-white print:shadow-none">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800 print:hidden">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
            <CheckCircle className="h-5 w-5" />
            <span className="text-sm font-semibold">Detail Struk</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          id="thermal-receipt"
          className="space-y-4 p-6 text-sm text-slate-700 dark:text-slate-200 print:space-y-2 print:p-0 print:text-[11px] print:text-black"
        >
          <div className="border-b border-dashed border-slate-300 pb-4 text-center dark:border-slate-700 print:border-black print:pb-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-white print:text-black">
              {displayOutlet}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 print:text-black">
              {order.orderNumber}
            </p>
            {order.isOfflinePending && (
              <p className="my-2 inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 print:my-1 print:bg-transparent print:text-black">
                Belum tersinkron
              </p>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400 print:text-black">
              {new Date(order.createdAt).toLocaleString('id-ID')}
            </p>
            {order.cashierName && (
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 print:text-black">
                Kasir: {order.cashierName}
              </p>
            )}
            {order.tableNumber && (
              <p className="mt-0.5 text-xs font-medium text-slate-700 dark:text-slate-200 print:text-black">
                Meja: {order.tableNumber}
              </p>
            )}
            {order.customerName &&
              !/^\[Batal:\s*.+?\]$/.test(order.customerName) && (
                <p className="mt-0.5 text-xs font-medium text-slate-700 dark:text-slate-200 print:text-black">
                  Pelanggan: {order.customerName}
                </p>
              )}
          </div>

          <div className="space-y-2 border-b border-dashed border-slate-300 pb-4 dark:border-slate-700 print:border-black print:pb-2">
            {order.items.map((item) => (
              <div key={item.id} className="flex justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900 dark:text-slate-100 print:font-normal print:text-black">
                    {item.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 print:text-black">
                    {item.quantity} x {formatRupiah(item.unitPrice)}
                  </p>
                  {item.note && (
                    <p className="mt-0.5 text-xs font-medium italic text-amber-700 dark:text-amber-300 print:text-black">
                      Catatan: &ldquo;{item.note}&rdquo;
                    </p>
                  )}
                </div>
                <span className="shrink-0 font-medium text-slate-900 dark:text-slate-100 print:font-normal print:text-black">
                  {formatRupiah(item.subtotalPrice)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400 print:text-black">
                Subtotal
              </span>
              <span>{formatRupiah(order.subtotal)}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-rose-600 dark:text-rose-400 print:text-black">
                <span>Diskon</span>
                <span>-{formatRupiah(order.discount)}</span>
              </div>
            )}
            {order.tax > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400 print:text-black">
                  Pajak
                </span>
                <span>{formatRupiah(order.tax)}</span>
              </div>
            )}
            {order.systemFee > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400 print:text-black">
                  Biaya Aplikasi
                </span>
                <span>{formatRupiah(order.systemFee)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-100 pt-1.5 text-sm font-bold text-slate-900 dark:border-slate-800 dark:text-white print:border-dashed print:border-black print:text-xs print:font-semibold print:text-black">
              <span>Total</span>
              <span>{formatRupiah(order.total)}</span>
            </div>
            <div className="flex justify-between pt-1">
              <span className="uppercase text-slate-500 dark:text-slate-400 print:text-black">
                Bayar ({order.paymentMethod})
              </span>
              <span>{formatRupiah(order.amountPaid)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400 print:text-black">
                Kembalian
              </span>
              <span>{formatRupiah(order.change)}</span>
            </div>
          </div>
        </div>

        <div className="flex gap-2.5 border-t border-slate-100 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-800/60 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Printer className="h-4 w-4" />
            Cetak Struk
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
