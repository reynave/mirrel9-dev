import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.model';
import { ClipboardUpload, ClipboardUploadRequest } from '../models/upload.model';

/**
 * Akses REST API unggahan editor CMS (`/api/v1/uploads`).
 * Server: server/system/controller/api/upload.controller.js
 *
 * Endpoint hanya untuk role admin/editor; header `Authorization` diisi
 * `authInterceptor` jadi komponen tidak perlu mengurus token sendiri.
 */
@Injectable({ providedIn: 'root' })
export class UploadService {
  private readonly http = inject(HttpClient);
  private readonly uploadsUrl = `${environment.apiUrl}/uploads`;

  /**
   * POST /api/v1/uploads/clipboard - simpan satu gambar clipboard (multipart field
   * `image`, maks 5 MB PNG/JPEG/GIF/WebP) lalu catat di tabel `clipboard`.
   * `Content-Type` sengaja tidak di-set: HttpClient menulis boundary multipart
   * sendiri untuk body `FormData`. Response 201 -> `data = { id, url, filename, mime, size }`.
   */
  uploadClipboardImage(
    image: Blob,
    request: ClipboardUploadRequest,
    filename?: string,
  ): Observable<ClipboardUpload> {
    const form = new FormData();
    form.append('image', image, clipboardFilename(image, filename));
    form.append('tableName', request.tableName);
    form.append('tableField', request.tableField ?? 'content');
    form.append('tableId', String(request.tableId));

    return this.http.post<ApiResponse<ClipboardUpload>>(`${this.uploadsUrl}/clipboard`, form).pipe(
      map((response) => {
        const upload = response.data;
        // Tanpa URL relatif `/upload/clipboard/...` editor tidak punya yang bisa
        // disisipkan sebagai gambar, jadi response yang tidak lengkap dianggap gagal.
        if (!upload || typeof upload.url !== 'string' || upload.url.length === 0) {
          throw new Error('Server did not return an image URL.');
        }

        return upload;
      }),
    );
  }
}

/** Nama file multipart: nama asli file clipboard, atau `clipboard-image.png` untuk Blob murni. */
function clipboardFilename(image: Blob, filename?: string): string {
  if (filename) return filename;
  if (image instanceof File && image.name) return image.name;

  return 'clipboard-image.png';
}
