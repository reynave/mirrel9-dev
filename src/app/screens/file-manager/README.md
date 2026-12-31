# File Manager — REST API analysis & design (`/api/v1/files`)

Status: **implemented** (see §12 for what was built and verified). The document is kept as the
contract for the API on top of `server/public/upload` and the screen wiring; the dummy in-memory data
is gone.

Related files:

- Screen: `src/app/screens/file-manager/file-manager.{ts,html,css,spec.ts}` (Angular, standalone)
- Mockup: `AGENT/file-manager.html`
- Server conventions: `../server/AI-AGENT/agent-server.md` (§3 layering, §9 contract, §12.1 recipe)
- Angular conventions: `AGENT/AGENT-NG21.md` (§5 code style, §6 REST API, §8 testing, §9 new module)

---

## 1. What the screen needs

The dummy screen already defines the exact operations the API has to cover (`file-manager.ts`):

| UI element / handler | Needs                                                          |
| -------------------- | -------------------------------------------------------------- |
| Sidebar `folders()`  | every folder under the storage root (flat list of full paths)  |
| `openFolder(folder)` | file list of one folder (`name`, `size`, `modified`)           |
| `uploadSelected()`   | multipart upload of 1..n files into the open folder            |
| `createFolder()`     | create one folder under the open folder                        |
| `renameFile()`       | rename one file inside the open folder                         |
| `confirmDelete()`    | delete one file or a bulk selection                            |
| `fileUrl(file)`      | public URL of a stored file (preview info + `Copy URL` + link) |
| `downloadSelected()` | zip of several files — **out of scope for v1** (see §10)       |
| search box           | client-side filter of the current folder (**no API needed**)   |

Client-side rules already enforced in the screen (must be mirrored by the server):
allowed types `jpg, jpeg, png, pdf, docx, xlsx`, max **10 MB** per file, folder/file names without
`/` or `\`.

Added on top of the design while wiring the API: a **paste shortcut** (`Ctrl+V`) that uploads a
copied image / file straight into the open folder with the same `POST /files` call — see §6.2.

## 2. Current state of the server (analysis)

Facts taken from the existing code, not assumptions:

- **Storage root:** `server/public/upload/`. Served by `server.js` line 170:
  `express.static(path.join(__dirname, 'public'), { maxAge: '1h' })`, so a file stored at
  `public/upload/images/banner.jpg` is publicly reachable at `/upload/images/banner.jpg`. There is
  no `/upload` specific route and no listing endpoint yet — only the static middleware.
- **Existing content:** `public/upload/photo.jpg` (sample, tracked), `public/upload/clipboard/`
  (runtime folder created by the clipboard upload, `clipboard/*` is git-ignored except
  `clipboard/README.md`). `.gitignore` ignores `uploads/` and `public/upload/clipboard/*`.
- **Existing upload endpoint:** `POST /api/v1/uploads/clipboard`
  (`system/router/api/upload.router.js` → `upload.controller.js`): `multer.memoryStorage()`
  (max 5 MB, one file, field `image`), image type verified from **magic bytes** (never from the
  client mimetype/extension), file written to `public/upload/clipboard/<uuid>.<ext>`, one row in
  the `clipboard` table, `201` with
  `{ id, url: '/upload/clipboard/<uuid>.<ext>', filename, mime, size }`. When the INSERT fails the
  written file is removed again. `system/middleware/upload.middleware.js` maps multer errors to
  `HttpError` (`413` too big, `400` wrong field / count).
- **Auth on uploads:** `router.use(authenticateSessionOrToken, authorize('admin', 'editor'))` —
  accepts the CMS Bearer JWT **or** the website session cookie, roles `admin`/`editor` only.
- **Conventions to follow (non-negotiable, `agent-server.md` §3):**
  - `router → controller → model`, one router file ↔ one controller; validators live in
    `system/validation/<resource>.validation.js`; routers only wire paths + middleware.
  - `asyncHandler` on every handler, `throw new HttpError(status, message, errors)` for expected
    failures, `success()/created()` from `system/helper/response.js` (never `res.json`).
    Envelope: `{ success, message, data, meta? }`.
  - Errors are formatted centrally by `system/middleware/error.middleware.js` (`/api/*` always gets
    JSON).
  - Plain text goes through `cleanText()` (`system/helper/sanitize.js`).
  - Everything (code, comments, docs, API messages) in **English**.
  - `db.query(sql, params)` with `?` placeholders only — not needed for v1, see §3.
- **No test suite on the server**: verification = `node --check` + isolated-port boot + HTTP smoke
  tests (`agent-server.md` §13).
- **Schema:** `system/database/schema.sql` has `users_group`, `users`, `pages`, `post`, `label`,
  `widget`, `clipboard`. No `file`/`upload` table exists today.

### 2.1 Gap analysis

1. No endpoint lists folders or files → the sidebar/table cannot be filled from disk.
2. No endpoint writes user files outside `clipboard/`; the clipboard endpoint is hard-wired to
   `tableName`/`tableField`/`tableId` of a post/widget, so it cannot be reused by the file manager.
3. No rename/delete endpoint → `PUT`/`DELETE` do not exist for stored files.
4. The UI's 10 MB limit differs from the clipboard's 5 MB — the new endpoint gets its own limit
   instead of changing the editor behaviour.
5. `file-manager.ts::fileUrl()` builds `${window.location.origin}/upload/...`, which only works when
   the CMS is served from the API origin (production reverse proxy). In dev the CMS is on
   `http://localhost:4200` and the API/files are on `http://localhost:3000` → the URL must be
   resolved against the API origin (§6.1).

## 3. Key design decisions

| #   | Decision                                                                                                                      | Why                                                                                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Filesystem is the source of truth** (`server/public/upload`). No new database table in v1.                                  | Files must be on disk anyway to be served by `express.static`; a table would need a sync step for files added by FTP/deploy and could drift. No schema change → no migration for existing installs.  |
| D2  | New resource **`/api/v1/files`** (`file.router.js` + `file.controller.js` + `file.validation.js`).                            | The existing `/uploads/clipboard` stays untouched (editor paste). `/files` is what the screen comments already anticipate, and one router maps to one controller.                                    |
| D3  | Folder paths in the API are **relative to the storage root**, POSIX style, no leading/trailing slash; `''` or omitted = root. | `uploads/images` in the UI = `images` in the API. Keeps URLs stable if the storage root ever moves; the UI root label stays a display concern.                                                       |
| D4  | **Paths are validated twice**: syntax rules (validator) + `path.resolve` inside the root (`storage.js`).                      | Blocks `../`, absolute paths, `C:\`, backslashes, NUL bytes, symlinks (§5.1).                                                                                                                        |
| D5  | Uploads use `multer.memoryStorage()` + **magic-byte verification**, like the clipboard endpoint.                              | Same security baseline as the existing upload; the client mimetype/extension is never trusted.                                                                                                       |
| D6  | Allowed upload types = **`jpg, jpeg, png, pdf, docx, xlsx`** (max 10 MB, max 10 files per request).                           | Exactly what the screen already validates and shows in the modal helper text (`accept=".jpg,.jpeg,.png,.pdf,.docx,.xlsx"`).                                                                          |
| D7  | Name **collisions are auto-suffixed on upload** (`banner.jpg` → `banner-2.jpg`), like `slug.js` for posts.                    | Uploading the same photo twice must not silently overwrite an existing file. Rename/create-folder collisions are rejected with `409` (explicit user action).                                         |
| D8  | **Delete = hard delete** (`fs.rm`); `clipboard` rows are purged when the deleted folder is `clipboard`.                       | Matches the screen copy ("This action cannot be undone"). Purging avoids orphan `clipboard` rows pointing at deleted `<uuid>.<ext>` files.                                                           |
| D9  | **Rename** keeps the file in the same folder and requires an allowed extension.                                               | No move yet (the UI has no move dialog); refusing unknown extensions keeps the storage limited to served/expected types.                                                                             |
| D10 | **No server-side search, no pagination** in v1.                                                                               | The screen filters the loaded folder client-side (`visibleFiles` computed) and a media folder is small. Both can be added later (`?search=`, `page`/`limit` + `meta`) without breaking the contract. |
| D11 | `modified` is `YYYY-MM-DD HH:mm:ss` (server local time), like MySQL rows.                                                     | `core/helpers/date.ts::formatDateTime()` already normalizes that format (`replace(' ', 'T')`), so the screen needs no new formatter.                                                                 |
| D12 | Response `url` is root-relative (`/upload/images/banner.jpg`), same shape as the clipboard `url`.                             | One URL shape for the whole API; the Angular client prefixes the API origin when the CMS runs on another origin (dev, §6.1).                                                                         |
| D13 | Auth: `authenticateSessionOrToken` + `authorize('admin', 'editor')` on the whole router.                                      | Same as `/uploads`; the Angular `authInterceptor` already sends the Bearer token. Role `user` → `403`.                                                                                               |

## 4. API contract (`/api/v1/files`)

All responses use the standard envelope: `{ success, message, data, meta? }` (success) and
`{ success: false, message, errors? }` (failure).

### 4.1 `GET /api/v1/files/folders` — folder list for the sidebar

Every folder under the storage root, recursively, **excluding the root itself** (the screen adds its
own root node `uploads`), sorted by path, dot-folders skipped.

```json
{
  "success": true,
  "message": "Folder list",
  "data": [
    { "name": "clipboard", "path": "clipboard" },
    { "name": "images", "path": "images" },
    { "name": "2026", "path": "images/2026" }
  ]
}
```

`name` = last path segment (what the sidebar prints), `path` = full relative path (what
`openFolder()` sends back). The screen derives the indentation from the segment count
(`folderDepth()`).

### 4.2 `GET /api/v1/files?folder=images` — files of one folder

| Query    | Required | Notes                                                        |
| -------- | -------- | ------------------------------------------------------------ |
| `folder` | no       | relative folder path; omitted or empty = storage root (`''`) |

```json
{
  "success": true,
  "message": "File list",
  "data": [
    {
      "name": "banner.jpg",
      "path": "images/banner.jpg",
      "folder": "images",
      "extension": "jpg",
      "mime": "image/jpeg",
      "size": 862208,
      "modified": "2026-12-31 10:20:00",
      "url": "/upload/images/banner.jpg"
    }
  ],
  "meta": { "folder": "images", "total": 1 }
}
```

- Sorted by `name` ASC (case-insensitive).
- Sub-folders are **not** returned here (they come from `/files/folders`).
- Dot files/folders (`.gitkeep`, `.DS_Store`) and symlinks are skipped silently.
- Unknown folder, or a path that is a file → `404 Folder not found`.

`FileEntry` is the contract the screen will use: `name`, `size`, `modified` map 1:1 to the current
`FileManagerFile`; `path`, `folder`, `extension`, `mime`, `url` are additive.

### 4.3 `POST /api/v1/files` — upload 1..10 files

`multipart/form-data`:

| Part     | Required | Notes                                                                       |
| -------- | -------- | --------------------------------------------------------------------------- |
| `files`  | yes      | repeated part, 1..10 files, max 10 MB each, jpg/jpeg/png/pdf/docx/xlsx      |
| `folder` | no       | target folder (relative); omitted or empty = root; must already exist (404) |

`201 Created`, `data` = the stored `FileEntry[]` in request order:

```json
{
  "success": true,
  "message": "2 file(s) uploaded successfully",
  "data": [
    {
      "name": "banner.jpg",
      "path": "images/banner.jpg",
      "folder": "images",
      "extension": "jpg",
      "mime": "image/jpeg",
      "size": 862208,
      "modified": "2026-12-31 10:20:00",
      "url": "/upload/images/banner.jpg"
    },
    {
      "name": "banner-2.jpg",
      "path": "images/banner-2.jpg",
      "folder": "images",
      "extension": "jpg",
      "mime": "image/jpeg",
      "size": 12345,
      "modified": "2026-12-31 10:20:01",
      "url": "/upload/images/banner-2.jpg"
    }
  ]
}
```

Server rules, in this order:

1. `files` missing → `400` (`A file is required in the 'files' field`).
2. Multer guards: more than 10 files → `400`, any file over 10 MB → `413`, extension/mimetype outside
   the allowlist → `400`.
3. `folder` must be a syntactically valid path (validator) and an existing directory (`404`).
4. Every file is verified from **magic bytes** (`ff d8 ff` jpg, `89 50 4e 47` png, `25 50 44 46`
   `%PDF-` pdf, `50 4b 03 04` docx/xlsx); content that does not match its extension → `400`.
5. Stored name = `path.basename()` of the client name, sanitized (max 100 characters); collisions
   auto-suffixed `-2`, `-3`, … (case-insensitive check, like Windows).
6. Files are written one by one; when a write fails, the files already written in that request are
   removed again (same "keep disk and state in sync" rule as the clipboard endpoint).

Multer middleware order in the router: `uploadFiles` first (it parses the multipart body, including
the text part `folder`), then the validator chain, then `validate`, then the controller — exactly
like `POST /uploads/clipboard`.

### 4.4 `POST /api/v1/files/folders` — create one folder

Body (JSON): `{ "folder": "images", "name": "2026" }` (`folder` optional, default root).

- `201 Created` → `data: { "name": "2026", "path": "images/2026" }`
- `404` parent folder missing, `409` `Folder "2026" already exists`, `422` invalid name (§5.1).

### 4.5 `PUT /api/v1/files` — rename one file

Body (JSON): `{ "folder": "images", "name": "banner.jpg", "newName": "hero.jpg" }`

- `200 OK` → `data` = the renamed `FileEntry` (new `name`/`path`/`url`, same `size`, new `modified`).
- `404` folder or file missing, `409` `"hero.jpg" already exists in this folder`,
  `422` invalid name or extension not in the allowlist, `400` when `newName` equals `name` (the
  screen already short-circuits that case and just closes the modal).

### 4.6 `DELETE /api/v1/files` — delete 1..n files

Body (JSON): `{ "folder": "images", "names": ["banner.jpg", "logo.png"] }`

- `200 OK` → `data: { "deleted": ["banner.jpg", "logo.png"], "missing": [] }`,
  `message: "2 file(s) deleted successfully"`.
- `404` when the folder is missing **or** none of the names exist in it.
- Names that were already gone are reported in `missing`; a bulk delete of a mostly valid selection
  should not fail as a whole.
- Folder `clipboard`: the matching `clipboard` rows (`fileName` = the deleted name) are removed too.
- `DELETE` carries a JSON body (`express.json()` parses it for every method); Angular's
  `HttpClient.delete(url, { body })` sends it with `Content-Type: application/json`.

### 4.7 Error matrix

| Status | When                                                                                |
| ------ | ----------------------------------------------------------------------------------- |
| 400    | malformed JSON body, missing multipart part, invalid file content (magic bytes)     |
| 401    | no/invalid Bearer token and no website session                                      |
| 403    | role is not `admin`/`editor`                                                        |
| 404    | unknown folder or file, unknown endpoint                                            |
| 409    | create-folder name already taken, rename target already taken                       |
| 413    | a file is larger than 10 MB                                                         |
| 422    | validation: bad `folder` path, bad `name`/`newName`, wrong/missing extension, count |

## 5. Server implementation plan

New/changed files in `../server` (follows `agent-server.md` §12.1):

| File                                       | Change | Content                                                                                                                                                                                                               |
| ------------------------------------------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `system/helper/storage.js`                 | new    | Pure helpers: `UPLOAD_ROOT` (`public/upload`), `UPLOAD_URL_PREFIX` (`/upload`), `normalizeFolderPath(value)`, `parseName(value)`, `fileNameProblem`, `splitName`, `publicUrl(relativePath)`, `formatDateTime(date)`.  |
| `system/helper/file-signature.js`          | new    | `ALLOWED_EXTENSIONS`, `EXTENSION_MIME`, `detectFileType(buffer)` (magic bytes for jpg/png/pdf/docx/xlsx).                                                                                                             |
| `system/middleware/upload.middleware.js`   | edit   | Add `MAX_UPLOAD_FILES = 10`, `MAX_UPLOAD_FILE_SIZE = 10 MB`, `uploadFiles` (`multer.array('files', 10)`, same error → `HttpError` mapping).                                                                           |
| `system/validation/file.validation.js`     | new    | `listRules` (`folder` optional), `createFolderRules` (`folder?`, `name`), `renameRules` (`folder?`, `name`, `newName`), `deleteRules` (`folder?`, `names[]`), `uploadRules` (`folder` optional, multipart text part). |
| `system/controller/api/file.controller.js` | new    | `folders`, `list`, `upload`, `createFolder`, `rename`, `remove` — all wrapped in `asyncHandler`, filesystem access via `fs/promises`, never SQL.                                                                      |
| `system/router/api/file.router.js`         | new    | `router.use(authenticateSessionOrToken, authorize('admin', 'editor'))` + the 6 routes.                                                                                                                                |
| `system/router/api/index.js`               | edit   | `router.use('/files', fileRouter);`                                                                                                                                                                                   |
| `system/model/clipboard.model.js`          | edit   | Add `removeByFileNames(names)` (`DELETE FROM clipboard WHERE fileName IN (?)`) used when the `clipboard` folder is cleaned through the UI.                                                                            |
| `AI-AGENT/agent-server.md`                 | edit   | §9 REST API contract: new `/files` block + quick-reference row.                                                                                                                                                       |
| `README.md`                                | edit   | REST API table rows for `/files`, a "File manager" notes paragraph, folder map entries for the new files.                                                                                                             |

`system/helper/file-signature.js` (or the new controller) can reuse the existing `IMAGE_SIGNATURES`
idea from `upload.controller.js`; switching the clipboard controller to the shared helper is optional
(same behaviour, less duplication) and is safe because it only replaces the local `detectImageType`.

### 5.1 Path safety (`storage.js`) — the critical part

For every incoming path (`folder`, `name`, `newName`) the controller runs:

1. **Syntax check** (also in the validator): no `\`, no `:`, `*`, `?`, `"`, `<`, `>`, `|`, no control
   characters, no empty segment, no segment that is `.` or `..`, no leading/trailing space or dot,
   max 100 characters per segment, max 5 folder levels. `folder` may be `''`.
2. **Resolve + contain**: `const target = path.resolve(UPLOAD_ROOT, ...segments)` and require
   `target === root || target.startsWith(root + path.sep)`. `root` is `path.resolve(UPLOAD_ROOT)`.
3. **Symlink guard**: `fs.lstat` the resolved path; a symlink is rejected (`422`) and every directory
   entry with `dirent.isSymbolicLink()` is skipped while listing.
4. Nothing is ever passed to the shell; all filesystem calls use `fs/promises` with absolute paths
   built by `path.join`.

Traversal attempts (`../`, `%2e%2e%2f`, `/etc/passwd`, `C:\Windows`, `..\..`) are therefore answered
`422` before touching the disk.

### 5.2 Storage layout after v1

```
server/public/upload/
├── photo.jpg            # existing sample
├── clipboard/           # editor paste target (runtime, git-ignored except README.md)
└── images/              # created through New Folder (or seeded as an empty folder)
```

The sidebar lists what actually exists. On a fresh checkout that is `uploads` + `clipboard`; the
`images` / `documents` folders from the mockup are created with **New Folder**. Optional: seed
`public/upload/images/` with a `.gitkeep` (dot files are skipped by the listing, so the sidebar still
shows the folder). Note: new uploads under `public/upload/**` are **not** git-ignored today (only
`clipboard/*` is) — see the open questions in §11.

## 6. Angular integration plan

| File                                                | Change | Content                                                                                                                                                                                                                                                                      |
| --------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/core/models/file.model.ts`                 | new    | `FileEntry`, `FileFolder`, `FileListMeta`, `FileListResponse`, `FileListResult`, `FileCreateFolderRequest`, `FileRenameRequest`, `FileDeleteRequest`, `FileDeleteResult`.                                                                                                    |
| `src/app/core/services/file.service.ts`             | new    | `FileService` (`providedIn: 'root'`), `filesUrl = ${environment.apiUrl}/files`; `folders()`, `list(folder)`, `upload(folder, files)`, `createFolder(folder, name)`, `rename(folder, name, newName)`, `remove(folder, names)`; `fileUrl(entry)` → `serverOrigin + entry.url`. |
| `src/app/core/services/file.service.spec.ts`        | new    | `provideHttpClient()` + `provideHttpClientTesting()`, `HttpTestingController`: happy path + error path per method, `httpMock.verify()` in `afterEach`.                                                                                                                       |
| `src/app/screens/file-manager/file-manager.ts`      | edit   | Inject `FileService`; drop `DUMMY_FOLDERS`/`dummyFiles()`; add `loading` signal; replace the 5 dummy handlers with `firstValueFrom(...)` calls; `FileManagerFile` → `FileEntry` from `core/models`.                                                                          |
| `src/app/screens/file-manager/file-manager.html`    | edit   | Remove the "Dummy data" subtitle, show a loading state in the table, disable action buttons while submitting.                                                                                                                                                                |
| `src/app/screens/file-manager/file-manager.spec.ts` | edit   | Flush `GET /files/folders` + `GET /files?folder=` at start-up, then test the same modal flows against flushed responses; add error-path tests (`apiErrorMessage` text in `ngb-alert`).                                                                                       |
| `AGENT/AGENT-NG21.md`                               | edit   | §6 endpoint list (`/files`), §7 route row for `/file-manager` (drop "dummy").                                                                                                                                                                                                |

### 6.1 URL origin in dev vs production

`FileEntry.url` is root-relative (`/upload/images/banner.jpg`). Production serves the CMS and the API
from the same origin (`environment.apiUrl = '/api/v1'`), so the URL works as-is. In dev
(`environment.apiUrl = 'http://localhost:3000/api/v1'`) the origin differs from
`http://localhost:4200`, so the service derives it:

```ts
/** Origin of the API server: '' when the CMS and the API share an origin (production). */
const SERVER_ORIGIN = environment.apiUrl.replace(/\/api\/v1\/?$/, '');
```

and `fileUrl(entry) = `${SERVER_ORIGIN}${entry.url}``. This replaces `window.location.origin` in
`file-manager.ts::fileUrl()`.

### 6.2 Handler → API mapping

| Component member          | API call                                          | State after success                                                  |
| ------------------------- | ------------------------------------------------- | -------------------------------------------------------------------- |
| `folders` signal (init)   | `GET /files/folders`                              | `folders.set(['uploads', ...data.map((f) => 'uploads/' + f.path)])`  |
| `openFolder(folder)`      | `GET /files?folder=<api path>`                    | `currentPath.set(folder)`, files replaced, `selected`/`search` reset |
| `uploadSelected(modal)`   | `POST /files` (`FormData`: `files` × n, `folder`) | merge the returned entries into the table and sort by name           |
| `createFolder(name)`      | `POST /files/folders`                             | append `uploads/<path>` to `folders` and re-sort it                  |
| `renameFile(name)`        | `PUT /files`                                      | replace the row with the returned `FileEntry`, sort by name          |
| `confirmDelete(modal)`    | `DELETE /files`                                   | remove `deleted` names from the table, clear `selected`              |
| `onPaste(event)` (Ctrl+V) | `POST /files` (`FormData`: `files` × n, `folder`) | merge the returned entries into the table and sort by name           |

- Startup: `GET /files/folders` first, then `uploads/images` when that folder exists, otherwise the
  storage root (`uploads`). The root row `uploads` is always present in the sidebar even when the
  server has no folders yet.
- Modal requests keep the modal open on failure and show the server message inside it (`modalError`,
  also rendered in the delete modal); only a successful request closes the modal.
- Paste (`document:paste` host listener) uploads a copied image / file straight into the open folder
  through the same `POST /files` call (shared `sendUpload()`), with the same client rules (allowed
  extension, not empty, max 10 MB, max 10 files). A paste without files is left to the browser so the
  search box keeps pasting text, and the shortcut is ignored while a modal is open. Browsers name a
  pasted screenshot `image.png`; a nameless clipboard file becomes `pasted-<yyyyMMddHHmmss>.png`, and
  repeated names are suffixed by the server (`image-2.png`).

- Errors: `apiErrorMessage(error, '<fallback>')` into `errorMessage`/`modalError`, never a raw error.
- `search` stays client-side (`visibleFiles` computed) — no request per keystroke.
- Folder path mapping helpers: `toApiFolder('uploads/images') → 'images'`,
  `toUiFolder('images') → 'uploads/images'`, `toUiFolder('') → 'uploads'`.
- `downloadSelected()` keeps showing the "not available yet" info alert (out of scope, §10).

### 6.3 File Manager as a modal popup (picking a file from any screen)

The same panel is reused as an ng-bootstrap modal dialog so any screen can fill a file field from it
(`post-detail`, `widget-detail`, `home-widget-modal` do):

| File                                                      | Content                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `screens/file-manager/file-manager.ts`                    | `pickMode = input(false)` + `picked = output<FileEntry>()`; in pick mode every row gets `Choose` (`#fm-choose-<name>`) and the page title (`h1`) is hidden. Paste guard now tracks this screen's own child modals (`childModalOpen`), so the containing dialog no longer blocks Ctrl+V. |
| `screens/file-manager/file-manager-dialog.{ts,html,css}`  | modal content: header + `<app-file-manager [pickMode]="true" (picked)="choose($event)" />` + Close; `Choose` closes the dialog with the `FileEntry`, Close/Esc dismisses it.                                                                                                            |
| `screens/file-manager/file-manager-modal.service.ts`      | `FileManagerModalService.open(): Promise<FileEntry \| null>` (root): opens `FileManagerDialog` with `size: 'xl'`, `centered`, `scrollable`; resolves `null` when dismissed.                                                                                                             |
| `screens/file-manager/file-manager-modal.service.spec.ts` | 3 specs: `Choose` -> the entry, Close -> `null`, Ctrl+V inside the dialog still uploads into the open folder.                                                                                                                                                                           |

Caller (`post-detail`; `widget-detail` uses the same three lines):

```ts
private readonly fileManagerModal = inject(FileManagerModalService);

protected async openFileManager(): Promise<void> {
  const picked = await this.fileManagerModal.open();
  if (!picked) return;

  this.form.controls.img.setValue(picked.url); // '/upload/images/banner.jpg'
  this.form.controls.img.markAsDirty();
}
```

```html
<button
  id="post-img-upload"
  type="button"
  class="btn btn-sm btn-outline-secondary mt-1"
  (click)="openFileManager()"
>
  &#128193; Open File manager
</button>
```

Notes:

- `picked.url` is root-relative (`/upload/images/banner.jpg`): the format the `img` field already stores
  and the CMS (EJS) renders. `FileService.fileUrl(entry)` is only for `<img [src]>` / download links
  (it adds the dev API origin).
- The dialog opens `uploads/images` when it exists, otherwise the storage root. The whole panel stays
  usable inside it: folder tree, upload, Ctrl+V paste, new folder, rename, delete, preview.
- ng-bootstrap needs the component type, so `FileManager` is imported statically by the dialog and ends
  up in a shared chunk instead of only the `/file-manager` route chunk.
- Text-only paste is still left to the browser, so typing/searching inside the dialog is unaffected.
- `post-detail` / `widget-detail` show the button twice: under the `img` input (`#post-img-upload`,
  `#widget-img-upload`) and on the read-only `Image` info row (`#post-img-pick`, `#widget-img-pick`).
  The ids differ because the info card stays rendered in edit mode. There is no form in the read-only
  view, so `openFileManager()` opens edit mode first (`edit()` refills the form from the stored record)
  before writing the picked URL; nothing is sent to the server until `Save`.
- `home-widget-modal` (the widget modal on the Home screen) is itself an ng-bootstrap modal, so the
  File Manager dialog stacks on top of it: `#home-widget-img-upload`. While the dialog is open
  (`fileManagerOpen()` signal) the picker button is disabled and the modal's `Ctrl+S` save shortcut is
  ignored, so browsing files cannot save the widget by accident.

## 7. Verification plan

Server (`agent-server.md` §13, isolated port so a running dev server is not disturbed):

```powershell
cd c:\nodejs\mirrel9\server
node --check system\helper\storage.js; node --check system\controller\api\file.controller.js
$env:PORT='3999'; $p = Start-Process node -ArgumentList 'server.js' -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 4

$token = (Invoke-RestMethod http://localhost:3999/api/v1/auth/login -Method Post -ContentType 'application/json' `
  -Body '{"email":"admin@mirrel9.local","password":"Admin#12345"}').data.token
$h = @{ Authorization = "Bearer $token" }

Invoke-RestMethod http://localhost:3999/api/v1/files/folders -Headers $h              # 200, folder list
Invoke-RestMethod 'http://localhost:3999/api/v1/files?folder=clipboard' -Headers $h   # 200, clipboard files
Invoke-RestMethod http://localhost:3999/api/v1/files/folders -Method Post -Headers $h `
  -ContentType 'application/json' -Body '{"name":"images"}'                           # 201, images created
curl.exe -s -H "Authorization: Bearer $token" -F "folder=images" `
  -F "files=@public/upload/photo.jpg" http://localhost:3999/api/v1/files              # 201, stored entry
Invoke-RestMethod http://localhost:3999/api/v1/files -Method Put -Headers $h `
  -ContentType 'application/json' -Body '{"folder":"images","name":"photo.jpg","newName":"hero.jpg"}'
Invoke-RestMethod http://localhost:3999/api/v1/files -Method Delete -Headers $h `
  -ContentType 'application/json' -Body '{"folder":"images","names":["hero.jpg"]}'

# negative checks
#   401 without the header, 403 with a `user` role token, 404 for ?folder=missing,
#   409 creating "images" twice, 422 for ?folder=../.. and for a .exe upload, 413 for > 10 MB
Stop-Process -Id $p.Id -Force; Remove-Item Env:PORT
```

Also confirm a stored file is publicly reachable: `GET http://localhost:3999/upload/images/<name>` → 200.

Angular:

```powershell
cd c:\nodejs\mirrel9\mirrel9-cms-ng21
npx ng test --watch=false
npm run build
npx prettier --check src/app/core/models/file.model.ts src/app/core/services/file.service.ts `
  src/app/screens/file-manager/file-manager.ts src/app/screens/file-manager/file-manager.html `
  src/app/screens/file-manager/file-manager.spec.ts
```

Manual check with both dev servers running: `/file-manager` lists the real folders, an upload from the
modal lands in `server/public/upload/<folder>`, rename/delete refresh the table, `Copy URL` yields a
URL that opens in the browser.

## 8. Task breakdown (order of work)

1. **Helper + signature:** `system/helper/storage.js`, `system/helper/file-signature.js`.
2. **Middleware:** `uploadFiles` in `system/middleware/upload.middleware.js`.
3. **Validation:** `system/validation/file.validation.js`.
4. **Controller + router:** `system/controller/api/file.controller.js`, `system/router/api/file.router.js`,
   mount in `system/router/api/index.js`.
5. **Clipboard purge:** `removeByFileNames()` in `system/model/clipboard.model.js` (+ call from `remove`).
6. **Server smoke test** (§7) and stop the temporary process.
7. **Server docs:** `server/README.md` + `server/AI-AGENT/agent-server.md` §9.
8. **Angular models/service:** `core/models/file.model.ts`, `core/services/file.service.ts` + spec.
9. **Screen wiring:** `file-manager.ts` / `.html` / `.spec.ts`, remove the dummy data and its comments.
10. **Angular docs + full verification:** `AGENT/AGENT-NG21.md`, `npx ng test --watch=false`, `npm run build`,
    prettier check.

## 9. Risks and notes

- **Path traversal** is the main risk of this feature — mitigated by the two-step validation in §5.1;
  the negative cases (`?folder=../..`, `name=../../x.jpg`, `C:\Windows`) must be part of the smoke
  test, not only the happy path.
- **Memory use:** `multer.memoryStorage()` holds up to 10 × 10 MB per request in RAM. Acceptable for a
  CMS backoffice; switch to `diskStorage` in a temp dir + `fs.rename` if the limit ever grows.
- **`clipboard` folder is listed like any other folder.** Deleting a clipboard image removes the
  `clipboard` row, but any post/widget content that still embeds the old `/upload/clipboard/<uuid>`
  URL will show a broken image (same as deleting any other file that is in use). See §11 question 5.
- **Browser cache:** `express.static(public, { maxAge: '1h' })` — a renamed/deleted file can stay in
  the browser cache for up to an hour. Not a blocker (the file name changes on rename), just expect
  it during manual testing.
- **No schema change** → no migration step for existing installations (`npm run db:setup` keeps
  working untouched).
- **Windows vs Linux:** the name rules already reject `\ : * ? " < > |`, so the same uploads work on
  both. Collision checks are case-insensitive to match Windows semantics.
- **First run:** the sidebar shows `uploads` + `clipboard` (the `images` / `documents` folders from
  the mockup do not exist yet).
- **`delete` with a body** must keep `express.json()` mounted before the API router (it already is,
  `server.js` line 138).
- **Role `user`** can read pages/posts publicly but must get `403` on every `/files` endpoint.

## 10. Out of scope for v1 (follow-ups)

- Zip download of the selection (`downloadSelected()` keeps the "not available yet" info alert) —
  needs a streaming endpoint or a zip dependency (`archiver`), which is not in `package.json` today.
- Move files between folders (drag & drop or a dialog), rename/delete folders.
- Server-side search, pagination/sorting options, thumbnails for images, grid view.
- Optional `file` audit table (`inputBy`, `updateBy`, `inputDate`, `updateDate`, MIME, original
  name) mirroring the `clipboard` pattern — only if upload history is needed later.
- Reference guard: refuse to delete a file that is still embedded in `post.content`/`widget.content`
  (`409`) instead of deleting it silently.
- Making `public/upload/**` runtime uploads git-ignored (today only `clipboard/*` is).

## 11. Open questions (decisions to confirm before coding)

| #   | Question                                                                                   | Recommended answer                                                                            |
| --- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| 1   | Source of truth: filesystem only, or filesystem + a `file` DB table for audit?             | **Filesystem only** (D1): no migration, no drift with files added by FTP/deploy.              |
| 2   | Allowed upload types: exactly the screen list, or also `gif`, `webp`, `doc`, `xls`, `zip`? | **Exactly `jpg, jpeg, png, pdf, docx, xlsx`** (D6) so client and server rules stay identical. |
| 3   | Should the `clipboard` folder appear in the sidebar?                                       | **Yes** — the storage is the source of truth and the UI can then clean pasted images too.     |
| 4   | Ignore runtime uploads in git (`public/upload/**` except checked-in samples)?              | **Yes**, extend `.gitignore` while keeping `photo.jpg` and `clipboard/README.md` tracked.     |
| 5   | Delete a file that is still referenced in post/widget content?                             | **Allow for v1** (hard delete, documented); add the `409` reference guard as a follow-up.     |
| 6   | Resource path: `/api/v1/files` (recommended) or under the existing `/api/v1/uploads`?      | **`/api/v1/files`** (D2) — `/uploads/clipboard` stays the editor-only endpoint.               |

All six recommendations were confirmed and implemented as-is.

## 12. What was built (verification record)

Server (`../server`):

- New: `system/helper/storage.js`, `system/helper/file-signature.js`,
  `system/validation/file.validation.js`, `system/controller/api/file.controller.js`,
  `system/router/api/file.router.js`.
- Changed: `system/middleware/upload.middleware.js` (`uploadFiles`), `system/router/api/index.js`
  (`/files`), `system/model/clipboard.model.js` (`removeByFileNames`), `.gitignore`
  (`public/upload/**` except `photo.jpg` + `clipboard/README.md`), `README.md` and
  `AI-AGENT/agent-server.md` (endpoint tables, repo map, security checklist).
- Smoke test on an isolated `PORT=3999` (process stopped afterwards): folder list, root list,
  create folder (`201`), duplicate folder (`409`), nested folder, two uploads (`201`, second one
  auto-renamed `photo-2.jpg`), rename (`200`), list, delete with a missing name
  (`deleted` + `missing`), static URL `/upload/images/photo.jpg` (`200`), plus the negative cases
  `401` without token, `403` for a `user` role token, `422` for `?folder=../..`, `folder=missing`
  (`404`), `name=..` (`422`), `newName=../../x.jpg` (`422`), `newName=photo.exe` (`422`), unchanged
  rename (`400`), delete with no match (`404`), fake PNG content (`400`), `.exe` upload (`400`),
  file over 10 MB (`413`). A temporary `clipboard` row + file was created and deleted through
  `DELETE /files`: the file was removed and the row count dropped back to `0`.

Angular (`mirrel9-cms-ng21`):

- New: `src/app/core/models/file.model.ts`, `src/app/core/services/file.service.ts` +
  `file.service.spec.ts` (9 specs).
- Changed: `src/app/screens/file-manager/file-manager.{ts,html,spec.ts}` (dummy data removed,
  `FileService` wired, loading/busy state, error alerts/modal messages, paste shortcut with its tip in
  the header; 22 specs), `home.ts` (`Uploads` card endpoint -> `/api/v1/files`), `AGENT/AGENT-NG21.md`
  (tree, `/files` API notes, route table, module-card note).
- `npx ng test --watch=false --include=...file-manager.spec.ts --include=...file.service.spec.ts` ->
  31 passed (22 + 9). (The 5 pre-existing failures in `src/app/screens/home/home.spec.ts` —
  `#home-widget-open` is not in `home.html` — are unrelated to this work.)

### 12.1 File Manager as a modal popup (pick mode)

- New: `src/app/screens/file-manager/file-manager-dialog.{ts,html,css}`,
  `src/app/screens/file-manager/file-manager-modal.service.ts` + `file-manager-modal.service.spec.ts`
  (3 specs: choose -> entry, Close -> `null`, Ctrl+V inside the dialog still uploads).
- Changed: `file-manager.ts` (`pickMode` input, `picked` output, `pick()`, `openChildModal()` replacing
  `modalService.hasOpenModals()` in the paste guard; 23 specs), `file-manager.html` (`Choose` button +
  hidden page title in pick mode), `post-detail.{ts,html}` (`#post-img-upload` under the `img` input
  and `#post-img-pick` on the read-only `Image` row; the latter opens edit mode first; 20 specs),
  `widget-detail.{ts,html}` (`#widget-img-upload`, `#widget-img-pick`; 17 specs),
  `home-widget-modal.{ts,html}` (`#home-widget-img-upload` inside the Home widget modal + the
  `fileManagerOpen()` guard that disables the button and ignores `Ctrl+S` while the dialog is open;
  13 specs), `AGENT/AGENT-NG21.md` (folder tree, route table, "how to add a screen" note).
- Verification: `npx ng test --watch=false` -> 216 passed / 5 failed (221 total; the 5 failures are the
  same pre-existing `home.spec.ts` `#home-widget-open` ones), `npm run build` succeeded,
  `prettier --check` clean for every touched file.
