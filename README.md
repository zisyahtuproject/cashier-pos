# Zora App (Zhisyahtu Order, Recipe, & Analytics)

**Zora App** adalah aplikasi frontend Point of Sale (kasir) modern berbasis Next.js yang dirancang **general** dan fleksibel untuk berbagai studi kasus bisnis, seperti **F&B / Restoran / Kafe** maupun **Retail / Toko / Minimarket**.

Aplikasi ini berjalan langsung tanpa login sehingga kasir dapat langsung melayani transaksi, baik secara **Offline Mode** (dengan penyimpanan otomatis di `localStorage`) maupun terhubung ke backend API

---

## Tampilan Aplikasi

![Tampilan Dashboard Zora App](./public/screenshot-dashboard.png)

---

## Fitur Utama

- **Dual Mode Bisnis (F&B & Retail)**:
  - **F&B / Resto**: Mendukung pemilihan nomor meja (`Table 1`–`Table 12` / `Take Away`), antrean pesanan dapur (`Cooking`, `On Delivery`, `Finished`), dan catatan per item.
  - **Retail / Toko**: Tampilan transaksi langsung (_Direct_), pencarian cepat berbasis nama produk maupun kode **SKU/Barcode**.
- **Keranjang & Pembayaran Lengkap**:
  - **Hold Order**: Simpan pesanan sementara dan lanjutkan kapan saja.
  - **Diskon Fleksibel**: Mendukung potongan nominal (`Rp`) maupun persentase (`%`).
  - **Biaya Layanan & Pajak (PPN %)**: Dapat dikonfigurasi dari menu **Settings**.
  - **Metode Pembayaran & Struk**: Mendukung Tunai (`Cash`), `QRIS`, dan `Transfer`, lengkap dengan cetak/pratinjau struk.
- **Manajemen Operasional**:
  - **Dashboard & Shift Kasir**: Pantau total pendapatan, jumlah pesanan, kas awal, dan estimasi kas tunai di laci saat buka/tutup shift.
  - **Products, Categories, & Inventory**: Tambah produk, kategori, dan atur stok barang secara langsung.
  - **Transactions & Statistics**: Riwayat transaksi dengan pencarian cepat, cetak ulang struk, dan ringkasan per metode pembayaran.
- **Shortcut Keyboard**:
  - `/` — Fokus ke kolom pencarian menu/SKU.
  - `F2` — Buka modal pembayaran (_Create Order_).
  - `Esc` — Tutup modal yang sedang terbuka.

---

## Cara Instalasi & Menjalankan

### Prasyarat

- **Node.js** versi 18 atau lebih baru
- **npm** (atau package manager lain seperti `pnpm` / `yarn`)

### Langkah-langkah

1. **Masuk ke folder proyek**

   ```bash
   cd cashier-pos
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Jalankan server development**

   ```bash
   npm run dev
   ```

4. **Buka di browser**
   Akses aplikasi melalui [http://localhost:3000](http://localhost:3000).

### Build untuk Production

```bash
npm run build
npm start
```
