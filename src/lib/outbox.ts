import type { OutboxOrder } from '@/lib/offlineDb';

const DEFAULT_RETRY_MS = 60_000;

// Item yang boleh dikirim sekarang: pending milik user yang login, terlama dulu.
export function itemsToSync(
  items: OutboxOrder[],
  userId: string,
  now: number
): OutboxOrder[] {
  if (!userId) return [];
  const mine = items.filter(
    (o) => o.userId === userId && o.status === 'pending'
  );
  if (mine.some((o) => (o.retryAt ?? 0) > now)) return [];
  return mine.sort((a, b) =>
    a.clientCreatedAt.localeCompare(b.clientCreatedAt)
  );
}

// Retry-After: jumlah detik atau tanggal HTTP.
export function retryAtFrom(
  header: string | null | undefined,
  now: number
): number {
  const seconds = Number(header);
  if (header && Number.isFinite(seconds)) return now + seconds * 1000;
  const date = Date.parse(header ?? '');
  return Number.isNaN(date) ? now + DEFAULT_RETRY_MS : date;
}

// Berbasis jam, bukan panjang antrean, supaya tidak terulang setelah antrean terkirim.
export function tempOrderNumber(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`;
  const time = `${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
  return `OFF-${date}-${time}`;
}

// Penolakan server yang pesannya tidak berarti bagi kasir diganti.
export function syncErrorMessage(message: string): string {
  return message.includes('client_created_at')
    ? 'Ditolak server: transaksi lebih dari 7 hari, atau jam perangkat salah. Penjualan tetap tersimpan di sini; hubungi Owner.'
    : message;
}
