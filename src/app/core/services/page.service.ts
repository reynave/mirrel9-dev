import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.model';
import {
  Page,
  PageCreateRequest,
  PageListQuery,
  PageListResponse,
  PageListResult,
  PageRequest,
} from '../models/page.model';
import { PostListQuery, PostListResponse, PostListResult } from '../models/post.model';
import { WidgetListQuery, WidgetListResponse, WidgetListResult } from '../models/widget.model';

/**
 * REST API access for the Pages module (`/api/v1/pages`).
 * The server has a dedicated page controller: server/system/controller/api/page.controller.js
 * (separate from the post, widget, and cms controllers).
 */
@Injectable({ providedIn: 'root' })
export class PageService {
  private readonly http = inject(HttpClient);
  private readonly pagesUrl = `${environment.apiUrl}/pages`;

  /** GET /api/v1/pages - page list with filters + pagination. */
  list(query: PageListQuery = {}): Observable<PageListResult> {
    return this.http
      .get<PageListResponse>(this.pagesUrl, { params: toHttpParams(query) })
      .pipe(map((response) => ({ rows: response.data ?? [], meta: response.meta ?? null })));
  }

  /** GET /api/v1/pages/:id - a single page. */
  detail(id: number): Observable<Page> {
    return this.http
      .get<ApiResponse<Page>>(`${this.pagesUrl}/${id}`)
      .pipe(map((response) => response.data));
  }

  /**
   * GET /api/v1/pages/:id/posts - konten milik satu halaman (relasi `post.pagesId = pages.id`).
   * Server memaksa `pagesId` dari path, jadi filter query tidak bisa melebarkan relasinya.
   * Untuk user login semua status post ikut (draft + published) kecuali `status` dikirim.
   */
  posts(id: number, query: PostListQuery = {}): Observable<PostListResult> {
    return this.http
      .get<PostListResponse>(`${this.pagesUrl}/${id}/posts`, { params: toContentHttpParams(query) })
      .pipe(map((response) => ({ rows: response.data ?? [], meta: response.meta ?? null })));
  }

  /**
   * GET /api/v1/pages/:id/widgets - widget milik satu halaman (relasi `widget.pagesId = pages.id`).
   * Server memaksa `pagesId` dari path, jadi filter query tidak bisa melebarkan relasinya;
   * widget global (`widget.pagesId IS NULL`) tidak ikut terdaftar di sini.
   * Untuk user login semua status widget ikut (aktif + nonaktif) kecuali `status` dikirim.
   */
  widgets(id: number, query: WidgetListQuery = {}): Observable<WidgetListResult> {
    return this.http
      .get<WidgetListResponse>(`${this.pagesUrl}/${id}/widgets`, {
        params: toContentHttpParams(query),
      })
      .pipe(map((response) => ({ rows: response.data ?? [], meta: response.meta ?? null })));
  }

  /**
   * GET /api/v1/themes - template names available in `server/themes/view/*.ejs`.
   * These are the accepted values for `pages.themes` (empty uses the default `pages.ejs`).
   */
  themes(): Observable<string[]> {
    return this.http
      .get<ApiResponse<string[]>>(`${environment.apiUrl}/themes`)
      .pipe(map((response) => response.data ?? []));
  }

  /** POST /api/v1/pages - create a new page (admin/editor role). */
  create(payload: PageCreateRequest): Observable<Page> {
    return this.http
      .post<ApiResponse<Page>>(this.pagesUrl, payload)
      .pipe(map((response) => response.data));
  }

  /** PUT /api/v1/pages/:id - partially update a page (admin/editor role). */
  update(id: number, payload: PageRequest): Observable<Page> {
    return this.http
      .put<ApiResponse<Page>>(`${this.pagesUrl}/${id}`, payload)
      .pipe(map((response) => response.data));
  }

  /**
   * Lock a page: PUT { ilock: 1 }.
   * Once locked, every other change is rejected by the server with HTTP 423.
   */
  lock(id: number): Observable<Page> {
    return this.update(id, { ilock: 1 });
  }

  /**
   * Unlock a page: PUT { ilock: 0 } with no other fields.
   * While the page is locked, the server requires the body to contain only `ilock`.
   */
  unlock(id: number): Observable<Page> {
    return this.update(id, { ilock: 0 });
  }

  /**
   * DELETE /api/v1/pages/:id - soft delete (admin/editor role).
   * The server keeps the row: `presence` becomes 0 and `slug` becomes
   * `delete-<id>-<YYYYMMDDHHmmss>`, so the list requests need `presence: '1'`.
   */
  remove(id: number): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.pagesUrl}/${id}`);
  }
}

/** Build the query string only for selected filters; 'all' means no filter. */
function toHttpParams(query: PageListQuery): HttpParams {
  let params = new HttpParams();

  if (query.page) params = params.set('page', String(query.page));
  if (query.limit) params = params.set('limit', String(query.limit));
  if (query.search) params = params.set('search', query.search);
  if (query.status && query.status !== 'all') params = params.set('status', query.status);
  if (query.presence && query.presence !== 'all') params = params.set('presence', query.presence);
  if (query.landingPage && query.landingPage !== 'all') {
    params = params.set('landingPage', query.landingPage);
  }
  if (query.pagesId !== undefined) params = params.set('pagesId', String(query.pagesId));

  return params;
}

/** Query filter yang sama untuk konten milik satu halaman (`/pages/:id/posts` & `/widgets`). */
interface ContentListQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: 'all' | '0' | '1';
}

/** Build the query string for GET /pages/:id/posts|widgets; 'all' means no status filter. */
function toContentHttpParams(query: ContentListQuery): HttpParams {
  let params = new HttpParams();

  if (query.page) params = params.set('page', String(query.page));
  if (query.limit) params = params.set('limit', String(query.limit));
  if (query.search) params = params.set('search', query.search);
  if (query.status && query.status !== 'all') params = params.set('status', query.status);

  return params;
}
