/**
 * Data contract untuk tabel `post`, mengikuti REST API di `server`.
 * Sumber: server/system/model/post.model.js, post.validation.js, dan
 * page.controller.js (`GET /pages/:id/posts`).
 *
 * Relasi: `post`.`pagesId` -> `pages`.`id` (1 halaman punya banyak post).
 * Setiap SELECT menyertakan `pageSlug` (dari `pages`.`slug`).
 */

import { ApiResponse } from './auth.model';

/** Status post (`post.status`, flag 0/1): 1 = published, 0 = draft (tamu tidak melihat draft). */
export type PostStatus = 0 | 1;

/** Query filter untuk `status`: '0' (draft), '1' (published), atau 'all' (tanpa filter). */
export type PostStatusFilter = 'all' | '0' | '1';

export interface Post {
  id: number;
  usersGroupId: number;
  pagesId: number;
  category: string;
  slug: string;
  title: string;
  h1: string;
  h2: string;
  h3: string;
  h4: string;
  h5: string;
  h6: string;
  img: string;
  publishedDate: string;
  content: string;
  sorting: number;
  status: PostStatus;
  inputDate: string;
  updateDate: string;
  inputBy: number;
  updateBy: number;
  /** Slug halaman induk (`pages.slug`), ikut di SELECT untuk URL `/<pageSlug>/<postSlug>`. */
  pageSlug: string | null;
}

/**
 * Body untuk `POST /api/v1/posts` (`title` wajib; sisanya opsional di server).
 * Form "Add Post" hanya mengirim `title` + `pagesId`; server melengkapi sisanya
 * dengan default: `slug` dari title (dibuat unik), `status` 1 (published),
 * `sorting` 999, `publishedDate` sekarang, `content`/`h1`..`h6`/`img` kosong.
 */
export interface PostCreateRequest {
  title: string;
  /** Halaman induk (`pages.id`); 0 = tanpa halaman (kolom Page di daftar tampil `-`). */
  pagesId?: number;
}

/**
 * Body untuk `PUT /api/v1/posts/:id` (partial update: semua field opsional).
 * Sumber: server/system/validation/post.validation.js (`updateRules`) dan
 * `collectUpdates()` di post.controller.js — hanya field yang dikirim yang diubah.
 *
 * `slug`, `status`, `sorting`, dan `pagesId` sengaja tidak ada di sini: form edit
 * CMS tidak mengubahnya, jadi nilainya di server dibiarkan apa adanya. `slug`
 * hanya berubah bila dikirim eksplisit.
 */
export interface PostUpdateRequest {
  title?: string;
  category?: string;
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

/** Isi `meta` untuk daftar post (lihat server/system/helper/pagination.js). */
export interface PostListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasPrevPage: boolean;
  hasNextPage: boolean;
}

/** Query string untuk daftar post; filter yang kosong berarti "all". */
export interface PostListQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: PostStatusFilter;
}

/** Response daftar post: envelope + pagination meta. */
export interface PostListResponse extends Omit<ApiResponse<Post[]>, 'meta'> {
  meta?: PostListMeta;
}

/** Hasil siap pakai dari `PageService.posts()`: baris post + meta. */
export interface PostListResult {
  rows: Post[];
  meta: PostListMeta | null;
}
