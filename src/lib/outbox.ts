// Hanya `import type`: test Node mengimpor file ini langsung, jadi antrean dan API disuntikkan.
import type { ApiError } from '@/lib/api';
import type { OutboxOrder } from '@/lib/offlineDb';
import type { RbacMenuData } from '@/types/pos';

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
    ? 'Ditolak server: penjualan lebih dari 7 hari, atau jam perangkat salah. Penjualan tetap tersimpan di sini; hubungi Owner.'
    : message;
}

interface SyncOutboxDeps {
  userId: string;
  store: {
    list: () => Promise<OutboxOrder[]>;
    save: (order: OutboxOrder) => Promise<void>;
    remove: (idempotencyKey: string) => Promise<void>;
  };
  request: <T>(path: string, options?: RequestInit) => Promise<T>;
  onList: (orders: OutboxOrder[]) => void;
  onAuthFailure: (err: unknown) => boolean;
  onOtherSession: (session: RbacMenuData) => void;
}

const asApiError = (err: unknown): ApiError | null =>
  err instanceof Error && err.name === 'ApiError' ? (err as ApiError) : null;

// Satu putaran kirim antrean milik kasir yang login.
export async function syncOutbox({
  userId,
  store,
  request,
  onList,
  onAuthFailure,
  onOtherSession,
}: SyncOutboxDeps): Promise<void> {
  const current = await store.list();
  const pending = itemsToSync(current, userId, Date.now());
  if (pending.length === 0) {
    onList(current);
    return;
  }

  // Order tercatat atas nama pemilik cookie, sedangkan tab lama masih memegang user sebelumnya.
  let session: RbacMenuData;
  try {
    session = await request<RbacMenuData>('/auth/rbac-menu');
  } catch (err) {
    if (onAuthFailure(err)) return;
    const apiError = asApiError(err);
    if (apiError?.status === 429) {
      await store.save({
        ...pending[0],
        retryAt: retryAtFrom(apiError.retryAfter, Date.now()),
      });
      onList(await store.list());
    }
    return;
  }
  if (session.user?.user_id !== userId) {
    onOtherSession(session);
    return;
  }

  for (const item of pending) {
    try {
      await request('/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': item.idempotencyKey },
        body: JSON.stringify(item.payload),
      });
      await store.remove(item.idempotencyKey);
    } catch (err) {
      if (onAuthFailure(err)) return;
      const apiError = asApiError(err);
      const isRateLimited = apiError?.status === 429;
      const isClientErr =
        !isRateLimited &&
        apiError !== null &&
        apiError.status >= 400 &&
        apiError.status < 500;
      await store.save({
        ...item,
        status: isClientErr ? 'failed' : 'pending',
        errorMessage: isClientErr
          ? syncErrorMessage(apiError.message)
          : undefined,
        attempts: item.attempts + 1,
        retryAt: isRateLimited
          ? retryAtFrom(apiError?.retryAfter, Date.now())
          : undefined,
      });
      // Batas berlaku per user: item berikutnya juga akan ditolak.
      if (isRateLimited) break;
    }
  }

  onList(await store.list());
}
