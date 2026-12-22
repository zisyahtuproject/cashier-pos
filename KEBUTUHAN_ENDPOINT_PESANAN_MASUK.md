# Kebutuhan Endpoint & Izin untuk Handle Pesanan Masuk (`zisyahtu_order` → `cashier-pos`)

Dokumen ini merangkum kebutuhan tambahan di `api-pos` agar pesanan yang dibuat pelanggan melalui **`zisyahtu_order`** (`POST /public/orders`) dapat dilihat, diproses, dan diselesaikan pembayarannya oleh kasir (`STAFF`) di **`cashier-pos`**.

---

## 1. Izin `orders UPDATE` untuk Role `STAFF` (Kasir)

- **Endpoint terkait**: `PUT /api/v1/orders/{id}`
- **Kondisi saat ini**: `PUT /orders/{id}` membutuhkan izin `orders UPDATE`, sedangkan role `STAFF` hanya memiliki `orders READ` dan `orders CREATE` (sehingga mendapat `403 Forbidden`).
- **Alasan dibutuhkan**:
  - Pesanan dari `zisyahtu_order` masuk dalam kondisi **Unpaid** / menunggu diproses.
  - Kasir membutuhkan akses untuk mengubah `payment_status` menjadi **Paid** (`PAY_PAID`) beserta `payment_method` dan `amount_paid` (untuk pembayaran tunai di kasir), serta mengubah `fulfillment_status` (mis. Diproses / Selesai).
- **Catatan keamanan**: Scope `PUT /orders/{id}` untuk `STAFF` cukup dibatasi hanya pada outlet milik kasir tersebut (sama seperti aturan `GET /orders`), dan hanya boleh mengubah status pembayaran/pemenuhan, bukan menghapus order (`DELETE`).

---

## 2. Filter Status pada `GET /api/v1/orders`

- **Endpoint terkait**: `GET /api/v1/orders?outlet_id=&payment_status=&fulfillment_status=&date=&page=&limit=`
- **Kondisi saat ini**: `GET /orders` sudah mendukung filter `outlet_id`, `date`, `tz`, `search`, `page`, dan `limit`.
- **Alasan dibutuhkan**:
  - Di `cashier-pos`, kasir perlu memisahkan antara **Pesanan Masuk** (yang masih `Unpaid` atau belum selesai diproses) dan **Riwayat Transaksi** (yang sudah `Paid` & selesai).
  - Dengan adanya query filter `payment_status` dan/atau `fulfillment_status`, frontend tidak perlu menarik seluruh order lalu menyaringnya secara manual di client.

---

## 3. Daftar Status Pemenuhan (`fulfillment_statuses`) di `GET /api/v1/orders/options`

- **Endpoint terkait**: `GET /api/v1/orders/options?outlet_id=`
- **Kondisi saat ini**: Mengembalikan `order_methods`, `payment_methods`, dan `payment_statuses`.
- **Alasan dibutuhkan**:
  - Agar kasir bisa mengubah status pemenuhan pesanan masuk (misalnya: *Menunggu*, *Diproses*, *Selesai*) secara dinamis mengikuti `lookup_item_id` dari server tanpa melakukan hardcode UUID di frontend.

---

## 4. Notifikasi / Pembaruan Pesanan Masuk (Opsional)

- **Alasan dibutuhkan**:
  - Jika pelanggan memesan lewat QR meja di `zisyahtu_order`, kasir perlu tahu ada pesanan baru tanpa harus menekan tombol refresh manual terus-menerus.
  - Bisa berupa event di **SSE (`/api/v1/realtime`)** yang sudah ada saat ini, atau cukup dengan polling ringan ke `GET /orders?payment_status=UNPAID` setiap beberapa detik.
