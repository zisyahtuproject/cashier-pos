'use client';

import { useState } from 'react';
import { Banknote, QrCode, ArrowRightLeft, X, CheckCircle2 } from 'lucide-react';
import { PaymentMethod } from '@/types/pos';
import { formatRupiah } from '@/data/mockProducts';

interface PaymentModalProps {
  total: number;
  onClose: () => void;
  onConfirm: (method: PaymentMethod, amountPaid: number, change: number) => void;
}

export function PaymentModal({ total, onClose, onConfirm }: PaymentModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [cashInput, setCashInput] = useState<string>(String(total));

  const numericCash = Number(cashInput.replace(/\D/g, '')) || 0;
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
    if (!isValid) return;
    onConfirm(method, method === 'cash' ? numericCash : total, change);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="text-lg font-semibold text-slate-900">Pembayaran</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="rounded-xl bg-slate-50 p-4 text-center border border-slate-100">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Total Tagihan
            </p>
            <p className="mt-1 text-3xl font-bold text-slate-900">
              {formatRupiah(total)}
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Metode Pembayaran
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setMethod('cash')}
                className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs font-medium transition ${
                  method === 'cash'
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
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
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Uang Diterima
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-4 text-base font-semibold text-slate-500">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formattedCashInput}
                    onChange={(e) => setCashInput(e.target.value.replace(/\D/g, ''))}
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-11 pr-4 text-base font-semibold text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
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
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {amt === total ? 'Uang Pas' : formatRupiah(amt)}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-4 py-3 border border-emerald-100">
                <span className="text-sm font-medium text-emerald-800">Kembalian</span>
                <span className="text-lg font-bold text-emerald-700">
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
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!isValid}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Selesaikan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
