# Integrasi cashier-pos dengan api-pos

Dokumen ini menjawab "Daftar Kebutuhan Data cashier-pos (Sesuai api-pos)". Isinya: endpoint yang dipakai, di mana
tempatnya, cara memakainya, dan perbedaannya dari daftar itu. Berlaku untuk `api` di `main`.

## Ringkasan

Semua data di daftar kebutuhan sudah tersedia. Kontraknya berbeda di empat hal:

| Kebutuhan di daftar | Di api-pos | Alasan |
|---|---|---|
| Produk dari `GET /products` | `GET /orders/catalog?outlet_id=` | Kasir tidak punya izin `products`. `/products` memuat resep dan harga semua outlet. Katalog hanya berisi yang perlu dijual di satu outlet. |
| Client mengirim nomor, total, harga per item | Server yang menghitung | Harga yang ditagih sama dengan katalog. Kecuali penjualan offline: nilai struk dikirim di `offline` dan selisihnya dicatat (ADR-0014). |
| `payment_method`, item, meja | Ditambah Status bayar dan uang diterima | Kasir hanya membuat Order yang langsung Paid. Order tunai wajib mencatat uang diterima untuk kembalian di struk. |
| Memilih outlet | `outlet_id` boleh dikosongkan kalau user hanya punya satu outlet jual | Outlet-nya sudah pasti, jadi kasir tidak perlu memilih, apa pun role-nya. Dengan lebih dari satu outlet jual, `outlet_id` wajib. |

## Tempat

- **Base URL:** `<host api>/api/v1`. Di lokal, misalnya `http://localhost:5000/api/v1`.
- **Swagger UI:** `<host api>/api/v1/docs`, tag Authentication, Orders, dan Restaurant Tables.
- **Sumber OpenAPI:**
  - `api/src/docs/openapi/orders.js`
  - `api/src/docs/openapi/authentication.js`
  - `api/src/docs/openapi/restaurant-tables.js`
- **Bentuk respons (JSend):**
  - Sukses: `{ "status": "success", "message": "...", "data": ... }`.
  - Gagal: `{ "status": "fail" | "error", "message": "..." }`, dengan status HTTP 400, 401, 403, 404, 409, atau 500.
- **Login:** token tidak ada di body login, tetapi di cookie httpOnly `pos_session` yang berlaku untuk dashboard dan
  kasir.
  - Kasir memanggil API dengan `credentials: "include"`, dan origin kasir harus ada di `CORS_ORIGIN`.
  - Header `Authorization: Bearer <token>` tetap diterima untuk klien non-browser (test, skrip).

## Hak akses Kasir

Kasir = user yang semua role-nya STAFF. Ia hanya punya izin `orders` READ/CREATE dan `restaurant_tables` READ. Menerima bayar dan mengubah Status pesanan lewat endpoint `POST` di bawah. Datanya
dibatasi ke Outlet Kasir-nya: outlet yang dipasang di data karyawannya, dari company yang sama.

Outlet Kasir berlaku untuk karyawan dengan role apa pun. Manager atau Owner yang juga karyawan dengan outlet terisi bisa
berjualan dan melihat meja di outlet itu, tanpa izin tambahan; Outlet Kasir tidak membuka modul lain (pengadaan,
section, outlet). Aturan "wajib Paid" hanya untuk user yang semua role-nya STAFF.

Endpoint yang bisa dipakai Kasir:

- `POST /auth/login`
- `GET /auth/rbac-menu`
- `GET /orders/options`
- `GET /orders/catalog`
- `POST /orders/preview`
- `POST /orders`
- `GET /orders`
- `GET /orders/{id}`
- `POST /orders/{id}/complete` (izin `orders` READ; hanya mengubah Order Paid menjadi Completed)
- `POST /orders/{id}/pay` (Order Unpaid menjadi Paid dan Completed)
- `POST /orders/{id}/fulfillment` (Status pesanan, termasuk batal dengan `cancel_reason`)
- `GET /orders/{id}/history`
- `GET /restaurant-tables`
- `POST /realtime/ticket`, `GET /realtime/orders`, `GET /realtime/stream` (SSE)

Endpoint lain menjawab 403, termasuk `/products`, `/product-categories`, `/orders/summary/today`, serta `PUT` dan
`DELETE /orders/{id}`.

## Alur kasir

```
login ─► pilih outlet (dilewati bila hanya satu) ─► options + catalog (+ meja) ─► keranjang ─► preview ─► create Order ─► struk
                                                                                   │
                                                                     riwayat: GET /orders?outlet_id=&date=
```

### 1. Login dan pilih outlet

`POST /auth/login` dengan `{ "email", "password" }`. Selain `user` dan `roles`, `data` membawa:

- `outlets[]`: outlet jual user, berisi `{ outlet_id, outlet_name, company_id, has_tables, has_order_methods }`.
  - Untuk Kasir, isinya Outlet Kasir-nya. Untuk Manager atau Owner yang juga karyawan, Outlet Kasir ikut di daftar.
  - `outlet_id` di options, catalog, preview, dan create boleh dikosongkan kalau `outlets[]` hanya berisi **satu**
    outlet, apa pun role-nya (Kasir, Manager, Owner): server memakai outlet itu. Kalau `outlets[]` berisi lebih dari
    satu (termasuk Role bypass), `outlet_id` wajib, dan kalau kosong 400 "outlet_id wajib diisi". Kalau dikirim, harus
    salah satu dari `outlets[]`.
  - `has_tables`: Plan company memakai meja.
  - `has_order_methods`: Plan memakai Order method (Direct, Dine-in, Takeaway).
- `companies[].fee_rate`: tarif Biaya aplikasi (string desimal), atau `null` kalau tidak ada biaya. Cukup untuk
  ditampilkan. Angka yang ditagih tetap diambil dari preview.

`company_id` di daftar kebutuhan tidak perlu dikirim saat membuat Order. Server mengambilnya dari outlet.

`GET /auth/rbac-menu` mengembalikan `outlets[]` dan `companies[]` yang sama. Pakai ini saat aplikasi dibuka ulang dengan
token yang masih berlaku.

### 2. Pilihan form: `GET /orders/options?outlet_id=<uuid>`

Contoh respons:

```json
{
  "order_methods":    [{ "lookup_item_id": "…", "lookup_string": "ORDER_DINE_IN", "lookup_caption": "Dine-in" }],
  "payment_methods":  [{ "lookup_item_id": "…", "lookup_string": "METHOD_CASH",   "lookup_caption": "Tunai" }],
  "payment_statuses": [{ "lookup_item_id": "…", "lookup_string": "PAY_PAID",      "lookup_caption": "Paid" }],
  "fulfillment_statuses": [{ "lookup_item_id": "…", "lookup_string": "FUL_PENDING", "lookup_caption": "Pending" }]
}
```

- `order_methods` kosong kalau Plan tidak memakai Order method.
- Simpan `lookup_item_id` milik `PAY_PAID`. Nilai ini wajib dikirim sebagai `payment_status` saat membuat Order.

### 3. Produk: `GET /orders/catalog?outlet_id=<uuid>`

Pemetaan dari daftar kebutuhan ke field katalog:

| Daftar kebutuhan | Field katalog | Catatan |
|---|---|---|
| `id` → `Product.id` | `product_id` | |
| `product_name` → `Product.name` | `product_name` | |
| `product_code` → `Product.sku` | `product_code` | |
| `price` → `Product.price` | `unit_price` | Harga outlet. Kalau tidak ada, harga produk. |
| (tidak ada) | `unit_discount` | Diskon produk aktif terbesar per unit. Harga yang ditagih = `unit_price − unit_discount`. |
| `product_type` → `Product.categoryId` | `product_categories: { category_id, category_name } \| null` | Kategori produk milik company. `product_type` adalah jenis produk (bahan atau jadi), bukan kategori. |
| `detail` → `Product.detail` | `detail` | |
| `is_active` → `Product.isActive` | — | Katalog hanya berisi produk aktif yang bisa dijual di outlet itu. |
| (tidak ada) | `stock` | Sisa stok di Section penjualan. Untuk produk beresep, jumlah porsi. `0` bila produk belum punya saldo atau outlet tanpa Section penjualan; tidak pernah `null`. |

Urutannya sudah sesuai nama produk.

### 4. Meja (opsional): `GET /restaurant-tables`

Pakai hanya kalau `has_tables` = true. Untuk Kasir, isinya hanya meja Outlet Kasir-nya. Meja hanya boleh dipasang
pada Order Dine-in.

### 5. Hitung total: `POST /orders/preview`

Body: `{ "outlet_id", "items": [{ "product_id", "quantity" }] }` (`outlet_id` boleh kosong kalau user hanya punya satu outlet jual).

Respons: `{ subtotal, discount_amount, tax_percent, tax_amount, system_fee_amount, grand_total }`.

- Rumusnya sama dengan create.
- `grand_total` sudah memuat Biaya aplikasi (`system_fee_amount`).
- Tampilkan angka ini. Client hanya menghitung sendiri saat offline, dengan rumus yang sama.

### 6. Buat Order: `POST /orders`

Header `Idempotency-Key: <uuid baru per transaksi>`. Kalau request dikirim ulang dengan kunci yang sama (misalnya
koneksi putus), hasilnya Order yang sama, bukan Order ganda.

Contoh body:

```json
{
  "outlet_id": "…",
  "order_method": "ORDER_DINE_IN",
  "table_id": "…",
  "payment_method": "cash",
  "payment_status": "<lookup_item_id PAY_PAID>",
  "amount_paid": 50000,
  "customer_name": "Budi",
  "completed": true,
  "items": [
    { "product_id": "…", "quantity": 2, "notes": "less sugar" }
  ]
}
```

Pemetaan dari daftar kebutuhan:

| Daftar kebutuhan | Di api-pos |
|---|---|
| `company_id` | Diisi server dari outlet. |
| `outlet_id` | Dikirim. Boleh kosong kalau user hanya punya satu outlet jual; selain itu wajib. Harus outlet jual user. |
| `order_number` | Diisi server, unik. Baca dari respons. |
| `subtotal`, `discount_amount`, `tax_amount`, `grand_total` | Dihitung server. Baca dari respons, atau dari preview sebelum menyimpan. |
| `payment_method` `'cash' \| 'qris' \| 'card'` | Dikirim, wajib. Alias `cash`/`qris`/`card` diterima, begitu juga `lookup_string` (mis. `METHOD_CASH`). |
| `table_id` (opsional, dine-in) | Dikirim. Hanya untuk Dine-in; dipasang pada Direct atau Takeaway → 400. |
| `items[].product_id`, `quantity` (> 0), `notes` | Dikirim. |
| `items[].product_name_at_sale`, `unit_price_at_sale`, `subtotal_price` | Diisi server dari katalog (penjualan offline: dari struk). Baca dari respons. |

Field yang tidak ada di daftar kebutuhan:

- **`payment_status`:** Kasir wajib mengirim id `PAY_PAID`. Kosong atau Unpaid → 400. Role lain boleh membuat Order
  Unpaid.
- **`amount_paid`:** uang diterima.
  - Tunai: wajib, dan tidak boleh kurang dari `grand_total` (400).
  - Non-tunai: boleh dikosongkan; server selalu mengisinya sama dengan `grand_total`.
- **`order_method`:** `ORDER_DIRECT`, `ORDER_DINE_IN`, atau `ORDER_TAKEAWAY`.
  - Kosong = Direct.
  - Diisi padahal Plan tidak memakai Order method → 400.
- **`customer_name`:** opsional, maksimal 100 karakter, untuk struk.
- **`completed`:** opsional, boolean. `true` = Order langsung Completed (Status pesanan). Hanya boleh bersama
  `payment_status` Paid; selain itu 400. Aplikasi kasir selalu mengirim `true`; form dashboard tidak, jadi Order-nya
  tetap Pending.

Respons 201 berisi Order lengkap, sama dengan `GET /orders/{order_id}`: `order_id`, `order_number`, semua total,
`system_fee_amount`, `amount_paid`, `order_items[]`, `outlets.outlet_name`, dan `cashier_name`. Stok langsung terpotong
karena Order sudah Paid.

### 7. Struk dan riwayat

- **Detail Order:** `GET /orders/{id}`. Kembalian = `amount_paid − grand_total`, dihitung di client. Server tidak
  mengirim kembalian.
- **Nama kasir:** `cashier_name` ada di detail, list, dan respons create. Isinya `full_name` kasir pembuat saja (tanpa
  email), `null` kalau Order tidak punya kasir. Kasir melihat semua Order di Outlet Kasir-nya, jadi struk Order buatan
  kasir lain tetap bisa dicetak ulang dengan nama pembuatnya.
- **Riwayat:** `GET /orders?outlet_id=<uuid>&date=YYYY-MM-DD&tz=Asia/Jakarta&page=1&limit=20`.
  - `date` = Hari operasional: 06.00 tanggal itu sampai 05.59 besoknya.
  - `tz` = zona perangkat. Kosong = Asia/Jakarta.
  - `search` mencari nomor Order.
- **Menutup struk riwayat:** `POST /orders/{id}/complete`. Order Paid dengan Status pesanan Pending, Preparing, Served,
  atau kosong menjadi Completed. Order lain (Unpaid, Refunded, sudah Completed, Cancelled) tidak berubah. Keduanya
  dijawab 200 dengan detail Order. Order di luar Outlet Kasir → 404. "Cetak Struk" tidak memanggil endpoint ini.

## Endpoint di luar daftar kebutuhan

Endpoint berikut ditambahkan untuk kebutuhan kasir yang belum ada di daftar:

| Endpoint | Untuk |
|---|---|
| `GET /orders/catalog` | Produk siap jual per outlet: harga outlet, diskon, stok, kategori. |
| `GET /orders/options` | Pilihan Order method, metode bayar, dan Status bayar per outlet. |
| `POST /orders/preview` | Total sebelum menyimpan, termasuk Biaya aplikasi. |
| `outlets[]` dan `companies[].fee_rate` di login dan rbac-menu | Pilih outlet tanpa endpoint outlet, plus fitur Plan. |
| Filter `outlet_id`, `date`, `tz` di `GET /orders` | Riwayat per outlet per Hari operasional. |
| `customer_name`, `amount_paid`, `cashier_name` di Order | Struk bisa dicetak ulang dari server, lengkap dengan kembalian dan nama kasir. |
| `order_method` di Order | Direct, Dine-in, Takeaway. |
| Header `Idempotency-Key` | Mencegah Order ganda saat request diulang. |
| `/product-categories` (dashboard, bukan Kasir) | Kelola Kategori produk yang muncul di katalog. |

## Error yang perlu ditangani kasir

| Status | Kapan |
|---|---|
| 400 | Validasi gagal, misalnya: `outlet_id` kosong padahal user punya lebih dari satu outlet jual, outlet di luar scope, produk tidak aktif atau bukan milik company outlet, uang diterima kurang, meja pada Order non-Dine-in, Kasir tidak mengirim Paid, atau `order_method` padahal Plan tidak memakainya. |
| 401 | Token tidak ada atau kedaluwarsa. Kembali ke login. |
| 403 | Tanpa izin, atau Langganan company tidak aktif. |
| 404 | Order di luar scope user. |

Pesan error (`message`) berbahasa Indonesia dan bisa langsung ditampilkan.
