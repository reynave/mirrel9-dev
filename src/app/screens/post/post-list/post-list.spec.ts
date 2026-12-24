import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NgbModalConfig } from '@ng-bootstrap/ng-bootstrap';
import { environment } from '../../../../environments/environment';
import { Page, PageListMeta } from '../../../core/models/page.model';
import { Post, PostListMeta } from '../../../core/models/post.model';
import { PostList } from './post-list';

const POSTS_URL = `${environment.apiUrl}/posts`;
const PAGES_URL = `${environment.apiUrl}/pages`;

/** Stand-in for the post detail screen: the list only links to it. */
@Component({ selector: 'app-post-detail-stub', template: '<p>post detail</p>' })
class PostDetailStub {}

/** Stand-in for the pages edit screen: the Page column links to it. */
@Component({ selector: 'app-pages-detail-stub', template: '<p>page detail</p>' })
class PagesDetailStub {}

function makePost(overrides: Partial<Post> = {}): Post {
  return {
    id: 21,
    usersGroupId: 0,
    pagesId: 12,
    category: 'pengumuman',
    slug: 'selamat-datang',
    title: 'Selamat Datang',
    h1: 'Selamat Datang',
    h2: '',
    h3: '',
    h4: '',
    h5: '',
    h6: '',
    img: '',
    publishedDate: '2026-12-08 19:40:56',
    content: '<p>Halo</p>',
    sorting: 1,
    status: 1,
    inputDate: '2026-12-08 19:40:56',
    updateDate: '2026-12-08 19:40:56',
    inputBy: 1,
    updateBy: 1,
    pageSlug: 'about-us',
    ...overrides,
  };
}

function makeMeta(overrides: Partial<PostListMeta> = {}): PostListMeta {
  return {
    page: 1,
    limit: 10,
    total: 2,
    totalPages: 1,
    hasPrevPage: false,
    hasNextPage: false,
    ...overrides,
  };
}

function makePage(overrides: Partial<Page> = {}): Page {
  return {
    id: 12,
    pagesId: 0,
    ilock: 0,
    landingPage: 0,
    status: 1,
    post: 0,
    name: 'About Us',
    slug: 'about-us',
    url: 'about-us',
    themes: 'about',
    metadataDescription: '',
    metadataKeywords: '',
    metadataImage: '',
    sorting: 999,
    href: '',
    hrefTargetBlank: 0,
    presence: 1,
    inputDate: '2026-12-11 15:57:42',
    updateDate: '2026-12-11 15:57:42',
    inputBy: 1,
    updateBy: 1,
    ...overrides,
  };
}

describe('PostList', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'posts', component: PostList },
          { path: 'posts/:id', component: PostDetailStub },
          { path: 'pages/:id/edit', component: PagesDetailStub },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    // Modal Add Post: tanpa animasi supaya buka/tutup modal selesai sinkron di test.
    TestBed.inject(NgbModalConfig).animation = false;
  });

  afterEach(() => {
    // Modal ng-bootstrap dirender di document.body, di luar fixture: bersihkan sisa DOM.
    document
      .querySelectorAll('ngb-modal-window, ngb-modal-backdrop')
      .forEach((element) => element.remove());
    httpMock.verify();
  });

  /** Open the list screen and return its root element. */
  async function openPosts(harness: RouterTestingHarness): Promise<HTMLElement> {
    await harness.navigateByUrl('/posts', PostList);
    return harness.routeDebugElement!.nativeElement as HTMLElement;
  }

  /**
   * The app is zoneless: signal updates from HTTP callbacks are not rendered
   * immediately, so change detection is forced manually after waiting for stability.
   * `ApplicationRef.tick()` is needed as well because the ng-bootstrap modal is
   * attached to document.body, outside the fixture.
   */
  async function settle(harness: RouterTestingHarness): Promise<void> {
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
  }

  /** Flush the list GET made on init (page 1, limit 10, no status/search filter). */
  function flushList(rows: Post[], meta: PostListMeta = makeMeta()): void {
    const req = httpMock.expectOne(
      (request) =>
        request.url === POSTS_URL &&
        request.params.get('limit') === '10' &&
        request.params.get('page') === '1' &&
        !request.params.has('status') &&
        !request.params.has('search'),
    );
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Daftar post', data: rows, meta });
  }

  /** Flush the page options GET made by the `PostCreate` modal (limit=100, presence=1). */
  function flushModalPages(rows: Page[] = [makePage()]): void {
    const req = httpMock.expectOne(
      (request) =>
        request.url === PAGES_URL &&
        request.params.get('limit') === '100' &&
        request.params.get('presence') === '1',
    );
    req.flush({
      success: true,
      message: 'Pages list',
      data: rows,
      meta: {
        page: 1,
        limit: 100,
        total: rows.length,
        totalPages: 1,
        hasPrevPage: false,
        hasNextPage: false,
      } satisfies PageListMeta,
    });
  }

  /** The modal markup is rendered by ng-bootstrap directly under document.body. */
  function modalRoot(): HTMLElement {
    const modal = document.querySelector('ngb-modal-window');
    if (!modal) throw new Error('The Add Post modal is not open');
    return modal as HTMLElement;
  }

  function modalField(selector: string): HTMLInputElement | HTMLSelectElement {
    const element = modalRoot().querySelector(selector) as
      HTMLInputElement | HTMLSelectElement | null;
    if (!element) throw new Error(`Modal field "${selector}" not found`);
    return element;
  }

  /** `[ngValue]` renders option values the Angular way, so pick the option by its label. */
  function selectByLabel(selector: string, label: string): void {
    const select = modalField(selector) as HTMLSelectElement;
    const option = Array.from(select.options).find((item) => item.textContent?.trim() === label);
    if (!option) throw new Error(`Option "${label}" not found in ${selector}`);
    select.value = option.value;
    select.dispatchEvent(new Event('change'));
  }

  function submitModalForm(): void {
    (modalRoot().querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
  }

  /** Text of one table cell; throws when the row/cell does not exist. */
  function cellText(root: HTMLElement, row: number, column: number): string {
    const rows = root.querySelectorAll('tbody tr');
    const targetRow = rows[row];
    if (!targetRow) throw new Error(`Row ${row} not found`);

    const cells = targetRow.querySelectorAll('td');
    const targetCell = cells[column];
    if (!targetCell) throw new Error(`Cell ${column} of row ${row} not found`);

    return targetCell.textContent?.trim() ?? '';
  }

  function findButton(root: HTMLElement, label: string): HTMLButtonElement {
    const button = Array.from(root.querySelectorAll('button')).find(
      (item) => item.textContent?.trim() === label,
    );
    if (!button) throw new Error(`Button "${label}" not found`);

    return button;
  }

  function anchor(root: HTMLElement, selector: string): HTMLAnchorElement {
    const element = root.querySelector(selector);
    if (!element) throw new Error(`Link "${selector}" not found`);

    return element as HTMLAnchorElement;
  }

  it('lists posts with links to the post detail and the page edit form', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPosts(harness);
    flushList([
      makePost(),
      makePost({
        id: 22,
        pagesId: 11,
        pageSlug: 'berita',
        slug: 'berita-terbaru',
        title: 'Berita Terbaru',
        category: '',
        status: 0,
        sorting: 2,
        publishedDate: '2026-12-09 08:15:00',
      }),
    ]);
    await settle(harness);

    expect(root.querySelectorAll('tbody tr').length).toBe(2);

    // Kolom Title: judul + path publik kanonik `/<pageSlug>/<postSlug>`.
    expect(cellText(root, 0, 1)).toContain('Selamat Datang');
    expect(cellText(root, 0, 1)).toContain('/about-us/selamat-datang');
    const titleLink = anchor(root, '#post-21');
    expect(titleLink.getAttribute('href')).toBe('/posts/21');

    // Kolom Page: link ke form edit halaman induk, '-' kalau post tanpa halaman.
    expect(anchor(root, '#post-page-21').textContent?.trim()).toBe('about-us');
    expect(anchor(root, '#post-page-21').getAttribute('href')).toBe('/pages/12/edit');
    expect(anchor(root, '#post-page-22').getAttribute('href')).toBe('/pages/11/edit');
    // Kolom Category: nilai kosong tampil sebagai '-'.
    expect(cellText(root, 0, 2)).toBe('pengumuman');
    expect(cellText(root, 1, 2)).toBe('-');

    // Badge status: 1 = Published, 0 = Draft.
    expect(cellText(root, 0, 5)).toBe('Published');
    expect(cellText(root, 1, 5)).toBe('Draft');

    // Tombol Open di kolom Actions menuju detail post yang sama.
    const open = anchor(root, '#post-open-22');
    expect(open.textContent?.trim()).toBe('Open');
    expect(open.getAttribute('href')).toBe('/posts/22');

    expect(root.textContent).toContain('Showing 1-2 of 2 posts');
  });

  it('opens the post detail screen when a title is clicked', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPosts(harness);
    flushList([makePost()]);
    await settle(harness);

    anchor(root, '#post-21').click();
    await settle(harness);

    expect(TestBed.inject(Router).url).toBe('/posts/21');
    expect(harness.routeDebugElement!.nativeElement.textContent).toContain('post detail');
  });

  it('shows the empty message when there is no post yet', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPosts(harness);
    flushList([], makeMeta({ total: 0, totalPages: 0 }));
    await settle(harness);

    expect(root.querySelectorAll('tbody tr').length).toBe(1);
    expect(root.textContent).toContain('No posts match the current filters.');
    expect(root.textContent).toContain('No data');
  });

  it('sends the status filter and the search keyword, and resets them', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPosts(harness);
    flushList([makePost()], makeMeta({ total: 25, totalPages: 3, hasNextPage: true }));
    await settle(harness);

    // Ganti filter status: request baru dengan `status=0`, halaman kembali ke 1.
    const statusSelect = root.querySelector('#post-status-filter') as HTMLSelectElement;
    statusSelect.value = '0';
    statusSelect.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();

    const filtered = httpMock.expectOne(
      (request) =>
        request.url === POSTS_URL &&
        request.params.get('status') === '0' &&
        request.params.get('page') === '1' &&
        !request.params.has('search'),
    );
    filtered.flush({
      success: true,
      message: 'Daftar post',
      data: [makePost({ status: 0 })],
      meta: makeMeta({ total: 1, totalPages: 1 }),
    });
    await settle(harness);

    // Tombol Search mengirim kata kunci dari input (filter status tetap terbawa).
    const searchInput = root.querySelector('#post-search') as HTMLInputElement;
    searchInput.value = 'berita';
    searchInput.dispatchEvent(new Event('input'));
    findButton(root, 'Search').click();

    const searched = httpMock.expectOne(
      (request) =>
        request.url === POSTS_URL &&
        request.params.get('search') === 'berita' &&
        request.params.get('status') === '0' &&
        request.params.get('page') === '1',
    );
    searched.flush({
      success: true,
      message: 'Daftar post',
      data: [],
      meta: makeMeta({ total: 0, totalPages: 0 }),
    });
    await settle(harness);

    // Reset: kembali ke request awal tanpa status/search.
    findButton(root, 'Reset').click();
    flushList([makePost()]);
    await settle(harness);

    expect(anchor(root, '#post-21').textContent?.trim()).toBe('Selamat Datang');
  });

  it('loads the next page when a pagination number is clicked', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPosts(harness);
    flushList([makePost()], makeMeta({ total: 25, totalPages: 3, hasNextPage: true }));
    await settle(harness);

    const pageTwo = Array.from(root.querySelectorAll('.page-link')).find(
      (item) => item.textContent?.trim() === '2',
    ) as HTMLElement | undefined;
    expect(pageTwo).toBeTruthy();

    pageTwo!.click();
    // ngb-pagination uses an async EventEmitter that emits pageChange via setTimeout.
    await new Promise((resolve) => setTimeout(resolve, 0));

    const req = httpMock.expectOne(
      (request) =>
        request.url === POSTS_URL &&
        request.params.get('limit') === '10' &&
        request.params.get('page') === '2',
    );
    req.flush({
      success: true,
      message: 'Daftar post',
      data: [makePost({ id: 31, title: 'Post Halaman 2' })],
      meta: makeMeta({ page: 2, total: 25, totalPages: 3, hasPrevPage: true }),
    });
    await settle(harness);

    expect(anchor(root, '#post-31').textContent?.trim()).toBe('Post Halaman 2');
    expect(root.textContent).toContain('Showing 11-11 of 25 posts');
  });

  it('shows the API error in an alert when the list fails to load', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPosts(harness);
    const req = httpMock.expectOne(
      (request) => request.url === POSTS_URL && request.params.get('limit') === '10',
    );
    req.flush(
      { success: false, message: 'Database error' },
      { status: 500, statusText: 'Internal Server Error' },
    );
    await settle(harness);

    expect(root.textContent).toContain('Database error');
    expect(root.textContent).toContain('No posts match the current filters.');
  });

  it('opens the Add Post modal with the simple form instead of navigating', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPosts(harness);
    flushList([makePost()]);
    await settle(harness);

    findButton(root, 'Add Post').click();
    await settle(harness);
    flushModalPages([
      makePage({ id: 12, name: 'About Us' }),
      makePage({ id: 13, name: 'Contact' }),
    ]);
    await settle(harness);

    // Still on the list: adding a post is a modal, not a separate route.
    expect(TestBed.inject(Router).url).toBe('/posts');

    const modal = modalRoot();
    expect(modal.textContent).toContain('Add Post');
    expect(modal.querySelector('#post-create-title')).toBeTruthy();
    expect(modal.querySelector('#post-create-page')).toBeTruthy();
    // The simple create form only asks for the title and the page.
    expect(modal.querySelector('#post-create-slug')).toBeNull();
    expect(modal.querySelector('#post-create-content')).toBeNull();

    const pageNames = Array.from(
      (modalField('#post-create-page') as HTMLSelectElement).options,
    ).map((option) => option.textContent?.trim());
    expect(pageNames).toEqual(['- No page -', 'About Us', 'Contact']);
  });

  it('creates a post through the Add Post modal and reloads the list', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPosts(harness);
    flushList([makePost()]);
    await settle(harness);

    findButton(root, 'Add Post').click();
    await settle(harness);
    flushModalPages([makePage({ id: 12, name: 'About Us' })]);
    await settle(harness);

    const titleInput = modalField('#post-create-title') as HTMLInputElement;
    titleInput.value = 'Promo Akhir Tahun';
    titleInput.dispatchEvent(new Event('input'));
    selectByLabel('#post-create-page', 'About Us');
    await settle(harness);

    submitModalForm();
    await settle(harness);

    const post = httpMock.expectOne(
      (request) => request.url === POSTS_URL && request.method === 'POST',
    );
    // Only title + pagesId are sent; the server fills the defaults.
    expect(post.request.body).toEqual({ title: 'Promo Akhir Tahun', pagesId: 12 });

    const created = makePost({ id: 40, title: 'Promo Akhir Tahun' });
    post.flush({ success: true, message: 'Post berhasil dibuat', data: created });
    await settle(harness);

    // The modal closes with the new post, the list shows the message and reloads.
    expect(document.querySelector('ngb-modal-window')).toBeNull();
    flushList([created, makePost()], makeMeta({ total: 2 }));
    await settle(harness);

    expect(root.textContent).toContain('Post "Promo Akhir Tahun" created.');
    expect(anchor(root, '#post-40').textContent?.trim()).toBe('Promo Akhir Tahun');
  });

  it('keeps the modal open and shows the API error when the save fails', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPosts(harness);
    flushList([makePost()]);
    await settle(harness);

    findButton(root, 'Add Post').click();
    await settle(harness);
    flushModalPages();
    await settle(harness);

    const titleInput = modalField('#post-create-title') as HTMLInputElement;
    titleInput.value = 'Promo Akhir Tahun';
    titleInput.dispatchEvent(new Event('input'));
    submitModalForm();
    await settle(harness);

    const post = httpMock.expectOne(
      (request) => request.url === POSTS_URL && request.method === 'POST',
    );
    post.flush(
      { success: false, message: 'Judul post wajib diisi' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await settle(harness);

    expect(modalRoot().textContent).toContain('Judul post wajib diisi');
    // The list itself stays untouched: no success message, no reload.
    expect(root.textContent).not.toContain('created.');
    httpMock.expectNone(
      (request) =>
        request.url === POSTS_URL && request.method === 'GET' && request.params.has('limit'),
    );
  });

  it('closes the Add Post modal on Cancel without sending a request', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPosts(harness);
    flushList([makePost()]);
    await settle(harness);

    findButton(root, 'Add Post').click();
    await settle(harness);
    flushModalPages();
    await settle(harness);

    (modalRoot().querySelector('#post-create-cancel') as HTMLButtonElement).click();
    await settle(harness);

    expect(document.querySelector('ngb-modal-window')).toBeNull();
    expect(root.textContent).not.toContain('created.');
    httpMock.expectNone((request) => request.method === 'POST');
  });

  it('validates the required title inside the Add Post modal before sending', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPosts(harness);
    flushList([makePost()]);
    await settle(harness);

    findButton(root, 'Add Post').click();
    await settle(harness);
    flushModalPages();
    await settle(harness);

    submitModalForm();
    await settle(harness);

    expect(modalRoot().textContent).toContain('Post title is required.');
    httpMock.expectNone((request) => request.method === 'POST');
  });
});
