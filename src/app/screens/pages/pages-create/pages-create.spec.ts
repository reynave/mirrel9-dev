import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { environment } from '../../../../environments/environment';
import { Page, PageListMeta } from '../../../core/models/page.model';
import { PagesCreate } from './pages-create';

const PAGES_URL = `${environment.apiUrl}/pages`;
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
  limit: 100,
  total: 2,
  totalPages: 1,
  hasPrevPage: false,
  hasNextPage: false,
};

describe('PagesCreate', () => {
  let httpMock: HttpTestingController;
  /** Stub pengganti `NgbActiveModal`; modal asli disediakan oleh `NgbModal.open()`. */
  let activeModal: { close: ReturnType<typeof vi.fn>; dismiss: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    activeModal = { close: vi.fn(), dismiss: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NgbActiveModal, useValue: activeModal },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  async function render(): Promise<{ fixture: ComponentFixture<PagesCreate>; root: HTMLElement }> {
    const fixture = TestBed.createComponent(PagesCreate);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    await settle(fixture);
    return { fixture, root };
  }

  /**
   * The app is zoneless: signal updates from HTTP callbacks are not rendered
   * immediately, so change detection is forced manually after waiting for stability.
   */
  async function settle(fixture: ComponentFixture<PagesCreate>): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** Flush the parent options GET (limit=100, presence=1 hides soft-deleted pages). */
  function flushParents(rows: Page[] = [makePage(), makePage({ id: 13, name: 'Contact' })]): void {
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
      meta: { ...demoMeta, total: rows.length },
    });
  }

  /** Flush the theme names GET used by the Themes select (`themes/view/*.ejs`). */
  function flushThemes(names: string[] = ['about', 'home', 'pages', 'posts']): void {
    const req = httpMock.expectOne(THEMES_URL);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Daftar theme view', data: names });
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

  /** `[ngValue]` renders option values the Angular way, so pick the option by its label. */
  function selectByLabel(root: HTMLElement, selector: string, label: string): void {
    const select = field(root, selector) as HTMLSelectElement;
    const option = Array.from(select.options).find((item) => item.textContent?.trim() === label);
    if (!option) throw new Error(`Option "${label}" not found in ${selector}`);
    select.value = option.value;
    select.dispatchEvent(new Event('change'));
  }

  function submitForm(root: HTMLElement): void {
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
  }

  it('only renders the simple create fields and loads the parent page options', async () => {
    const { fixture, root } = await render();
    flushParents();
    flushThemes();
    await settle(fixture);

    expect(root.querySelector('#page-create-name')).toBeTruthy();
    expect(root.querySelector('#page-create-parent')).toBeTruthy();
    expect(root.querySelector('#page-create-themes')).toBeTruthy();
    expect(root.querySelector('#page-create-status')).toBeTruthy();
    // The create form stays simple: no slug/url/SEO/sorting fields here.
    expect(root.querySelector('#page-slug')).toBeNull();
    expect(root.querySelector('#page-url')).toBeNull();
    expect(root.querySelector('#page-sorting')).toBeNull();
    expect(root.querySelector('#page-meta-description')).toBeNull();

    const parentNames = Array.from(
      (field(root, '#page-create-parent') as HTMLSelectElement).options,
    ).map((option) => option.textContent?.trim());
    expect(parentNames).toEqual(['- No parent (root) -', 'About Us', 'Contact']);

    // Themes is a select fed by GET /themes (the *.ejs files in themes/view).
    const themesSelect = field(root, '#page-create-themes') as HTMLSelectElement;
    expect(themesSelect.tagName).toBe('SELECT');
    const themeNames = Array.from(themesSelect.options).map((option) => option.textContent?.trim());
    expect(themeNames).toEqual([DEFAULT_THEME_LABEL, 'about', 'home', 'pages', 'posts']);
  });

  it('creates a page via POST with only name, pagesId, themes, and status, then closes', async () => {
    const { fixture, root } = await render();
    flushParents();
    flushThemes();
    await settle(fixture);

    type(root, '#page-create-name', 'Contact');
    selectByLabel(root, '#page-create-parent', 'About Us');
    selectByLabel(root, '#page-create-themes', 'about');
    submitForm(root);
    await settle(fixture);

    const req = httpMock.expectOne(
      (request) => request.url === PAGES_URL && request.method === 'POST',
    );
    // toEqual: nothing else is sent, so the server fills its defaults
    // (slug/url from the name, sorting 999, landingPage 0, presence 1).
    expect(req.request.body).toEqual({
      name: 'Contact',
      pagesId: 12,
      themes: 'about',
      status: 1,
    });

    const created = makePage({ id: 20, name: 'Contact', pagesId: 12, themes: 'about' });
    req.flush({ success: true, message: 'Halaman berhasil dibuat', data: created });
    await settle(fixture);

    expect(activeModal.close).toHaveBeenCalledWith(created);
    expect(activeModal.dismiss).not.toHaveBeenCalled();
  });

  it('keeps the Default theme option and still submits when the theme list fails to load', async () => {
    const { fixture, root } = await render();
    flushParents();
    httpMock
      .expectOne(THEMES_URL)
      .flush(
        { success: false, message: 'Server error' },
        { status: 500, statusText: 'Internal Server Error' },
      );
    await settle(fixture);

    const themesSelect = field(root, '#page-create-themes') as HTMLSelectElement;
    expect(Array.from(themesSelect.options).map((option) => option.textContent?.trim())).toEqual([
      DEFAULT_THEME_LABEL,
    ]);

    type(root, '#page-create-name', 'Contact');
    submitForm(root);
    await settle(fixture);

    const req = httpMock.expectOne(
      (request) => request.url === PAGES_URL && request.method === 'POST',
    );
    // Nothing selected = server default template (themes/view/pages.ejs).
    expect(req.request.body).toEqual({ name: 'Contact', pagesId: 0, themes: '', status: 1 });
    req.flush({
      success: true,
      message: 'Halaman berhasil dibuat',
      data: makePage({ id: 22, name: 'Contact', themes: '' }),
    });
    await settle(fixture);

    expect(activeModal.close).toHaveBeenCalled();
  });

  it('sends the selected status (Unlisted = 2)', async () => {
    const { fixture, root } = await render();
    flushParents();
    flushThemes();
    await settle(fixture);

    type(root, '#page-create-name', 'Promo');
    const statusSelect = field(root, '#page-create-status') as HTMLSelectElement;
    const options = Array.from(statusSelect.options).map((option) => [
      option.value,
      option.textContent?.trim(),
    ]);
    expect(options).toEqual([
      ['1', 'Visible'],
      ['0', 'Disable'],
      ['2', 'Unlisted'],
    ]);

    statusSelect.value = '2';
    statusSelect.dispatchEvent(new Event('change'));
    submitForm(root);
    await settle(fixture);

    const req = httpMock.expectOne(
      (request) => request.url === PAGES_URL && request.method === 'POST',
    );
    expect((req.request.body as Record<string, unknown>)['status']).toBe(2);
    req.flush({
      success: true,
      message: 'Halaman berhasil dibuat',
      data: makePage({ id: 21, name: 'Promo', status: 2 }),
    });
    await settle(fixture);

    expect(activeModal.close).toHaveBeenCalled();
  });

  it('validates the required name before sending a request', async () => {
    const { fixture, root } = await render();
    flushParents();
    flushThemes();
    await settle(fixture);

    submitForm(root);
    await settle(fixture);

    expect(root.textContent).toContain('Page name is required.');
    httpMock.expectNone((request) => request.method === 'POST');
    expect(activeModal.close).not.toHaveBeenCalled();
  });

  it('shows the API error and stays open when the POST fails', async () => {
    const { fixture, root } = await render();
    flushParents();
    flushThemes();
    await settle(fixture);

    type(root, '#page-create-name', 'Contact');
    submitForm(root);
    await settle(fixture);

    const req = httpMock.expectOne(
      (request) => request.url === PAGES_URL && request.method === 'POST',
    );
    req.flush(
      { success: false, message: 'Nama halaman wajib diisi' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await settle(fixture);

    expect(root.textContent).toContain('Nama halaman wajib diisi');
    expect(activeModal.close).not.toHaveBeenCalled();
    // The Save button is usable again after the failure.
    expect((root.querySelector('#page-create-submit') as HTMLButtonElement).disabled).toBe(false);
  });

  it('dismisses the modal on Cancel without sending a request', async () => {
    const { fixture, root } = await render();
    flushParents();
    flushThemes();
    await settle(fixture);

    (root.querySelector('#page-create-cancel') as HTMLButtonElement).click();

    expect(activeModal.dismiss).toHaveBeenCalledWith('cancel');
    expect(activeModal.close).not.toHaveBeenCalled();
    httpMock.expectNone((request) => request.method === 'POST');
  });
});
