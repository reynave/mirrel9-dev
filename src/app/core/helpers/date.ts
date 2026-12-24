/**
 * MySQL mengembalikan datetime sebagai "YYYY-MM-DD HH:mm:ss" (bukan ISO 8601),
 * jadi dinormalisasi dulu sebelum di-parse supaya hasilnya konsisten di semua browser.
 * Nilai kosong / tidak valid dikembalikan apa adanya agar tabel tetap menampilkan data mentah.
 */
export function formatDateTime(value: string): string {
  if (!value) return '-';

  const normalized = value.includes('T') ? value : value.replace(' ', 'T');
  const date = new Date(normalized);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
