/**
 * Data contract untuk tabel `widget`, mengikuti REST API di `server`.
 * Sumber: server/system/model/widget.model.js, widget.validation.js, dan
 * page.controller.js (`GET /pages/:id/widgets`).
 *
 * Relasi: `widget`.`pagesId` -> `pages`.`id` (1 halaman punya banyak widget);
 * `NULL` berarti widget global. Setiap SELECT menyertakan `pageSlug`
 * (dari `pages`.`slug`).
 */

import { ApiResponse } from './auth.model';

/** Status widget (`widget.status`, flag 0/1): 1 = aktif (tampil di situs), 0 = nonaktif. */
export type WidgetStatus = 0 | 1;

/** Query filter untuk `status`: '0' (nonaktif), '1' (aktif), atau 'all' (tanpa filter). */
export type WidgetStatusFilter = 'all' | '0' | '1';

export interface Widget {
  id: number;
  /** `widget.pagesId`: halaman induk, atau `null` untuk widget global. */
  pagesId: number | null;
  category: string;
  title: string;
  h1: string;
  h2: string;
  h3: string;
  h4: string;
  h5: string;
  h6: string;
  img: string;
  href: string;
  content: string;
  publishedDate: string;
  sorting: number;
  status: WidgetStatus;
  inputDate: string;
  updateDate: string;
  inputBy: number;
  updateBy: number;
  /** Slug halaman induk (`pages.slug`), `null` bila widget global. */
  pageSlug: string | null;
}

/**
 * Body untuk `POST /api/v1/widgets`. Server mewajibkan `category` terisi; form
 * "Add Widget" hanya meminta Title, jadi `category` diisi dari title (kebalikan
 * default server `title` = `category` saat hanya `category` yang dikirim).
 * Field lain memakai default server: `h1` = title, `sorting` 999, `status` 1
 * (aktif), `publishedDate` sekarang, `href`/`content`/`img`/`h2`..`h6` kosong.
 */
export interface WidgetCreateRequest {
  title: string;
  /** Kategori widget; wajib di server, form mengisinya dengan title. */
  category: string;
  /** Halaman induk (`pages.id`); 0 = widget global (`widget.pagesId` = NULL). */
  pagesId?: number;
}

/**
 * Body untuk `PUT /api/v1/widgets/:id` (partial update: semua field opsional).
 * Sumber: server/system/validation/widget.validation.js (`updateRules`) dan
 * `collectUpdates()` di widget.controller.js — hanya field yang dikirim yang diubah.
 *
 * `pagesId`, `sorting`, dan `status` sengaja tidak ada di sini: form edit CMS
 * tidak mengubahnya, jadi nilainya di server dibiarkan apa adanya.
 */
export interface WidgetUpdateRequest {
  /** Kategori widget; wajib terisi bila dikirim (server menolak string kosong). */
  category?: string;
  title?: string;
  href?: string;
  img?: string;
  h1?: string;
  h2?: string;
  h3?: string;
  h4?: string;
  h5?: string;
  h6?: string;
  /** MySQL DATETIME ("YYYY-MM-DD HH:mm:ss") atau ISO 8601; kosong = nilai lama dipertahankan. */
  publishedDate?: string;
  /** HTML sumber; server membersihkannya dengan `cleanHtml()`. */
  content?: string;
}

/** Isi `meta` untuk daftar widget (lihat server/system/helper/pagination.js). */
export interface WidgetListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasPrevPage: boolean;
  hasNextPage: boolean;
}

/** Query string untuk daftar widget; filter yang kosong berarti "all". */
export interface WidgetListQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: WidgetStatusFilter;
}

/** Response daftar widget: envelope + pagination meta. */
export interface WidgetListResponse extends Omit<ApiResponse<Widget[]>, 'meta'> {
  meta?: WidgetListMeta;
}

/** Hasil siap pakai dari `PageService.widgets()`: baris widget + meta. */
export interface WidgetListResult {
  rows: Widget[];
  meta: WidgetListMeta | null;
}
