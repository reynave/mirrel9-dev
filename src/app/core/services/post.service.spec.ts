import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { Post, PostListMeta, PostListResult } from '../models/post.model';
import { PostService } from './post.service';

const POSTS_URL = `${environment.apiUrl}/posts`;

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

describe('PostService', () => {
  let httpMock: HttpTestingController;
  let service: PostService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    service = TestBed.inject(PostService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('list() maps data + meta and omits the "all" status filter', () => {
    const meta: PostListMeta = {
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
      hasPrevPage: false,
      hasNextPage: false,
    };
    let result: PostListResult | undefined;

    service
      .list({ page: 1, limit: 10, search: 'selamat', status: 'all' })
      .subscribe((value) => (result = value));

    const req = httpMock.expectOne(
      (request) =>
        request.url === POSTS_URL &&
        request.params.get('page') === '1' &&
        request.params.get('limit') === '10' &&
        request.params.get('search') === 'selamat',
    );
    expect(req.request.method).toBe('GET');
    expect(req.request.params.has('status')).toBe(false);
    req.flush({ success: true, message: 'Daftar post', data: [demoPost], meta });

    expect(result).toEqual({ rows: [demoPost], meta });
  });

  it('list() sends status=0 when filtering drafts and falls back to empty rows', () => {
    let result: PostListResult | undefined;

    service.list({ status: '0' }).subscribe((value) => (result = value));

    const req = httpMock.expectOne(
      (request) => request.url === POSTS_URL && request.params.get('status') === '0',
    );
    req.flush({ success: true, message: 'Daftar post', data: null });

    expect(result).toEqual({ rows: [], meta: null });
  });

  it('create() posts title + pagesId to /posts and returns the created post', () => {
    const createdPost: Post = { ...demoPost, id: 40, title: 'Promo Akhir Tahun', pagesId: 13 };
    let result: Post | undefined;

    service
      .create({ title: 'Promo Akhir Tahun', pagesId: 13 })
      .subscribe((value) => (result = value));

    const req = httpMock.expectOne(POSTS_URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ title: 'Promo Akhir Tahun', pagesId: 13 });
    req.flush({ success: true, message: 'Post berhasil dibuat', data: createdPost });

    expect(result).toEqual(createdPost);
  });

  it('detail() fetches a single post by id from /posts/:id', () => {
    let result: Post | undefined;

    service.detail(21).subscribe((value) => (result = value));

    const req = httpMock.expectOne(`${POSTS_URL}/21`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Detail post', data: demoPost });

    expect(result).toEqual(demoPost);
  });

  it('update() sends a partial PUT body to /posts/:id and returns the saved post', () => {
    const updated: Post = { ...demoPost, title: 'Selamat Datang Baru', h1: 'Halo' };
    let result: Post | undefined;

    service
      .update(21, {
        title: 'Selamat Datang Baru',
        h1: 'Halo',
        publishedDate: '2026-12-24 08:15:30',
      })
      .subscribe((value) => (result = value));

    const req = httpMock.expectOne(`${POSTS_URL}/21`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      title: 'Selamat Datang Baru',
      h1: 'Halo',
      publishedDate: '2026-12-24 08:15:30',
    });
    req.flush({ success: true, message: 'Post berhasil diperbarui', data: updated });

    expect(result).toEqual(updated);
  });
});
