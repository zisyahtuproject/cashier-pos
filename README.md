# Zora App (`cashier-pos`)

Frontend aplikasi kasir (Point of Sale) berbasis Next.js untuk **Zisyahtu POS** yang terintegrasi penuh dengan **`api-pos`** (backend) dan **`auth`** (halaman login).

---

## Arsitektur & Alur Autentikasi 

- **Sesi Login**: Menggunakan cookie `httpOnly` (`pos_session`) yang diterbitkan oleh `api-pos` saat user login melalui aplikasi `auth`.
- **Semua Request**: Mengirim `credentials: 'include'` ke `NEXT_PUBLIC_API_URL`.
- **Redirect Otomatis**:
  - `401 Unauthorized` → redirect ke `${NEXT_PUBLIC_AUTH_URL}?reason=SESSION_EXPIRED`.
  - `403 SUBSCRIPTION_INACTIVE` → redirect ke `${NEXT_PUBLIC_AUTH_URL}?reason=<reason>`.
- **Tombol Dashboard**: Membuka `NEXT_PUBLIC_DASHBOARD_URL`; Sesi login tetap aktif, logout dilakukan dari dashboard.
- **CORS**: Origin `cashier-pos` (mis. `http://localhost:3000`) harus terdaftar di `CORS_ORIGIN` pada `.env` `api-pos`.

---

## Endpoint `api-pos` yang Digunakan

| Endpoint                     | Method | Kegunaan di `cashier-pos`                                                                                   |
| ---------------------------- | ------ | ----------------------------------------------------------------------------------------------------------- |
| `/auth/rbac-menu`            | `GET`  | Cek sesi, ambil `user`, `outlets[]` (`has_tables`, `has_order_methods`), dan `companies[]` (fee dan pajak). |
| `/orders/options`            | `GET`  | Ambil `order_methods`, `payment_methods`, `payment_statuses` (`PAY_PAID`), dan `fulfillment_statuses`.      |
| `/orders/catalog`            | `GET`  | Ambil daftar produk aktif per outlet (`unit_price`, `unit_discount`, `stock`, `product_categories`).        |
| `/restaurant-tables`         | `GET`  | Ambil daftar meja (hanya dipanggil bila `has_tables = true`).                                               |
| `/orders/preview`            | `POST` | Hitung `subtotal`, `discount_amount`, pajak, Biaya aplikasi, dan `grand_total` dari server.                 |
| `/orders`                    | `POST` | Buat order baru (header `Idempotency-Key`); penjualan offline menyertakan nilai struk (`offline`).          |
| `/orders`                    | `GET`  | Riwayat transaksi dan antrean Pesanan Masuk per `outlet_id`.                                                |
| `/orders/{id}`               | `GET`  | Detail transaksi untuk cetak ulang struk thermal 58mm (termasuk `cashier_name`).                            |
| `/orders/{id}/pay`           | `POST` | Terima pembayaran Pesanan Masuk; Order menjadi Paid sekaligus Completed.                                    |
| `/orders/{id}/fulfillment`   | `POST` | Ubah Status pesanan (**Proses**, **Siap Disajikan**) atau batalkan dengan `cancel_reason`.                  |
| `/orders/{id}/complete`      | `POST` | Selesaikan Order Paid, juga saat menutup struk dari Riwayat.                                                |
| `/realtime/ticket`           | `POST` | Tiket sekali pakai untuk stream SSE.                                                                        |
| `/realtime/orders`           | `GET`  | SSE `order.changed` untuk Pesanan Masuk.                                                                    |
| `/realtime/stream`           | `GET`  | SSE `rbac.changed` untuk perubahan Plan, izin, dan outlet.                                                  |

---

## Fitur Utama

- **Server-Side Preload**: Sesi & katalog outlet dimuat langsung di server (`page.tsx`) saat halaman dibuka.
- **Katalog & Keranjang**: Pencarian nama/SKU (shortcut `/`), filter kategori, catatan per item, dan stok real-time (`null` = stok tidak dilacak).
- **Pembayaran Tunai & Struk Thermal 58mm**: Input nominal dengan format Rupiah, pilihan cepat pecahan uang Indonesia, dan cetak struk 58mm.
- **Pesanan Masuk (Real-Time)**: Menerima Order meja dari app `order` lewat SSE, melihat rincian item dan catatan, menerima pembayaran (**Terima & Lunas**, dengan uang diterima), serta mengelola status (**Proses**, **Siap Disajikan**, **Selesai**, **Dibatalkan** dengan alasan wajib).
- **Mode Offline & PWA**: Mendukung instalasi PWA dan penyimpanan cache katalog/antrean transaksi offline di IndexedDB dengan auto-sync saat kembali online.
- **Dark Mode**: Toggle tema terang/gelap yang tersimpan di `localStorage`.

---

## Cara Instalasi & Menjalankan

### Prasyarat

- **Node.js** versi 18+
- `api-pos` dan `auth` sudah berjalan

### Langkah-langkah

1. **Masuk ke folder proyek & install dependencies**

   ```bash
   cd cashier-pos
   npm install
   ```

2. **Konfigurasi Environment (`.env.local`)**
   Buat berkas itu dengan isi:

   ```env
   NEXT_PUBLIC_API_URL=http://localhost:5000/api/v1
   NEXT_PUBLIC_AUTH_URL=http://localhost:3200
   NEXT_PUBLIC_DASHBOARD_URL=http://localhost:3000
   ```

3. **Jalankan server development**
   ```bash
   npm run dev
   ```
   Buka [http://localhost:3000](http://localhost:3000).

### Build untuk Production

```bash
npm run build
npm start
```
