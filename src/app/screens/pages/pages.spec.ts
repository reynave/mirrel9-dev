import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NgbModalConfig } from '@ng-bootstrap/ng-bootstrap';
import { environment } from '../../../environments/environment';
import { Page, PageListMeta } from '../../core/models/page.model';
import { Pages } from './pages';

const PAGES_URL = `${environment.apiUrl}/pages`;
const THEMES_URL = `${environment.apiUrl}/themes`;

@Component({ selector: 'app-home-stub', template: '<p>home</p>' })
class HomeStub {}

@Component({ selector: 'app-logout-stub', template: '<p>logout</p>' })
class LogoutStub {}

/** Stand-in for the pages-detail screen: the list only navigates to it. */
@Component({ selector: 'app-pages-detail-stub', template: '<p>detail</p>' })
class PagesDetailStub {}

function makePage(overrides: Partial<Page> = {}): Page {
  return {
    id: 12,
    pagesId: 0,
    ilock: 0,
    landingPage: 0,
    status: 1,
    post: 0,
    postsCount: 0,
    widgetsCount: 0,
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
  total: 2,
  totalPages: 1,
  hasPrevPage: false,
  hasNextPage: false,
};

describe('Pages', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'pages', component: Pages },
          { path: 'pages/:id/edit', component: PagesDetailStub },
          { path: 'home', component: HomeStub },
          { path: 'logout', component: LogoutStub },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    // Modal Add Page: tanpa animasi supaya buka/tutup modal selesai sinkron di test.
    TestBed.inject(NgbModalConfig).animation = false;
  });

  afterEach(() => {
    // Modal ng-bootstrap dirender di document.body, di luar fixture: bersihkan sisa DOM.
    document
      .querySelectorAll('ngb-modal-window, ngb-modal-backdrop')
      .forEach((element) => element.remove());
    httpMock.verify();
  });

  async function openPages(harness: RouterTestingHarness): Promise<HTMLElement> {
    await harness.navigateByUrl('/pages', Pages);
    return harness.routeDebugElement!.nativeElement as HTMLElement;
  }

  /**
   * Flush the main list GET (limit=10) and the parent names GET (limit=100).
   * Both must ask for `presence=1` because DELETE on the server is a soft delete
   * (`presence = 0`), so deleted rows would otherwise stay in the table.
   */
  function flushList(rows: Page[], meta: PageListMeta, parents: Page[] = rows): void {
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
      data: parents,
      meta: { ...meta, limit: 100, totalPages: 1 },
    });
  }

  function findButton(root: HTMLElement, label: string): HTMLButtonElement {
    const button = Array.from(root.querySelectorAll('button')).find(
      (item) => item.textContent?.trim() === label,
    );

    if (!button) throw new Error(`Button "${label}" not found`);
    return button;
  }

  function statusToggle(row: HTMLElement): HTMLButtonElement {
    const toggle = row.querySelector('button.status-toggle') as HTMLButtonElement | null;
    if (!toggle) throw new Error('Status toggle not found');
    return toggle;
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

  /** Flush the parent options GET made by the `PagesCreate` modal (limit=100, presence=1). */
  function flushModalParents(rows: Page[] = [makePage()]): void {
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

  /** Flush the theme names GET made by the `PagesCreate` modal (`GET /themes`). */
  function flushModalThemes(names: string[] = ['about', 'home', 'pages', 'posts']): void {
    const req = httpMock.expectOne(THEMES_URL);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Daftar theme view', data: names });
  }

  /** The modal markup is rendered by ng-bootstrap directly under document.body. */
  function modalRoot(): HTMLElement {
    const modal = document.querySelector('ngb-modal-window');
    if (!modal) throw new Error('The Add Page modal is not open');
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

  it('loads and renders the page list including parent names', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPages(harness);

    flushList(
      [
        makePage({
          id: 12,
          name: 'About Us',
          slug: 'about-us',
          status: 1,
          postsCount: 4,
          widgetsCount: 2,
        }),
        makePage({
          id: 13,
          name: 'Vision Mission',
          slug: 'vision-mission',
          pagesId: 12,
          ilock: 1,
          status: 2,
        }),
      ],
      demoMeta,
    );
    await settle(harness);

    const rows = root.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(root.textContent).toContain('Showing 1-2 of 2 pages');

    // The "Parent" column shows the page name instead of the raw ID.
    const parentCell = rows[1].querySelectorAll('td')[2];
    expect(parentCell.textContent?.trim()).toBe('About Us');

    // "Posts" / "Widgets" columns: totals from the API, `0` when the page owns nothing.
    const countCell = (row: Element, selector: string): string => {
      const cell = row.querySelector(selector);
      if (!cell) throw new Error(`Cell "${selector}" not found`);
      return cell.textContent?.trim() ?? '';
    };

    expect(countCell(rows[0], 'td.page-posts-count')).toBe('4');
    expect(countCell(rows[0], 'td.page-widgets-count')).toBe('2');
    expect(countCell(rows[1], 'td.page-posts-count')).toBe('0');
    expect(countCell(rows[1], 'td.page-widgets-count')).toBe('0');

    // Status column renders the 3-state badge label.
    const statusCell = (row: Element) => row.querySelectorAll('td')[7];
    expect(statusCell(rows[0]).textContent?.trim()).toBe('Visible');
    expect(statusCell(rows[1]).textContent?.trim()).toBe('Unlisted');

    // Locked row: the status toggle and the Edit/Delete buttons are disabled.
    expect(statusToggle(rows[1] as HTMLElement).disabled).toBe(true);
    expect(findButton(rows[1] as HTMLElement, 'Edit').disabled).toBe(true);
    expect(findButton(rows[1] as HTMLElement, 'Delete').disabled).toBe(true);
    expect(rows[1].textContent).toContain('Locked');
  });

  it('sends the status filter to the API and reloads from the first page', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPages(harness);
    flushList([makePage()], demoMeta);
    await settle(harness);

    const select = root.querySelector('#page-status-filter') as HTMLSelectElement;
    select.value = '2';
    select.dispatchEvent(new Event('change'));

    const req = httpMock.expectOne(
      (request) => request.url === PAGES_URL && request.params.get('limit') === '10',
    );
    expect(req.request.params.get('status')).toBe('2');
    expect(req.request.params.get('page')).toBe('1');
    // Soft delete: the list always asks for presence=1 so deleted rows stay hidden.
    expect(req.request.params.get('presence')).toBe('1');
    req.flush({ success: true, message: 'Pages list', data: [makePage()], meta: demoMeta });

    await settle(harness);
    expect(httpMock.match(() => true).length).toBe(0);
  });

  it('loads the next page when a pagination number is clicked', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPages(harness);
    flushList([makePage()], { ...demoMeta, total: 25, totalPages: 3, hasNextPage: true });
    await settle(harness);

    const pageTwo = Array.from(root.querySelectorAll('.page-link')).find(
      (item) => item.textContent?.trim() === '2',
    ) as HTMLElement | undefined;
    expect(pageTwo).toBeTruthy();

    pageTwo!.click();
    // ngb-pagination uses an async EventEmitter that emits pageChange via setTimeout.
    await new Promise((resolve) => setTimeout(resolve, 0));

    const req = httpMock.expectOne(
      (request) => request.url === PAGES_URL && request.params.get('limit') === '10',
    );
    expect(req.request.params.get('page')).toBe('2');
    req.flush({
      success: true,
      message: 'Pages list',
      data: [makePage({ id: 30, name: 'Contact' })],
      meta: { ...demoMeta, page: 2, total: 25, totalPages: 3, hasPrevPage: true },
    });

    await settle(harness);
    expect(root.textContent).toContain('Showing 11-11 of 25 pages');
  });

  it('cycles the table status toggle: Visible -> Disable -> Unlisted -> Visible', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPages(harness);
    flushList([makePage({ id: 12, status: 1 })], demoMeta);
    await settle(harness);

    const steps = [
      { next: 0, label: 'Disable' },
      { next: 2, label: 'Unlisted' },
      { next: 1, label: 'Visible' },
    ] as const;

    for (const step of steps) {
      // One extra stabilisation: busyId is cleared in the `finally` after the reload settles,
      // which re-enables the toggle for the next click.
      await settle(harness);
      const toggle = statusToggle(root.querySelector('tbody tr') as HTMLElement);
      expect(toggle.disabled).toBe(false);
      toggle.click();
      await settle(harness);

      const req = httpMock.expectOne(`${PAGES_URL}/12`, `PUT status -> ${step.next}`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ status: step.next });
      req.flush({
        success: true,
        message: 'Halaman berhasil diperbarui',
        data: makePage({ id: 12, status: step.next }),
      });

      await settle(harness);
      flushList([makePage({ id: 12, status: step.next })], demoMeta);
      await settle(harness);

      expect(statusToggle(root.querySelector('tbody tr') as HTMLElement).textContent?.trim()).toBe(
        step.label,
      );
      expect(root.textContent).toContain(`Status "About Us" changed to ${step.label}.`);
    }
  });

  it('shows the API error when the status toggle is rejected', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPages(harness);
    flushList([makePage({ id: 12, status: 1 })], demoMeta);
    await settle(harness);

    statusToggle(root.querySelector('tbody tr') as HTMLElement).click();
    await settle(harness);

    const req = httpMock.expectOne(`${PAGES_URL}/12`);
    req.flush(
      {
        success: false,
        message:
          'Halaman terkunci (ilock = 1). Kirim {"ilock": 0} untuk membuka kunci terlebih dahulu',
      },
      { status: 423, statusText: 'Locked' },
    );
    await settle(harness);

    expect(root.textContent).toContain('Halaman terkunci (ilock = 1)');
    expect(statusToggle(root.querySelector('tbody tr') as HTMLElement).textContent?.trim()).toBe(
      'Visible',
    );
  });

  it('deletes a page after inline confirmation', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPages(harness);
    flushList([makePage({ id: 12 })], demoMeta);
    await settle(harness);

    findButton(root, 'Delete').click();
    await settle(harness);

    // No DELETE is sent before the "Yes" button is clicked.
    httpMock.expectNone(`${PAGES_URL}/12`);
    expect(root.textContent).toContain('Delete?');

    findButton(root, 'Yes').click();
    await settle(harness);

    const req = httpMock.expectOne(`${PAGES_URL}/12`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ success: true, message: 'Page deleted', data: null });

    await settle(harness);
    flushList([], { ...demoMeta, total: 0, totalPages: 0 });
    await settle(harness);

    expect(root.textContent).toContain('Page "About Us" deleted.');
    expect(root.textContent).toContain('No pages match the current filters.');
  });

  it('opens the pages-detail screen in edit mode when Edit is clicked', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPages(harness);
    flushList([makePage({ id: 12 })], demoMeta);
    await settle(harness);

    findButton(root, 'Edit').click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/pages/12/edit'));
  });

  it('opens the Add Page modal with the simple form instead of navigating', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPages(harness);
    flushList([makePage()], demoMeta);
    await settle(harness);

    findButton(root, 'Add Page').click();
    await settle(harness);
    flushModalParents([
      makePage({ id: 12, name: 'About Us' }),
      makePage({ id: 13, name: 'Contact' }),
    ]);
    flushModalThemes();
    await settle(harness);

    // Still on the list: adding a page is a modal now, not a separate route.
    expect(TestBed.inject(Router).url).toBe('/pages');

    const modal = modalRoot();
    expect(modal.textContent).toContain('Add Page');
    expect(modal.querySelector('#page-create-name')).toBeTruthy();
    expect(modal.querySelector('#page-create-parent')).toBeTruthy();
    expect(modal.querySelector('#page-create-themes')).toBeTruthy();
    expect(modal.querySelector('#page-create-status')).toBeTruthy();
    // The simple create form never asks for slug/url/SEO/sorting fields.
    expect(modal.querySelector('#page-slug')).toBeNull();
    expect(modal.querySelector('#page-url')).toBeNull();

    const parentNames = Array.from(
      (modalField('#page-create-parent') as HTMLSelectElement).options,
    ).map((option) => option.textContent?.trim());
    expect(parentNames).toEqual(['- No parent (root) -', 'About Us', 'Contact']);

    const themeNames = Array.from(
      (modalField('#page-create-themes') as HTMLSelectElement).options,
    ).map((option) => option.textContent?.trim());
    expect(themeNames).toEqual(['- Default (pages.ejs) -', 'about', 'home', 'pages', 'posts']);
  });

  it('creates a page through the Add Page modal and reloads the list', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPages(harness);
    flushList([makePage()], demoMeta);
    await settle(harness);

    findButton(root, 'Add Page').click();
    await settle(harness);
    flushModalParents([makePage({ id: 12, name: 'About Us' })]);
    flushModalThemes();
    await settle(harness);

    const nameInput = modalField('#page-create-name') as HTMLInputElement;
    nameInput.value = 'Contact';
    nameInput.dispatchEvent(new Event('input'));
    selectByLabel('#page-create-parent', 'About Us');
    selectByLabel('#page-create-themes', 'about');
    await settle(harness);

    submitModalForm();
    await settle(harness);

    const post = httpMock.expectOne(
      (request) => request.url === PAGES_URL && request.method === 'POST',
    );
    // Only the four simple fields are sent; the server fills the defaults.
    expect(post.request.body).toEqual({
      name: 'Contact',
      pagesId: 12,
      themes: 'about',
      status: 1,
    });

    const created = makePage({ id: 21, name: 'Contact', pagesId: 12, themes: 'about' });
    post.flush({ success: true, message: 'Halaman berhasil dibuat', data: created });
    await settle(harness);

    // The modal closes with the new page, the list shows the message and reloads.
    expect(document.querySelector('ngb-modal-window')).toBeNull();
    flushList([created, makePage()], { ...demoMeta, total: 2 });
    await settle(harness);

    expect(root.textContent).toContain('Page "Contact" created.');
    expect(root.textContent).toContain('Contact');
  });

  it('keeps the modal open and shows the API error when the save fails', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPages(harness);
    flushList([makePage()], demoMeta);
    await settle(harness);

    findButton(root, 'Add Page').click();
    await settle(harness);
    flushModalParents();
    flushModalThemes();
    await settle(harness);

    const nameInput = modalField('#page-create-name') as HTMLInputElement;
    nameInput.value = 'Contact';
    nameInput.dispatchEvent(new Event('input'));
    submitModalForm();
    await settle(harness);

    const post = httpMock.expectOne(
      (request) => request.url === PAGES_URL && request.method === 'POST',
    );
    post.flush(
      { success: false, message: 'Nama halaman wajib diisi' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await settle(harness);

    expect(modalRoot().textContent).toContain('Nama halaman wajib diisi');
    // The list itself stays untouched: no success message, no reload.
    expect(root.textContent).not.toContain('created.');
    httpMock.expectNone(
      (request) =>
        request.url === PAGES_URL && request.method === 'GET' && request.params.has('limit'),
    );
  });

  it('closes the Add Page modal on Cancel without sending a request', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPages(harness);
    flushList([makePage()], demoMeta);
    await settle(harness);

    findButton(root, 'Add Page').click();
    await settle(harness);
    flushModalParents();
    flushModalThemes();
    await settle(harness);

    (modalRoot().querySelector('#page-create-cancel') as HTMLButtonElement).click();
    await settle(harness);

    expect(document.querySelector('ngb-modal-window')).toBeNull();
    expect(root.textContent).not.toContain('created.');
    httpMock.expectNone((request) => request.method === 'POST');
  });

  it('validates the required name inside the Add Page modal before sending', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openPages(harness);
    flushList([makePage()], demoMeta);
    await settle(harness);

    findButton(root, 'Add Page').click();
    await settle(harness);
    flushModalParents();
    flushModalThemes();
    await settle(harness);

    submitModalForm();
    await settle(harness);

    expect(modalRoot().textContent).toContain('Page name is required.');
    httpMock.expectNone((request) => request.method === 'POST');
  });

  it('shows the save result sent by pages-detail through the navigation state', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);

    // Navigate from another screen so the /pages navigation carries the `pagesMessage` state.
    await harness.navigateByUrl('/home', HomeStub);
    await router.navigate(['/pages'], { state: { pagesMessage: 'Page "About Us" updated.' } });

    // The router outlet activates Pages on the next change detection run.
    await settle(harness);
    const root = harness.routeDebugElement!.nativeElement as HTMLElement;
    flushList([makePage()], demoMeta);
    await settle(harness);

    expect(root.textContent).toContain('Page "About Us" updated.');
  });
});
