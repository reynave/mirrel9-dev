import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.model';
import {
  Post,
  PostCreateRequest,
  PostListQuery,
  PostListResponse,
  PostListResult,
  PostUpdateRequest,
} from '../models/post.model';

/**
 * REST API access for the Posts module (`/api/v1/posts`).
 * Server: server/system/controller/api/post.controller.js
 *
 * Post selalu milik satu halaman (relasi `post.pagesId = pages.id`); daftar post
 * per halaman diambil lewat `PageService.posts()` (`GET /pages/:id/posts`),
 * sedangkan `list()` mengambil post semua halaman untuk layar `/posts`.
 */
@Injectable({ providedIn: 'root' })
export class PostService {
  private readonly http = inject(HttpClient);
  private readonly postsUrl = `${environment.apiUrl}/posts`;

  /**
   * GET /api/v1/posts - daftar post semua halaman dengan filter + pagination.
   * Route ini `optionalAuthenticate`: user CMS melihat draft + published, tamu
   * hanya post `status = 1`. Server mencari `search` di `title` dan `slug`;
   * `status: 'all'` berarti tanpa filter status. `pagesId`/`category` tidak
   * dipakai layar `/posts` (disediakan `PostListQuery` untuk filter lain).
   */
  list(query: PostListQuery = {}): Observable<PostListResult> {
    return this.http
      .get<PostListResponse>(this.postsUrl, { params: toHttpParams(query) })
      .pipe(map((response) => ({ rows: response.data ?? [], meta: response.meta ?? null })));
  }

  /**
   * POST /api/v1/posts - buat post baru (admin/editor role).
   * Form Add Post hanya mengirim `title` + `pagesId`; server melengkapi slug
   * (dari title, dibuat unik), status 1 (published), sorting 999,
   * publishedDate sekarang, dan field teks lain kosong.
   */
  create(payload: PostCreateRequest): Observable<Post> {
    return this.http
      .post<ApiResponse<Post>>(this.postsUrl, payload)
      .pipe(map((response) => response.data));
  }

  /**
   * GET /api/v1/posts/:id - satu post lengkap dengan `pageSlug` halaman induk.
   * Route ini `optionalAuthenticate`: user CMS melihat draft + published,
   * tamu hanya post `status = 1` (draft dijawab 404).
   */
  detail(id: number): Observable<Post> {
    return this.http
      .get<ApiResponse<Post>>(`${this.postsUrl}/${id}`)
      .pipe(map((response) => response.data));
  }

  /**
   * PUT /api/v1/posts/:id - partial update (admin/editor role).
   * Hanya field yang ada di body yang diubah server, dan response berisi post
   * setelah dibersihkan (`content` lewat `cleanHtml`, teks lewat `cleanText`).
   */
  update(id: number, payload: PostUpdateRequest): Observable<Post> {
    return this.http
      .put<ApiResponse<Post>>(`${this.postsUrl}/${id}`, payload)
      .pipe(map((response) => response.data));
  }
}

/** Build the query string only for selected filters; 'all' means no status filter. */
function toHttpParams(query: PostListQuery): HttpParams {
  let params = new HttpParams();

  if (query.page) params = params.set('page', String(query.page));
  if (query.limit) params = params.set('limit', String(query.limit));
  if (query.search) params = params.set('search', query.search);
  if (query.status && query.status !== 'all') params = params.set('status', query.status);

  return params;
}
