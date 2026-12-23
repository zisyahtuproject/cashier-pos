// Uang diterima selalu rupiah bulat: titik di teks berformat id-ID hanya pemisah ribuan.
export function parseRupiah(text: string): number {
  return Number(text.replace(/\D/g, ''));
}
