# AGENT-NG21 — Agent Guide for `mirrel9-cms-ng21`

This guide is for AI coding agents (and developers) working on the **Mirrel9 CMS** frontend in the
`mirrel9-cms-ng21` folder. Read this document before changing any code.

## 1. Project overview

- This app is the **CMS frontend (back office)** for the Express REST API in the sibling folder:
  `../server` (development base URL: `http://localhost:3000/api/v1`).
- Framework: **Angular 21** standalone components, **zoneless** (no `zone.js`), signals-based.
  UI uses **Bootstrap 5.3 CSS** + **ng-bootstrap 20**.
- Code, comments, documentation, and UI copy are written in **English** — English is the primary
  language of this project. Server responses (API messages and validation errors) are English too;
  never add new Indonesian text.
- Existing screens: `login`, `home` (full-screen `<iframe>` preview of the website at
  `http://localhost:3000`; the old dashboard markup — profile + module cards — is still in
  `home.ts` but no longer rendered), `pages` (pages table:
  status toggle, filter, delete + `Add Page` modal `pages/pages-create`) +
  `pages/pages-detail` (edit form as its own screen) + `post/post-list` (table of all posts, links
  into the detail screen, `Add Post` modal `post/post-create`) + `post/post-detail` (post detail with a
  read-only view, an `Edit` mode and the Quill `content` editor), `logout`. Every authenticated screen is
  rendered inside the global `Layout` shell
  (`shared/layout`) which provides the global top navigator (`shared/top-nav`).
- Database & API: MySQL (see `../server/.env`). Demo account shown in `login.html`:
  `admin@mirrel9.local` / `Admin#12345`; the `../mirrel9_db.sql` seed also creates
  `editor@mirrel9.local` (role `editor`).

## 2. Stack & installed versions

| Part                               | Version                                           |
| ---------------------------------- | ------------------------------------------------- |
| Angular (core/common/router/forms) | 21.2.x                                            |
| Angular CLI / `@angular/build`     | 21.2.34                                           |
| TypeScript                         | ~5.9 (`strict`)                                   |
| ng-bootstrap                       | 20.0.0                                            |
| Bootstrap (CSS only)               | 5.3.9                                             |
| Quill + ngx-quill                  | quill 2.0.3 / ngx-quill 30.1.3 (content editor)   |
| `@angular/localize`                | 21.2.28 (required, see §10)                       |
| Unit tests                         | Vitest 4 + jsdom (`@angular/build:unit-test`)     |
| Formatter                          | Prettier (`printWidth: 100`, `singleQuote: true`) |

## 3. Key commands

Run from `mirrel9-cms-ng21/`:

| Purpose                                | Command                                                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Dev server (`http://localhost:4200`)   | `npm start`                                                                                            |
| Production build (type + budget check) | `npm run build`                                                                                        |
| Run unit tests once                    | `npx ng test --watch=false`                                                                            |
| Generate a component (optional)        | `npx ng generate component screens/<name>` (make sure file names stay without the `.component` suffix) |

API server (from `../server/`): `npm run dev` (requires MySQL as configured in `.env`),
`npm run db:setup` to reset the database + seed. Quick API check: `GET http://localhost:3000/api/v1/health`.

> Development uses `src/environments/environment.development.ts` (file replacement in
> `angular.json`); production uses `src/environments/environment.ts`.

## 4. Folder structure

```
src/
  environments/
    environment.ts               # production: apiUrl '/api/v1', siteUrl '/'
    environment.development.ts   # development: apiUrl 'http://localhost:3000/api/v1',
                                 #              siteUrl 'http://localhost:3000/'
  index.html                     # <base href="/">, title "Mirrel9 CMS", lang="id"
  styles.css                     # global styles (Bootstrap CSS is loaded via angular.json)
  app/
    app.ts / app.html / app.css  # root shell: just <router-outlet />
    app.config.ts                # providers: router + HttpClient + authInterceptor
    app.routes.ts                # all routes (lazy loadComponent)
    core/
      models/auth.model.ts       # User, LoginRequest, AuthPayload, ApiResponse<T>, ApiErrorBody
      models/page.model.ts       # Page, PageListQuery/Response/Result, PageRequest
      models/post.model.ts       # Post, PostListQuery/Response/Result (relasi post.pagesId = pages.id)
      models/widget.model.ts     # Widget, WidgetListQuery/Response/Result (relasi widget.pagesId = pages.id)
      models/upload.model.ts     # ClipboardUploadRequest, ClipboardUpload (editor uploads)
      models/file.model.ts       # FileEntry, FileFolder, FileListResult, File*Request/Result (file manager)
      services/auth.service.ts   # login/fetchProfile/logout + saveWebsiteSession/clearWebsiteSession + session signals
      services/site-preview.service.ts # preview URL signals: `url` (src iframe Home) + `currentUrl` (laporan postMessage) -> `URL: ...` di top-nav
      services/page.service.ts   # /pages CRUD + /pages/:id/posts + /pages/:id/widgets + /themes
      services/post.service.ts   # /posts (list/create) + /posts/:id (detail/update post)
      services/widget.service.ts # /widgets/:id (detail/update widget untuk layar edit)
      services/upload.service.ts # /uploads/clipboard (paste gambar editor)
      services/upload.service.spec.ts
      services/file.service.ts   # /files (file manager: folders, list, upload, createFolder, rename, remove, fileUrl)
      services/file.service.spec.ts
      interceptors/auth.interceptor.ts
      guards/auth.guard.ts, guest.guard.ts
      helpers/api-error.ts       # apiErrorMessage(), isUnauthorizedError()
      helpers/date.ts            # formatDateTime() for MySQL "YYYY-MM-DD HH:mm:ss" values
      helpers/navigation.ts      # goBack() = window.history.back(), dipakai semua tombol Back
    shared/
      layout/    layout.ts | layout.html | layout.css | layout.spec.ts
                 # authenticated shell: <app-top-nav /> + <router-outlet />
      top-nav/   top-nav.ts | top-nav.html | top-nav.css | top-nav.spec.ts
                 # global top navigator (brand, module links, URL preview website while on
                 # `/home`, user, logout), sticky at the top
    screens/
      login/   login.ts  | login.html  | login.css  | login.spec.ts
      home/    home.ts   | home.html   | home.css   | home.spec.ts
               # Home = full-screen <iframe> preview of the website (`src` dari
               # `SitePreviewService`, default `environment.siteUrl`; dev `http://localhost:3000`);
               # framing needs `frame-ancestors` from the server (see section 10); the
               # `.home-toolbar` above the iframe holds the `Open widget modal (#22)` button
               home-widget-modal/home-widget-modal.ts | .html | .css | .spec.ts
               # modal content for that button: edits widget #22 — form for title, h1..h6, img,
               # href + Quill `content`; loads `GET /widgets/22` and saves with `PUT /widgets/22`
      file-manager/
               file-manager.ts | file-manager.html | file-manager.css | file-manager.spec.ts
               # upload/media manager (route `/file-manager`) backed by `/api/v1/files`;
               # Ctrl+V pastes an image/file straight into the open folder
               # (FileService, `server/public/upload`): sidebar folder tree, breadcrumb,
               # search, upload / new folder / rename / delete / preview modals; the UI
               # labels the storage root `uploads` and `toApiFolder()`/`toUiFolder()` map
               # it to the API-relative path (`uploads/images` <-> `images`)
               # `pickMode` input + `picked` output let another screen pick a file
               file-manager-dialog.ts | file-manager-dialog.html | file-manager-dialog.css
               # the same panel inside an ng-bootstrap modal (header + `Choose` per row);
               # `modal.close(FileEntry)` on Choose, `dismiss()` on Close/Esc
               file-manager-modal.service.ts | file-manager-modal.service.spec.ts
               # `FileManagerModalService.open(): Promise<FileEntry | null>` — inject it in
               # any screen (`post-detail`, `widget-detail` do), then set the form field to
               # `picked.url` (`/upload/images/banner.jpg`); `null` = closed without choosing
      pages/   pages.ts  | pages.html  | pages.css  | pages.spec.ts
               # list screen (table + filters + status toggle + delete + Add Page modal)
               pages-create/pages-create.ts | pages-create.html | pages-create.css
                            | pages-create.spec.ts
               # modal content for Add Page (Name, parent page, themes, status)
               pages-detail/pages-detail.ts | pages-detail.html | pages-detail.css
                            | pages-detail.spec.ts
               # edit form screen (route `/pages/:id/edit`) + "Posts on this page" +
               # "Widgets on this page" tables; the card headers hold `Add Post`
               # (`#page-posts-add`) and `Add Widget` (`#page-widgets-add`) which open the
               # `PostCreate` / `WidgetCreate` modals with this page as the parent
      post/    post-list/post-list.ts | post-list.html | post-list.css
                            | post-list.spec.ts
               # list screen (route `/posts`): every post with search/status filter +
               # pagination, title links to `/posts/:id`
               post-create/post-create.ts | post-create.html | post-create.css
                            | post-create.spec.ts
               # modal content for Add Post (title, page; Title only when opened from
               # `PagesDetail` via the `POST_CREATE_PAGES_ID` token)
               post-detail/post-detail.ts | post-detail.html | post-detail.css
                            | post-detail.spec.ts
               # post edit form screen (route `/posts/:id`, Quill `content`), opened from
               # the post list and from the post title in the Pages edit table
      widget/  widget-create/widget-create.ts | widget-create.html | widget-create.css
                            | widget-create.spec.ts
               # modal content for Add Widget (Title only; parent page from the
               # `WIDGET_CREATE_PAGES_ID` token)
               widget-detail/widget-detail.ts | widget-detail.html | widget-detail.css
                            | widget-detail.spec.ts
               # widget edit form screen (route `/widgets/:id`, Quill `content`), opened from
               # the widget title in the Pages edit table
      logout/  logout.ts | logout.html | logout.css | logout.spec.ts
```

Placement rules: cross-screen code goes in `src/app/core/`; reusable shell/navigation components go
in `src/app/shared/`; one screen = one folder under `src/app/screens/<name>/`. Screens do **not**
render their own navbar — the global top navigator comes from `shared/layout`.

## 5. Angular 21 coding conventions

- **Everything standalone**: no `NgModule`. List only the directives/components/pipes actually used
  in `imports: [...]` (no legacy NgModule imports).
- **Naming**: files without the `.component` suffix (`login.ts`, `login.html`, `login.css`),
  PascalCase classes (`Login`, `Home`, `Logout`), selector `app-<name>`. Components use
  `templateUrl` and `styleUrl`.
- **Change detection**: always `changeDetection: ChangeDetectionStrategy.OnPush`.
- **State**: `signal()` for local state, `computed()` for derived state; do not use `@Input`/`@Output`
  decorators in new code (use `input()`/`output()` when needed). Use `inject(...)` in fields for
  dependency injection instead of constructor parameters.
- **Visibility**: members used only by the template are `protected readonly`; internal helpers are
  `private`.
- **Teardown**: resources that live outside the view (e.g. the `document` paste listener registered
  in `post-detail.ts`) are released with `inject(DestroyRef).onDestroy(...)`; `OnDestroy` /
  `ngOnDestroy` classes are still unused (the paste listener is additionally detached whenever edit
  mode closes, see `closeEditing()`).
- **Read/edit mode**: screens that show + change a record use an `editing` signal and render the form
  only while it is `true` (the read-only view keeps its own Edit button); see `post-detail`.
- **Back buttons**: every `Back` button is a `<button type="button">` bound to `goBack()` from
  `core/helpers/navigation.ts` (which only calls `window.history.back()`), **never** a `routerLink`
  to a fixed path. One screen can be reached from several lists (`/posts/:id` from `/posts` and
  from `/pages/:id/edit`; `/pages/:id/edit` from `/pages` and from the Page column of `/posts`), so
  "back" must follow where the user came from. The label is always `Back` (no "Back to …" text,
  since the target depends on the history). Components expose the helper as
  `protected readonly goBack = goBack;`. No history (URL typed into a fresh tab) means the button
  is a no-op; the top navigator is still there. `Cancel` is **not** a Back button: `post-detail`'s
  `Cancel` (`#post-cancel`) closes edit mode, and `pages-detail`'s `Cancel` (`#page-cancel`,
  `cancel()`) still navigates to `/pages`.
- **Templates**: use the new control flow (`@if`, `@else if`, `@for (...; track ...)`), not
  `*ngIf`/`*ngFor`. Escape literal `@` characters as `&#64;` (e.g. `admin&#64;mirrel9.local`).
- **Forms**: Reactive Forms (`formBuilder.nonNullable.group(...)`), inline validation with
  `[class.is-invalid]` + `.invalid-feedback`, `async` submit using `firstValueFrom(...)` and a
  `submitting`/`loading` signal, errors shown via `ngb-alert`.
- **HTTP**: all API calls go through services in `core/`; translate errors with
  `apiErrorMessage(error, '<fallback message>')`. Components never add the Authorization header
  manually (handled by `authInterceptor`).
- **Language**: variable/type names, comments, and UI copy in English (legacy Indonesian UI strings
  are translated when the file is touched).
- **Strict TypeScript**: `strict`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`
  (bracket access for index signatures, e.g. `obj['key']`), `noImplicitReturns`, `strictTemplates`.
  Avoid `any`/`$any()` to silence type errors.
- **Formatting**: Prettier with 2 spaces, single quotes, print width 100; HTML files use the
  `angular` parser.

## 6. REST API & authentication

The source of truth for the API contract lives in `../server/system/router/api/` and
`../server/system/controller/api/`. Read the relevant router + controller **before** building a new
feature.

- All endpoints live under `/api/v1` (`../server/system/router/api/index.js`):
  `/health`, `/auth`, `/pages`, `/posts`, `/widgets`, `/themes`, `/cms`, `/uploads`, `/files`.
- `/files` is the file manager on `../server/public/upload` (filesystem is the source of truth,
  no database table; admin/editor only). `GET /files/folders` -> `data: [{ name, path }]` (every
  folder below the root, root excluded); `GET /files?folder=images` -> `data: FileEntry[]` +
  `meta: { folder, total }` (unknown folder `404`); `POST /files` (multipart `files` 1..10 x 10 MB,
  jpg/jpeg/png/pdf/docx/xlsx, plus text part `folder`) -> `201` + the stored entries (collisions
  become `name-2.ext`); `POST /files/folders` `{ folder?, name }` -> `201` `{ name, path }`;
  `PUT /files` `{ folder?, name, newName }` (extension must stay allowed); `DELETE /files`
  `{ folder?, names[] }` with the body -> `data: { deleted, missing }`. `folder` is relative to the
  storage root (`''`/omitted = root) and `FileEntry` is
  `{ name, path, folder, extension, mime, size, modified, url }` with `url = '/upload/<path>'`;
  resolve that URL against the API origin in dev (`FileService.fileUrl()`), because the CMS runs on
  `:4200` while the files are served by `:3000`. Errors: `400`/`404`/`409`/`413`/`422` (see
  `../server/AI-AGENT/agent-server.md` section 9).
- `GET /pages/:id/posts` (`../server/system/router/api/page.router.js`, `pageController.posts`) is
  the 1-to-many relation `pages.id = post.pagesId`: query `page`, `limit` (1-100, default 10),
  `search`, `status` (`0|1|all`), `category`, `usersGroupId`; guests only see `status = 1` posts of
  active/visible pages, logged-in users see every status. Response `data` = `post` rows (each with
  `pageSlug`) + `meta`.
- Response envelope (`../server/system/helper/response.js`):
  - Success: `{ success: true, message, data, meta? }`
  - Failure: `{ success: false, message, errors? }`; for 422 validation errors `errors` contains
    `[{ field, location, message }]`.
- Auth endpoints (`auth.router.js` / `auth.controller.js`):
  - `POST /auth/login` body `{ email, password }` → `data: { token, tokenType: 'Bearer', expiresIn, user }`
  - `POST /auth/register` body `{ name, email, password }` → same payload shape
  - `GET /auth/me` (Bearer) → `data: user`
  - `POST /auth/logout` (Bearer) → `data: null` (stateless JWT; logout = delete the token on the client)
  - `POST /auth/session` (Bearer, `withCredentials: true`) → `data: { user, sessionId }`; stores the
    EJS website session (`req.session.user`) and returns the `mirrel9.sid` cookie. This is the only
    bridge between the CMS JWT and the Express website (`../server`); the website has no login form
  - `DELETE /auth/session` (`withCredentials: true`, no token needed) → clears the website session +
    `mirrel9.sid` cookie (called by the `Logout` screen)
- `user` shape: `{ id, name, email, role: 'admin' | 'editor' | 'user', created_at, updated_at }`.
- `created_at`/`updated_at` are returned by MySQL as `"YYYY-MM-DD HH:mm:ss"` (not ISO 8601);
  normalize by replacing the space with `T` before `new Date()` — see `Home.formatDateTime()` for an
  example.
- Protected endpoints use the `Authorization: Bearer <token>` header (via the `authenticate`
  middleware); server-side roles are restricted with `authorize('admin', 'editor')`.
- The server uses open `cors()`, so the dev server `http://localhost:4200` can call
  `http://localhost:3000` directly (no proxy needed).

### Pages module data notes

- `pages.status` is a **3-state** column (`PageStatus` in `core/models/page.model.ts`):
  `0 = Disable` (404 publicly), `1 = Visible` (public list, navigation, direct URL),
  `2 = Unlisted` (excluded from the public list/navigation/landing page but reachable by direct URL).
  The Pages table shows it as a badge button that cycles `Visible -> Disable -> Unlisted -> Visible`
  via `PUT /pages/:id { status }`; the form select and the status filter offer the same 3 options
  (`?status=0|1|2|all`).
- The Pages table (columns ID, Name, Parent, Themes, Posts, Widgets, Sort, Status, Updated, Actions)
  shows two read-only totals: `Posts` = `page.postsCount` (`post.pagesId = pages.id`) and `Widgets` =
  `page.widgetsCount` (`widget.pagesId = pages.id`, global widgets with `pagesId IS NULL` are not
  counted). Both come from the server in the `GET /pages` rows (`page.model.findAll` adds them as
  correlated subqueries), so the screen makes no extra request; `0` renders muted and a missing field
  falls back to `0`. `Page.postsCount`/`widgetsCount` are optional in `core/models/page.model.ts`
  because `GET /pages/:id`, `POST /pages`, and `PUT /pages/:id` do not return them.
- `pages.presence` still exists on the server (public web views require `presence = 1`) and stays in
  `Page`/`PageRequest`, but the Pages screen never displays it nor sends it in `POST`/`PUT`: the
  server keeps its default (`1` on create) or the stored value (`PUT` without `presence`). It is only
  sent as a **filter**: every list request from the CMS (`Pages.loadPages()`,
  `Pages.loadAllPages()` for the parent name column, `PagesCreate.loadParents()` for the parent
  select inside the Add Page modal, and `PagesDetail.loadParents()` for the parent select in the
  edit form) adds `presence=1`.
- `DELETE /pages/:id` is a **soft delete**: the server keeps the row, sets `presence = 0` and renames
  `slug` to `delete-<id>-<YYYYMMDDHHmmss>` (server local time; no `:` because the slug pattern only
  allows letters, digits, spaces, `-`, `_`). The page therefore disappears from the public site,
  navigation, public list and `GET /pages/:id` for guests, and it leaves the CMS table only because
  those queries send `presence=1` (without the filter an authenticated `GET /pages` still returns the
  row). The original slug is free again, so a new page may reuse it. The table's Delete button still
  calls `PageService.remove(id)` and reloads the list; a logged-in client can restore a deleted row
  with `PUT /pages/:id { presence: 1 }` (plus a new `slug`).
- `ilock = 1` disables the status toggle, Edit, and Delete in the table (the API answers `423`);
  the row keeps its `Locked` badge. `PageService.lock()`/`unlock()` remain available even though the
  table has no Lock/Unlock button at the moment. Opening `/pages/:id/edit` for a locked page shows
  a warning and disables Save.
- `Add Page` opens a **modal** (`NgbModal.open(PagesCreate, { centered: true, ariaLabelledBy:
'pages-create-title' })`) instead of a separate route; there is no `/pages/new` route anymore.
  The modal content `PagesCreate` only asks for the simple fields: `Name*` (required, max 250),
  `Parent page` (select from `GET /pages?limit=100&presence=1`, `0` = root), `Themes`, and `Status`
  (Visible/Disable/Unlisted). `Themes` is a **select** fed by `GET /themes`
  (`PageService.themes()`): the endpoint (admin/editor, Bearer or session) lists the top-level
  `server/themes/view/<name>.ejs` files without the extension, sorted (`about`, `home`, `pages`,
  `posts`); the first option `- Default (pages.ejs) -` sends an empty `themes` (server default
  template). If `GET /themes` fails the request is ignored, the select keeps only the Default
  option, and the form still works. Its `POST /pages` body contains **exactly** those four
  fields; the server fills the rest with defaults (slug/url from the name, sorting `999`,
  landingPage `0`, presence `1`). On success the modal calls `activeModal.close(created)` and `Pages.openCreate()`
  shows `Page "<name>" created.` then reloads the list; on failure the API error is shown inside the
  modal (alert) and the modal stays open; `Cancel`/`X`/Esc/backdrop call `activeModal.dismiss()`
  (`ref.result` rejects), so the list changes nothing.
- `Edit` navigates to `/pages/:id/edit`, handled by `PagesDetail` (edit only). The form is filled
  from `GET /pages/:id` (`PageService.detail()`); the parent page select uses `GET /pages?limit=100`
  and excludes the page being edited; `Themes` is the same `GET /themes` select as in the create
  modal but keeps the stored `page.themes` value as an extra option when it is not in the list
  (e.g. legacy `default`), so the current value is never lost. Angular 21's
  `SelectControlValueAccessor` re-applies the control value after async options render, so the
  loaded page's selections (parent + themes) stay selected. After a successful `PUT` the detail
  screen navigates back to `/pages` passing the result message through the router navigation state
  (`router.navigate(['/pages'], { state: { pagesMessage } })`), which `Pages` reads in its
  constructor via `router.currentNavigation()?.extras.state` and shows as the success alert.
  `Cancel` (`#page-cancel`, `cancel()`) returns to the list without a message; `Back` (`#page-back`)
  is a `<button>` calling `history.back()` (§5), so from `/posts` it returns to `/posts`.
- The edit screen (`PagesDetail`) also shows a **"Posts on this page"** table below the form:
  rows come from `GET /pages/:id/posts` (`PageService.posts(id, { page, limit: 10 })`), the
  server-side relation `post.pagesId = pages.id` (the server forces `pagesId` from the path, so the
  query can never widen it). As a logged-in user the list contains **every** status (Published `1`
  and Draft `0`; `status` is only sent when filtered as `'0'|'1'|'all'`). Columns: ID, Title (with
  `/slug`), Category, Sort, Status badge, Published (via `formatDateTime` from
  `core/helpers/date.ts`). It has its own `postsLoading`/`postsError` signals + a `Reload` button
  (`#page-posts-reload`), an empty message (`This page has no posts yet.`), and `ngb-pagination`
  (10 rows/page, `#page-posts-table`). Its header also has an `Add Post` button
  (`#page-posts-add`) that opens the `PostCreate` modal (same modal as on `/posts`) with
  `injector: this.pageIdInjector(POST_CREATE_PAGES_ID, pageId)`, so the modal hides its Page select
  and only asks for `Title*`; the POST body is `{ title, pagesId }` and the server fills slug/status/
  sorting/publishedDate. On success the table reloads and the page shows the success alert
  `Post "<title>" created.` (`successMessage` signal). A failing posts request only shows an alert inside that
  card and never blocks the edit form.
- Below that card the same screen shows a **"Widgets on this page"** table (no route change):
  rows come from `GET /pages/:id/widgets` (`PageService.widgets(id, { page, limit: 10 })`,
  contract `core/models/widget.model.ts`), the server-side relation `widget.pagesId = pages.id`.
  The server forces `pagesId` from the path and matches it exactly, so **global** widgets
  (`widget.pagesId IS NULL`) never appear here. As a logged-in user the list contains every status
  (`1` = Active, `0` = Inactive badge; `status` is only sent when filtered as `'0'|'1'|'all'`).
  Columns: ID, Category, Title (with `href` underneath when set), Sort, Status badge, Published
  (via `formatDateTime`). It has its own `widgetsLoading`/`widgetsError` signals, a `Reload`
  button (`#page-widgets-reload`), an empty message (`This page has no widgets yet.`), and
  `ngb-pagination` (10 rows/page, `#page-widgets-table`). A failing widgets request only shows an
  alert inside that card and never blocks the edit form. The widget **title** is a `routerLink` to
  `/widgets/:id` (`#page-widget-<id>`), handled by `WidgetDetail` (`screens/widget/widget-detail/`).
  The widget card header has an `Add Widget` button (`#page-widgets-add`) that opens the
  `WidgetCreate` modal (`screens/widget/widget-create/`) with
  `injector: this.pageIdInjector(WIDGET_CREATE_PAGES_ID, pageId)`. `WidgetCreate` only asks for
  `Title*` (required, max 250) and posts `{ title, category: title, pagesId }`: `category` is
  mandatory on the server (`POST /widgets`), so the title doubles as the category, while
  `h1` = title, `sorting` 999, `status` 1, `publishedDate` now, and `href`/`content`/`img` empty come
  from the server defaults. On success the widget table reloads and the page shows
  `Widget "<title>" created.`; on failure the API error is shown inside the modal and it stays
  open; `Cancel`/`X`/Esc/backdrop dismiss (`ref.result` rejects) without changing anything.
- `WidgetDetail` (`/widgets/:id`) mirrors `post-detail` for the `widget` table. It loads
  `GET /widgets/:id` (`WidgetService.detail()`; admin/editor only, so the screen relies on the
  Bearer token from `authInterceptor`) and opens **read-only** (`h1` `Widget Detail`) with an info
  card (status badge `Active`/`Inactive`, category badge, page link `#widget-page-link` to
  `/pages/:pagesId/edit` — `Global widget` when `pagesId` is `NULL`/0, `href`, sort order, published
  date, image) plus an `Edit` button (`#widget-edit`). `Edit` switches to `Edit Widget` and renders
  the "Widget fields" card (`#widget-form`, only in edit mode) with the fields accepted by
  `PUT /widgets/:id` (`WidgetService.update()`, body `WidgetUpdateRequest`): `category` (required,
  max 250), `title`, `href`, `img`, `publishedDate` (`ngbDatepicker` `container="body"` + separate
  `type="time"` control; an empty date omits `publishedDate` from the body), `h1`..`h6`, and
  `content`. `pagesId`, `sorting`, and `status` are never sent so the stored values survive. `Save`
  (`#widget-save`) shows `Widget "<title or category>" updated.` (`#widget-saved`) and closes edit
  mode; `Ctrl+S`/`Cmd+S` saves the same way (document-level capture `keydown` listener, same rules
  as `post-detail`), the floating action bar shows the `Press Ctrl + S to save` hint, `Reset`
  (`#widget-reset`) refills the form, and `Cancel` (`#widget-cancel`) discards the edits without a
  request. Preview cards: "Headings preview" (`#widget-headings`) and "Content preview"
  (`#widget-content-preview`; empty → `This widget has no content yet.`). `Back` (`#widget-back`)
  calls `history.back()`; a non-numeric `:id` shows `Invalid widget id "<raw>".`
- `content` on `WidgetDetail` is the same Quill editor as `post-detail` (identical
  `QUILL_FORMATS`/toolbar, `.widget-editor-wrap`/`quill-editor.widget-editor` full-width CSS).
  Clipboard images are uploaded with `tableName=widget`, `tableField=content`,
  `tableId=widget.id` (the server's `/uploads/clipboard` accepts `widget`), so a pasted screenshot
  becomes `/upload/clipboard/<uuid>.<ext>` before the PUT. The `/widgets` module card in `home.ts`
  is still a placeholder: there is no widget list screen (widgets are reached per page).
- `/posts` (`PostList`, `screens/post/post-list/`) is the **all-posts** list, opened from the top
  navigator (`Posts`) and the `Posts` module card in `home.ts`. Rows come from `GET /posts`
  (`PostService.list({ page, limit: 10, search, status })`), i.e. every post of every page. The route
  is `optionalAuthenticate`: a logged-in CMS user sees Published + Draft, and `status: 'all'` sends no
  `status` param at all; `search` matches `title` or `slug`. Columns: ID, Title (link `#post-<id>` to
  `/posts/:id` with the canonical `/<pageSlug>/<slug>` path underneath), Category, Page (link
  `#post-page-<id>` to `/pages/:pagesId/edit`, `-` when `pagesId = 0`), Sort, Status badge
  (`Published`/`Draft`), Published (`formatDateTime`), Actions (`Open`, `#post-open-<id>`, same
  `/posts/:id` detail). The card header holds the search box (`#post-search`) + status select
  (`#post-status-filter`: All/Published/Draft) + `Search`/`Reset`; `ngb-pagination` pages through 10
  rows at a time and the footer shows `Showing x-y of n posts`. A failing request shows an alert above
  the table and an empty table message. The endpoint still returns `content` for every row
  (`postModel.findAll`), so the list does not render `content`.
- `Add Post` on `/posts` opens a **modal** (`NgbModal.open(PostCreate, { centered: true,
ariaLabelledBy: 'post-create-heading' })`) like `Add Page`; there is no `/posts/new` route. The modal
  content `PostCreate` only asks for two fields: `Title*` (required, max 250) and `Page` (select from
  `GET /pages?limit=100&presence=1`; first option `- No page -` sends `pagesId` 0). When the opener
  provides the optional `POST_CREATE_PAGES_ID` token (that is what `PagesDetail` does), the Page
  select is hidden, no page list is requested, and the locked page id is the `pagesId` sent. Its `POST /posts`
  body contains **exactly** those two fields; the server fills the rest with defaults (unique `slug`
  from the title, `status` 1 Published, `sorting` 999, `publishedDate` now, empty
  `content`/`h1`..`h6`/`img`). If the page options fail to load the request is ignored, the select
  keeps only `- No page -`, and the form still works. On success the modal calls
  `activeModal.close(created)` and `PostList.openCreate()` shows `Post "<title>" created.` (success
  alert above the table) then reloads the list; on failure the API error is shown inside the modal
  (alert) and the modal stays open; `Cancel`/`X`/Esc/backdrop call `activeModal.dismiss()`
  (`ref.result` rejects), so the list changes nothing.
- The post **title** in that table is a `routerLink` to `/posts/:id` (`#page-post-<id>`), handled by
  the `PostDetail` screen (`screens/post/post-detail/`, outside the `pages` folder); the `/posts` list
  opens the same screen. It loads
  `GET /posts/:id` (`PostService.detail()`). Because the route is `optionalAuthenticate`, a
  logged-in CMS user sees draft + published posts; guests get 404 for drafts. The screen has a
  **read-only view and an edit mode** (`editing` signal, `false` after load): it opens read-only
  (`h1` `Post Detail`) with the post info card (status badge, slug, public path
  `/<pageSlug>/<slug>`, sort, published date, page link `/pages/:pagesId/edit`, image) and an `Edit`
  button (`#post-edit`, hidden while editing). `Edit` switches to `Edit Post` and renders the "Post
  fields" card (`#post-form`), which only exists in edit mode. The form holds the fields accepted by
  `PUT /posts/:id` (`PostService.update()`, body `PostUpdateRequest`): `title` (required, max 250),
  `category`, `img`, `publishedDate` (`ngbDatepicker` with `container="body"` + a separate
  `type="time"` control so the MySQL time part survives; an empty date omits `publishedDate` from the
  body), `h1`..`h6`, and `content`. `slug`/`status`/`sorting`/`pagesId` are never sent so the stored
  values survive. `Save` (`#post-save`) shows `Post "<title>" updated.` (`#post-saved`) and **closes
  edit mode** back to the read-only view; `Ctrl+S` (Windows/Linux) / `Cmd+S` (macOS) saves the same
  way: a capture-phase `keydown` listener on `document` (attached in the constructor, removed through
  `DestroyRef`) only acts while `editing()`, calls `preventDefault()` so the browser "Save Page"/"Save
  As" dialog never opens, ignores `Shift`/`Alt` combos, skips a second press while `submitting()`, and
  runs the same `submit()` flow as the button (an invalid form just marks the fields touched). The
  floating action bar shows a `Press Ctrl + S to save` hint next to the buttons, and `#post-save`
  carries `title="Save (Ctrl + S)"` plus `aria-keyshortcuts`; `Reset` (`#post-reset`) refills the form from the stored post
  and stays in edit mode; `Cancel` (`#post-cancel`) discards the edits and closes edit mode without a
  request. `Edit`/`Cancel`/`Reload` refill the form from the stored post, so edit mode always starts
  from server data; a failed save keeps edit mode open with the typed values. Those three buttons sit
  in a **floating `fixed` bar at the bottom of the viewport** (`.post-actions` in `post-detail.css`)
  so they stay reachable while the long form is scrolled: the bar is still inside `<form>` (so `Save`
  keeps working as `type="submit"`), uses `z-index: 1020` (below the sticky top-nav 1030 and the
  modal/backdrop 1050+), and `<main>` renders a `.post-actions-spacer` while editing so the last card
  is not covered by the bar. `Reload` (`#post-reload`)
  also closes edit mode. The PUT response replaces the post on screen because the server sanitises
  `content` (`cleanHtml`). Preview cards: "Headings preview"
  (`#post-headings`, only filled headings) and "Content preview" (`#post-content-preview`, saved
  server-sanitised HTML through `[innerHTML]`; empty → `This post has no content yet.`). `Back`
  (`#post-back`, a `<button>`) calls `history.back()` (§5), so it returns to whichever screen opened
  the post (`/posts` or `/pages/:id/edit`) and no longer depends on `pagesId`; a non-numeric `:id`
  shows `Invalid post id "<raw>".`
- `content` is edited with **Quill** (`ngx-quill`, loaded as its own lazy chunk, fetched on the first
  `Edit` click because the editor only exists in edit mode): `<quill-editor>`
  bound through `formControlName="content"` with `theme="snow"`, `[modules]`/`[formats]` from
  `post-detail.ts` and `defaultEmptyValue=""`. The editor sits in a `.post-editor-wrap` div and
  `post-detail.css` forces `quill-editor.post-editor` to `display: block; width: 100%` (ngx-quill's
  host style is `display: inline-block` without a width, so the toolbar and `.ql-editor` used to
  shrink to the content), with `.ql-toolbar`/`.ql-container` also `width: 100%`, so the editor fills
  the form column. The form always receives the semantic HTML from
  `getSemanticHTML()`; toolbar formats are limited to the tags `cleanHtml()`
  (`../server/system/helper/sanitize.js`) keeps — `bold/italic/underline/strike`, `h1`..`h6`,
  ordered/bullet list, `blockquote`, `code`/`code-block`, `link`, `image` — because
  color/align/font/script/video/formula/checklist produce markup the server strips. The image button
  asks for a URL (`http(s)://...` or `/upload/...`, like `../server/system/public/js/cms-editor.js`);
  `data:`/`blob:` sources are rejected since `cleanHtml()` removes them. **Clipboard images are
  uploaded** through `UploadService.uploadClipboardImage()` (`POST /api/v1/uploads/clipboard`,
  multipart `image` + `tableName=post`, `tableField=content`, `tableId=post.id`, max 5 MB
  PNG/JPEG/GIF/WebP, admin/editor only; the Bearer token comes from `authInterceptor`). The paste
  handler is a capture-phase `paste` listener on `document` attached in `onEditorCreated()` (like
  `cms-editor.js`), removed through `DestroyRef` and by `closeEditing()` when edit mode closes;
  binary image pastes (`clipboardData.items`/`files`)
  are `preventDefault()`-ed, uploaded one by one and inserted with
  `insertEmbed(index, 'image', url, 'user')`, while rich HTML pastes carrying `data:`/`blob:` images
  have their `src` replaced in the delta (`updateContents`) once the image is uploaded.
  `uploadingImages` blocks a second paste while
  a batch runs; success shows `#post-upload-status` under the editor, failure goes to the alert via
  `apiErrorMessage()`.

### Frontend auth flow

- `AuthService` (`core/services/auth.service.ts`) is the single owner of session state:
  - signals `user`, `token`, `isAuthenticated` (computed);
  - the session is stored in `localStorage` under key `mirrel9.cms.session` as `{ token, user }`
    and validated when read (corrupted data is ignored);
  - `login()` stores the session, `fetchProfile()` (GET `/auth/me`) refreshes the user, `logout()`
    calls the API and then `finalize` → `clearSession()`, and `clearSession()` can also be called
    manually;
  - `saveWebsiteSession()` (`POST /auth/session`, `withCredentials: true`, fire-and-forget, errors
    swallowed) is called by `Login` right after a successful `login()`; `clearWebsiteSession()`
    (`DELETE /auth/session`, `withCredentials: true`, errors swallowed) is awaited by `Logout`
    before navigating. Both only keep the EJS website (`../server`, `req.session.user` +
    cookie `mirrel9.sid`) in sync: a failure there never breaks the CMS login/logout.
- `authInterceptor` (`core/interceptors/auth.interceptor.ts`):
  - attaches `Authorization: Bearer <token>` to requests whose URL starts with `environment.apiUrl`
    (except `/auth/login`);
  - on **401** responses other than login/logout/`/auth/session` → `clearSession()` + redirect to
    `/login?expired=1` (the website session bridge must not log the user out of the CMS).
- Guards:
  - `authGuard` for private routes → redirects to `/login?redirect=<url>`;
  - `guestGuard` for `/login` → already authenticated users are sent to `/home`.
- Query params understood by `Login`: `redirect` (post-login target; internal paths only, must
  start with `/` and not `//`), `expired` (session ended), `loggedOut` (after logout).
- New modules just use `HttpClient` through a service; the token header and 401 handling are
  automatic.

## 7. Current routes (`src/app/app.routes.ts`)

| Path                     | Component      | Guard        | Notes                                                                                                                                                                                                                                                                     |
| ------------------------ | -------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `''`                     | —              | —            | redirects to `/home`                                                                                                                                                                                                                                                      |
| `login`                  | `Login`        | `guestGuard` | login form (no top navigator)                                                                                                                                                                                                                                             |
| `logout`                 | `Logout`       | —            | calls the logout API then redirects to `/login?loggedOut=1` (no top navigator)                                                                                                                                                                                            |
| `''` (layout)            | `Layout`       | `authGuard`  | authenticated shell: global `<app-top-nav />` + `<router-outlet />`                                                                                                                                                                                                       |
| `home` (child)           | `Home`         | via parent   | user profile + CMS module placeholders                                                                                                                                                                                                                                    |
| `pages` (child)          | `Pages`        | via parent   | pages table: search/status filter, 3-state toggle, delete, `Add Page` modal (`PagesCreate`)                                                                                                                                                                               |
| `pages/:id/edit` (child) | `PagesDetail`  | via parent   | edit-page form (`Edit` button), loads `GET /pages/:id`                                                                                                                                                                                                                    |
| `posts` (child)          | `PostList`     | via parent   | posts table: search/status filter, pagination, `Add Post` modal (`PostCreate`), title link to `/posts/:id`                                                                                                                                                                |
| `posts/:id` (child)      | `PostDetail`   | via parent   | post detail (`Open`/title link from `/posts`), loads `GET /posts/:id`                                                                                                                                                                                                     |
| `file-manager` (child)   | `FileManager`  | via parent   | media manager on `/api/v1/files` (`server/public/upload`): folder tree + breadcrumb, search, upload/new folder/rename/delete/preview modals, `Copy URL`, Ctrl+V paste uploads into the open folder; also openable as a modal popup anywhere via `FileManagerModalService` |
| `widgets/:id` (child)    | `WidgetDetail` | via parent   | widget detail/edit (title link in `/pages/:id/edit`), loads `GET /widgets/:id`                                                                                                                                                                                            |
| `**`                     | —              | —            | redirects to `/home`                                                                                                                                                                                                                                                      |

All routes use lazy `loadComponent` and `title: '<Name> | Mirrel9 CMS'`. Private pages are children
of the layout route (`path: ''`), so `canActivate: [authGuard]` on the parent protects every child
and every child automatically gets the global top navigator. Screens outside the layout (`login`,
`logout`) stay bare.

## 8. Testing

- Command: `npx ng test --watch=false` (Vitest + jsdom, globals enabled: `describe`, `it`, `expect`, `vi`).
- `tsconfig.spec.json` includes `src/**/*.spec.ts` with types `vitest/globals`; no need to import
  `describe/it/expect`.
- Patterns used in this repo:
  - **Services/HTTP**: `provideHttpClient()` + `provideHttpClientTesting()`, `HttpTestingController`
    (`expectOne`, `flush`, and `verify()` in `afterEach`).
  - **Components with `ActivatedRoute`**: `RouterTestingHarness`
    (`await harness.navigateByUrl('/login', Login)`), grab the DOM via
    `harness.routeDebugElement.nativeElement`, send input with `dispatchEvent(new Event('input'))`,
    and submit with `dispatchEvent(new Event('submit'))` on the `<form>`.
  - **Async navigation**: `await harness.fixture.whenStable()` then
    `await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/home'))`.
  - **Back buttons**: they call `window.history.back()`, so stub it first —
    `const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {})`, click the
    button, `expect(backSpy).toHaveBeenCalledTimes(1)`, then `backSpy.mockRestore()`. Without the stub
    the click would really pop the jsdom history and could navigate the harness away.
  - **Auth**: `localStorage.clear()` in `beforeEach`/`afterEach`; seed a session with
    `localStorage.setItem('mirrel9.cms.session', JSON.stringify({ token, user }))` **before**
    `TestBed.inject(AuthService)` so the session is read when the service is created.
  - **Website session bridge**: a successful login fires `POST /auth/session` and `Logout` fires
    `DELETE /auth/session` (both `withCredentials: true`), so those specs must `expectOne` and flush
    that request after `await harness.fixture.whenStable()` or `httpMock.verify()` fails.
  - **Guards**: `TestBed.runInInjectionContext(() => authGuard(route, state))`, then compare
    `router.serializeUrl(result as UrlTree)` when the result is a `UrlTree`.
  - **Modals (ng-bootstrap)**: set `TestBed.inject(NgbModalConfig).animation = false` in `beforeEach`
    so open/close is synchronous; the modal markup lives in `document.body` **outside** the fixture
    (`document.querySelector('ngb-modal-window')`), so `settle()` also calls
    `TestBed.inject(ApplicationRef).tick()` and tests must remove leftovers in `afterEach`
    (`document.querySelectorAll('ngb-modal-window, ngb-modal-backdrop').forEach(el => el.remove())`).
    A modal content component can also be tested standalone by providing a stub
    `{ provide: NgbActiveModal, useValue: { close: vi.fn(), dismiss: vi.fn() } }`.
  - **Modal data**: `@ng-bootstrap/ng-bootstrap` v20 has **no** `inputs` option on `NgbModalOptions`,
    so data is passed with `injector: Injector.create({ providers: [{ provide: TOKEN, useValue }],
parent: this.injector })` and read inside the modal with `inject(TOKEN)` (see
    `POST_CREATE_PAGES_ID` / `WIDGET_CREATE_PAGES_ID`). In standalone specs, provide the token in
    `TestBed.configureTestingModule` (after `TestBed.resetTestingModule()` when only one test needs it).
- Every new feature must have at least a happy-path and an error-path spec, with a clean
  `httpMock.verify()`.

## 9. How to add a new screen/module

1. Create the folder `src/app/screens/<name>/` containing `<name>.ts`, `<name>.html`, `<name>.css`
   (and `<name>.spec.ts`).
2. Declare the standalone component: `selector: 'app-<name>'`, `templateUrl`, `styleUrl`,
   `changeDetection: ChangeDetectionStrategy.OnPush`, and only the `imports` you need (e.g.
   `ReactiveFormsModule`, `RouterLink`, `NgbAlert`).
3. Add the route as a child of the layout route in `app.routes.ts` (the parent already applies
   `authGuard` and the global top navigator) with a `title` and lazy `loadComponent`.
4. Put response types in `core/models/` and API calls in `core/services/` (follow the `AuthService`
   pattern); do not scatter direct `HttpClient` usage across many components.
5. Handle errors with `apiErrorMessage(error, '<fallback>')`; use signals for loading/submitting
   state; use `firstValueFrom` for one-shot requests.
6. Add the new screen to the global top navigator (`navItems` in `shared/top-nav/top-nav.ts`) and to
   the module cards in `home.ts` (`/widgets` is still a placeholder; `Uploads` links to
   `/file-manager`). Detail
   screens opened from a list (like `pages-detail` at `/pages/:id/edit`) and modal contents (like
   `pages-create` or `post-create`) do not need their own nav entry.
7. Write specs (happy path + error path), then run `npx ng test --watch=false` and `npm run build`.
8. If the module requires specific roles, check `auth.user()?.role` (or add a dedicated guard) to
   match the server's `authorize(...)` rules.

**File / image fields:** any screen can offer the File Manager as a modal popup instead of only a
text input. Inject `FileManagerModalService` (from `screens/file-manager/`), call
`await open()`, and write `picked.url` (`/upload/images/banner.jpg`) into the form control when a
file was chosen (`null` = closed without choosing, keep the current value). Working examples:
`post-detail` (`#post-img-upload` under the form input, `#post-img-pick` on the read-only `Image`
info row) and `widget-detail` (`#widget-img-upload`, `#widget-img-pick`). There is no form in the
read-only view, so `openFileManager()` opens edit mode first (`edit()` refills the form from the
stored record) before writing the picked URL — the change is only sent to the server on Save.
`home-widget-modal` (`#home-widget-img-upload`) is itself opened through `NgbModal`, so the dialog
stacks on top of it; that modal also ignores its `Ctrl+S` shortcut while the dialog is open
(`fileManagerOpen()`), so browsing files cannot save the widget by accident.

## 10. Pitfalls & important notes

- **`$localize` / ng-bootstrap**: ng-bootstrap components (e.g. `NgbAlert`) rely on `$localize`.
  Never remove `"polyfills": ["@angular/localize/init"]` from `angular.json` or the
  `@angular/localize` dependency; without them runtime/tests fail with `$localize is not defined`.
- **Bootstrap / Quill CSS**: only CSS is loaded via `angular.json`, in this order:
  `bootstrap.min.css`, `quill/dist/quill.snow.css` (theme for the post `content` editor), then
  `src/styles.css`. Do not add `bootstrap.bundle.js`; interactions are handled by ng-bootstrap. The
  Quill theme is global (not imported in `post-detail.css`) because ~24 kB would blow the
  `anyComponentStyle` budget.
- **Sticky top navigator**: `shared/top-nav/top-nav.css` pins `:host` with
  `position: sticky; top: 0; z-index: 1030` instead of Bootstrap `fixed-top`, so the navbar stays
  in the document flow: content below is never covered (even when the links wrap on small screens,
  where the navbar gets taller)
  and no compensating padding is needed in `layout.css`. It works because no ancestor (`layout`,
  `app-root`, `body`) sets `overflow` — all screens scroll the viewport (`:host { display: block }`
  top-level elements, `layout` is `min-height: 100dvh`). If a screen ever adds its own scroll
  container, the navigator stops sticking over that container.
- **Home iframe preview**: `home.html` embeds the website (dev: `http://localhost:3000`, the sibling
  Express server) with `<iframe #siteFrame class="site-frame" [src]="siteUrl()" (load)="onFrameLoad()"
allow="fullscreen; clipboard-write" allowfullscreen>`. The `src` comes from
  `SitePreviewService.url()` (`core/services/site-preview.service.ts`, a signal whose default is
  `environment.siteUrl`; `setUrl()` lets another screen point the preview at a page). Because `[src]`
  on an `<iframe>` is sanitized in `SecurityContext.RESOURCE_URL`, `Home.siteUrl()` wraps the value in
  `DomSanitizer.bypassSecurityTrustResourceUrl(...)`; a plain URL string would be rejected.
  **Dynamic `URL: ...` in the top navigator**: a cross-origin iframe cannot be read through
  `contentWindow.location`, so the website reports its own URL with `postMessage`
  (the preview bridge part of `server/system/public/js/cms-editor.js`, printed by the login-only
  `system/view/admin/partials/cms-footer.ejs` through `cmsFooter`, so it loads only for a
  logged-in website session): `{ type: 'mirrel9:preview-url', url: location.href }`
  when the page is ready, after
  `history.pushState`/`replaceState`/`popstate`/`hashchange`, and in answer to
  `{ type: 'mirrel9:preview-url-request' }` (which `onFrameLoad()` sends after the iframe `load` event).
  `Home.onPreviewMessage` (added to `window` in `ngOnInit`, removed via `DestroyRef`) accepts a message
  only when `event.origin === resolvePreviewOrigin()` (origin of `environment.siteUrl`) **and**
  `event.source === iframe.contentWindow`, then stores the URL with
  `SitePreviewService.reportUrl(url)`. `reportUrl(null)` on Home init and inside `setUrl()` clears the
  stale value. The top navigator prints `SitePreviewService.currentUrl()` (`reportedUrl ?? url`, i.e.
  the reported page or, until then, the configured preview URL) only while the active route is `/home`
  (the route is tracked with `NavigationEnd` → `toSignal`). `reportUrl()` never touches `url()`, so the
  iframe `src` stays put while the visitor navigates inside the iframe — the page is not reloaded.
  **Preview reload after a save**: `SitePreviewService.reload()` only bumps `reloadCount`
  (a signal; `url()`/`currentUrl()` are untouched). `Home.siteUrl()` is a `computed()` that reads
  `reloadCount()` **and** `url()`, then reads the reload target with
  `untracked(() => preview.currentUrl())`: every `reload()` yields a new `bypassSecurityTrustResourceUrl()`
  instance, so Angular assigns `iframe.src` again with the same-URL string and the browser reloads the
  iframe at the page currently shown (the reported URL, or `url()` when nothing was reported).
  Because `currentUrl()` is untracked, a navigation report (`reportUrl()`) never re-runs the computed
  and never reloads the iframe. Specs observe a reload with
  `vi.spyOn(HTMLIFrameElement.prototype, 'src', 'set')` (jsdom defines `src` as a configurable
  accessor on the prototype); the `src` attribute value alone cannot tell a reload apart.
  Without the bridge script the label falls back to `environment.siteUrl`, so a template that skips
  `partials/head.ejs` shows a static URL.
  **Widget modal opened from the iframe**: the login-only widget card "Edit" button printed by
  `server/themes/view/pages.ejs` from `widgets[].action` (stamped by the system helper
  `widgetActionHtml(id)` in `server/system/helper/editor.js` via `context.getWidget(...)`
  (the login-only Add Widget bar is `widgetAddActionHtml(category, login)` in the same helper);
  `[data-mirrel-action="edit-widget"]`,
  `data-mirrel-widget-id`, plus the older `data-mirrel-widget-data="{id:'22', table:'widget'}"`) is
  handled by one delegated click listener in the preview bridge part of `cms-editor.js`, which posts
  `{ type: 'mirrel9:open-widget-request', id: <widget id> }` (`WIDGET_OPEN_REQUEST_MESSAGE` in
  `site-preview.service.ts`, payload read with `readPreviewWidgetIdMessage()`) to the parent. The same
  `Home.onPreviewMessage` listener (origin + `event.source` validation) calls
  `openWidgetModal(id)` for that message, so the modal opens with the clicked widget id instead of the
  sample `22`; `openWidgetModal()` returns early while `NgbModal.hasOpenModals()` is true so repeated
  clicks never stack modals. The id is validated as a positive safe integer, so a malformed/foreign
  message opens nothing. Saving in the modal still goes through `SitePreviewService.reload()`, which
  reloads the iframe page.
  The height is full-screen via flexbox, not `height: 100vh`: `home.css` sets
  `:host { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0 }` so the screen
  fills the leftover height of the `Layout` column (`min-height: 100dvh`, top navigator above) and
  `.site-frame` grows with `flex: 1 1 auto; border: 0`. Cross-origin framing only works because
  `server/server.js` turns off helmet `frameguard` (no `X-Frame-Options: SAMEORIGIN`) and controls
  `Content-Security-Policy: frame-ancestors` through `FRAME_ANCESTORS` in `server/.env` (`*` = no CSP
  header, any origin may frame it; otherwise the origin allowlist); without it the browser blocks the
  iframe ("refused to connect" / `X-Frame-Options` in the console). When the CMS itself runs inside a
  cross-site iframe, the server login session only survives with `SESSION_COOKIE_SAMESITE=none` over
  HTTPS (see `server/AI-AGENT/agent-server.md`).
- **Widget modal from Home** (`screens/home/home-widget-modal/`): the `Open widget modal (#22)` button
  (`#home-widget-open`, in `.home-toolbar` above the iframe — `flex: 0 0 auto`, so `.site-frame` still
  fills the rest of the screen) calls `Home.openWidgetModal(widgetId = 22)` — the same method is
  called with the clicked widget id by `onPreviewMessage` when the website inside the iframe posts
  `{ type: 'mirrel9:open-widget-request', id }` (see the iframe preview notes above) — which opens the
  ng-bootstrap 20 modal `HomeWidgetModal` with `NgbModal.open(HomeWidgetModal, { centered: true,
ariaLabelledBy: 'home-widget-modal-heading', injector })`. The id travels through the injector
  (`Injector.create({ providers: [{ provide: HOME_WIDGET_MODAL_ID, useValue: widgetId }], parent })`)
  because ng-bootstrap v20 has no `inputs` option in `open()`. The modal loads its own data with
  `WidgetService.detail(id)` (`GET /widgets/:id`, admin/editor only) and shows the row info read-only
  (id, status badge `Active`/`Inactive`, page `#pagesId` + `pageSlug`, category, `sorting`,
  `publishedDate` via `formatDateTime()`) plus **an edit form** (`#home-widget-form`,
  `ReactiveFormsModule`) for `title`, `href`, `img`, `h1`–`h6` (`#home-widget-<field>`) and `content`
  in a Quill editor (`#home-widget-content`, same toolbar/formats/clipboard-upload flow as
  `widget-detail`: paste an image → `POST /uploads/clipboard` with `tableName: 'widget'`,
  `tableId: id`, then the `/upload/clipboard/...` URL is embedded). `Save` (`#home-widget-save`, also
  `Ctrl+S`/`Cmd+S`) sends `PUT /widgets/:id` with only the edited fields — `category`,
  `publishedDate`, `sorting`, `status` and `pagesId` are omitted so the server keeps them (partial
  update) — then refills the form from the response (server `cleanHtml()` output), keeps the modal
  open, shows `#home-widget-saved` and calls `SitePreviewService.reload()`, so the Home preview
  iframe reloads the page the visitor is on and shows the saved widget. `Reset`
  (`#home-widget-reset`) discards unsaved edits; `Close`/X call `activeModal.dismiss('close')` and
  the opener swallows the rejected `ref.result` — nothing on Home needs refreshing through the modal
  result (the preview reload is requested through `SitePreviewService.reload()`). While loading it shows a spinner; a failing request (e.g. 401 for
  a `user`) or a failed save keeps the modal open and shows the `apiErrorMessage()` text in an
  `ngb-alert`; `Reload` (`#home-widget-reload`) re-fetches `GET /widgets/:id`. In specs, set
  `TestBed.inject(NgbModalConfig).animation = false`, drive open/close with `ApplicationRef.tick()`
  (the modal markup lives in `document.body`, outside the fixture), poll for `#home-widget-content
.ql-editor` (Quill loads async) and remove `ngb-modal-window, ngb-modal-backdrop` in `afterEach`.
- **Quill (`ngx-quill`)**: `quill` is fetched with a dynamic `import()` inside the library, so it
  lands in its own lazy chunk and needs no `provideQuillConfig` at boot. `quill-delta` is CommonJS
  and is allowed via `allowedCommonJsDependencies` in `angular.json`. In specs, `quill-editor`
  renders asynchronously — poll for the component's `quillEditor` (see `editorOf()` in
  `post-detail.spec.ts`), open edit mode first (`startEditing()`, the editor only exists there;
  `HomeWidgetModal` is always a form, so poll `#home-widget-content .ql-editor` in the modal instead)
  and warm `await import('quill')` in `beforeAll` so the first editor test does not time out while
  the suite runs in parallel; change content with `editor.setContents(..., 'user')` so the form
  control updates (source `api`/`silent` does not). Testing Quill paste: jsdom has no
  `Range.getBoundingClientRect()` (Quill calls it from `scrollSelectionIntoView()` when
  `getSelection(true)` focuses), so `post-detail.spec.ts` (also `widget-detail.spec.ts`,
  `home-widget-modal.spec.ts` and `home.spec.ts`) shim it in
  `beforeAll`; jsdom also lacks
  `DataTransfer`, so paste events are built with a plain `clipboardData` object, and the component
  host must be appended to `document.body` because the paste listener lives on `document`.
- **Build budgets**: production budgets are `600kB` warning / `1MB` error; the initial bundle is
  currently ~553 kB (Bootstrap + Quill CSS). If new features exceed the limit, prefer lazy loading or
  selective imports (e.g. the `@ng-bootstrap/ng-bootstrap/alert` secondary entry point) or adjust
  the budgets in `angular.json` if the increase is intentional.
- **Zoneless**: there is no `zone.js`. State changes must go through signals/events/Angular async;
  do not rely on `setTimeout` plus mutating a plain variable to trigger rendering.
- **Modal content components**: inject the dialog ref with `inject(NgbActiveModal)` and close with
  `activeModal.close(result)` / `activeModal.dismiss(reason)` (ng-bootstrap 20, no
  `NgbActiveModal` constructor param anymore). The opener handles the promise:
  `await ref.result` resolves on close and rejects on dismiss, so always wrap it in `try/catch`.
  Keep the modal component's view in a Bootstrap `modal-header` / `modal-body` / `modal-footer`
  structure and give the title an id used by `ariaLabelledBy`.
- **Strict templates & TS**: `strictTemplates` is on; `noPropertyAccessFromIndexSignature` is on, so
  index signature access must use brackets.
- **MySQL dates**: do not feed `created_at`/`updated_at` straight into `DatePipe`; normalize first
  (see `Home.formatDateTime`).
- **Literal `@` in templates**: escape it as `&#64;`.
- **Production `apiUrl`**: `/api/v1` is relative to the app origin; if the production API lives on a
  different origin, change `environment.ts` or set up a reverse proxy. Dev uses the absolute URL
  `http://localhost:3000` and relies on server CORS.
- **Never hardcode credentials** outside the demo-account hint in `login.html`.
- **Never commit** `dist/`, `.angular/`, `node_modules/` (already covered by `.gitignore`).
- **Comments**: keep the concise comment style that explains _why_, as in the existing files.

## 11. Checklist before finishing a task

- [ ] `npx ng test --watch=false` passes completely.
- [ ] `npm run build` succeeds with no type errors and no budget warnings.
- [ ] No unused imports/components; component `imports` contain only what is used.
- [ ] New routes use the right guard (`authGuard` for private pages, `guestGuard` for guest pages).
- [ ] API errors are surfaced through `apiErrorMessage`; loading state uses signals.
- [ ] New `Back` buttons use `goBack()` (`core/helpers/navigation.ts` → `history.back()`), not a
      `routerLink` to a fixed path, and are labelled `Back`.
- [ ] UI copy and comments stay consistent (English, per project convention).
- [ ] If behavior/architecture changes, update this document (`AGENT/AGENT-NG21.md`).

## 12. Key reference files

- `../server/system/router/api/index.js` — list of API v1 routers.
- `../server/system/controller/api/page.controller.js` — pages CRUD + `posts()` (`GET /pages/:id/posts`, relasi `post.pagesId = pages.id`).
- `../server/system/controller/api/post.controller.js` — posts CRUD + `list()` (`GET /posts`, tamu hanya `status = 1`) + `detail()` (`GET /posts/:id`, tamu hanya `status = 1`).
- `../server/system/controller/api/widget.controller.js` — widget `create()`, `detail()` (`GET /widgets/:id`), `update()` (`PUT /widgets/:id`, partial), dan `updateSorting()` (`PUT /widgets/sorting`); semuanya admin/editor.
- `../server/system/router/api/auth.router.js` — auth endpoint definitions + validation.
- `../server/system/controller/api/auth.controller.js` — auth behavior and response shapes.
- `../server/system/helper/response.js` — success/failure response envelope.
- `../server/system/middleware/auth.middleware.js` — `authenticate`/`authorize` rules (tokens).
- `../server/system/middleware/error.middleware.js` — global error format (401/403/404/500).
- `../server/.env` — port 3000, DB credentials, `JWT_EXPIRES_IN`.
- `../mirrel9_db.sql` — database schema and seed data.
- `angular.json` — styles, polyfills, budgets, environment file replacement.
