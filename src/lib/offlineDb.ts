import {
  Category,
  OrderOptionsData,
  Product,
  RbacMenuData,
  RestaurantTable,
} from '@/types/pos';

const DB_NAME = 'zora_pos_offline';
const DB_VERSION = 1;

export interface CachedCatalog {
  outletId: string;
  products: Product[];
  categories: Category[];
  updatedAt: string;
}

export interface CachedOptions {
  outletId: string;
  options: OrderOptionsData;
  updatedAt: string;
}

export interface CachedTables {
  outletId: string;
  tables: RestaurantTable[];
  updatedAt: string;
}

export interface CachedSession {
  id: 'current';
  rbac: RbacMenuData;
  updatedAt: string;
}

export interface OutboxOrder {
  idempotencyKey: string;
  tempOrderNumber: string;
  outletId: string;
  userId?: string;
  payload: Record<string, unknown>;
  clientCreatedAt: string;
  status: 'pending' | 'syncing' | 'failed' | 'synced';
  errorMessage?: string;
  attempts: number;
  retryAt?: number; // epoch ms dari Retry-After (429)
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB tidak tersedia'));
      return;
    }

    const req = window.indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('session')) {
        db.createObjectStore('session', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('catalog')) {
        db.createObjectStore('catalog', { keyPath: 'outletId' });
      }
      if (!db.objectStoreNames.contains('options')) {
        db.createObjectStore('options', { keyPath: 'outletId' });
      }
      if (!db.objectStoreNames.contains('tables')) {
        db.createObjectStore('tables', { keyPath: 'outletId' });
      }
      if (!db.objectStoreNames.contains('outbox')) {
        db.createObjectStore('outbox', { keyPath: 'idempotencyKey' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putRecord<T>(storeName: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getRecord<T>(
  storeName: string,
  key: IDBValidKey
): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}

// false bila sesi server yang sama atau lebih baru sudah pernah disimpan, mis. HTML dari service worker.
export async function claimBootSnapshot(fetchedAt: string): Promise<boolean> {
  const last = await getRecord<{ fetchedAt: string }>('session', 'boot');
  if (last && fetchedAt <= last.fetchedAt) return false;
  await putRecord('session', { id: 'boot', fetchedAt });
  return true;
}

export async function saveSessionCache(rbac: RbacMenuData): Promise<void> {
  await putRecord<CachedSession>('session', {
    id: 'current',
    rbac,
    updatedAt: new Date().toISOString(),
  });
}

// Sesi yang baru diambil dari API. Waktunya dicatat memakai jam server Next, sumber yang sama dengan
// initialBoot.fetchedAt, sehingga HTML yang dirender sebelumnya (termasuk precache) tidak menimpanya.
export async function saveServerSession(rbac: RbacMenuData): Promise<void> {
  await saveSessionCache(rbac);
  const res = await fetch('/api/waktu', { cache: 'no-store' });
  if (!res.ok) return;
  const { now } = (await res.json()) as { now: string };
  await claimBootSnapshot(now);
}

export async function getSessionCache(): Promise<CachedSession | null> {
  return getRecord<CachedSession>('session', 'current');
}

export async function saveOutletCache(params: {
  outletId: string;
  products: Product[];
  categories: Category[];
  options: OrderOptionsData;
  tables: RestaurantTable[];
}): Promise<void> {
  const now = new Date().toISOString();
  await Promise.all([
    putRecord<CachedCatalog>('catalog', {
      outletId: params.outletId,
      products: params.products,
      categories: params.categories,
      updatedAt: now,
    }),
    putRecord<CachedOptions>('options', {
      outletId: params.outletId,
      options: params.options,
      updatedAt: now,
    }),
    putRecord<CachedTables>('tables', {
      outletId: params.outletId,
      tables: params.tables,
      updatedAt: now,
    }),
  ]);
}

export async function getOutletCache(outletId: string): Promise<{
  catalog: CachedCatalog | null;
  options: CachedOptions | null;
  tables: CachedTables | null;
}> {
  const [catalog, options, tables] = await Promise.all([
    getRecord<CachedCatalog>('catalog', outletId),
    getRecord<CachedOptions>('options', outletId),
    getRecord<CachedTables>('tables', outletId),
  ]);
  return { catalog, options, tables };
}

export async function saveOutboxOrder(order: OutboxOrder): Promise<void> {
  await putRecord<OutboxOrder>('outbox', order);
}

export async function getOutboxOrders(): Promise<OutboxOrder[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('outbox', 'readonly');
    const req = tx.objectStore('outbox').getAll();
    req.onsuccess = () => {
      const list = (req.result as OutboxOrder[]) || [];
      list.sort((a, b) => b.clientCreatedAt.localeCompare(a.clientCreatedAt));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteOutboxOrder(idempotencyKey: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('outbox', 'readwrite');
    tx.objectStore('outbox').delete(idempotencyKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
