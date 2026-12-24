import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { Page, PageListMeta } from '../models/page.model';
import { Post, PostListMeta } from '../models/post.model';
import { Widget, WidgetListMeta } from '../models/widget.model';
import { PageService } from './page.service';

const PAGES_URL = `${environment.apiUrl}/pages`;

const demoPage: Page = {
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
  metadataDescription: 'About us page',
  metadataKeywords: 'about, profile',
  metadataImage: '',
  sorting: 999,
  href: '',
  hrefTargetBlank: 0,
  presence: 1,
  inputDate: '2026-12-11 15:57:42',
  updateDate: '2026-12-11 15:57:42',
  inputBy: 1,
  updateBy: 1,
};

const demoMeta: PageListMeta = {
  page: 1,
  limit: 10,
  total: 1,
  totalPages: 1,
  hasPrevPage: false,
  hasNextPage: false,
};

const demoPost: Post = {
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
};

const demoPostMeta: PostListMeta = {
  page: 2,
  limit: 10,
  total: 25,
  totalPages: 3,
  hasPrevPage: true,
  hasNextPage: true,
};

const demoWidget: Widget = {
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
};

const demoWidgetMeta: WidgetListMeta = {
  page: 2,
  limit: 10,
  total: 25,
  totalPages: 3,
  hasPrevPage: true,
  hasNextPage: true,
};

describe('PageService', () => {
  let httpMock: HttpTestingController;
  let service: PageService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    service = TestBed.inject(PageService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('list() maps data + meta and omits "all" filters', () => {
    let result: { rows: Page[]; meta: PageListMeta | null } | undefined;

    service
      .list({ page: 2, limit: 10, search: 'about', status: 'all', presence: '1' })
      .subscribe((value) => (result = value));

    const req = httpMock.expectOne(
      (request) =>
        request.url === PAGES_URL &&
        request.params.get('page') === '2' &&
        request.params.get('limit') === '10' &&
        request.params.get('search') === 'about' &&
        request.params.get('presence') === '1',
    );
    expect(req.request.method).toBe('GET');
    expect(req.request.params.has('status')).toBe(false);
    expect(req.request.params.has('landingPage')).toBe(false);
    expect(req.request.params.has('pagesId')).toBe(false);

    req.flush({ success: true, message: 'Pages list', data: [demoPage], meta: demoMeta });

    expect(result).toEqual({ rows: [demoPage], meta: demoMeta });
  });

  it('list() falls back to an empty array and null meta when the response has no data', () => {
    let result: { rows: Page[]; meta: PageListMeta | null } | undefined;

    service.list().subscribe((value) => (result = value));

    const req = httpMock.expectOne(PAGES_URL);
    expect(req.request.params.keys().length).toBe(0);
    req.flush({ success: true, message: 'Pages list' });

    expect(result).toEqual({ rows: [], meta: null });
  });

  it('list() sends status=2 when filtering Unlisted pages', () => {
    service.list({ status: '2' }).subscribe();

    const req = httpMock.expectOne(
      (request) => request.url === PAGES_URL && request.params.get('status') === '2',
    );
    req.flush({ success: true, message: 'Pages list', data: [demoPage], meta: demoMeta });
  });

  it('detail() fetches a single page by id', () => {
    let result: Page | undefined;

    service.detail(12).subscribe((value) => (result = value));

    const req = httpMock.expectOne(`${PAGES_URL}/12`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Page detail', data: demoPage });

    expect(result).toEqual(demoPage);
  });

  it('posts() fetches the posts of one page from /pages/:id/posts', () => {
    let result: { rows: Post[]; meta: PostListMeta | null } | undefined;

    service
      .posts(12, { page: 2, limit: 10, search: 'panduan', status: 'all' })
      .subscribe((value) => (result = value));

    const req = httpMock.expectOne(
      (request) =>
        request.url === `${PAGES_URL}/12/posts` &&
        request.params.get('page') === '2' &&
        request.params.get('limit') === '10' &&
        request.params.get('search') === 'panduan',
    );
    expect(req.request.method).toBe('GET');
    // 'all' means no status filter: the CMS lists draft + published posts.
    expect(req.request.params.has('status')).toBe(false);
    // The relation comes from the path, never from a pagesId query param.
    expect(req.request.params.has('pagesId')).toBe(false);

    req.flush({
      success: true,
      message: 'Daftar post halaman',
      data: [demoPost],
      meta: demoPostMeta,
    });

    expect(result).toEqual({ rows: [demoPost], meta: demoPostMeta });
  });

  it('posts() falls back to an empty array and null meta when the response has no data', () => {
    let result: { rows: Post[]; meta: PostListMeta | null } | undefined;

    service.posts(12).subscribe((value) => (result = value));

    const req = httpMock.expectOne(`${PAGES_URL}/12/posts`);
    expect(req.request.params.keys().length).toBe(0);
    req.flush({ success: true, message: 'Daftar post halaman' });

    expect(result).toEqual({ rows: [], meta: null });
  });

  it('widgets() fetches the widgets of one page from /pages/:id/widgets', () => {
    let result: { rows: Widget[]; meta: WidgetListMeta | null } | undefined;

    service
      .widgets(12, { page: 2, limit: 10, search: 'banner', status: 'all' })
      .subscribe((value) => (result = value));

    const req = httpMock.expectOne(
      (request) =>
        request.url === `${PAGES_URL}/12/widgets` &&
        request.params.get('page') === '2' &&
        request.params.get('limit') === '10' &&
        request.params.get('search') === 'banner',
    );
    expect(req.request.method).toBe('GET');
    // 'all' means no status filter: the CMS lists active + inactive widgets.
    expect(req.request.params.has('status')).toBe(false);
    // The relation comes from the path, never from a pagesId query param.
    expect(req.request.params.has('pagesId')).toBe(false);

    req.flush({
      success: true,
      message: 'Daftar widget halaman',
      data: [demoWidget],
      meta: demoWidgetMeta,
    });

    expect(result).toEqual({ rows: [demoWidget], meta: demoWidgetMeta });
  });

  it('widgets() falls back to an empty array and null meta when the response has no data', () => {
    let result: { rows: Widget[]; meta: WidgetListMeta | null } | undefined;

    service.widgets(12).subscribe((value) => (result = value));

    const req = httpMock.expectOne(`${PAGES_URL}/12/widgets`);
    expect(req.request.params.keys().length).toBe(0);
    req.flush({ success: true, message: 'Daftar widget halaman' });

    expect(result).toEqual({ rows: [], meta: null });
  });

  it('themes() fetches the theme view names from /themes', () => {
    let result: string[] | undefined;

    service.themes().subscribe((value) => (result = value));

    const req = httpMock.expectOne(`${environment.apiUrl}/themes`);
    expect(req.request.method).toBe('GET');
    req.flush({
      success: true,
      message: 'Daftar theme view',
      data: ['about', 'home', 'pages', 'posts'],
    });

    expect(result).toEqual(['about', 'home', 'pages', 'posts']);
  });

  it('create() sends a POST with the new page body', () => {
    let result: Page | undefined;
    const payload = { name: 'Contact', themes: 'contact', sorting: 999, status: 1 as const };

    service.create(payload).subscribe((value) => (result = value));

    const req = httpMock.expectOne(PAGES_URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush({
      success: true,
      message: 'Page created',
      data: { ...demoPage, id: 13, name: 'Contact' },
    });

    expect(result?.id).toBe(13);
  });

  it('update() sends a partial PUT body to /pages/:id', () => {
    service.update(12, { name: 'About Us Updated', sorting: 5 }).subscribe();

    const req = httpMock.expectOne(`${PAGES_URL}/12`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ name: 'About Us Updated', sorting: 5 });
    req.flush({ success: true, message: 'Page updated', data: demoPage });
  });

  it('lock() sends PUT { ilock: 1 }', () => {
    service.lock(12).subscribe();

    const req = httpMock.expectOne(`${PAGES_URL}/12`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ ilock: 1 });
    req.flush({ success: true, message: 'Page locked', data: { ...demoPage, ilock: 1 } });
  });

  it('unlock() sends only { ilock: 0 } as required by the server', () => {
    service.unlock(12).subscribe();

    const req = httpMock.expectOne(`${PAGES_URL}/12`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ ilock: 0 });
    expect(Object.keys(req.request.body as object)).toEqual(['ilock']);
    req.flush({ success: true, message: 'Page unlocked', data: { ...demoPage, ilock: 0 } });
  });

  it('remove() sends DELETE to /pages/:id', () => {
    let deleted = false;

    service.remove(12).subscribe(() => (deleted = true));

    const req = httpMock.expectOne(`${PAGES_URL}/12`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ success: true, message: 'Page deleted', data: null });

    expect(deleted).toBe(true);
  });
});
