'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Store,
  History,
  X,
  Package,
  Check,
  Printer,
  Moon,
  Sun,
  LogOut,
  RefreshCw,
  AlertCircle,
  CloudOff,
  Bell,
} from 'lucide-react';
import { formatRupiah } from '@/data/mockProducts';
import {
  Category,
  CartItem,
  CashierCompany,
  CashierOutlet,
  LookupOption,
  OrderOptionsData,
  OrderPreview,
  OrderSummary,
  PaymentMethod,
  Product,
  RbacMenuData,
  ReceiptLineItem,
  RestaurantTable,
} from '@/types/pos';
import { PaymentModal } from '@/components/pos/PaymentModal';
import { ReceiptModal } from '@/components/pos/ReceiptModal';
import {
  ApiError,
  SUBSCRIPTION_INACTIVE_CODE,
  apiFetch,
  API_BASE_URL,
  generateIdempotencyKey,
  logoutToAuth,
  redirectToAuth,
} from '@/lib/api';
import {
  OutboxOrder,
  claimBootSnapshot,
  deleteOutboxOrder,
  getOutboxOrders,
  getOutletCache,
  getSessionCache,
  saveOutboxOrder,
  saveOutletCache,
  saveServerSession,
  saveSessionCache,
} from '@/lib/offlineDb';
import {
  itemsToSync,
  retryAtFrom,
  syncErrorMessage,
  tempOrderNumber,
} from '@/lib/outbox';
import { openTicketedStream } from '@/lib/realtime';
import {
  calculateOfflinePreview,
  formatFeeRateLabel,
  matchesCart,
  syncCartPrices,
  toOfflineSale,
  toOrderPreview,
} from '@/lib/offlinePricing';
import { fulfillmentCode } from '@/lib/incoming';

const BRAND_NAME = 'Zora App';
const EMPTY_PREVIEW: OrderPreview = {
  subtotal: 0,
  discount_amount: 0,
  tax_amount: 0,
  system_fee_amount: 0,
  grand_total: 0,
};

export interface InitialCashierBoot {
  fetchedAt: string;
  rbac: RbacMenuData;
  preloadedOutlet?: {
    outletId: string;
    options: OrderOptionsData;
    rawCatalog: Record<string, unknown>[];
    tables: RestaurantTable[];
  };
}

const themeListeners = new Set<() => void>();
function subscribeTheme(cb: () => void) {
  themeListeners.add(cb);
  return () => themeListeners.delete(cb);
}
function getThemeSnapshot(): boolean {
  try {
    return localStorage.getItem('zora_dark_mode') === 'true';
  } catch {
    return false;
  }
}
function getThemeServerSnapshot(): boolean {
  return false;
}

async function fetchRealtimeTicket(): Promise<string> {
  const { ticket } = await apiFetch<{ ticket: string }>('/realtime/ticket', {
    method: 'POST',
  });
  return ticket;
}

function mapRawCatalog(rawCatalog: Record<string, unknown>[]): {
  products: Product[];
  categories: Category[];
} {
  const mappedProducts: Product[] = rawCatalog.map((item) => {
    const unitPrice = Number(item.unit_price ?? item.price ?? 0);
    const unitDiscount = Number(item.unit_discount ?? 0);
    const finalPrice = Math.max(0, unitPrice - unitDiscount);

    const catObj =
      typeof item.product_categories === 'object' &&
      item.product_categories !== null
        ? (item.product_categories as Record<string, unknown>)
        : null;

    const categoryId =
      typeof catObj?.category_id === 'string'
        ? catObj.category_id
        : 'uncategorized';
    const categoryName =
      typeof catObj?.category_name === 'string'
        ? catObj.category_name
        : 'Tanpa Kategori';

    return {
      id: String(item.product_id || item.id),
      sku: String(item.product_code || '-'),
      name: String(item.product_name || 'Produk'),
      unitPrice,
      unitDiscount,
      price: finalPrice,
      stock:
        item.stock === null || item.stock === undefined
          ? null
          : Number(item.stock),
      categoryId,
      categoryName,
      detail: item.detail ? String(item.detail) : undefined,
    };
  });

  const uniqueCategories: Category[] = [
    { id: 'all', name: 'Semua' },
    ...Array.from(
      new Map(
        mappedProducts.map((p) => [
          p.categoryId,
          { id: p.categoryId, name: p.categoryName },
        ])
      ).values()
    ),
  ];

  return { products: mappedProducts, categories: uniqueCategories };
}

function resolvePaymentLabel(
  rawMethod: unknown,
  paymentMethods: LookupOption[]
): string {
  if (!rawMethod) return 'CASH';
  if (typeof rawMethod === 'object' && rawMethod !== null) {
    const obj = rawMethod as Record<string, unknown>;
    if (typeof obj.lookup_caption === 'string') return obj.lookup_caption;
    if (typeof obj.lookup_string === 'string') return obj.lookup_string;
  }
  const str = String(rawMethod);
  const matched = paymentMethods.find(
    (pm) =>
      pm.lookup_item_id === str ||
      pm.lookup_string.toLowerCase() === str.toLowerCase()
  );
  if (matched) return matched.lookup_caption;
  if (str === 'METHOD_CASH' || str === 'cash') return 'Tunai';
  if (str === 'METHOD_QRIS' || str === 'qris') return 'QRIS';
  if (str === 'METHOD_CARD' || str === 'card') return 'Card';
  return str;
}

function mapServerOrderToSummary(
  raw: Record<string, unknown>,
  tables: RestaurantTable[],
  paymentMethods: LookupOption[]
): OrderSummary {
  const id = String(raw.order_id || raw.id || '');
  const orderNumber = String(raw.order_number || '-');
  const createdAt = String(
    raw.created_at || raw.createdAt || new Date().toISOString()
  );

  const outletObj =
    typeof raw.outlets === 'object' && raw.outlets !== null
      ? (raw.outlets as Record<string, unknown>)
      : undefined;
  const outletName =
    typeof outletObj?.outlet_name === 'string'
      ? outletObj.outlet_name
      : undefined;

  const tableObj =
    typeof raw.restaurant_tables === 'object' && raw.restaurant_tables !== null
      ? (raw.restaurant_tables as Record<string, unknown>)
      : undefined;
  const matchedTable =
    typeof raw.table_id === 'string'
      ? tables.find((t) => t.table_id === raw.table_id)
      : undefined;
  const tableNumber =
    (typeof tableObj?.table_number === 'string' && tableObj.table_number) ||
    matchedTable?.table_number ||
    null;

  const rawItems = Array.isArray(raw.order_items)
    ? raw.order_items
    : Array.isArray(raw.items)
      ? raw.items
      : [];

  const items: ReceiptLineItem[] = rawItems.map((it, idx) => {
    const row = it as Record<string, unknown>;
    const qty = Number(row.quantity || 1);
    const unitPrice = Number(row.unit_price_at_sale ?? row.unit_price ?? 0);
    const subtotalPrice = Number(row.subtotal_price ?? unitPrice * qty);
    return {
      id: String(row.order_item_id || row.product_id || idx),
      name: String(row.product_name_at_sale || row.product_name || 'Produk'),
      unitPrice,
      quantity: qty,
      subtotalPrice,
      note: row.notes ? String(row.notes) : undefined,
    };
  });

  const subtotal = Number(raw.subtotal ?? 0);
  const discount = Number(raw.discount_amount ?? 0);
  const tax = Number(raw.tax_amount ?? 0);
  const systemFee = Number(raw.system_fee_amount ?? 0);
  const total = Number(raw.grand_total ?? 0);
  const amountPaid = Number(raw.amount_paid ?? total);
  const change = Math.max(0, amountPaid - total);

  return {
    id,
    orderNumber,
    createdAt,
    outletName,
    cancelReason:
      typeof raw.cancel_reason === 'string' ? raw.cancel_reason : null,
    cashierName:
      typeof raw.cashier_name === 'string' ? raw.cashier_name : null,
    customerName:
      typeof raw.customer_name === 'string' ? raw.customer_name : null,
    orderMethod:
      typeof raw.order_method === 'string' ? raw.order_method : null,
    tableNumber,
    items,
    subtotal,
    discount,
    tax,
    systemFee,
    total,
    paymentMethod: resolvePaymentLabel(
      raw.payment_method ?? raw.lookup_items_orders_payment_methodTolookup_items,
      paymentMethods
    ),
    paymentStatusCode:
      typeof (raw.lookup_items_orders_payment_statusTolookup_items as Record<string, unknown> | undefined)?.lookup_string === 'string'
        ? String((raw.lookup_items_orders_payment_statusTolookup_items as Record<string, unknown>).lookup_string)
        : typeof raw.payment_status === 'string'
          ? raw.payment_status
          : undefined,
    fulfillmentStatusCode:
      typeof (raw.lookup_items_orders_fulfillment_statusTolookup_items as Record<string, unknown> | undefined)?.lookup_string === 'string'
        ? String((raw.lookup_items_orders_fulfillment_statusTolookup_items as Record<string, unknown>).lookup_string)
        : typeof raw.fulfillment_status === 'string'
          ? raw.fulfillment_status
          : undefined,
    amountPaid,
    change,
    isCashierOrder: Boolean(raw.is_cashier_order),
  };
}

function extractOrdersResponse(
  raw: unknown,
  currentPage: number,
  limit: number
): { rows: Record<string, unknown>[]; totalPages: number; totalCount: number } {
  if (Array.isArray(raw)) {
    return {
      rows: raw as Record<string, unknown>[],
      totalPages: 1,
      totalCount: raw.length,
    };
  }
  if (typeof raw === 'object' && raw !== null) {
    const obj = raw as Record<string, unknown>;
    const rows = (
      Array.isArray(obj.orders)
        ? obj.orders
        : Array.isArray(obj.items)
          ? obj.items
          : Array.isArray(obj.rows)
            ? obj.rows
            : Array.isArray(obj.data)
              ? obj.data
              : []
    ) as Record<string, unknown>[];

    const meta = (obj.pagination || obj.meta || obj) as Record<string, unknown>;
    const totalCount = Number(
      meta.total ?? meta.total_items ?? meta.totalItems ?? meta.count ?? rows.length
    );
    const totalPages = Math.max(
      1,
      Number(
        meta.totalPages ??
          meta.total_pages ??
          (totalCount > 0 ? Math.ceil(totalCount / limit) : currentPage)
      )
    );
    return { rows, totalPages, totalCount };
  }
  return { rows: [], totalPages: 1, totalCount: 0 };
}

export function CashierWorkspace({
  initialBoot,
}: {
  initialBoot?: InitialCashierBoot | null;
}) {
  const initialOutlets = Array.isArray(initialBoot?.rbac.outlets)
    ? initialBoot!.rbac.outlets
    : [];
  const initialCompanies = Array.isArray(initialBoot?.rbac.companies)
    ? initialBoot!.rbac.companies
    : [];
  const initialMappedCatalog = useMemo(
    () =>
      initialBoot?.preloadedOutlet
        ? mapRawCatalog(initialBoot.preloadedOutlet.rawCatalog)
        : null,
    [initialBoot]
  );

  const preloadedOpts = initialBoot?.preloadedOutlet?.options;
  const preloadedOutletObj = initialBoot?.preloadedOutlet
    ? initialOutlets.find(
        (o) => o.outlet_id === initialBoot.preloadedOutlet?.outletId
      )
    : undefined;
  const initialOrderMethods = Array.isArray(preloadedOpts?.order_methods)
    ? preloadedOpts.order_methods
    : [];
  const initialPaidStatusId =
    preloadedOpts?.payment_statuses?.find((s) => s.lookup_string === 'PAY_PAID')
      ?.lookup_item_id || '';
  const initialDefaultOrderMethod =
    preloadedOutletObj?.has_order_methods && initialOrderMethods.length > 0
      ? (
          initialOrderMethods.find((m) => m.lookup_string === 'ORDER_DIRECT') ||
          initialOrderMethods[0]
        ).lookup_string
      : '';

  // Auth & Outlet context
  const [bootLoading, setBootLoading] = useState(!initialBoot);
  const [bootError, setBootError] = useState<string | null>(null);
  const [cashierUserName, setCashierUserName] = useState<string>(
    initialBoot?.rbac.user?.full_name ||
      initialBoot?.rbac.user?.name ||
      initialBoot?.rbac.user?.email ||
      ''
  );
  const [cashierUserId, setCashierUserId] = useState<string>(
    initialBoot?.rbac.user?.user_id || ''
  );
  const [outlets, setOutlets] = useState<CashierOutlet[]>(initialOutlets);
  const [companies, setCompanies] =
    useState<CashierCompany[]>(initialCompanies);
  const [selectedOutletId, setSelectedOutletId] = useState<string>(
    initialBoot?.preloadedOutlet?.outletId ||
      (initialOutlets.length === 1 ? initialOutlets[0].outlet_id : '')
  );
  const [showOutletPicker, setShowOutletPicker] = useState<boolean>(
    Boolean(initialBoot && initialOutlets.length > 1 && !initialBoot.preloadedOutlet)
  );

  // Catalog, Options, Tables
  const [loadedOutletId, setLoadedOutletId] = useState<string | null>(
    initialBoot?.preloadedOutlet
      ? `${initialBoot.preloadedOutlet.outletId}:0`
      : null
  );
  const [outletReloadToken, setOutletReloadToken] = useState(0);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>(
    initialMappedCatalog?.products || []
  );
  const [categories, setCategories] = useState<Category[]>(
    initialMappedCatalog?.categories || [{ id: 'all', name: 'Semua' }]
  );
  const [orderMethods, setOrderMethods] =
    useState<LookupOption[]>(initialOrderMethods);
  const [paymentMethods, setPaymentMethods] = useState<LookupOption[]>(
    Array.isArray(preloadedOpts?.payment_methods)
      ? preloadedOpts.payment_methods
      : []
  );
  const [paidStatusId, setPaidStatusId] =
    useState<string>(initialPaidStatusId);
  const [fulfillmentStatuses, setFulfillmentStatuses] = useState<
    LookupOption[]
  >(
    Array.isArray(preloadedOpts?.fulfillment_statuses)
      ? preloadedOpts.fulfillment_statuses
      : []
  );
  const [tables, setTables] = useState<RestaurantTable[]>(
    initialBoot?.preloadedOutlet?.tables || []
  );

  // Order & Cart state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderMethod, setOrderMethod] = useState<string>(
    initialDefaultOrderMethod
  );
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');

  // Server Preview & Checkout state
  const [previewData, setPreviewData] = useState<OrderPreview>(EMPTY_PREVIEW);
  const [previewedKey, setPreviewedKey] = useState<string>('');
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [showPayment, setShowPayment] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [submitOrderError, setSubmitOrderError] = useState<string | null>(null);
  // completeOnCloseId terisi hanya untuk struk riwayat yang ditandai Completed saat ditutup.
  const [activeReceipt, setActiveReceipt] = useState<{
    order: OrderSummary;
    completeOnCloseId: string | null;
  } | null>(null);

  // Server History state
  const [showHistory, setShowHistory] = useState(false);
  const [historyList, setHistoryList] = useState<OrderSummary[]>([]);
  const [loadedHistoryKey, setLoadedHistoryKey] = useState<string>('');
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [historyDateFilter, setHistoryDateFilter] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [historyTotalCount, setHistoryTotalCount] = useState(0);
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);

  // UI state
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const darkMode = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getThemeServerSnapshot
  );
  const [sessionReloadToken, setSessionReloadToken] = useState(0);
  const [outboxOrders, setOutboxOrders] = useState<OutboxOrder[]>([]);
  const [showOutbox, setShowOutbox] = useState(false);
  const [syncingOutbox, setSyncingOutbox] = useState(false);
  const [isOfflinePreview, setIsOfflinePreview] = useState(false);
  const [showIncoming, setShowIncoming] = useState(false);
  const [incomingOrders, setIncomingOrders] = useState<OrderSummary[]>([]);
  const [incomingFilter, setIncomingFilter] = useState<
    'Aktif' | 'Proses' | 'Siap Disajikan'
  >('Aktif');
  const [loadedIncomingOutletId, setLoadedIncomingOutletId] = useState<
    string | null
  >(null);
  const [incomingError, setIncomingError] = useState<string | null>(null);
  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelReasonInput, setCancelReasonInput] = useState('');
  // Order Pesanan Masuk yang sedang diisi uang diterimanya.
  const [payingOrder, setPayingOrder] = useState<OrderSummary | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const previewSeqRef = useRef(0);
  // Selisih harga yang sudah memicu muat ulang katalog, supaya tidak berulang tanpa henti.
  const priceReloadRef = useRef('');

  const syncedCart = syncCartPrices(cart, products);
  if (syncedCart !== cart) setCart(syncedCart);

  const selectedOutlet = useMemo(
    () => outlets.find((o) => o.outlet_id === selectedOutletId) || null,
    [outlets, selectedOutletId]
  );

  const activeCompany = useMemo(() => {
    if (!selectedOutlet) return companies[0] || null;
    return (
      companies.find((c) => c.company_id === selectedOutlet.company_id) ||
      companies[0] ||
      null
    );
  }, [companies, selectedOutlet]);

  const outletParam = useMemo(() => {
    if (!selectedOutlet) return undefined;
    return outlets.length > 1 ? selectedOutlet.outlet_id : undefined;
  }, [outlets.length, selectedOutlet]);

  // Outlet terpilih hilang dari sesi (dicabut atau dipindah): kosongkan dan minta pilih lagi.
  if (selectedOutletId && !selectedOutlet) {
    setSelectedOutletId('');
    setShowOutletPicker(true);
    setShowPayment(false);
    setPayingOrder(null);
    setCart([]);
    setCustomerName('');
    setSelectedTableId('');
    setIdempotencyKey('');
    setSelectedCategory('all');
    setCatalogError(null);
    setIncomingOrders([]);
  }

  const reloadOutletResources = useCallback(() => {
    setCatalogError(null);
    setOutletReloadToken((t) => t + 1);
  }, []);

  // Satu jalur untuk sesi baru (server atau IndexedDB). true bila outlet atau company berubah;
  // bila sama, state dibiarkan supaya SSE dan katalog tidak dimuat ulang.
  const sessionSignatureRef = useRef(
    JSON.stringify([initialOutlets, initialCompanies])
  );
  const applySession = useCallback((rbac: RbacMenuData): boolean => {
    const nextOutlets = Array.isArray(rbac.outlets) ? rbac.outlets : [];
    const nextCompanies = Array.isArray(rbac.companies) ? rbac.companies : [];
    setCashierUserId(rbac.user?.user_id || '');
    setCashierUserName(
      rbac.user?.full_name || rbac.user?.name || rbac.user?.email || ''
    );
    const signature = JSON.stringify([nextOutlets, nextCompanies]);
    if (signature === sessionSignatureRef.current) return false;
    sessionSignatureRef.current = signature;
    setOutlets(nextOutlets);
    setCompanies(nextCompanies);
    return true;
  }, []);

  const handleApiAuthFailure = useCallback((err: unknown): boolean => {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        redirectToAuth('SESSION_EXPIRED');
        return true;
      }
      if (
        err.status === 403 &&
        err.code === SUBSCRIPTION_INACTIVE_CODE &&
        err.reason
      ) {
        redirectToAuth(err.reason);
        return true;
      }
    }
    return false;
  }, []);

  // 401/403 lewat handleApiAuthFailure; error lain ke setter pesan yang diberikan.
  const reportApiError = useCallback(
    (err: unknown, fallback: string, setError: (message: string) => void) => {
      if (handleApiAuthFailure(err)) return;
      setError(err instanceof Error ? err.message : fallback);
    },
    [handleApiAuthFailure]
  );

  // Sync theme class to DOM
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const toggleDarkMode = () => {
    const next = !darkMode;
    try {
      localStorage.setItem('zora_dark_mode', String(next));
    } catch {
      // ignore
    }
    themeListeners.forEach((cb) => cb());
  };

  // Save preloaded session & outlet snapshot to IndexedDB for offline fallback
  useEffect(() => {
    if (!initialBoot?.rbac) return;
    const { rbac, preloadedOutlet, fetchedAt } = initialBoot;
    // HTML tersimpan dari service worker tidak boleh menimpa data yang lebih baru.
    void claimBootSnapshot(fetchedAt)
      .then(async (isNew) => {
        if (!isNew) {
          const cached = await getSessionCache();
          if (cached?.rbac) applySession(cached.rbac);
          // Muat ulang outlet; saat offline jatuh ke simpanan IndexedDB.
          reloadOutletResources();
          return;
        }
        await saveSessionCache(rbac);
        if (!preloadedOutlet) return;
        const mapped = mapRawCatalog(preloadedOutlet.rawCatalog);
        await saveOutletCache({
          outletId: preloadedOutlet.outletId,
          products: mapped.products,
          categories: mapped.categories,
          options: preloadedOutlet.options,
          tables: preloadedOutlet.tables,
        });
      })
      .catch(() => {});
  }, [initialBoot, applySession, reloadOutletResources]);

  const resolveOrderFulfillmentLabel = useCallback(
    (
      ord: OrderSummary
    ): 'Proses' | 'Siap Disajikan' | 'Selesai' | 'Dibatalkan' => {
      const norm = fulfillmentCode(
        ord.fulfillmentStatusCode,
        fulfillmentStatuses
      );
      if (norm === 'FUL_SERVED') return 'Siap Disajikan';
      if (norm === 'FUL_COMPLETED') return 'Selesai';
      if (norm === 'FUL_CANCELLED') return 'Dibatalkan';
      return 'Proses';
    },
    [fulfillmentStatuses]
  );

  // Spinner diturunkan dari outlet yang sudah termuat, supaya effect tidak setState secara sinkron.
  const incomingLoading = Boolean(
    selectedOutlet && loadedIncomingOutletId !== selectedOutlet.outlet_id
  );

  const loadIncomingOrders = useCallback(() => {
    if (!selectedOutlet) return Promise.resolve();
    const params = new URLSearchParams();
    params.set('outlet_id', selectedOutlet.outlet_id);
    params.set('is_cashier_order', 'false');
    params.set('fulfillment_status', 'FUL_PENDING,FUL_PREPARING,FUL_SERVED');
    params.set('sort', 'oldest');
    params.set('limit', '50');
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
    params.set('tz', tz);
    return apiFetch<unknown>(`/orders?${params.toString()}`)
      .then((raw) => {
        const { rows } = extractOrdersResponse(raw, 1, 50);
        setIncomingOrders(
          rows.map((r) => mapServerOrderToSummary(r, tables, paymentMethods))
        );
      })
      .catch(() => {
        // ignore if offline
      })
      .finally(() => setLoadedIncomingOutletId(selectedOutlet.outlet_id));
  }, [selectedOutlet, tables, paymentMethods]);

  const activeIncomingOrders = useMemo(
    () =>
      incomingOrders.filter((o) => {
        const label = resolveOrderFulfillmentLabel(o);
        return label === 'Proses' || label === 'Siap Disajikan';
      }),
    [incomingOrders, resolveOrderFulfillmentLabel]
  );

  const filteredIncomingOrders = useMemo(() => {
    if (incomingFilter === 'Aktif') return activeIncomingOrders;
    return incomingOrders.filter(
      (o) => resolveOrderFulfillmentLabel(o) === incomingFilter
    );
  }, [
    incomingOrders,
    activeIncomingOrders,
    incomingFilter,
    resolveOrderFulfillmentLabel,
  ]);

  // SSE Pesanan Masuk (GET /realtime/orders) bila outlet mendukung meja; jika tidak, muat sekali
  useEffect(() => {
    if (!selectedOutlet) return;
    if (!selectedOutlet.has_tables) {
      void loadIncomingOrders();
      return;
    }

    void loadIncomingOrders();
    return openTicketedStream({
      getTicket: fetchRealtimeTicket,
      url: (ticket) =>
        `${API_BASE_URL}/realtime/orders?${new URLSearchParams({
          outlet_id: selectedOutlet.outlet_id,
          ticket,
        })}`,
      events: { 'order.changed': () => void loadIncomingOrders() },
      onOpen: () => void loadIncomingOrders(),
      onDrop: () => void loadIncomingOrders(),
      isFatal: handleApiAuthFailure,
    });
  }, [selectedOutlet, loadIncomingOrders, handleApiAuthFailure]);

  // SSE Perubahan Plan / Izin (GET /realtime/stream) + refresh berkala 5 menit untuk pajak
  useEffect(() => {
    let stopped = false;

    const refreshRbac = async (forceReload = false) => {
      try {
        const rbac = await apiFetch<RbacMenuData>('/auth/rbac-menu');
        if (stopped || !rbac) return;
        const changed = applySession(rbac);
        if (changed || forceReload) reloadOutletResources();
        void saveServerSession(rbac).catch(() => {});
      } catch (err) {
        handleApiAuthFailure(err);
      }
    };

    const closeStream = openTicketedStream({
      getTicket: fetchRealtimeTicket,
      url: (ticket) =>
        `${API_BASE_URL}/realtime/stream?ticket=${encodeURIComponent(ticket)}`,
      events: { 'rbac.changed': () => void refreshRbac(true) },
      // Perubahan selama stream putus tidak dikirim ulang oleh server.
      onOpen: () => void refreshRbac(),
      isFatal: handleApiAuthFailure,
    });
    const taxTimer = setInterval(() => {
      if (navigator.onLine) void refreshRbac();
    }, 300000);

    return () => {
      stopped = true;
      clearInterval(taxTimer);
      closeStream();
    };
  }, [handleApiAuthFailure, applySession, reloadOutletResources]);

  const isOrderPaid = (ord: OrderSummary) =>
    ord.paymentStatusCode === 'PAY_PAID' ||
    Boolean(paidStatusId && ord.paymentStatusCode === paidStatusId);

  const openIncomingPayment = (ord: OrderSummary) => {
    setIncomingError(null);
    setPayingOrder(ord);
  };

  // /pay sekaligus menandai Completed: struk tidak perlu memanggil /complete saat ditutup.
  const showCompletedReceipt = (order: OrderSummary) => {
    setActiveReceipt({
      order: {
        ...order,
        paymentStatusCode: 'PAY_PAID',
        fulfillmentStatusCode: 'FUL_COMPLETED',
      },
      completeOnCloseId: null,
    });
    setShowIncoming(false);
  };

  const handlePayIncomingOrder = async (
    method: PaymentMethod,
    amountPaid: number
  ) => {
    if (!payingOrder) return;
    setConfirmingOrderId(payingOrder.id);
    setIncomingError(null);
    try {
      await apiFetch(`/orders/${encodeURIComponent(payingOrder.id)}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          payment_method: method,
          amount_paid: amountPaid,
        }),
      });
      await loadIncomingOrders();
      setPayingOrder(null);
      showCompletedReceipt({
        ...payingOrder,
        paymentMethod: resolvePaymentLabel(method, paymentMethods),
        amountPaid,
        change: Math.max(0, amountPaid - payingOrder.total),
      });
    } catch (err) {
      if (handleApiAuthFailure(err)) return;
      setIncomingError(
        err instanceof Error ? err.message : 'Gagal memproses pesanan masuk.'
      );
    } finally {
      setConfirmingOrderId(null);
    }
  };

  const handleUpdateFulfillmentStatus = async (
    ord: OrderSummary,
    targetCode: 'FUL_PREPARING' | 'FUL_SERVED' | 'FUL_COMPLETED' | 'FUL_CANCELLED',
    cancelReason?: string
  ) => {
    if (targetCode === 'FUL_COMPLETED' && !isOrderPaid(ord)) {
      openIncomingPayment(ord);
      return;
    }
    setConfirmingOrderId(ord.id);
    setIncomingError(null);
    try {
      if (targetCode === 'FUL_COMPLETED') {
        await apiFetch(`/orders/${encodeURIComponent(ord.id)}/complete`, {
          method: 'POST',
        });
      } else {
        const trimmedReason = cancelReason?.trim();
        await apiFetch(`/orders/${encodeURIComponent(ord.id)}/fulfillment`, {
          method: 'POST',
          body: JSON.stringify({
            status: targetCode,
            ...(targetCode === 'FUL_CANCELLED' && trimmedReason
              ? { cancel_reason: trimmedReason.slice(0, 200) }
              : {}),
          }),
        });
      }
      setCancellingOrderId(null);
      setCancelReasonInput('');
      await loadIncomingOrders();
      if (targetCode === 'FUL_COMPLETED') showCompletedReceipt(ord);
    } catch (err) {
      if (handleApiAuthFailure(err)) return;
      setIncomingError(
        err instanceof Error ? err.message : 'Gagal memperbarui status pesanan.'
      );
    } finally {
      setConfirmingOrderId(null);
    }
  };

  // Load outbox orders on mount
  useEffect(() => {
    void getOutboxOrders()
      .then((list) => setOutboxOrders(list))
      .catch(() => {});
  }, []);

  const syncOutbox = useCallback(async () => {
    if (syncingOutbox) return;
    setSyncingOutbox(true);
    try {
      const current = await getOutboxOrders();
      const pending = itemsToSync(current, cashierUserId, Date.now());
      if (pending.length === 0) {
        setOutboxOrders(current);
        return;
      }

      // Order tercatat atas nama pemilik cookie, sedangkan tab lama masih memegang user sebelumnya.
      let session: RbacMenuData;
      try {
        session = await apiFetch<RbacMenuData>('/auth/rbac-menu');
      } catch (err) {
        if (handleApiAuthFailure(err)) return;
        if (err instanceof ApiError && err.status === 429) {
          await saveOutboxOrder({
            ...pending[0],
            retryAt: retryAtFrom(err.retryAfter, Date.now()),
          });
          setOutboxOrders(await getOutboxOrders());
        }
        return;
      }
      if (session.user?.user_id !== cashierUserId) {
        if (applySession(session)) reloadOutletResources();
        return;
      }

      for (const item of pending) {
        try {
          await apiFetch('/orders', {
            method: 'POST',
            headers: { 'Idempotency-Key': item.idempotencyKey },
            body: JSON.stringify(item.payload),
          });
          await deleteOutboxOrder(item.idempotencyKey);
        } catch (err) {
          if (handleApiAuthFailure(err)) return;
          const isRateLimited = err instanceof ApiError && err.status === 429;
          const isClientErr =
            !isRateLimited &&
            err instanceof ApiError &&
            err.status >= 400 &&
            err.status < 500;
          await saveOutboxOrder({
            ...item,
            status: isClientErr ? 'failed' : 'pending',
            errorMessage: isClientErr
              ? syncErrorMessage(err.message)
              : undefined,
            attempts: item.attempts + 1,
            retryAt: isRateLimited
              ? retryAtFrom(err.retryAfter, Date.now())
              : undefined,
          });
          // Batas berlaku per user: item berikutnya juga akan ditolak.
          if (isRateLimited) break;
        }
      }

      const refreshed = await getOutboxOrders();
      setOutboxOrders(refreshed);
    } finally {
      setSyncingOutbox(false);
    }
  }, [
    syncingOutbox,
    cashierUserId,
    handleApiAuthFailure,
    applySession,
    reloadOutletResources,
  ]);

  // Auto-sync on window 'online' event and every 30s when there are pending items
  useEffect(() => {
    const onOnline = () => {
      void syncOutbox();
    };
    window.addEventListener('online', onOnline);
    const interval = setInterval(() => {
      if (
        navigator.onLine &&
        itemsToSync(outboxOrders, cashierUserId, Date.now()).length > 0
      ) {
        void syncOutbox();
      }
    }, 5000);
    return () => {
      window.removeEventListener('online', onOnline);
      clearInterval(interval);
    };
  }, [outboxOrders, cashierUserId, syncOutbox]);

  // Idempotency-Key tetap sama, jadi server tidak membuat Order ganda.
  const retryOutboxOrder = async (item: OutboxOrder) => {
    await saveOutboxOrder({
      ...item,
      status: 'pending',
      errorMessage: undefined,
      retryAt: undefined,
    });
    setOutboxOrders(await getOutboxOrders());
    await syncOutbox();
  };

  // Antrean dari versi lama tidak mencatat pemilik; hanya dikirim bila kasir sengaja mengambilnya.
  const claimOutboxOrder = async (item: OutboxOrder) => {
    const confirmed = window.confirm(
      `Kirim transaksi offline ${item.tempOrderNumber} atas nama ${cashierUserName || 'Anda'}? Order akan tercatat atas nama Anda.`
    );
    if (!confirmed) return;
    await retryOutboxOrder({ ...item, userId: cashierUserId });
  };

  const removeOutboxOrder = async (item: OutboxOrder) => {
    const confirmed = window.confirm(
      `Hapus transaksi offline ${item.tempOrderNumber}? Penjualan ini belum tersimpan di server dan tidak bisa dipulihkan.`
    );
    if (!confirmed) return;
    await deleteOutboxOrder(item.idempotencyKey);
    setOutboxOrders(await getOutboxOrders());
  };

  // 1. Check session & outlets via GET /auth/rbac-menu (only when not server-preloaded or on manual retry)
  const retryInitializeSession = () => {
    setBootLoading(true);
    setBootError(null);
    setSessionReloadToken((t) => t + 1);
  };

  useEffect(() => {
    if (initialBoot && sessionReloadToken === 0) return;
    let active = true;

    apiFetch<RbacMenuData>('/auth/rbac-menu')
      .then((rbac) => {
        if (!active) return;
        const userOutlets = Array.isArray(rbac.outlets) ? rbac.outlets : [];
        applySession(rbac);
        void saveServerSession(rbac).catch(() => {});

        if (userOutlets.length === 1) {
          setSelectedOutletId(userOutlets[0].outlet_id);
          setShowOutletPicker(false);
        } else if (userOutlets.length > 1) {
          const savedId =
            typeof window !== 'undefined'
              ? sessionStorage.getItem('zora_outlet_id')
              : null;
          const matched = userOutlets.find((o) => o.outlet_id === savedId);
          if (matched) {
            setSelectedOutletId(matched.outlet_id);
            setShowOutletPicker(false);
          } else {
            setShowOutletPicker(true);
          }
        }
      })
      .catch(async (err) => {
        if (!active) return;
        if (handleApiAuthFailure(err)) return;
        if (!(err instanceof ApiError)) {
          const cached = await getSessionCache().catch(() => null);
          if (cached?.rbac && active) {
            const userOutlets = Array.isArray(cached.rbac.outlets)
              ? cached.rbac.outlets
              : [];
            applySession(cached.rbac);
            if (userOutlets.length === 1) {
              setSelectedOutletId(userOutlets[0].outlet_id);
              setShowOutletPicker(false);
            } else if (userOutlets.length > 1) {
              const savedId =
                typeof window !== 'undefined'
                  ? sessionStorage.getItem('zora_outlet_id')
                  : null;
              const matched = userOutlets.find((o) => o.outlet_id === savedId);
              if (matched) {
                setSelectedOutletId(matched.outlet_id);
                setShowOutletPicker(false);
              } else {
                setShowOutletPicker(true);
              }
            }
            return;
          }
        }
        setBootError(
          err instanceof Error
            ? err.message
            : 'Gagal terhubung ke server API. Pastikan server aktif.'
        );
      })
      .finally(() => {
        setBootLoading(false);
      });

    return () => {
      active = false;
    };
  }, [initialBoot, handleApiAuthFailure, applySession, sessionReloadToken]);

  // 2. Load options, catalog, and optional restaurant-tables when outlet changes or reloads
  const outletLoadKey = selectedOutlet
    ? `${selectedOutlet.outlet_id}:${outletReloadToken}`
    : null;
  const catalogLoading = Boolean(
    outletLoadKey && loadedOutletId !== outletLoadKey && !catalogError
  );

  useEffect(() => {
    if (!selectedOutlet || !outletLoadKey) return;
    if (loadedOutletId === outletLoadKey) return;

    let active = true;
    const qs = outletParam
      ? `?outlet_id=${encodeURIComponent(outletParam)}`
      : '';

    Promise.all([
      apiFetch<OrderOptionsData>(`/orders/options${qs}`),
      apiFetch<
        Record<string, unknown>[] | { items?: Record<string, unknown>[] }
      >(`/orders/catalog${qs}`),
      selectedOutlet.has_tables
        ? apiFetch<RestaurantTable[] | { tables?: RestaurantTable[] }>(
            '/restaurant-tables'
          ).catch(() => [] as RestaurantTable[])
        : Promise.resolve([] as RestaurantTable[]),
    ])
      .then(([optsRes, catalogRes, tablesRes]) => {
        if (!active) return;

        const oMethods = Array.isArray(optsRes?.order_methods)
          ? optsRes.order_methods
          : [];
        const pMethods = Array.isArray(optsRes?.payment_methods)
          ? optsRes.payment_methods
          : [];
        const pStatuses = Array.isArray(optsRes?.payment_statuses)
          ? optsRes.payment_statuses
          : [];

        setOrderMethods(oMethods);
        setPaymentMethods(pMethods);
        setFulfillmentStatuses(
          Array.isArray(optsRes?.fulfillment_statuses)
            ? optsRes.fulfillment_statuses
            : []
        );

        const paidLookup = pStatuses.find(
          (s) => s.lookup_string === 'PAY_PAID'
        );
        setPaidStatusId(paidLookup?.lookup_item_id || '');

        if (selectedOutlet.has_order_methods && oMethods.length > 0) {
          const directOpt = oMethods.find(
            (m) => m.lookup_string === 'ORDER_DIRECT'
          );
          setOrderMethod((prev) =>
            oMethods.some((m) => m.lookup_string === prev)
              ? prev
              : (directOpt || oMethods[0]).lookup_string
          );
        } else {
          setOrderMethod('');
        }

        const rawCatalog = Array.isArray(catalogRes)
          ? catalogRes
          : Array.isArray(catalogRes?.items)
            ? catalogRes.items
            : [];

        const mapped = mapRawCatalog(rawCatalog);
        setProducts(mapped.products);
        setCategories(mapped.categories);

        const rawTables = Array.isArray(tablesRes)
          ? tablesRes
          : Array.isArray(tablesRes?.tables)
            ? tablesRes.tables
            : [];
        const scopedTables = rawTables.filter(
          (t) => !t.outlet_id || t.outlet_id === selectedOutlet.outlet_id
        );
        setTables(scopedTables);
        setCatalogError(null);
        setLoadedOutletId(outletLoadKey);
        void saveOutletCache({
          outletId: selectedOutlet.outlet_id,
          products: mapped.products,
          categories: mapped.categories,
          options: {
            order_methods: oMethods,
            payment_methods: pMethods,
            payment_statuses: pStatuses,
            fulfillment_statuses: Array.isArray(optsRes?.fulfillment_statuses)
              ? optsRes.fulfillment_statuses
              : [],
          },
          tables: scopedTables,
        }).catch(() => {});
      })
      .catch(async (err) => {
        if (!active) return;
        if (handleApiAuthFailure(err)) return;
        if (!(err instanceof ApiError)) {
          const cached = await getOutletCache(selectedOutlet.outlet_id).catch(
            () => null
          );
          if (cached?.catalog && active) {
            setProducts(cached.catalog.products);
            setCategories(cached.catalog.categories);
            if (cached.options?.options) {
              const opts = cached.options.options;
              setOrderMethods(opts.order_methods || []);
              setPaymentMethods(opts.payment_methods || []);
              setFulfillmentStatuses(opts.fulfillment_statuses || []);
              const paidLookup = opts.payment_statuses?.find(
                (s) => s.lookup_string === 'PAY_PAID'
              );
              setPaidStatusId(paidLookup?.lookup_item_id || '');
              if (
                selectedOutlet.has_order_methods &&
                opts.order_methods?.length > 0
              ) {
                const directOpt = opts.order_methods.find(
                  (m) => m.lookup_string === 'ORDER_DIRECT'
                );
                setOrderMethod((directOpt || opts.order_methods[0]).lookup_string);
              }
            }
            if (cached.tables?.tables) {
              setTables(cached.tables.tables);
            }
            setCatalogError(null);
            setLoadedOutletId(outletLoadKey);
            return;
          }
        }
        setCatalogError(
          err instanceof Error ? err.message : 'Gagal memuat katalog outlet.'
        );
      });

    return () => {
      active = false;
    };
  }, [
    selectedOutlet,
    outletLoadKey,
    loadedOutletId,
    outletParam,
    handleApiAuthFailure,
  ]);

  // 3. Server total calculation via POST /orders/preview
  const cartPreviewPayload = useMemo(
    () =>
      cart.map((c) => ({
        product_id: c.product.id,
        quantity: c.quantity,
      })),
    [cart]
  );

  const currentPreviewKey = useMemo(
    () =>
      selectedOutlet && cartPreviewPayload.length > 0
        ? `${selectedOutlet.outlet_id}:${JSON.stringify(cartPreviewPayload)}`
        : '',
    [selectedOutlet, cartPreviewPayload]
  );

  const preview =
    cartPreviewPayload.length === 0 ? EMPTY_PREVIEW : previewData;
  const previewLoading = Boolean(
    currentPreviewKey && previewedKey !== currentPreviewKey && !previewError
  );

  useEffect(() => {
    if (!selectedOutlet || !currentPreviewKey) return;

    const seq = ++previewSeqRef.current;
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<OrderPreview>('/orders/preview', {
          method: 'POST',
          body: JSON.stringify({
            ...(outletParam ? { outlet_id: outletParam } : {}),
            items: cartPreviewPayload,
          }),
        });
        if (seq !== previewSeqRef.current) return;
        const totals = toOrderPreview(res);
        setPreviewData(totals);
        // Harga server sudah berubah: muat ulang katalog agar struk offline tetap menjumlah tepat.
        const mismatch = `${currentPreviewKey}:${totals.subtotal}:${totals.discount_amount}`;
        if (!matchesCart(totals, cart) && priceReloadRef.current !== mismatch) {
          priceReloadRef.current = mismatch;
          reloadOutletResources();
        }
        setPreviewError(null);
        setIsOfflinePreview(false);
        setPreviewedKey(currentPreviewKey);
      } catch (err) {
        if (seq !== previewSeqRef.current) return;
        if (handleApiAuthFailure(err)) return;
        const isNetworkError = !(err instanceof ApiError);
        if (isNetworkError) {
          const local = calculateOfflinePreview(cart, activeCompany);
          setPreviewData(local);
          setPreviewError(null);
          setIsOfflinePreview(true);
          setPreviewedKey(currentPreviewKey);
        } else {
          setPreviewError(
            err instanceof Error
              ? err.message
              : 'Gagal menghitung total pesanan.'
          );
        }
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [
    selectedOutlet,
    currentPreviewKey,
    outletParam,
    cartPreviewPayload,
    cart,
    activeCompany,
    loadedOutletId,
    handleApiAuthFailure,
    reloadOutletResources,
  ]);

  // 4. Server History via GET /orders
  const HISTORY_LIMIT = 10;
  const currentHistoryKey =
    showHistory && selectedOutlet
      ? `${selectedOutlet.outlet_id}|${historyPage}|${historyDateFilter}|${historySearch.trim()}`
      : '';
  const historyLoading = Boolean(
    currentHistoryKey &&
      loadedHistoryKey !== currentHistoryKey &&
      !historyError
  );

  useEffect(() => {
    if (!showHistory || !selectedOutlet || !currentHistoryKey) return;
    let active = true;

    const params = new URLSearchParams();
    params.set('outlet_id', selectedOutlet.outlet_id);
    params.set('page', String(historyPage));
    params.set('limit', String(HISTORY_LIMIT));
    const tz =
      Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
    params.set('tz', tz);
    if (historyDateFilter) {
      params.set('date', historyDateFilter);
    }
    if (historySearch.trim()) {
      params.set('search', historySearch.trim());
    }

    apiFetch<unknown>(`/orders?${params.toString()}`)
      .then((raw) => {
        if (!active) return;
        const { rows, totalPages, totalCount } = extractOrdersResponse(
          raw,
          historyPage,
          HISTORY_LIMIT
        );
        setHistoryList(
          rows.map((r) => mapServerOrderToSummary(r, tables, paymentMethods))
        );
        setHistoryTotalPages(totalPages);
        setHistoryTotalCount(totalCount);
        setHistoryError(null);
        setLoadedHistoryKey(currentHistoryKey);
      })
      .catch((err) => {
        if (!active) return;
        reportApiError(err, 'Gagal memuat riwayat pesanan.', setHistoryError);
      });

    return () => {
      active = false;
    };
  }, [
    showHistory,
    selectedOutlet,
    currentHistoryKey,
    historyPage,
    historyDateFilter,
    historySearch,
    tables,
    paymentMethods,
    reportApiError,
  ]);

  const handleOpenHistoryReceipt = async (ord: OrderSummary) => {
    setLoadingReceiptId(ord.id);
    try {
      const detail = await apiFetch<Record<string, unknown>>(
        `/orders/${encodeURIComponent(ord.id)}`
      );
      const mapped = mapServerOrderToSummary(detail, tables, paymentMethods);
      setShowHistory(false);
      // Unpaid tidak memanggil /complete. Status Paid belum termuat: tetap kirim, server yang memutuskan.
      setActiveReceipt({
        order: mapped,
        completeOnCloseId:
          !paidStatusId || detail.payment_status === paidStatusId
            ? ord.id
            : null,
      });
    } catch (err) {
      reportApiError(err, 'Gagal memuat detail struk.', setHistoryError);
    } finally {
      setLoadingReceiptId(null);
    }
  };

  // Tutup struk (Selesai, X, Escape). Struk riwayat menandai Completed; server yang memutuskan.
  const closeReceipt = useCallback(() => {
    if (!activeReceipt) return;
    const { order, completeOnCloseId } = activeReceipt;
    setActiveReceipt(null);
    if (!completeOnCloseId) return;
    // Banner hanya hilang lewat tombol Tutup; Order lain yang berhasil tidak menghapusnya.
    apiFetch(`/orders/${encodeURIComponent(completeOnCloseId)}/complete`, {
      method: 'POST',
    })
      .then(() => setLoadedHistoryKey(''))
      .catch((err) =>
        reportApiError(err, 'Gagal menyelesaikan pesanan.', (message) =>
          setCompleteError(`Pesanan ${order.orderNumber} gagal ditandai selesai: ${message}`)
        )
      );
  }, [activeReceipt, reportApiError]);

  // Keyboard shortcuts
  const canOpenPayment =
    cart.length > 0 && !previewLoading && !previewError && Boolean(paidStatusId);

  const openPaymentModal = useCallback(() => {
    if (!canOpenPayment) return;
    setSubmitOrderError(null);
    setIdempotencyKey((prev) => prev || generateIdempotencyKey());
    setShowPayment(true);
  }, [canOpenPayment]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';

      if (e.key === '/' && !isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (
        e.key === 'F2' &&
        canOpenPayment &&
        !showPayment &&
        !payingOrder
      ) {
        e.preventDefault();
        openPaymentModal();
      } else if (
        e.key === 'Escape' &&
        !submittingOrder &&
        !confirmingOrderId
      ) {
        setShowPayment(false);
        setPayingOrder(null);
        setShowHistory(false);
        closeReceipt();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    canOpenPayment,
    showPayment,
    payingOrder,
    submittingOrder,
    confirmingOrderId,
    openPaymentModal,
    closeReceipt,
  ]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat =
        selectedCategory === 'all' || p.categoryId === selectedCategory;
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [products, selectedCategory, searchQuery]);

  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const addToCart = (product: Product) => {
    if (product.stock !== null && product.stock <= 0) return;
    setIdempotencyKey('');
    setPreviewError(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        if (product.stock !== null && existing.quantity >= product.stock) {
          return prev;
        }
        return prev.map((c) =>
          c.product.id === product.id
            ? { ...c, quantity: c.quantity + 1 }
            : c
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setIdempotencyKey('');
    setPreviewError(null);
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.product.id !== productId) return c;
          const nextQty = c.quantity + delta;
          if (nextQty <= 0) return null;
          if (c.product.stock !== null && nextQty > c.product.stock) return c;
          return { ...c, quantity: nextQty };
        })
        .filter((c): c is CartItem => c !== null)
    );
  };

  const updateNote = (productId: string, note: string) => {
    setCart((prev) =>
      prev.map((c) => (c.product.id === productId ? { ...c, note } : c))
    );
  };

  const removeFromCart = (productId: string) => {
    setIdempotencyKey('');
    setPreviewError(null);
    setCart((prev) => prev.filter((c) => c.product.id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setCustomerName('');
    setSelectedTableId('');
    setIdempotencyKey('');
  };

  const handleSelectOutlet = (outletId: string) => {
    setSelectedOutletId(outletId);
    setShowOutletPicker(false);
    setSelectedCategory('all');
    setCatalogError(null);
    clearCart();
    try {
      sessionStorage.setItem('zora_outlet_id', outletId);
    } catch {
      // ignore
    }
  };

  const canUseOrderMethods = Boolean(
    selectedOutlet?.has_order_methods && orderMethods.length > 0
  );
  const canUseTables = Boolean(
    selectedOutlet?.has_tables &&
      canUseOrderMethods &&
      orderMethod === 'ORDER_DINE_IN'
  );

  // 5. Create Order via POST /orders with Idempotency-Key
  const handlePaymentConfirm = async (
    paymentMethod: PaymentMethod,
    amountPaid: number
  ) => {
    if (!selectedOutlet || !paidStatusId) return;
    setSubmittingOrder(true);
    setSubmitOrderError(null);

    const activeKey = idempotencyKey || generateIdempotencyKey();
    if (!idempotencyKey) setIdempotencyKey(activeKey);

    const payload: Record<string, unknown> = {
      ...(outletParam ? { outlet_id: outletParam } : {}),
      ...(canUseOrderMethods && orderMethod
        ? { order_method: orderMethod }
        : {}),
      ...(canUseTables && selectedTableId
        ? { table_id: selectedTableId }
        : {}),
      payment_method: paymentMethod,
      payment_status: paidStatusId,
      completed: true,
      ...(paymentMethod === 'cash' ? { amount_paid: amountPaid } : {}),
      ...(customerName.trim()
        ? { customer_name: customerName.trim().slice(0, 100) }
        : {}),
      items: cart.map((c) => ({
        product_id: c.product.id,
        quantity: c.quantity,
        ...(c.note?.trim() ? { notes: c.note.trim() } : {}),
      })),
    };

    try {
      const created = await apiFetch<Record<string, unknown>>('/orders', {
        method: 'POST',
        headers: {
          'Idempotency-Key': activeKey,
        },
        body: JSON.stringify(payload),
      });

      const summary = mapServerOrderToSummary(created, tables, paymentMethods);
      setShowPayment(false);
      setActiveReceipt({ order: summary, completeOnCloseId: null });
      clearCart();
      reloadOutletResources();
    } catch (err) {
      if (handleApiAuthFailure(err)) return;
      const isNetworkError = !(err instanceof ApiError);
      if (isNetworkError && paymentMethod === 'cash') {
        const now = new Date();
        const offlineNumber = tempOrderNumber(now);

        // Pratinjau yang tampil dipakai selama cocok dengan harga keranjang.
        const localPreview = matchesCart(previewData, cart)
          ? previewData
          : calculateOfflinePreview(cart, activeCompany);
        if (localPreview.grand_total !== previewData.grand_total) {
          setPreviewData(localPreview);
          setIsOfflinePreview(true);
          setSubmitOrderError(
            `Total berubah menjadi ${formatRupiah(localPreview.grand_total)}. Periksa uang diterima, lalu tekan Selesaikan lagi.`
          );
          return;
        }
        const offlinePayload = toOfflineSale(
          { ...payload, outlet_id: selectedOutlet.outlet_id },
          cart,
          localPreview,
          now.toISOString()
        );
        const outboxItem: OutboxOrder = {
          idempotencyKey: activeKey,
          tempOrderNumber: offlineNumber,
          outletId: selectedOutlet.outlet_id,
          userId: cashierUserId || undefined,
          payload: offlinePayload,
          clientCreatedAt: now.toISOString(),
          status: 'pending',
          attempts: 0,
        };
        try {
          await saveOutboxOrder(outboxItem);
        } catch {
          setSubmitOrderError(
            'Gagal menyimpan transaksi offline ke perangkat. Mohon coba lagi.'
          );
          return;
        }
        const updatedOutbox = await getOutboxOrders().catch(() => [outboxItem]);
        setOutboxOrders(updatedOutbox);
        const offlineSummary: OrderSummary = {
          id: activeKey,
          orderNumber: offlineNumber,
          createdAt: now.toISOString(),
          outletName: selectedOutlet.outlet_name,
          cashierName: cashierUserName || null,
          customerName: customerName.trim() || null,
          orderMethod: canUseOrderMethods ? orderMethod : null,
          tableNumber:
            canUseTables && selectedTableId
              ? tables.find((t) => t.table_id === selectedTableId)
                  ?.table_number || null
              : null,
          items: cart.map((c) => ({
            id: c.product.id,
            name: c.product.name,
            unitPrice: c.product.price,
            quantity: c.quantity,
            subtotalPrice: c.product.price * c.quantity,
            note: c.note,
          })),
          subtotal: localPreview.subtotal,
          discount: localPreview.discount_amount,
          tax: localPreview.tax_amount,
          systemFee: localPreview.system_fee_amount,
          total: localPreview.grand_total,
          paymentMethod: 'Tunai',
          amountPaid,
          change: Math.max(0, amountPaid - localPreview.grand_total),
          isOfflinePending: true,
        };

        setShowPayment(false);
        setActiveReceipt({ order: offlineSummary, completeOnCloseId: null });
        clearCart();
        return;
      }

      if (err instanceof ApiError && err.status === 400) {
        setIdempotencyKey(generateIdempotencyKey());
      }
      setSubmitOrderError(
        err instanceof Error ? err.message : 'Gagal menyimpan pesanan.'
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  if (bootLoading) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-white dark:bg-slate-950">
        <RefreshCw className="h-7 w-7 animate-spin text-blue-600" />
        <p className="mt-3 text-xs font-medium text-slate-500 dark:text-slate-400">
          Menyiapkan ruang kasir...
        </p>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-white p-6 text-center dark:bg-slate-950">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <AlertCircle className="mx-auto mb-3 h-10 w-10 text-rose-500" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Gagal Memuat Sesi Kasir
          </h2>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {bootError}
          </p>
          <div className="mt-5 flex justify-center gap-2.5">
            <button
              type="button"
              onClick={retryInitializeSession}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Coba Lagi
            </button>
            <button
              type="button"
              onClick={() => redirectToAuth()}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Ke Halaman Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (outlets.length === 0) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-white p-6 text-center dark:bg-slate-950">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <Store className="mx-auto mb-3 h-10 w-10 text-blue-600" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Outlet Kasir Belum Tersedia
          </h2>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Akun Anda belum memiliki outlet jual aktif. Silakan hubungi admin.
          </p>
          <button
            type="button"
            onClick={() => void logoutToAuth()}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Header */}
      <header className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
            <Store className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base font-bold leading-tight text-slate-900 dark:text-white">
                {BRAND_NAME}
              </h1>
              {selectedOutlet && outlets.length === 1 && (
                <span className="hidden rounded-lg bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 sm:inline-block dark:bg-blue-950/60 dark:text-blue-300">
                  {selectedOutlet.outlet_name}
                </span>
              )}
            </div>
            <p className="hidden truncate text-[11px] text-slate-500 sm:block dark:text-slate-400">
              {cashierUserName
                ? `Kasir: ${cashierUserName}`
                : 'Zhisyahtu Order, Recipe, & Analytics'}
            </p>
          </div>

          {outlets.length > 1 && (
            <select
              value={selectedOutletId}
              onChange={(e) => handleSelectOutlet(e.target.value)}
              className="ml-1 max-w-[160px] truncate rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500 sm:max-w-[220px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              aria-label="Pilih Outlet"
            >
              {outlets.map((o) => (
                <option key={o.outlet_id} value={o.outlet_id}>
                  {o.outlet_name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          {outboxOrders.length > 0 && (
            <button
              type="button"
              onClick={() => setShowOutbox(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
              title="Antrean transaksi offline"
            >
              <CloudOff className="h-4 w-4" />
              <span>{outboxOrders.length}</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleDarkMode}
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            title={darkMode ? 'Mode Terang' : 'Mode Gelap'}
            aria-label="Toggle dark mode"
          >
            {darkMode ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {(selectedOutlet?.has_tables || activeIncomingOrders.length > 0) && (
            <button
              type="button"
              onClick={() => {
                setIncomingError(null);
                setShowIncoming(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              title="Pesanan Masuk dari Order Online/Meja"
            >
              <Bell className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span className="hidden sm:inline">Pesanan Masuk</span>
              {activeIncomingOrders.length > 0 && (
                <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {activeIncomingOrders.length}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setHistoryError(null);
              setLoadedHistoryKey('');
              setHistoryPage(1);
              setShowHistory(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <History className="h-4 w-4" />
            <span className="hidden sm:inline">Riwayat</span>
          </button>

          <button
            type="button"
            onClick={() => void logoutToAuth()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-rose-600 transition hover:border-rose-200 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
            title="Keluar"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Keluar</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white md:hidden"
          >
            <ShoppingCart className="h-4 w-4" />
            <span>{totalItems}</span>
          </button>
        </div>
      </header>

      {/* Main 2-Column Workspace */}
      <div className="flex flex-1 overflow-hidden">
        <main className="flex flex-1 flex-col overflow-hidden p-4 sm:p-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari produk atau kode SKU (/)..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1 sm:pb-0">
              {categories.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      active
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:text-blue-400'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto py-1 pr-1">
            {catalogLoading ? (
              <div className="flex h-56 flex-col items-center justify-center text-slate-400">
                <RefreshCw className="mb-2 h-7 w-7 animate-spin text-blue-600" />
                <p className="text-sm font-medium">Memuat katalog produk...</p>
              </div>
            ) : catalogError ? (
              <div className="flex h-56 flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/50 p-4 text-center dark:border-rose-900/40 dark:bg-rose-950/20">
                <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
                  {catalogError}
                </p>
                <button
                  type="button"
                  onClick={reloadOutletResources}
                  className="mt-3 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Muat Ulang
                </button>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="flex h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white text-slate-400 dark:border-slate-800 dark:bg-slate-900/50">
                <Package className="mb-2 h-8 w-8" />
                <p className="text-sm font-medium">Produk tidak ditemukan</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredProducts.map((product) => {
                  const inCart = cart.find((c) => c.product.id === product.id);
                  const outOfStock =
                    product.stock !== null && product.stock <= 0;
                  const hasDiscount =
                    (product.unitDiscount ?? 0) > 0 &&
                    (product.unitPrice ?? 0) > product.price;

                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => addToCart(product)}
                      className={`group relative flex flex-col justify-between rounded-2xl border p-3.5 text-left backdrop-blur-md transition-all duration-200 hover:z-10 hover:-translate-y-0.5 ${
                        inCart
                          ? 'border-blue-500 bg-blue-50/40 shadow-md shadow-blue-500/10 ring-2 ring-blue-200/70 dark:bg-blue-950/30 dark:ring-blue-500/30'
                          : 'border-slate-200/80 bg-white/60 shadow-sm hover:border-blue-300 hover:bg-white/80 hover:shadow-md dark:border-slate-800/80 dark:bg-slate-900/60 dark:hover:border-blue-500/40 dark:hover:bg-slate-900/80'
                      } ${outOfStock ? 'cursor-not-allowed opacity-50' : ''}`}
                    >
                      {inCart && (
                        <span className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-white shadow-xs">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      )}

                      <div>
                        <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                          {product.sku}
                        </span>
                        <h3 className="mt-2 line-clamp-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {product.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-400">
                          {product.categoryName}
                        </p>
                      </div>

                      <div className="mt-3 flex items-end justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
                        <div>
                          {hasDiscount && (
                            <span className="block text-[10px] text-slate-400 line-through">
                              {formatRupiah(product.unitPrice || 0)}
                            </span>
                          )}
                          <span className="text-sm font-bold text-blue-600 dark:text-blue-400">
                            {formatRupiah(product.price)}
                          </span>
                        </div>
                        <span className="text-[11px] font-medium text-slate-400 dark:text-slate-400">
                          {product.stock === null
                            ? 'Tersedia'
                            : `Stok: ${product.stock}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </main>

        {/* Right: Cart & Checkout */}
        {mobileCartOpen && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/40 md:hidden"
            onClick={() => setMobileCartOpen(false)}
          />
        )}
        <aside
          className={`fixed inset-y-0 right-0 z-40 flex w-80 max-w-[90vw] shrink-0 flex-col border-l border-slate-200 bg-white transition-transform md:static md:w-80 md:translate-x-0 lg:w-96 dark:border-slate-800 dark:bg-slate-900 ${
            mobileCartOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Pesanan ({totalItems})
              </h2>
            </div>
            <div className="flex items-center gap-3">
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-xs font-medium text-rose-600 hover:underline"
                >
                  Kosongkan
                </button>
              )}
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 md:hidden"
                aria-label="Tutup keranjang"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="space-y-2.5 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
            {canUseOrderMethods && (
              <div
                className="grid gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-semibold dark:bg-slate-800"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(orderMethods.length, 3)}, minmax(0, 1fr))`,
                }}
              >
                {orderMethods.map((m) => (
                  <button
                    key={m.lookup_item_id}
                    type="button"
                    onClick={() => {
                      setOrderMethod(m.lookup_string);
                      if (m.lookup_string !== 'ORDER_DINE_IN') {
                        setSelectedTableId('');
                      }
                    }}
                    className={`truncate rounded-lg px-2 py-1.5 transition ${
                      orderMethod === m.lookup_string
                        ? 'bg-white text-blue-600 shadow-xs dark:bg-slate-700 dark:text-blue-400'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {m.lookup_caption}
                  </button>
                ))}
              </div>
            )}

            {canUseTables && (
              <select
                value={selectedTableId}
                onChange={(e) => setSelectedTableId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="">Pilih meja (opsional)</option>
                {tables.map((t) => (
                  <option key={t.table_id} value={t.table_id}>
                    Meja {t.table_number}
                  </option>
                ))}
              </select>
            )}

            <input
              type="text"
              maxLength={100}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Nama pelanggan (opsional)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-3.5">
            {cart.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-slate-400">
                <ShoppingCart className="mb-2 h-8 w-8 opacity-40" />
                <p className="text-sm font-medium">Keranjang kosong</p>
                <p className="text-xs">Klik produk di sebelah kiri</p>
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.product.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {item.product.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatRupiah(item.product.price)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.product.id)}
                      className="text-slate-300 hover:text-rose-500"
                      title="Hapus"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQty(item.product.id, -1)}
                        className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-400"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center text-xs font-bold text-slate-900 dark:text-slate-100">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.product.id, 1)}
                        className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-400"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                      {formatRupiah(item.product.price * item.quantity)}
                    </span>
                  </div>

                  <input
                    type="text"
                    value={item.note || ''}
                    onChange={(e) =>
                      updateNote(item.product.id, e.target.value)
                    }
                    placeholder="Catatan item..."
                    className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700 outline-none focus:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
              ))
            )}
          </div>

          <div className="border-t border-slate-100 px-5 py-4 dark:border-slate-800">
            {isOfflinePreview && cart.length > 0 && (
              <p className="mb-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                Mode Offline — estimasi dihitung di perangkat
              </p>
            )}
            {previewError && (
              <p className="mb-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
                {previewError}
              </p>
            )}

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>Subtotal</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {formatRupiah(preview.subtotal)}
                </span>
              </div>
              {preview.discount_amount > 0 && (
                <div className="flex justify-between text-rose-600 dark:text-rose-400">
                  <span>Diskon</span>
                  <span className="font-semibold">
                    -{formatRupiah(preview.discount_amount)}
                  </span>
                </div>
              )}
              {preview.tax_amount > 0 && (
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Pajak</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {formatRupiah(preview.tax_amount)}
                  </span>
                </div>
              )}
              {(preview.system_fee_amount > 0 || activeCompany?.fee_rate) && (
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>
                    {formatFeeRateLabel(activeCompany?.fee_rate)}
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {formatRupiah(preview.system_fee_amount)}
                  </span>
                </div>
              )}
            </div>

            <div className="my-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Total
              </span>
              <span className="text-lg font-bold text-blue-600 dark:text-blue-400">
                {previewLoading
                  ? 'Menghitung...'
                  : formatRupiah(preview.grand_total)}
              </span>
            </div>

            <button
              type="button"
              disabled={!canOpenPayment}
              onClick={openPaymentModal}
              className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
            >
              Bayar
            </button>
          </div>
        </aside>
      </div>

      {/* Outlet Picker Modal */}
      {showOutletPicker && outlets.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Pilih Outlet Penjualan
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Pilih outlet tempat transaksi kasir akan dicatat.
            </p>
            <div className="mt-4 space-y-2">
              {outlets.map((o) => (
                <button
                  key={o.outlet_id}
                  type="button"
                  onClick={() => handleSelectOutlet(o.outlet_id)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-semibold text-slate-800 transition hover:border-blue-500 hover:bg-blue-50/50 dark:border-slate-700 dark:text-slate-100 dark:hover:border-blue-500 dark:hover:bg-blue-950/30"
                >
                  <span>{o.outlet_name}</span>
                  <Store className="h-4 w-4 text-blue-600" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Server History Modal */}
      {showHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-white/60 bg-white/90 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/90">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Riwayat Transaksi
                </h3>
                <p className="text-[11px] text-slate-400">
                  Hari operasional 06.00 – 05.59 ({historyTotalCount} transaksi)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
              <input
                type="date"
                value={historyDateFilter}
                onChange={(e) => {
                  setHistoryError(null);
                  setHistoryDateFilter(e.target.value);
                  setHistoryPage(1);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => {
                  setHistoryError(null);
                  setHistorySearch(e.target.value);
                  setHistoryPage(1);
                }}
                placeholder="Cari nomor order..."
                className="min-w-[140px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              />
              {(historyDateFilter || historySearch) && (
                <button
                  type="button"
                  onClick={() => {
                    setHistoryError(null);
                    setHistoryDateFilter('');
                    setHistorySearch('');
                    setHistoryPage(1);
                  }}
                  className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
              {historyError && (
                <p className="rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
                  {historyError}
                </p>
              )}

              {historyLoading ? (
                <div className="flex flex-col items-center justify-center py-10 text-slate-400">
                  <RefreshCw className="mb-2 h-6 w-6 animate-spin text-blue-600" />
                  <p className="text-xs">Memuat riwayat...</p>
                </div>
              ) : historyList.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  Belum ada transaksi
                </p>
              ) : (
                historyList.map((ord) => (
                  <div
                    key={ord.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {ord.orderNumber}
                        {ord.customerName ? ` — ${ord.customerName}` : ''}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {ord.paymentMethod.toUpperCase()} •{' '}
                        {new Date(ord.createdAt).toLocaleDateString('id-ID')}{' '}
                        {new Date(ord.createdAt).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {ord.cashierName ? ` • ${ord.cashierName}` : ''}
                      </p>
                      {ord.cancelReason && (
                        <p className="text-xs text-rose-600 dark:text-rose-400">
                          Dibatalkan: {ord.cancelReason}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-sm font-bold text-blue-600 dark:text-blue-400">
                        {formatRupiah(ord.total)}
                      </span>
                      <button
                        type="button"
                        disabled={loadingReceiptId === ord.id}
                        onClick={() => void handleOpenHistoryReceipt(ord)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        {loadingReceiptId === ord.id ? '...' : 'Struk'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {historyTotalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs dark:border-slate-800">
                <button
                  type="button"
                  disabled={historyPage <= 1 || historyLoading}
                  onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                >
                  Sebelumnya
                </button>
                <span className="font-medium text-slate-500 dark:text-slate-400">
                  Halaman {historyPage} dari {historyTotalPages}
                </span>
                <button
                  type="button"
                  disabled={historyPage >= historyTotalPages || historyLoading}
                  onClick={() =>
                    setHistoryPage((p) => Math.min(historyTotalPages, p + 1))
                  }
                  className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                >
                  Berikutnya
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {showPayment && (
        <PaymentModal
          total={preview.grand_total}
          isSubmitting={submittingOrder}
          errorMessage={submitOrderError}
          onClose={() => {
            if (!submittingOrder) setShowPayment(false);
          }}
          onConfirm={handlePaymentConfirm}
        />
      )}

      {payingOrder && (
        <PaymentModal
          key={payingOrder.id}
          total={payingOrder.total}
          isSubmitting={confirmingOrderId === payingOrder.id}
          errorMessage={incomingError}
          onClose={() => {
            if (!confirmingOrderId) setPayingOrder(null);
          }}
          onConfirm={handlePayIncomingOrder}
        />
      )}

      {activeReceipt && (
        <ReceiptModal
          order={activeReceipt.order}
          outletName={selectedOutlet?.outlet_name || BRAND_NAME}
          onClose={closeReceipt}
        />
      )}

      {completeError && (
        <div
          role="alert"
          className="fixed left-1/2 top-4 z-[60] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-start gap-3 rounded-xl bg-rose-50 px-4 py-3 text-xs font-medium text-rose-600 shadow-lg dark:bg-rose-950 dark:text-rose-300"
        >
          <span className="flex-1">
            Struk ditutup. {completeError}
          </span>
          <button
            type="button"
            onClick={() => setCompleteError(null)}
            className="font-bold hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Offline Outbox Modal */}
      {showOutbox && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Antrean Transaksi Offline
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Otomatis dikirim ke server saat koneksi kembali
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOutbox(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
              {outboxOrders.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  Semua transaksi sudah tersinkron
                </p>
              ) : (
                outboxOrders.map((item) => (
                  <div
                    key={item.idempotencyKey}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {item.tempOrderNumber}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {new Date(item.clientCreatedAt).toLocaleString('id-ID')}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          item.status === 'failed'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {item.status === 'failed' ? 'Gagal Sinkron' : 'Menunggu'}
                      </span>
                    </div>
                    {(!item.userId || item.userId !== cashierUserId) && (
                      <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {item.userId
                          ? 'Milik kasir lain, terkirim saat kasir itu login'
                          : 'Pemilik tidak diketahui, tidak dikirim otomatis'}
                      </p>
                    )}
                    {item.status === 'failed' && item.errorMessage && (
                      <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-400">
                        {item.errorMessage}
                      </p>
                    )}
                    <div className="mt-2.5 flex justify-end gap-2">
                      {!item.userId && cashierUserId && (
                        <button
                          type="button"
                          disabled={syncingOutbox}
                          onClick={() => void claimOutboxOrder(item)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-50 dark:border-slate-700 dark:text-blue-400"
                        >
                          Kirim atas nama saya
                        </button>
                      )}
                      {item.status === 'failed' &&
                        item.userId === cashierUserId && (
                          <button
                            type="button"
                            disabled={syncingOutbox}
                            onClick={() => void retryOutboxOrder(item)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-50 dark:border-slate-700 dark:text-blue-400"
                          >
                            Coba lagi
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => void removeOutboxOrder(item)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Incoming Orders Modal */}
      {showIncoming && !activeReceipt && !payingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Pesanan Masuk
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Pesanan dari pelanggan yang menunggu pembayaran di kasir
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIncoming(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-slate-100 px-5 py-2.5 dark:border-slate-800">
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {(
                  [
                    'Aktif',
                    'Proses',
                    'Siap Disajikan',
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setIncomingFilter(tab)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                      incomingFilter === tab
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
              {incomingError && (
                <p className="rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
                  {incomingError}
                </p>
              )}
              {incomingLoading ? (
                <div className="flex flex-col items-center justify-center py-10 text-slate-400">
                  <RefreshCw className="mb-2 h-6 w-6 animate-spin text-blue-600" />
                  <p className="text-xs">Memuat pesanan masuk...</p>
                </div>
              ) : filteredIncomingOrders.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  Belum ada pesanan masuk pada filter ini
                </p>
              ) : (
                filteredIncomingOrders.map((ord) => {
                  const isPaid = isOrderPaid(ord);
                  const fLabel = resolveOrderFulfillmentLabel(ord);
                  const currentCode = fulfillmentCode(
                    ord.fulfillmentStatusCode,
                    fulfillmentStatuses
                  );
                  return (
                    <div
                      key={ord.id}
                      className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {ord.orderNumber}
                            {ord.tableNumber ? ` • Meja ${ord.tableNumber}` : ''}
                            {ord.customerName ? ` — ${ord.customerName}` : ''}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                              {formatRupiah(ord.total)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                isPaid
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {isPaid ? 'Lunas' : 'Belum Bayar'}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                fLabel === 'Siap Disajikan'
                                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                  : fLabel === 'Selesai'
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : fLabel === 'Dibatalkan'
                                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                      : 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                              }`}
                            >
                              {fLabel}
                            </span>
                          </div>
                        </div>
                        {!isPaid && fLabel !== 'Dibatalkan' && (
                          <button
                            type="button"
                            disabled={confirmingOrderId === ord.id}
                            onClick={() => openIncomingPayment(ord)}
                            className="shrink-0 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                          >
                            Terima &amp; Lunas
                          </button>
                        )}
                      </div>

                      {ord.items.length > 0 && (
                        <div className="space-y-1.5 rounded-lg border border-slate-200/70 bg-white/80 p-2.5 dark:border-slate-700/60 dark:bg-slate-900/60">
                          {ord.items.map((item) => (
                            <div
                              key={item.id}
                              className="text-xs text-slate-700 dark:text-slate-200"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="font-medium">
                                  <span className="font-bold text-blue-600 dark:text-blue-400">
                                    {item.quantity}x
                                  </span>{' '}
                                  {item.name}
                                </span>
                                <span className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
                                  {formatRupiah(item.subtotalPrice)}
                                </span>
                              </div>
                              {item.note && (
                                <p className="mt-1 rounded-md border border-amber-200/80 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200">
                                  Catatan: &ldquo;{item.note}&rdquo;
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {ord.cancelReason && (
                        <p className="rounded-lg border border-rose-200/80 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                          Alasan pembatalan: {ord.cancelReason}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-2 dark:border-slate-700/60">
                        {(
                          [
                            { code: 'FUL_PREPARING', label: 'Proses' },
                            { code: 'FUL_SERVED', label: 'Siap Disajikan' },
                            { code: 'FUL_COMPLETED', label: 'Selesai' },
                            { code: 'FUL_CANCELLED', label: 'Dibatalkan' },
                          ] as const
                        ).map((st) => {
                          const isCurrent = currentCode === st.code;
                          return (
                            <button
                              key={st.code}
                              type="button"
                              disabled={
                                confirmingOrderId === ord.id || isCurrent
                              }
                              onClick={() => {
                                if (st.code === 'FUL_CANCELLED') {
                                  setCancellingOrderId(ord.id);
                                  setCancelReasonInput('');
                                  return;
                                }
                                void handleUpdateFulfillmentStatus(ord, st.code);
                              }}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                                isCurrent
                                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                                  : st.code === 'FUL_CANCELLED'
                                    ? 'bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70'
                                    : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-700'
                              } disabled:opacity-50`}
                            >
                              {st.label}
                            </button>
                          );
                        })}
                      </div>

                      {cancellingOrderId === ord.id && (
                        <div className="space-y-2 rounded-lg border border-rose-200 bg-rose-50/70 p-2.5 dark:border-rose-900/60 dark:bg-rose-950/30">
                          <input
                            type="text"
                            value={cancelReasonInput}
                            onChange={(e) => setCancelReasonInput(e.target.value)}
                            maxLength={200}
                            placeholder="Masukkan alasan pembatalan (wajib)..."
                            className="w-full rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-rose-400 dark:border-rose-800 dark:bg-slate-900 dark:text-slate-100"
                          />
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setCancellingOrderId(null);
                                setCancelReasonInput('');
                              }}
                              className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={
                                confirmingOrderId === ord.id ||
                                !cancelReasonInput.trim()
                              }
                              onClick={() =>
                                void handleUpdateFulfillmentStatus(
                                  ord,
                                  'FUL_CANCELLED',
                                  cancelReasonInput
                                )
                              }
                              className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              Konfirmasi Batal
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
