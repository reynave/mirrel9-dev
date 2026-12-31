import { ApiResponse } from './auth.model';

/**
 * File manager data contract, following the REST API in `server`.
 * Source: server/system/router/api/file.router.js,
 * server/system/validation/file.validation.js, and
 * server/system/controller/api/file.controller.js.
 */

/** Extensions the server accepts on upload and keeps on rename. */
export type FileExtension = 'jpg' | 'jpeg' | 'png' | 'pdf' | 'docx' | 'xlsx';

/** One stored file (`GET /api/v1/files`). */
export interface FileEntry {
  /** File name without the folder, e.g. `banner.jpg`. */
  name: string;
  /** Path relative to the storage root (`public/upload`), e.g. `images/banner.jpg`. */
  path: string;
  /** Folder path relative to the storage root; `''` is the storage root. */
  folder: string;
  /** Lowercase extension (`jpg`), `''` when the name has none. */
  extension: string;
  /** MIME type reported by the server, `null` for an unknown extension. */
  mime: string | null;
  /** Size in bytes. */
  size: number;
  /** Last modification time as `YYYY-MM-DD HH:mm:ss` (server local time). */
  modified: string;
  /** Root-relative public URL, e.g. `/upload/images/banner.jpg`. */
  url: string;
}

/** One folder of the sidebar (`GET /api/v1/files/folders`), `path` relative to the storage root. */
export interface FileFolder {
  name: string;
  path: string;
}

/** `meta` of the file list response (`GET /api/v1/files?folder=`). */
export interface FileListMeta {
  folder: string;
  total: number;
}

/** Response envelope of `GET /api/v1/files`. */
export interface FileListResponse extends Omit<ApiResponse<FileEntry[]>, 'meta'> {
  meta?: FileListMeta;
}

/** Rows + meta returned by `FileService.list()`. */
export interface FileListResult {
  rows: FileEntry[];
  meta: FileListMeta | null;
}

/** Body of `POST /api/v1/files/folders`; `folder` is optional (`''` = storage root). */
export interface FileCreateFolderRequest {
  folder?: string;
  name: string;
}

/** Body of `PUT /api/v1/files`; `folder` is optional (`''` = storage root). */
export interface FileRenameRequest {
  folder?: string;
  name: string;
  newName: string;
}

/** Body of `DELETE /api/v1/files` (1..50 names). */
export interface FileDeleteRequest {
  folder?: string;
  names: string[];
}

/** Contents of `data` for `DELETE /api/v1/files`. */
export interface FileDeleteResult {
  deleted: string[];
  /** Names that were already gone (the request does not fail because of them). */
  missing: string[];
}
