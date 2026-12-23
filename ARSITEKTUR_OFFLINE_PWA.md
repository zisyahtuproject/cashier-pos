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

1. **`session`**: Menyimpan hasil terakhir `GET /auth/rbac-menu` (`user`, `outlets[]`, `companies[]` beserta `fee_rate`, `is_tax`, `tax_percent`).
2. **`catalog`**: Menyimpan daftar produk & kategori per `outletId` dari `GET /orders/catalog`.
3. **`options`**: Menyimpan `order_methods`, `payment_methods`, dan `payment_statuses` (termasuk ID `PAY_PAID`) per `outletId`.
4. **`tables`**: Menyimpan daftar meja restoran per `outletId`.
5. **`outbox`**: Menyimpan transaksi tunai yang dibuat saat offline dengan struktur:
   - `idempotencyKey` (UUID unik yang dibuat saat transaksi)
   - `tempOrderNumber` (nomor sementara: `OFF-YYYYMMDD-HHMMSS`)
   - `outletId`
   - `userId` (kasir pemilik transaksi)
   - `payload` (body lengkap untuk `POST /orders`)
   - `clientCreatedAt` (waktu transaksi asli di perangkat)
   - `status` (`'pending'` | `'failed'`)
   - `errorMessage` (diisi hanya jika server menolak dengan `4xx`)
   - `attempts` (jumlah percobaan kirim)
   - `retryAt` (waktu kirim berikutnya setelah `429`)

### Alur Saat Online vs Offline

- **Saat Online**: Setiap kali `CashierWorkspace.tsx` berhasil memuat sesi & katalog dari `api-pos`, snapshot terbaru langsung disimpan ke IndexedDB (`session`, `catalog`, `options`, `tables`). Data dari HTML tersimpan (service worker) tidak menimpa simpanan yang lebih baru; layar memakai simpanan IndexedDB. Umur data dibandingkan memakai jam server Next (`/api/waktu`), bukan jam perangkat.
- **Saat Offline / `api-pos` Tidak Terjangkau (`Failed to fetch`)**:
  - Jika aplikasi dibuka/di-refresh saat offline, `CashierWorkspace.tsx` mendeteksi error jaringan (`!(err instanceof ApiError)`) dan otomatis memuat sesi serta katalog terakhir dari IndexedDB.
  - Halaman kasir tetap terbuka normal dengan seluruh produk terakhir.

---

## 4. Perhitungan Harga Offline (`src/lib/offlinePricing.ts`)

Saat online, total keranjang dihitung oleh server melalui `POST /orders/preview`.  
Saat offline (`POST /orders/preview` gagal karena jaringan), frontend otomatis beralih ke `calculateOfflinePreview()` yang menyalin rumus `orderPricing.js` & `revenueShare.js` dari `api-pos`:

- Harga per item = `unit_price - unit_discount` (diskon tidak melebihi harga).
- Pajak = `tax_percent` company bila `is_tax`, atas `subtotal - diskon`, rupiah bulat dengan pecahan dibuang (ADR-0012).
- Biaya aplikasi mengikuti `fee_rate` Plan (ADR-0007): total dibulatkan ke kelipatan **Rp 500** terdekat dan selalu di atas subtotal - diskon + pajak; Biaya aplikasi = total - (subtotal - diskon + pajak). Tanpa tarif, total tidak dibulatkan.

Di UI keranjang muncul keterangan *"Mode Offline — estimasi dihitung di perangkat"*. Bila pratinjau server sempat tampil dan cocok dengan harga keranjang, angka pratinjau itu yang dipakai.

---

## 5. Alur Transaksi Offline & Auto-Sinkronisasi

1. Kasir menekan **Bayar** (hanya metode **Tunai** yang aktif) → `POST /orders` dipanggil dengan header `Idempotency-Key: <uuid>`.
2. Jika `POST /orders` gagal karena jaringan putus:
   - Payload beserta `idempotencyKey` disimpan ke store `outbox` dengan status `pending`. Payload memuat nilai struk: `offline { client_created_at, system_fee_amount }`, `tax_percent`, dan per item `unit_price`, `unit_discount`, `product_name` (ADR-0014).
   - Bila penyimpanan gagal, pesan tampil di modal pembayaran dan keranjang tidak dikosongkan.
   - Struk dicetak (thermal 58mm) dengan nomor sementara `OFF-YYYYMMDD-HHMMSS` dan badge **"Belum tersinkron"**.
   - Ikon antrean kuning di header menunjukkan jumlah transaksi yang menunggu.
3. **Sinkronisasi (`syncOutbox`)**:
   - Berjalan saat browser memicu event `online`, dan dicek setiap **5 detik** selama ada item `pending` milik kasir yang login dan `navigator.onLine === true`.
   - Hanya mengirim item milik kasir yang sesinya sedang aktif (dicek ke `/auth/rbac-menu`). Item kasir lain tetap di antrean sampai pemiliknya login; item tanpa `userId` (antrean versi lama) hanya dikirim lewat tombol **Kirim atas nama saya** dengan konfirmasi.
   - Memakai **`Idempotency-Key` yang sama**, sehingga tidak ada Order ganda.
   - **Sukses (`201`)**: item dihapus dari `outbox`.
   - **`401`**: kasir diarahkan login ulang tanpa menghapus `outbox`.
   - **`429`**: item tetap `pending`; percobaan berikutnya mengikuti `Retry-After`.
   - **`4xx` lain** (mis. transaksi lebih dari 7 hari): item ditandai **Gagal Sinkron** dengan pesan, tersedia **Coba lagi** dan **Hapus** (dengan konfirmasi).

---

## 6. Catatan Penting untuk Tim Backend (`api-pos`)

- **Idempotency**: header `Idempotency-Key` mencegah Order ganda saat auto-sync.
- **Penjualan offline**: server menerima harga, diskon, Biaya aplikasi, dan waktu sesuai struk, lalu mencatat selisihnya di `offline_differences` (ADR-0014). `created_at` = waktu struk.
- **Rumus**: `src/lib/offlinePricing.ts` harus tetap sama dengan `priceOrder` di `orderPricing.js`.
