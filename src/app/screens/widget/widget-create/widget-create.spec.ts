import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { environment } from '../../../../environments/environment';
import { Widget } from '../../../core/models/widget.model';
import { WidgetCreate, WIDGET_CREATE_PAGES_ID } from './widget-create';

const WIDGETS_URL = `${environment.apiUrl}/widgets`;

function makeWidget(overrides: Partial<Widget> = {}): Widget {
  return {
    id: 40,
    pagesId: 12,
    category: 'Promo Banner',
    title: 'Promo Banner',
    h1: 'Promo Banner',
    h2: '',
    h3: '',
    h4: '',
    h5: '',
    h6: '',
    img: '',
    href: '',
    content: '',
    publishedDate: '2026-12-24 09:00:00',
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

describe('WidgetCreate', () => {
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
        // `PagesDetail` membuka modal ini dengan injector berisi id halaman (12 = About Us).
        { provide: WIDGET_CREATE_PAGES_ID, useValue: 12 },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  /** Modal ini selalu dibuka dari halaman detail, jadi `pagesId` sudah tersedia. */
  async function render(): Promise<{ fixture: ComponentFixture<WidgetCreate>; root: HTMLElement }> {
    const fixture = TestBed.createComponent(WidgetCreate);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    await settle(fixture);
    return { fixture, root };
  }

  /**
   * The app is zoneless: signal updates from HTTP callbacks are not rendered
   * immediately, so change detection is forced manually after waiting for stability.
   */
  async function settle(fixture: ComponentFixture<WidgetCreate>): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function field(root: HTMLElement, selector: string): HTMLInputElement {
    const element = root.querySelector(selector) as HTMLInputElement | null;
    if (!element) throw new Error(`Field "${selector}" not found`);
    return element;
  }

  function type(root: HTMLElement, selector: string, value: string): void {
    const input = field(root, selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  function submitForm(root: HTMLElement): void {
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
  }

  it('only renders the title field so everything else uses the server defaults', async () => {
    const { root } = await render();

    expect(root.querySelector('#widget-create-title')).toBeTruthy();
    // The create form stays simple: category/href/img/sorting/status are server defaults.
    expect(root.querySelector('#widget-create-category')).toBeNull();
    expect(root.querySelector('#widget-create-href')).toBeNull();
    expect(root.querySelector('#widget-create-sorting')).toBeNull();
    expect(root.querySelector('#widget-create-status')).toBeNull();
    // The page is known from the screen that opened the modal, so there is no page picker.
    expect(root.querySelector('#widget-create-page')).toBeNull();
    // No page list request is needed either.
    httpMock.expectNone((request) => request.url.endsWith('/pages'));
  });

  it('creates a widget with the title as category and the current page, then closes', async () => {
    const { fixture, root } = await render();

    type(root, '#widget-create-title', '  Promo Banner  ');
    submitForm(root);
    await settle(fixture);

    const req = httpMock.expectOne(
      (request) => request.url === WIDGETS_URL && request.method === 'POST',
    );
    // toEqual: nothing else is sent, so the server fills its defaults (h1 = title,
    // sorting 999, status 1, publishedDate now). `category` is required by the
    // server, so the modal sends the title as the category.
    expect(req.request.body).toEqual({
      title: 'Promo Banner',
      category: 'Promo Banner',
      pagesId: 12,
    });

    const created = makeWidget();
    req.flush({ success: true, message: 'Widget berhasil dibuat', data: created });
    await settle(fixture);

    expect(activeModal.close).toHaveBeenCalledWith(created);
    expect(activeModal.dismiss).not.toHaveBeenCalled();
  });

  it('validates the required title before sending a request', async () => {
    const { fixture, root } = await render();

    submitForm(root);
    await settle(fixture);

    expect(root.textContent).toContain('Widget title is required.');
    httpMock.expectNone((request) => request.method === 'POST');
    expect(activeModal.close).not.toHaveBeenCalled();
  });

  it('shows the API error and stays open when the POST fails', async () => {
    const { fixture, root } = await render();

    type(root, '#widget-create-title', 'Promo Banner');
    submitForm(root);
    await settle(fixture);

    const req = httpMock.expectOne(
      (request) => request.url === WIDGETS_URL && request.method === 'POST',
    );
    req.flush(
      { success: false, message: 'Kategori widget wajib diisi' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await settle(fixture);

    expect(root.textContent).toContain('Kategori widget wajib diisi');
    expect(activeModal.close).not.toHaveBeenCalled();
    // The Save button is usable again after the failure.
    expect((root.querySelector('#widget-create-submit') as HTMLButtonElement).disabled).toBe(false);
  });

  it('dismisses the modal on Cancel without sending a request', async () => {
    const { root } = await render();

    (root.querySelector('#widget-create-cancel') as HTMLButtonElement).click();

    expect(activeModal.dismiss).toHaveBeenCalledWith('cancel');
    expect(activeModal.close).not.toHaveBeenCalled();
    httpMock.expectNone((request) => request.method === 'POST');
  });
});
