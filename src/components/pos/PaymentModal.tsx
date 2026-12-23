'use client';

import { useState } from 'react';
import { Banknote, QrCode, ArrowRightLeft, X, CheckCircle2 } from 'lucide-react';
import { PaymentMethod } from '@/types/pos';
import { formatRupiah } from '@/data/mockProducts';

interface PaymentModalProps {
  total: number;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirm: (method: PaymentMethod, amountPaid: number, change: number) => void;
}

export function PaymentModal({
  total,
  isSubmitting = false,
  errorMessage,
  onClose,
  onConfirm,
}: PaymentModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [cashInput, setCashInput] = useState<string>(String(total));

  const numericCash =
    Number(cashInput.replace(',', '.').replace(/[^0-9.]/g, '')) || 0;
  const change = method === 'cash' ? Math.max(0, numericCash - total) : 0;
  const isValid = method !== 'cash' || numericCash >= total;

  const quickAmounts = [total, 10000, 20000, 50000, 100000].filter(
    (v, i, arr) => arr.indexOf(v) === i
  );

  const formattedCashInput = cashInput
    ? Number(cashInput).toLocaleString('id-ID')
    : '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || isSubmitting) return;
    onConfirm(method, method === 'cash' ? numericCash : total, change);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Pembayaran
          </h2>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {errorMessage && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
              {errorMessage}
            </div>
          )}

          <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-center dark:border-slate-800 dark:bg-slate-800/60">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Tagihan
            </p>
            <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-white">
              {formatRupiah(total)}
            </p>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Metode Pembayaran
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setMethod('cash')}
                className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs font-medium transition ${
                  method === 'cash'
                    ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Banknote className="h-5 w-5" />
                Tunai
              </button>
              <button
                type="button"
                disabled
                className="relative flex cursor-not-allowed flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-400 opacity-75 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-500"
              >
                <QrCode className="h-5 w-5" />
                <span>QRIS</span>
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                  Coming Soon
                </span>
              </button>
              <button
                type="button"
                disabled
                className="relative flex cursor-not-allowed flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-400 opacity-75 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-500"
              >
                <ArrowRightLeft className="h-5 w-5" />
                <span>Card / Transfer</span>
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                  Coming Soon
                </span>
              </button>
            </div>
          </div>

          {method === 'cash' && (
            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Uang Diterima
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-4 text-base font-semibold text-slate-500 dark:text-slate-400">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formattedCashInput}
                    onChange={(e) => {
                      const val = e.target.value
                        .replace(',', '.')
                        .replace(/[^0-9.]/g, '');
                      const parts = val.split('.');
                      setCashInput(
                        parts.length > 2
                          ? `${parts[0]}.${parts.slice(1).join('')}`
                          : val
                      );
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-11 pr-4 text-base font-semibold text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    placeholder="0"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {quickAmounts.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setCashInput(String(amt))}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {amt === total ? 'Uang Pas' : formatRupiah(amt)}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 dark:border-emerald-900/50 dark:bg-emerald-950/40">
                <span className="text-sm font-medium text-emerald-800 dark:text-emerald-300">
                  Kembalian
                </span>
                <span className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
                  {formatRupiah(change)}
                </span>
              </div>
            </div>
          )}

          {method !== 'cash' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-sm text-slate-600">
              Pastikan pembayaran{' '}
              <span className="font-semibold uppercase">{method}</span> sebesar{' '}
              <span className="font-semibold text-slate-900">
                {formatRupiah(total)}
              </span>{' '}
              sudah diterima sebelum konfirmasi.
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!isValid || isSubmitting}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isSubmitting ? 'Memproses...' : 'Selesaikan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
