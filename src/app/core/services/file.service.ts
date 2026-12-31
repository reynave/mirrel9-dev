import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.model';
import {
  FileCreateFolderRequest,
  FileDeleteRequest,
  FileDeleteResult,
  FileEntry,
  FileFolder,
  FileListResponse,
  FileListResult,
  FileRenameRequest,
} from '../models/file.model';

/**
 * Origin of the API server: `''` when the CMS and the API share an origin
 * (production reverse proxy), `http://localhost:3000` in development.
 */
const SERVER_ORIGIN = environment.apiUrl.replace(/\/api\/v1\/?$/, '');

/**
 * REST API access for the CMS file manager (`/api/v1/files`), which works
 * directly on `server/public/upload`. Server:
 * server/system/controller/api/file.controller.js
 *
 * API folder paths are relative to the storage root (`''` = root, `images` =
 * `public/upload/images`); the `/file-manager` screen labels the root `uploads`,
 * so the mapping happens in the component. The `Authorization` header is added
 * by `authInterceptor`, components never handle the token themselves.
 */
@Injectable({ providedIn: 'root' })
export class FileService {
  private readonly http = inject(HttpClient);
  private readonly filesUrl = `${environment.apiUrl}/files`;

  /**
   * GET /api/v1/files/folders - every folder below the storage root
   * (recursive, the root itself excluded), sorted by `path`.
   */
  folders(): Observable<FileFolder[]> {
    return this.http
      .get<ApiResponse<FileFolder[]>>(`${this.filesUrl}/folders`)
      .pipe(map((response) => response.data ?? []));
  }

  /**
   * GET /api/v1/files?folder= - files of one folder (`''` = storage root).
   * An empty `folder` is not sent, so the server falls back to the root.
   */
  list(folder = ''): Observable<FileListResult> {
    let params = new HttpParams();
    if (folder) params = params.set('folder', folder);

    return this.http
      .get<FileListResponse>(this.filesUrl, { params })
      .pipe(map((response) => ({ rows: response.data ?? [], meta: response.meta ?? null })));
  }

  /**
   * POST /api/v1/files - upload 1..10 files (multipart field `files`) into
   * `folder` (`''` = root). `Content-Type` is left unset on purpose: HttpClient
   * writes the multipart boundary itself for a `FormData` body. Response 201 ->
   * `data` = the stored entries (name collisions get a `-2`, `-3`, ... suffix).
   */
  upload(folder: string, files: readonly File[]): Observable<FileEntry[]> {
    const form = new FormData();
    if (folder) form.append('folder', folder);
    files.forEach((file) => form.append('files', file, file.name));

    return this.http
      .post<ApiResponse<FileEntry[]>>(this.filesUrl, form)
      .pipe(map((response) => response.data ?? []));
  }

  /** POST /api/v1/files/folders - create one folder inside `folder`. */
  createFolder(request: FileCreateFolderRequest): Observable<FileFolder> {
    return this.http
      .post<ApiResponse<FileFolder>>(`${this.filesUrl}/folders`, request)
      .pipe(map((response) => response.data));
  }

  /** PUT /api/v1/files - rename one file inside its folder. */
  rename(request: FileRenameRequest): Observable<FileEntry> {
    return this.http
      .put<ApiResponse<FileEntry>>(this.filesUrl, request)
      .pipe(map((response) => response.data));
  }

  /**
   * DELETE /api/v1/files - delete 1..50 files; `folder` + `names` go in the
   * JSON body because the endpoint has no `:id` in its path.
   */
  remove(request: FileDeleteRequest): Observable<FileDeleteResult> {
    return this.http
      .delete<ApiResponse<FileDeleteResult>>(this.filesUrl, { body: request })
      .pipe(map((response) => response.data));
  }

  /**
   * Absolute URL of a stored file: `entry.url` (`/upload/...`) resolved against
   * the API origin, because in dev the CMS (`:4200`) and the files (`:3000`)
   * live on different origins.
   */
  fileUrl(entry: Pick<FileEntry, 'url'>): string {
    return `${SERVER_ORIGIN}${entry.url}`;
  }
}
