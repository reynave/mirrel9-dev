import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.model';
import { Widget, WidgetCreateRequest, WidgetUpdateRequest } from '../models/widget.model';

/**
 * REST API access for the Widgets module (`/api/v1/widgets`).
 * Server: server/system/controller/api/widget.controller.js
 *
 * Daftar widget milik satu halaman diambil lewat `PageService.widgets()`
 * (`GET /pages/:id/widgets`); service ini menangani detail + update satu widget
 * untuk layar edit `/widgets/:id`.
 */
@Injectable({ providedIn: 'root' })
export class WidgetService {
  private readonly http = inject(HttpClient);
  private readonly widgetsUrl = `${environment.apiUrl}/widgets`;

  /**
   * POST /api/v1/widgets - buat widget baru (admin/editor role).
   * Form Add Widget hanya mengirim `title` (+ `pagesId`); `category` diisi dari
   * title karena server mewajibkannya, sisanya default server (h1 = title,
   * sorting 999, status 1, publishedDate sekarang, teks lain kosong).
   */
  create(payload: WidgetCreateRequest): Observable<Widget> {
    return this.http
      .post<ApiResponse<Widget>>(this.widgetsUrl, payload)
      .pipe(map((response) => response.data));
  }

  /**
   * GET /api/v1/widgets/:id - satu widget lengkap dengan `pageSlug` halaman induk.
   * Route ini hanya untuk role admin/editor (session /login atau Bearer token).
   */
  detail(id: number): Observable<Widget> {
    return this.http
      .get<ApiResponse<Widget>>(`${this.widgetsUrl}/${id}`)
      .pipe(map((response) => response.data));
  }

  /**
   * PUT /api/v1/widgets/:id - partial update (admin/editor role).
   * Hanya field yang ada di body yang diubah server, dan response berisi widget
   * setelah dibersihkan (`content` lewat `cleanHtml`, teks lewat `cleanText`).
   */
  update(id: number, payload: WidgetUpdateRequest): Observable<Widget> {
    return this.http
      .put<ApiResponse<Widget>>(`${this.widgetsUrl}/${id}`, payload)
      .pipe(map((response) => response.data));
  }
}
