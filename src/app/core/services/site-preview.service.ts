import { Injectable, computed, signal } from '@angular/core';
import { environment } from '../../../environments/environment';

/**
 * Tipe pesan `postMessage` dari website yang di-preview ke CMS:
 * `{ type: 'mirrel9:preview-url', url }` (dikirim `server/public/assets/js/preview-bridge.js`).
 */
export const PREVIEW_URL_MESSAGE = 'mirrel9:preview-url';

/** Tipe pesan balik CMS ke iframe: minta website melaporkan URL halaman aktifnya. */
export const PREVIEW_URL_REQUEST_MESSAGE = 'mirrel9:preview-url-request';

/**
 * Origin website preview, dipakai untuk memvalidasi `event.origin` pesan
 * `postMessage` dan sebagai `targetOrigin` saat meminta URL. `environment.siteUrl`
 * boleh relatif (`/` = satu origin dengan CMS), jadi di-resolve ke origin CMS.
 */
export function resolvePreviewOrigin(): string {
  return new URL(environment.siteUrl, window.location.origin).origin;
}

/**
 * Baca payload pesan preview; `null` bila bukan pesan URL yang valid (tipe lain,
 * URL bukan http/https, atau bentuk data tidak dikenal).
 */
export function readPreviewUrlMessage(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;

  const message = data as { type?: unknown; url?: unknown };
  if (message.type !== PREVIEW_URL_MESSAGE || typeof message.url !== 'string') return null;

  return /^https?:\/\//i.test(message.url) ? message.url : null;
}

/**
 * Satu-satunya sumber URL website yang di-preview di `<iframe>` layar Home.
 *
 * Ada dua nilai:
 * - `url`: URL preview yang dikonfigurasi (`environment.siteUrl` atau `setUrl()`) —
 *   dipakai sebagai `src` iframe.
 * - `currentUrl`: URL halaman yang sedang terbuka di dalam iframe. Iframe beda
 *   origin tidak bisa dibaca `contentWindow.location`, jadi website mengirimnya
 *   lewat `postMessage` (`reportUrl()` dari layar Home); bila belum ada laporan,
 *   nilainya jatuh ke `url`.
 *
 * Layar Home memakai `url` untuk iframe, top navigator menampilkan `currentUrl`
 * saat route aktif `/home`, sehingga keduanya selalu sama.
 */
@Injectable({ providedIn: 'root' })
export class SitePreviewService {
  private readonly previewUrl = signal(environment.siteUrl);
  private readonly reportedUrl = signal<string | null>(null);

  /** URL website yang di-preview (default: `environment.siteUrl`), sumber `src` iframe. */
  readonly url = this.previewUrl.asReadonly();

  /** URL halaman aktif di dalam iframe; `url` selama website belum melapor. */
  readonly currentUrl = computed(() => this.reportedUrl() ?? this.previewUrl());

  /**
   * Ganti URL preview, mis. `http://localhost:3000/about` atau `/about` (relatif
   * terhadap origin CMS, jadi pakai URL absolut bila website beda origin). Laporan
   * URL lama dibuang karena iframe akan memuat URL baru.
   */
  setUrl(url: string): void {
    this.previewUrl.set(url);
    this.reportedUrl.set(null);
  }

  /**
   * Simpan URL halaman yang dilaporkan website lewat `postMessage`
   * (`null` = belum/tidak dilaporkan, mis. saat layar Home baru dibuka).
   */
  reportUrl(url: string | null): void {
    this.reportedUrl.set(url);
  }
}
