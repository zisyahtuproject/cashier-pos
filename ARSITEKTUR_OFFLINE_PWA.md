# Arsitektur PWA, Mode Offline, & Integrasi API (`cashier-pos` / Zora App)

Dokumen ini menjelaskan konsep, cara kerja di balik layar, serta alur komunikasi antara frontend **`cashier-pos`** (Zora App), **`auth`**, dan backend **`api-pos`** — termasuk bagaimana aplikasi tetap berjalan saat koneksi internet terputus (*offline-first*).

---

## 1. Gambaran Umum Arsitektur

`cashier-pos` dibangun dengan pendekatan **Offline-First Progressive Web App (PWA)** di atas Next.js App Router:

1. **Autentikasi Terpusat (`auth` + cookie `pos_session`)**:
   - Login dilakukan di aplikasi `auth`, yang menerbitkan cookie `httpOnly` bernama `pos_session` dari `api-pos`.
   - Seluruh request dari `cashier-pos` ke `api-pos` menggunakan `credentials: 'include'`.
2. **Server-Side Preload (`src/app/page.tsx`)**:
   - Saat halaman dibuka dalam kondisi online, Next.js server membaca cookie `pos_session` dan langsung mengambil `/auth/rbac-menu`, `/orders/options`, `/orders/catalog`, dan `/restaurant-tables` sebelum halaman dikirim ke browser.
3. **Service Worker (`public/sw.js`) + Web App Manifest (`src/app/manifest.ts`)**:
   - Membuat aplikasi dapat di-*install* di tablet/desktop dan tetap bisa dibuka meskipun internet mati total.
4. **IndexedDB (`src/lib/offlineDb.ts`)**:
   - Menyimpan cadangan data sesi/katalog dan antrean transaksi offline (`outbox`).

---

## 2. Cara Kerja Service Worker (`public/sw.js`)

Service Worker berdiri di antara browser dan jaringan, mencegat request `GET` dengan strategi berbeda sesuai jenis resource:

| Jenis Request | Strategi | Alasan |
|---|---|---|
| Aset statis (`/_next/static/`, `/icon.svg`, `/manifest.webmanifest`) | **Cache First** | File build Next.js aman di-cache agar UI langsung terbuka saat offline. |
| Navigasi halaman (`/`) | **Network First** (fallback ke cache `/`) | Saat online selalu mengambil HTML terbaru; saat offline tetap membuka kerangka aplikasi dari cache. |
| Request ke `/api/` atau lintas origin (`api-pos`, `auth`) | **Network Only** (tidak di-cache SW) | Data transaksi, autentikasi, dan stok tidak boleh di-cache oleh Service Worker; cadangan data & antrean dikelola eksplisit oleh IndexedDB. |

---

## 3. Cara Kerja IndexedDB (`zora_pos_offline`)

Di dalam browser, `src/lib/offlineDb.ts` mengelola 5 *object store*:

1. **`session`**: Menyimpan hasil terakhir `GET /auth/rbac-menu` (`user`, `outlets[]`, `companies[].fee_rate`).
2. **`catalog`**: Menyimpan daftar produk & kategori per `outletId` dari `GET /orders/catalog`.
3. **`options`**: Menyimpan `order_methods`, `payment_methods`, dan `payment_statuses` (termasuk ID `PAY_PAID`) per `outletId`.
4. **`tables`**: Menyimpan daftar meja restoran per `outletId`.
5. **`outbox`**: Menyimpan transaksi tunai yang dibuat saat offline dengan struktur:
   - `idempotencyKey` (UUID unik yang dibuat saat transaksi)
   - `tempOrderNumber` (nomor sementara: `OFF-YYYYMMDD-XXXX`)
   - `outletId`
   - `payload` (body lengkap untuk `POST /orders`)
   - `clientCreatedAt` (waktu transaksi asli di perangkat)
   - `status` (`'pending'` | `'failed'`)
   - `errorMessage` (diisi hanya jika server menolak dengan `4xx`)
   - `attempts` (jumlah percobaan kirim)

### Alur Saat Online vs Offline

- **Saat Online**: Setiap kali `CashierWorkspace.tsx` berhasil memuat sesi & katalog dari `api-pos`, snapshot terbaru langsung disimpan ke IndexedDB (`session`, `catalog`, `options`, `tables`).
- **Saat Offline / `api-pos` Tidak Terjangkau (`Failed to fetch`)**:
  - Jika aplikasi dibuka/di-refresh saat offline, `CashierWorkspace.tsx` mendeteksi error jaringan (`!(err instanceof ApiError)`) dan otomatis memuat sesi serta katalog terakhir dari IndexedDB.
  - Halaman kasir tetap terbuka normal dengan seluruh produk terakhir.

---

## 4. Perhitungan Harga Offline (`src/lib/offlinePricing.ts`)

Saat online, total keranjang dihitung oleh server melalui `POST /orders/preview`.  
Saat offline (`POST /orders/preview` gagal karena jaringan), frontend otomatis beralih ke `calculateOfflinePreview()` yang menyalin rumus `orderPricing.js` & `revenueShare.js` dari `api-pos`:

- Harga per item = `unit_price - unit_discount`
- Pajak = `0` (tidak ada pajak)
- Biaya Aplikasi = `1%` (`0.01`) dari `sum(unit_price × quantity)`, lalu dibulatkan ke kelipatan **Rp 500** terdekat (minimal Rp 500 jika > 0; 0 tetap 0).
- `grand_total = subtotal - discount + system_fee_amount`

Di UI keranjang muncul keterangan *"Mode Offline — estimasi dihitung di perangkat"*.

---

## 5. Alur Transaksi Offline & Auto-Sinkronisasi

1. Kasir menekan **Bayar** (hanya metode **Tunai** yang aktif) → `POST /orders` dipanggil dengan header `Idempotency-Key: <uuid>`.
2. Jika `POST /orders` gagal karena jaringan putus:
   - Transaksi **tidak gagal** — payload beserta `idempotencyKey` disimpan ke store `outbox` di IndexedDB dengan status `pending`.
   - Struk langsung dicetak (thermal 58mm) dengan nomor sementara `OFF-YYYYMMDD-XXXX` dan badge **"Belum tersinkron"**.
   - Ikon antrean kuning muncul di header menunjukkan jumlah transaksi yang menunggu.
3. **Sinkronisasi Otomatis di Balik Layar (`syncOutbox`)**:
   - Berjalan otomatis ketika browser memicu event `online`, **dan** dicek setiap **5 detik** selama ada item `pending` di `outbox` dan `navigator.onLine === true`.
   - Mengirim ulang setiap item ke `POST /orders` menggunakan **`Idempotency-Key` yang sama persis** agar tidak pernah terjadi order ganda meskipun koneksi putus di tengah jalan.
   - **Jika sukses (`201`)**: Item dihapus dari `outbox` dan stok/riwayat di server otomatis terbarui.
   - **Jika server menolak `401`**: Kasir diarahkan login ulang ke `auth` tanpa menghapus `outbox`.
   - **Jika server menolak `4xx` (mis. stok habis)**: Item ditandai `status: 'failed'` (**Gagal Sinkron**) dan menampilkan pesan error berbahasa Indonesia dari server di modal **Antrean Transaksi Offline**, agar kasir/admin bisa menindaklanjuti tanpa kehilangan data transaksi.

---

## 6. Catatan Penting untuk Tim Backend (`api-pos`)

- **Idempotency**: Header `Idempotency-Key` sangat krusial untuk mencegah duplikasi order saat auto-sync berjalan.
- **Timestamp Asli (Opsional ke Depan)**: Saat ini `POST /orders` memakai waktu server saat sinkronisasi. Jika nanti dibutuhkan agar transaksi offline yang baru tersinkron keesokan harinya tetap tercatat di hari operasional sebelumnya, `api-pos` dapat menerima field opsional `client_created_at` dari payload `outbox`.
- **Konsistensi Tarif & Pajak**: Selama aturan di `orderPricing.js` (`TAX_RATE = 0`) dan `fee_rate` (`0.01`) sama dengan `src/lib/offlinePricing.ts`, angka struk offline akan 100% identik dengan angka yang tercatat di server setelah sinkronisasi.
