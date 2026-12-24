/**
 * Data contract unggahan editor CMS, mengikuti REST API di `server`.
 * Sumber: server/system/router/api/upload.router.js,
 * server/system/validation/upload.validation.js, dan
 * server/system/controller/api/upload.controller.js.
 */

/** `tableName` yang diterima server; alias `posts`/`widgets` dinormalisasi ke `post`/`widget`. */
export type ClipboardTableName = 'post' | 'posts' | 'widget' | 'widgets';

/** Satu-satunya kolom editor yang diterima server untuk upload clipboard. */
export type ClipboardTableField = 'content';

/**
 * Field multipart teks yang menyertai file `image` di `POST /api/v1/uploads/clipboard`.
 * `tableId` = `post.id` (atau `widget.id`) pemilik konten yang sedang diedit; server
 * menolak id yang tidak ada karena baris `clipboard` menunjuk ke record tersebut.
 */
export interface ClipboardUploadRequest {
  tableName: ClipboardTableName;
  /** Opsional di server (default `content`); hanya `content` yang diterima. */
  tableField?: ClipboardTableField;
  tableId: number;
}

/** Isi `data` response `POST /api/v1/uploads/clipboard` (201 Created). */
export interface ClipboardUpload {
  /** ID baris tabel `clipboard` yang dicatat server. */
  id: number;
  /** URL publik relatif `/upload/clipboard/<uuid>.<ext>` untuk `src` gambar Quill. */
  url: string;
  /** Nama file tersimpan (`<uuid>.<ext>`). */
  filename: string;
  mime: string;
  /** Ukuran file dalam byte. */
  size: number;
}
