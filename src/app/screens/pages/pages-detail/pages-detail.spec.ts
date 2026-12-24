import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NgbModalConfig } from '@ng-bootstrap/ng-bootstrap';
import { environment } from '../../../../environments/environment';
import { Page, PageListMeta } from '../../../core/models/page.model';
import { Post, PostListMeta } from '../../../core/models/post.model';
import { Widget, WidgetListMeta } from '../../../core/models/widget.model';
import { Pages } from '../pages';
import { PostDetail } from '../../post/post-detail/post-detail';
import { WidgetDetail } from '../../widget/widget-detail/widget-detail';
import { PagesDetail } from './pages-detail';

const PAGES_URL = `${environment.apiUrl}/pages`;
const POSTS_URL = `${environment.apiUrl}/posts`;
const WIDGETS_URL = `${environment.apiUrl}/widgets`;
const POSTS_OF_PAGE_URL = `${PAGES_URL}/12/posts`;
const WIDGETS_OF_PAGE_URL = `${PAGES_URL}/12/widgets`;
const THEMES_URL = `${environment.apiUrl}/themes`;
const DEFAULT_THEME_LABEL = '- Default (pages.ejs) -';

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

const demoMeta: PageListMeta = {
  page: 1,
  limit: 10,
  total: 1,
  totalPages: 1,
  hasPrevPage: false,
  hasNextPage: false,
};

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

function postMeta(overrides: Partial<PostListMeta> = {}): PostListMeta {
  return {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
    hasPrevPage: false,
    hasNextPage: false,
    ...overrides,
  };
}

function makeWidget(overrides: Partial<Widget> = {}): Widget {
  return {
    id: 31,
    pagesId: 12,
    category: 'pagesWidgets',
    title: 'Widget Banner',
    h1: 'Widget Banner',
    h2: '',
    h3: '',
    h4: '',
    h5: '',
    h6: '',
    img: '',
    href: '',
    content: '',
    publishedDate: '2026-12-17 16:36:32',
    sorting: 999,
    status: 1,
    inputDate: '2026-12-17 16:36:32',
    updateDate: '2026-12-17 16:36:32',
    inputBy: 1,
    updateBy: 1,
    pageSlug: 'about-us',
    ...overrides,
  };
}

function widgetMeta(overrides: Partial<WidgetListMeta> = {}): WidgetListMeta {
  return {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
    hasPrevPage: false,
    hasNextPage: false,
    ...overrides,
  };
}

describe('PagesDetail', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'pages', component: Pages },
          { path: 'pages/:id/edit', component: PagesDetail },
          { path: 'posts/:id', component: PostDetail },
          { path: 'widgets/:id', component: WidgetDetail },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    // Modal Add Post / Add Widget: tanpa animasi supaya buka/tutup modal selesai sinkron di test.
    TestBed.inject(NgbModalConfig).animation = false;
  });

  afterEach(() => {
    // Modal ng-bootstrap dirender di document.body, di luar fixture: bersihkan sisa DOM.
    document
      .querySelectorAll('ngb-modal-window, ngb-modal-backdrop')
      .forEach((element) => element.remove());
    httpMock.verify();
  });

  /** Open the detail screen and return its root element. */
  async function openDetail(harness: RouterTestingHarness, url: string): Promise<HTMLElement> {
    await harness.navigateByUrl(url, PagesDetail);
    return harness.routeDebugElement!.nativeElement as HTMLElement;
  }

  /** Flush the parent options GET (limit=100, presence=1 hides soft-deleted pages). */
  function flushParents(rows: Page[] = [makePage()]): void {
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
      meta: { ...demoMeta, limit: 100, total: rows.length },
    });
  }

  /** Flush the theme names GET used by the Themes select (`themes/view/*.ejs`). */
  function flushThemes(names: string[] = ['about', 'home', 'pages', 'posts']): void {
    const req = httpMock.expectOne(THEMES_URL);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Daftar theme view', data: names });
  }

  /** Flush the `GET /pages/:id` request used to fill the edit form. */
  function flushDetail(page: Page): void {
    const req = httpMock.expectOne(`${PAGES_URL}/${page.id}`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Page detail', data: page });
  }

  /**
   * Flush `GET /pages/12/posts` (relasi post.pagesId = pages.id) yang dipakai tabel
   * "Posts on this page". `page` default 1; limit selalu 10.
   */
  function flushPosts(
    rows: Post[] = [],
    meta: PostListMeta = postMeta({ total: rows.length, totalPages: rows.length ? 1 : 0 }),
    page = 1,
  ): void {
    const req = httpMock.expectOne(
      (request) =>
        request.url === POSTS_OF_PAGE_URL &&
        request.params.get('limit') === '10' &&
        request.params.get('page') === String(page),
    );
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Daftar post halaman', data: rows, meta });
  }

  /**
   * Flush `GET /pages/12/widgets` (relasi widget.pagesId = pages.id) yang dipakai tabel
   * "Widgets on this page". `page` default 1; limit selalu 10.
   */
  function flushWidgets(
    rows: Widget[] = [],
    meta: WidgetListMeta = widgetMeta({ total: rows.length, totalPages: rows.length ? 1 : 0 }),
    page = 1,
  ): void {
    const req = httpMock.expectOne(
      (request) =>
        request.url === WIDGETS_OF_PAGE_URL &&
        request.params.get('limit') === '10' &&
        request.params.get('page') === String(page),
    );
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Daftar widget halaman', data: rows, meta });
  }

  /** Flush the list GETs made by the `Pages` screen after navigating back from the detail. */
  function flushList(rows: Page[], meta: PageListMeta = demoMeta): void {
    const main = httpMock.expectOne(
      (request) =>
        request.url === PAGES_URL &&
        request.params.get('limit') === '10' &&
        request.params.get('presence') === '1',
    );
    main.flush({ success: true, message: 'Pages list', data: rows, meta });

    const option = httpMock.expectOne(
      (request) =>
        request.url === PAGES_URL &&
        request.params.get('limit') === '100' &&
        request.params.get('presence') === '1',
    );
    option.flush({
      success: true,
      message: 'Pages list',
      data: rows,
      meta: { ...meta, limit: 100, totalPages: 1 },
    });
  }

  function field(root: HTMLElement, selector: string): HTMLInputElement | HTMLSelectElement {
    const element = root.querySelector(selector) as HTMLInputElement | HTMLSelectElement | null;
    if (!element) throw new Error(`Field "${selector}" not found`);
    return element;
  }

  function type(root: HTMLElement, selector: string, value: string): void {
    const input = field(root, selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  function submitForm(root: HTMLElement): void {
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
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

  /** The modal markup is rendered by ng-bootstrap directly under document.body. */
  function modalRoot(): HTMLElement {
    const modal = document.querySelector('ngb-modal-window');
    if (!modal) throw new Error('The Add Post / Add Widget modal is not open');
    return modal as HTMLElement;
  }

  function modalField(selector: string): HTMLInputElement {
    const element = modalRoot().querySelector(selector) as HTMLInputElement | null;
    if (!element) throw new Error(`Modal field "${selector}" not found`);
    return element;
  }

  function typeInModal(selector: string, value: string): void {
    const input = modalField(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  function submitModalForm(): void {
    (modalRoot().querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
  }

  /** Open the detail screen with the four list/detail GETs already flushed. */
  async function openLoadedDetail(harness: RouterTestingHarness): Promise<HTMLElement> {
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts();
    flushWidgets();
    await settle(harness);
    return root;
  }

  it('loads the page into the form in edit mode', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');

    flushParents([makePage(), makePage({ id: 13, name: 'Contact' })]);
    flushThemes();
    flushDetail(
      makePage({
        id: 12,
        name: 'About Us',
        themes: 'about',
        sorting: 5,
        status: 2,
        landingPage: 1,
        href: 'https://example.com',
        hrefTargetBlank: 1,
      }),
    );
    flushPosts();
    flushWidgets();
    await settle(harness);

    expect(root.textContent).toContain('Edit Page');
    expect(field(root, '#page-name').value).toBe('About Us');
    expect(field(root, '#page-slug').value).toBe('about-us');
    expect(field(root, '#page-themes').value).toBe('about');
    expect(field(root, '#page-sorting').value).toBe('5');

    // Themes is a select fed by GET /themes (the *.ejs files in themes/view).
    const themesSelect = field(root, '#page-themes') as HTMLSelectElement;
    expect(themesSelect.tagName).toBe('SELECT');
    expect(Array.from(themesSelect.options).map((option) => option.textContent?.trim())).toEqual([
      DEFAULT_THEME_LABEL,
      'about',
      'home',
      'pages',
      'posts',
    ]);
    expect(field(root, '#page-status').value).toBe('2');
    expect(field(root, '#page-landing').value).toBe('1');
    expect(field(root, '#page-href').value).toBe('https://example.com');
    expect((field(root, '#page-target-blank') as HTMLInputElement).checked).toBe(true);

    // The edited page cannot be its own parent.
    const parentNames = Array.from((field(root, '#page-parent') as HTMLSelectElement).options).map(
      (option) => option.textContent?.trim(),
    );
    expect(parentNames).toEqual(['- No parent (root) -', 'Contact']);

    // Back returns through the browser history, not through a fixed routerLink.
    const backButton = root.querySelector('#page-back') as HTMLButtonElement;
    expect(backButton.tagName).toBe('BUTTON');
    expect(backButton.textContent?.trim()).toBe('Back');

    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    backButton.click();
    expect(backSpy).toHaveBeenCalledTimes(1);
    backSpy.mockRestore();
  });

  it('updates the page via PUT and returns to the list with the result message', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts();
    flushWidgets();
    await settle(harness);

    type(root, '#page-name', 'About Mirrel9');
    submitForm(root);
    await settle(harness);

    const req = httpMock.expectOne(`${PAGES_URL}/12`);
    expect(req.request.method).toBe('PUT');
    const body = req.request.body as Record<string, unknown>;
    expect(body['name']).toBe('About Mirrel9');
    expect(body['slug']).toBe('about-us');
    expect(body['url']).toBe('about-us');
    expect(body['pagesId']).toBe(0);
    expect(body['sorting']).toBe(999);
    expect(body['status']).toBe(1);
    expect(body['landingPage']).toBe(0);
    expect(body['hrefTargetBlank']).toBe(0);
    req.flush({
      success: true,
      message: 'Halaman berhasil diperbarui',
      data: makePage({ name: 'About Mirrel9' }),
    });

    await settle(harness);
    flushList([makePage({ name: 'About Mirrel9' })]);
    await settle(harness);

    expect(TestBed.inject(Router).url).toBe('/pages');
    const list = harness.routeDebugElement!.nativeElement as HTMLElement;
    expect(list.textContent).toContain('Page "About Mirrel9" updated.');
  });

  it('disables Save and shows a warning when the page is locked (ilock = 1)', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage({ ilock: 1 }));
    flushPosts();
    flushWidgets();
    await settle(harness);

    expect(root.textContent).toContain('This page is locked (ilock = 1)');
    expect((root.querySelector('#page-submit') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the API error and stays on the detail screen when saving fails', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts();
    flushWidgets();
    await settle(harness);

    submitForm(root);
    await settle(harness);

    const req = httpMock.expectOne(`${PAGES_URL}/12`);
    req.flush(
      { success: false, message: 'Nama halaman wajib diisi' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await settle(harness);

    expect(root.textContent).toContain('Nama halaman wajib diisi');
    expect(TestBed.inject(Router).url).toBe('/pages/12/edit');
  });

  it('returns to the list when Cancel is clicked', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts();
    flushWidgets();
    await settle(harness);

    (root.querySelector('#page-cancel') as HTMLButtonElement).click();
    await settle(harness);
    flushList([makePage()]);
    await settle(harness);

    expect(TestBed.inject(Router).url).toBe('/pages');
    const list = harness.routeDebugElement!.nativeElement as HTMLElement;
    expect(list.textContent).not.toContain('Page "About Us" updated.');
  });

  it('validates the required name before sending a request', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts();
    flushWidgets();
    await settle(harness);

    type(root, '#page-name', '');
    submitForm(root);
    await settle(harness);

    expect(root.textContent).toContain('Page name is required.');
    httpMock.expectNone((request) => request.method === 'PUT');
  });

  it('offers Visible, Disable, and Unlisted in the page form status select', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts();
    flushWidgets();
    await settle(harness);

    const select = field(root, '#page-status') as HTMLSelectElement;
    const options = Array.from(select.options).map((option) => [
      option.value,
      option.textContent?.trim(),
    ]);
    expect(options).toEqual([
      ['1', 'Visible'],
      ['0', 'Disable'],
      ['2', 'Unlisted'],
    ]);
  });

  it('sends the status selected in the form (Unlisted = 2) in the PUT body', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts();
    flushWidgets();
    await settle(harness);

    type(root, '#page-name', 'Promo');
    const statusSelect = field(root, '#page-status') as HTMLSelectElement;
    statusSelect.value = '2';
    statusSelect.dispatchEvent(new Event('change'));

    submitForm(root);
    await settle(harness);

    const req = httpMock.expectOne(
      (request) => request.url === `${PAGES_URL}/12` && request.method === 'PUT',
    );
    expect((req.request.body as Record<string, unknown>)['status']).toBe(2);
    req.flush({
      success: true,
      message: 'Halaman berhasil diperbarui',
      data: makePage({ name: 'Promo', status: 2 }),
    });

    await settle(harness);
    flushList([makePage({ name: 'Promo', status: 2 })]);
    await settle(harness);

    expect(TestBed.inject(Router).url).toBe('/pages');
    const list = harness.routeDebugElement!.nativeElement as HTMLElement;
    expect(list.textContent).toContain('Page "Promo" updated.');
  });

  it('keeps a stored theme that is missing from the theme list as a select option', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage({ themes: 'default' }));
    flushPosts();
    flushWidgets();
    await settle(harness);

    const select = field(root, '#page-themes') as HTMLSelectElement;
    const options = Array.from(select.options).map((option) => option.textContent?.trim());
    expect(options).toEqual([DEFAULT_THEME_LABEL, 'about', 'default', 'home', 'pages', 'posts']);
    expect(select.value).toBe('default');
  });

  it('lists the posts of the page (post.pagesId = pages.id) in a table', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts(
      [
        makePost(),
        makePost({
          id: 22,
          title: 'Panduan Cepat',
          slug: 'panduan-cepat',
          category: '',
          sorting: 2,
          status: 0,
          publishedDate: '2026-12-10 19:40:56',
        }),
      ],
      postMeta({ total: 2, totalPages: 1 }),
    );
    flushWidgets();
    await settle(harness);

    expect(root.textContent).toContain('Posts on this page');
    expect(root.querySelector('#page-posts-table')).toBeTruthy();

    const cells = Array.from(root.querySelectorAll('#page-posts-table tbody tr')).map((row) =>
      Array.from(row.querySelectorAll('td')).map((cell) =>
        (cell.textContent ?? '').replace(/\s+/g, ' ').trim(),
      ),
    );

    expect(cells.length).toBe(2);
    expect(cells[0][0]).toBe('21');
    expect(cells[0][1]).toContain('Selamat Datang');
    expect(cells[0][1]).toContain('/selamat-datang');
    expect(cells[0][2]).toBe('pengumuman');
    expect(cells[0][3]).toBe('1');
    expect(cells[0][4]).toBe('Published');
    expect(cells[0][5]).toContain('2026');
    expect(cells[1][0]).toBe('22');
    expect(cells[1][1]).toContain('Panduan Cepat');
    expect(cells[1][2]).toBe('-');
    expect(cells[1][4]).toBe('Draft');
    expect(root.textContent).toContain('Showing 1-2 of 2 posts');

    // The post title links to the post detail/edit screen (/posts/:id).
    const links = Array.from(root.querySelectorAll('#page-posts-table tbody a')).map((link) => [
      link.textContent?.trim(),
      link.getAttribute('href'),
    ]);
    expect(links).toEqual([
      ['Selamat Datang', '/posts/21'],
      ['Panduan Cepat', '/posts/22'],
    ]);
  });

  it('opens the post detail when a post title is clicked', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts([makePost()]);
    flushWidgets();
    await settle(harness);

    (root.querySelector('#page-post-21') as HTMLAnchorElement).click();
    await settle(harness);

    expect(TestBed.inject(Router).url).toBe('/posts/21');

    const postRequest = httpMock.expectOne(`${POSTS_URL}/21`);
    expect(postRequest.request.method).toBe('GET');
    postRequest.flush({ success: true, message: 'Detail post', data: makePost() });
    await settle(harness);

    const detail = harness.routeDebugElement!.nativeElement as HTMLElement;
    // The post screen opens read-only; the edit form is behind its Edit button.
    expect(detail.textContent).toContain('Post Detail');
    expect(detail.querySelector('#post-edit')).not.toBeNull();
    expect(detail.querySelector('#post-slug')?.textContent?.trim()).toBe('selamat-datang');
    expect(detail.querySelector('#post-content-preview p')?.textContent).toBe('Halo');
  });

  it('shows an empty message when the page has no posts', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts();
    flushWidgets();
    await settle(harness);

    expect(root.querySelector('#page-posts-table')).toBeTruthy();
    expect(root.textContent).toContain('This page has no posts yet.');
    expect(root.textContent).toContain('No posts');
  });

  it('loads the next posts page when a pagination number is clicked', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts([makePost()], postMeta({ total: 25, totalPages: 3, hasNextPage: true }));
    flushWidgets();
    await settle(harness);

    const pageTwo = Array.from(root.querySelectorAll('.page-link')).find(
      (item) => item.textContent?.trim() === '2',
    ) as HTMLElement | undefined;
    expect(pageTwo).toBeTruthy();

    pageTwo!.click();
    // ngb-pagination uses an async EventEmitter that emits pageChange via setTimeout.
    await new Promise((resolve) => setTimeout(resolve, 0));

    flushPosts(
      [makePost({ id: 30, title: 'Post 30', slug: 'post-30' })],
      postMeta({ page: 2, total: 25, totalPages: 3, hasPrevPage: true, hasNextPage: true }),
      2,
    );
    await settle(harness);

    expect(root.textContent).toContain('Showing 11-11 of 25 posts');
    expect(root.textContent).toContain('Post 30');
  });

  it('reports a posts request failure without breaking the form and reloads on Reload', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushWidgets();

    const failed = httpMock.expectOne(
      (request) => request.url === POSTS_OF_PAGE_URL && request.params.get('page') === '1',
    );
    failed.flush(
      { success: false, message: 'Gagal memuat post' },
      { status: 500, statusText: 'Internal Server Error' },
    );
    await settle(harness);

    expect(root.textContent).toContain('Gagal memuat post');
    expect(root.textContent).toContain('This page has no posts yet.');
    // Form edit tetap terisi walau daftar post gagal dimuat.
    expect(field(root, '#page-name').value).toBe('About Us');

    (root.querySelector('#page-posts-reload') as HTMLButtonElement).click();
    await settle(harness);

    flushPosts([makePost()]);
    await settle(harness);

    expect(root.querySelector('#page-posts-table')?.textContent).toContain('Selamat Datang');
    expect(root.textContent).toContain('Showing 1-1 of 1 posts');
    expect(root.textContent).not.toContain('Gagal memuat post');
  });

  it('lists the widgets of the page (widget.pagesId = pages.id) below the posts table', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts([makePost()]);
    flushWidgets(
      [
        makeWidget(),
        makeWidget({
          id: 32,
          category: '',
          title: 'Widget Footer',
          href: 'https://example.com',
          sorting: 5,
          status: 0,
          publishedDate: '2026-12-18 10:00:00',
        }),
      ],
      widgetMeta({ total: 2, totalPages: 1 }),
    );
    await settle(harness);

    expect(root.textContent).toContain('Widgets on this page');
    expect(root.querySelector('#page-widgets-table')).toBeTruthy();
    // The widgets card sits below the "Posts on this page" card.
    expect(root.textContent!.indexOf('Widgets on this page')).toBeGreaterThan(
      root.textContent!.indexOf('Posts on this page'),
    );

    const cells = Array.from(root.querySelectorAll('#page-widgets-table tbody tr')).map((row) =>
      Array.from(row.querySelectorAll('td')).map((cell) =>
        (cell.textContent ?? '').replace(/\s+/g, ' ').trim(),
      ),
    );

    expect(cells.length).toBe(2);
    expect(cells[0][0]).toBe('31');
    expect(cells[0][1]).toBe('pagesWidgets');
    expect(cells[0][2]).toBe('Widget Banner');
    expect(cells[0][3]).toBe('999');
    expect(cells[0][4]).toBe('Active');
    expect(cells[0][5]).toContain('2026');
    expect(cells[1][0]).toBe('32');
    expect(cells[1][1]).toBe('-');
    expect(cells[1][2]).toContain('Widget Footer');
    expect(cells[1][2]).toContain('https://example.com');
    expect(cells[1][3]).toBe('5');
    expect(cells[1][4]).toBe('Inactive');
    expect(root.textContent).toContain('Showing 1-2 of 2 widgets');

    // The widget title links to the widget detail/edit screen (/widgets/:id).
    const links = Array.from(root.querySelectorAll('#page-widgets-table tbody a')).map((link) => [
      link.textContent?.trim(),
      link.getAttribute('href'),
    ]);
    expect(links).toEqual([
      ['Widget Banner', '/widgets/31'],
      ['Widget Footer', '/widgets/32'],
    ]);
  });

  it('opens the widget detail when a widget title is clicked', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts();
    flushWidgets([makeWidget({ href: 'https://example.com', content: '<p>Isi widget</p>' })]);
    await settle(harness);

    (root.querySelector('#page-widget-31') as HTMLAnchorElement).click();
    await settle(harness);

    expect(TestBed.inject(Router).url).toBe('/widgets/31');

    const widgetRequest = httpMock.expectOne(`${WIDGETS_URL}/31`);
    expect(widgetRequest.request.method).toBe('GET');
    widgetRequest.flush({
      success: true,
      message: 'Detail widget',
      data: makeWidget({ href: 'https://example.com', content: '<p>Isi widget</p>' }),
    });
    await settle(harness);

    const detail = harness.routeDebugElement!.nativeElement as HTMLElement;
    // The widget screen opens read-only; the edit form is behind its Edit button.
    expect(detail.textContent).toContain('Widget Detail');
    expect(detail.querySelector('#widget-edit')).not.toBeNull();
    expect(detail.querySelector('#widget-href-current')?.textContent?.trim()).toBe(
      'https://example.com',
    );
    expect(detail.querySelector('#widget-content-preview p')?.textContent).toBe('Isi widget');
  });

  it('shows an empty message when the page has no widgets', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts();
    flushWidgets();
    await settle(harness);

    expect(root.querySelector('#page-widgets-table')).toBeTruthy();
    expect(root.textContent).toContain('This page has no widgets yet.');
    expect(root.textContent).toContain('No widgets');
  });

  it('loads the next widgets page when a pagination number is clicked', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts();
    flushWidgets([makeWidget()], widgetMeta({ total: 25, totalPages: 3, hasNextPage: true }));
    await settle(harness);

    const pageTwo = Array.from(root.querySelectorAll('.page-link')).find(
      (item) => item.textContent?.trim() === '2',
    ) as HTMLElement | undefined;
    expect(pageTwo).toBeTruthy();

    pageTwo!.click();
    // ngb-pagination uses an async EventEmitter that emits pageChange via setTimeout.
    await new Promise((resolve) => setTimeout(resolve, 0));

    flushWidgets(
      [makeWidget({ id: 40, category: 'footer', title: 'Widget 40' })],
      widgetMeta({ page: 2, total: 25, totalPages: 3, hasPrevPage: true, hasNextPage: true }),
      2,
    );
    await settle(harness);

    expect(root.textContent).toContain('Showing 11-11 of 25 widgets');
    expect(root.querySelector('#page-widgets-table')?.textContent).toContain('Widget 40');
  });

  it('reports a widgets request failure without breaking the form and reloads on Reload', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/12/edit');
    flushParents();
    flushThemes();
    flushDetail(makePage());
    flushPosts();

    const failed = httpMock.expectOne(
      (request) => request.url === WIDGETS_OF_PAGE_URL && request.params.get('page') === '1',
    );
    failed.flush(
      { success: false, message: 'Gagal memuat widget' },
      { status: 500, statusText: 'Internal Server Error' },
    );
    await settle(harness);

    expect(root.textContent).toContain('Gagal memuat widget');
    expect(root.textContent).toContain('This page has no widgets yet.');
    // Form edit tetap terisi walau daftar widget gagal dimuat.
    expect(field(root, '#page-name').value).toBe('About Us');

    (root.querySelector('#page-widgets-reload') as HTMLButtonElement).click();
    await settle(harness);

    flushWidgets([makeWidget()]);
    await settle(harness);

    expect(root.querySelector('#page-widgets-table')?.textContent).toContain('Widget Banner');
    expect(root.textContent).toContain('Showing 1-1 of 1 widgets');
    expect(root.textContent).not.toContain('Gagal memuat widget');
  });

  it('adds a post to this page through the Add Post modal and reloads the posts table', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openLoadedDetail(harness);

    (root.querySelector('#page-posts-add') as HTMLButtonElement).click();
    await settle(harness);

    // The modal only asks for the title; the page is fixed to the one being edited.
    const modal = modalRoot();
    expect(modal.textContent).toContain('Add Post');
    expect(modal.querySelector('#post-create-title')).toBeTruthy();
    expect(modal.querySelector('#post-create-page')).toBeNull();
    expect(modal.querySelector('#post-create-slug')).toBeNull();
    // No page list request: the modal reuses the page that is already open.
    httpMock.expectNone(
      (request) =>
        request.url === PAGES_URL &&
        request.params.get('limit') === '100' &&
        request.params.get('presence') === '1',
    );

    typeInModal('#post-create-title', 'Promo Akhir Tahun');
    submitModalForm();
    await settle(harness);

    const post = httpMock.expectOne(
      (request) => request.url === POSTS_URL && request.method === 'POST',
    );
    // Only title + pagesId are sent; the server fills slug/status/sorting/publishedDate.
    expect(post.request.body).toEqual({ title: 'Promo Akhir Tahun', pagesId: 12 });

    const created = makePost({ id: 40, title: 'Promo Akhir Tahun' });
    post.flush({ success: true, message: 'Post berhasil dibuat', data: created });
    await settle(harness);

    // The modal closes with the new post, the table shows the message and reloads.
    expect(document.querySelector('ngb-modal-window')).toBeNull();
    flushPosts([created]);
    await settle(harness);

    expect(root.textContent).toContain('Post "Promo Akhir Tahun" created.');
    expect(root.querySelector('#page-posts-table')?.textContent).toContain('Promo Akhir Tahun');
  });

  it('adds a widget to this page through the Add Widget modal and reloads the widgets table', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openLoadedDetail(harness);

    (root.querySelector('#page-widgets-add') as HTMLButtonElement).click();
    await settle(harness);

    // The modal only asks for the title; the page is fixed to the one being edited.
    const modal = modalRoot();
    expect(modal.textContent).toContain('Add Widget');
    expect(modal.querySelector('#widget-create-title')).toBeTruthy();
    expect(modal.querySelector('#widget-create-category')).toBeNull();
    expect(modal.querySelector('#widget-create-page')).toBeNull();

    typeInModal('#widget-create-title', 'Widget Banner');
    submitModalForm();
    await settle(harness);

    const widget = httpMock.expectOne(
      (request) => request.url === WIDGETS_URL && request.method === 'POST',
    );
    // `category` is required by the server, so the title is sent as the category as
    // well; h1/sorting/status/publishedDate use the server defaults.
    expect(widget.request.body).toEqual({
      title: 'Widget Banner',
      category: 'Widget Banner',
      pagesId: 12,
    });

    const created = makeWidget({ id: 40, title: 'Widget Banner', category: 'Widget Banner' });
    widget.flush({ success: true, message: 'Widget berhasil dibuat', data: created });
    await settle(harness);

    // The modal closes with the new widget, the table shows the message and reloads.
    expect(document.querySelector('ngb-modal-window')).toBeNull();
    flushWidgets([created]);
    await settle(harness);

    expect(root.textContent).toContain('Widget "Widget Banner" created.');
    expect(root.querySelector('#page-widgets-table')?.textContent).toContain('Widget Banner');
  });

  it('reports a non-numeric page id without loading anything', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openDetail(harness, '/pages/abc/edit');
    await settle(harness);

    expect(root.textContent).toContain('Invalid page id "abc".');
    httpMock.expectNone((request) => request.url === PAGES_URL);
  });
});
