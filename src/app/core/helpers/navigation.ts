/**
 * Tombol Back di semua layar CMS memakai riwayat browser (`history.back()`), bukan
 * `routerLink` ke path tetap: satu layar bisa dibuka dari beberapa tempat
 * (mis. `/posts/:id` dibuka dari daftar `/posts` maupun dari tabel post di
 * `/pages/:id/edit`), jadi tujuan "kembali" mengikuti layar asal pengguna.
 *
 * Bila tidak ada riwayat sebelumnya (URL diketik langsung di tab baru), browser
 * tidak melakukan apa-apa; navigasi tetap tersedia lewat top navigator.
 */
export function goBack(): void {
  window.history.back();
}
