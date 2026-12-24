import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { Widget } from '../models/widget.model';
import { WidgetService } from './widget.service';

const WIDGETS_URL = `${environment.apiUrl}/widgets`;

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

describe('WidgetService', () => {
  let httpMock: HttpTestingController;
  let service: WidgetService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    service = TestBed.inject(WidgetService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('create() posts title + category + pagesId to /widgets and returns the new widget', () => {
    const createdWidget: Widget = { ...demoWidget, id: 40, title: 'Promo', category: 'Promo' };
    let result: Widget | undefined;

    service.create({ title: 'Promo', category: 'Promo', pagesId: 12 }).subscribe((value) => {
      result = value;
    });

    const req = httpMock.expectOne(WIDGETS_URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ title: 'Promo', category: 'Promo', pagesId: 12 });
    req.flush({ success: true, message: 'Widget berhasil dibuat', data: createdWidget });

    expect(result).toEqual(createdWidget);
  });

  it('detail() fetches a single widget by id from /widgets/:id', () => {
    let result: Widget | undefined;

    service.detail(31).subscribe((value) => (result = value));

    const req = httpMock.expectOne(`${WIDGETS_URL}/31`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Detail widget', data: demoWidget });

    expect(result).toEqual(demoWidget);
  });

  it('update() sends a partial PUT body to /widgets/:id and returns the saved widget', () => {
    const updated: Widget = { ...demoWidget, title: 'Widget Banner Baru', h1: 'Halo' };
    let result: Widget | undefined;

    service
      .update(31, {
        category: 'pagesWidgets',
        title: 'Widget Banner Baru',
        h1: 'Halo',
        publishedDate: '2026-12-24 08:15:30',
      })
      .subscribe((value) => (result = value));

    const req = httpMock.expectOne(`${WIDGETS_URL}/31`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      category: 'pagesWidgets',
      title: 'Widget Banner Baru',
      h1: 'Halo',
      publishedDate: '2026-12-24 08:15:30',
    });
    req.flush({ success: true, message: 'Widget berhasil diperbarui', data: updated });

    expect(result).toEqual(updated);
  });
});
