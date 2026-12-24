import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { environment } from '../../../../environments/environment';
import { Page, PageListMeta } from '../../../core/models/page.model';
import { Post } from '../../../core/models/post.model';
import { PostCreate, POST_CREATE_PAGES_ID } from './post-create';

const PAGES_URL = `${environment.apiUrl}/pages`;
const POSTS_URL = `${environment.apiUrl}/posts`;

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

function makePost(overrides: Partial<Post> = {}): Post {
  return {
    id: 40,
    usersGroupId: 0,
    pagesId: 12,
    category: '',
    slug: 'promo-akhir-tahun',
    title: 'Promo Akhir Tahun',
    h1: '',
    h2: '',
    h3: '',
    h4: '',
    h5: '',
    h6: '',
    img: '',
    publishedDate: '2026-12-24 09:00:00',
    content: '',
    sorting: 999,
    status: 1,
    inputDate: '2026-12-24 09:00:00',
    updateDate: '2026-12-24 09:00:00',
    inputBy: 1,
    updateBy: 1,
    pageSlug: 'about-us',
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

describe('PostCreate', () => {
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

  async function render(): Promise<{ fixture: ComponentFixture<PostCreate>; root: HTMLElement }> {
    const fixture = TestBed.createComponent(PostCreate);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    await settle(fixture);
    return { fixture, root };
  }

  /**
   * The app is zoneless: signal updates from HTTP callbacks are not rendered
   * immediately, so change detection is forced manually after waiting for stability.
   */
  async function settle(fixture: ComponentFixture<PostCreate>): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** Flush the page options GET (limit=100, presence=1 hides soft-deleted pages). */
  function flushPages(rows: Page[] = [makePage(), makePage({ id: 13, name: 'Contact' })]): void {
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

  it('only renders the title and page fields and loads the page options', async () => {
    const { fixture, root } = await render();
    flushPages();
    await settle(fixture);

    expect(root.querySelector('#post-create-title')).toBeTruthy();
    expect(root.querySelector('#post-create-page')).toBeTruthy();
    // The create form stays simple: everything else uses the server defaults.
    expect(root.querySelector('#post-create-slug')).toBeNull();
    expect(root.querySelector('#post-create-status')).toBeNull();
    expect(root.querySelector('#post-create-category')).toBeNull();
    expect(root.querySelector('#post-create-content')).toBeNull();

    const pageNames = Array.from(
      (field(root, '#post-create-page') as HTMLSelectElement).options,
    ).map((option) => option.textContent?.trim());
    expect(pageNames).toEqual(['- No page -', 'About Us', 'Contact']);
  });

  it('creates a post via POST with only title and pagesId, then closes', async () => {
    const { fixture, root } = await render();
    flushPages();
    await settle(fixture);

    type(root, '#post-create-title', '  Promo Akhir Tahun  ');
    selectByLabel(root, '#post-create-page', 'About Us');
    submitForm(root);
    await settle(fixture);

    const req = httpMock.expectOne(
      (request) => request.url === POSTS_URL && request.method === 'POST',
    );
    // toEqual: nothing else is sent, so the server fills its defaults
    // (slug from the title, status 1, sorting 999, publishedDate now).
    expect(req.request.body).toEqual({ title: 'Promo Akhir Tahun', pagesId: 12 });

    const created = makePost();
    req.flush({ success: true, message: 'Post berhasil dibuat', data: created });
    await settle(fixture);

    expect(activeModal.close).toHaveBeenCalledWith(created);
    expect(activeModal.dismiss).not.toHaveBeenCalled();
  });

  it('hides the Page select and posts to the locked page when opened from a page detail', async () => {
    // `PagesDetail` opens the modal with a custom injector providing the page id, so the
    // whole test module is rebuilt with that provider.
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NgbActiveModal, useValue: activeModal },
        { provide: POST_CREATE_PAGES_ID, useValue: 12 },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);

    const { fixture, root } = await render();

    // Only the title is asked for; the page list is not loaded at all.
    expect(root.querySelector('#post-create-title')).toBeTruthy();
    expect(root.querySelector('#post-create-page')).toBeNull();
    httpMock.expectNone((request) => request.url === PAGES_URL);

    type(root, '#post-create-title', 'Promo Akhir Tahun');
    submitForm(root);
    await settle(fixture);

    const req = httpMock.expectOne(
      (request) => request.url === POSTS_URL && request.method === 'POST',
    );
    expect(req.request.body).toEqual({ title: 'Promo Akhir Tahun', pagesId: 12 });
    req.flush({ success: true, message: 'Post berhasil dibuat', data: makePost() });
    await settle(fixture);

    expect(activeModal.close).toHaveBeenCalledWith(makePost());
  });

  it('keeps "- No page -" and still submits when the page list fails to load', async () => {
    const { fixture, root } = await render();
    httpMock
      .expectOne((request) => request.url === PAGES_URL && request.params.get('limit') === '100')
      .flush(
        { success: false, message: 'Server error' },
        { status: 500, statusText: 'Internal Server Error' },
      );
    await settle(fixture);

    const pageSelect = field(root, '#post-create-page') as HTMLSelectElement;
    expect(Array.from(pageSelect.options).map((option) => option.textContent?.trim())).toEqual([
      '- No page -',
    ]);

    type(root, '#post-create-title', 'Promo');
    submitForm(root);
    await settle(fixture);

    const req = httpMock.expectOne(
      (request) => request.url === POSTS_URL && request.method === 'POST',
    );
    // Nothing selected = post without a page (pagesId 0).
    expect(req.request.body).toEqual({ title: 'Promo', pagesId: 0 });
    req.flush({
      success: true,
      message: 'Post berhasil dibuat',
      data: makePost({ id: 41, title: 'Promo', pagesId: 0, pageSlug: null }),
    });
    await settle(fixture);

    expect(activeModal.close).toHaveBeenCalled();
  });

  it('validates the required title before sending a request', async () => {
    const { fixture, root } = await render();
    flushPages();
    await settle(fixture);

    submitForm(root);
    await settle(fixture);

    expect(root.textContent).toContain('Post title is required.');
    httpMock.expectNone((request) => request.method === 'POST');
    expect(activeModal.close).not.toHaveBeenCalled();
  });

  it('shows the API error and stays open when the POST fails', async () => {
    const { fixture, root } = await render();
    flushPages();
    await settle(fixture);

    type(root, '#post-create-title', 'Promo');
    submitForm(root);
    await settle(fixture);

    const req = httpMock.expectOne(
      (request) => request.url === POSTS_URL && request.method === 'POST',
    );
    req.flush(
      { success: false, message: 'Judul post wajib diisi' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await settle(fixture);

    expect(root.textContent).toContain('Judul post wajib diisi');
    expect(activeModal.close).not.toHaveBeenCalled();
    // The Save button is usable again after the failure.
    expect((root.querySelector('#post-create-submit') as HTMLButtonElement).disabled).toBe(false);
  });

  it('dismisses the modal on Cancel without sending a request', async () => {
    const { fixture, root } = await render();
    flushPages();
    await settle(fixture);

    (root.querySelector('#post-create-cancel') as HTMLButtonElement).click();

    expect(activeModal.dismiss).toHaveBeenCalledWith('cancel');
    expect(activeModal.close).not.toHaveBeenCalled();
    httpMock.expectNone((request) => request.method === 'POST');
  });
});
