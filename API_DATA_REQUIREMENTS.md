# Daftar Kebutuhan Data `cashier-pos` (Sesuai `api-pos`)

Dokumen ini merangkum struktur data yang dibutuhkan oleh frontend `cashier-pos` agar selaras dengan endpoint dan validasi pada `api-pos`.

## 1. Produk (`GET /products`)

| Field `api-pos` | Tipe | Mapping di `cashier-pos` | Keterangan |
| --- | --- | --- | --- |
| `id` | `UUID` | `Product.id` | ID unik produk |
| `product_name` | `string` | `Product.name` | Nama produk yang ditampilkan |
| `product_code` | `string` | `Product.sku` | Kode SKU / barcode produk |
| `price` | `number` | `Product.price` | Harga satuan |
| `product_type` | `UUID` / `string` | `Product.categoryId` | Kategori produk |
| `detail` | `string` (opsional) | `Product.detail` | Deskripsi singkat produk |
| `is_active` | `boolean` | `Product.isActive` | Filter produk aktif |

## 2. Order (`POST /orders`)

### Header Order

| Field `api-pos` | Tipe | Mapping di `cashier-pos` | Keterangan |
| --- | --- | --- | --- |
| `company_id` | `UUID` | — | ID perusahaan (dari konfigurasi outlet) |
| `outlet_id` | `UUID` | — | ID outlet |
| `order_number` | `string` | `OrderSummary.orderNumber` | Nomor order (mis. `ORD-0001`) |
| `subtotal` | `number` | `OrderSummary.subtotal` | Total sebelum diskon & pajak |
| `discount_amount` | `number` | `OrderSummary.discount` | Nominal diskon |
| `tax_amount` | `number` | `OrderSummary.tax` | Nominal pajak |
| `grand_total` | `number` | `OrderSummary.total` | Total akhir yang harus dibayar |
| `payment_method` | `'cash' \| 'qris' \| 'card'` | `OrderSummary.paymentMethod` | Metode pembayaran |
| `table_id` | `UUID \| null` | `OrderSummary.tableId` | Opsional, untuk mode dine-in |

### Item Order (`items[]`)

| Field `api-pos` | Tipe | Mapping di `cashier-pos` | Keterangan |
| --- | --- | --- | --- |
| `product_id` | `UUID` | `CartItem.product.id` | ID produk |
| `product_name_at_sale` | `string` | `CartItem.product.name` | Nama produk saat transaksi |
| `unit_price_at_sale` | `number` | `CartItem.product.price` | Harga satuan saat transaksi |
| `quantity` | `number` | `CartItem.quantity` | Jumlah item (> 0) |
| `subtotal_price` | `number` | `product.price * quantity` | Total harga per item |
| `notes` | `string` (opsional) | `CartItem.note` | Catatan khusus per item |
