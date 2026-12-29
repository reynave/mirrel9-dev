import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NgbModalConfig } from '@ng-bootstrap/ng-bootstrap';
import { environment } from '../../../environments/environment';
import { Widget } from '../../core/models/widget.model';
import {
  PREVIEW_URL_MESSAGE,
  PREVIEW_URL_REQUEST_MESSAGE,
  SitePreviewService,
  WIDGET_OPEN_REQUEST_MESSAGE,
  resolvePreviewOrigin,
} from '../../core/services/site-preview.service';
import { Home } from './home';

const WIDGETS_URL = `${environment.apiUrl}/widgets`;

function makeWidget(overrides: Partial<Widget> = {}): Widget {
  return {
    id: 22,
    pagesId: 12,
    category: 'pagesWidgets',
    title: 'Widget Banner',
    h1: 'Widget Banner',
    h2: 'Sub banner',
    h3: '',
    h4: '',
    h5: '',
    h6: '',
    img: '/uploads/foto.jpg',
    href: 'https://example.com',
    content: '<p>Halo</p>',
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

describe('Home', () => {
  let httpMock: HttpTestingController;

  beforeAll(async () => {
    // jsdom has no Range.getBoundingClientRect(), which Quill uses when focusing
    // the editor (`getSelection(true)`); same workaround as `widget-detail.spec.ts`.
    if (!Range.prototype.getBoundingClientRect) {
      Range.prototype.getBoundingClientRect = () => new DOMRect();
    }

    // ngx-quill loads `quill` through dynamic import(); warm the module up here so the
    // modal tests do not absorb the chunk load time inside the 5 second timeout.
    await import('quill');
  });

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    // Widget modal: no animation so opening/closing the modal completes synchronously in tests.
    TestBed.inject(NgbModalConfig).animation = false;
  });

  afterEach(() => {
    // ng-bootstrap modals render into document.body, outside the fixture: clean up leftover DOM.
    document
      .querySelectorAll('ngb-modal-window, ngb-modal-backdrop')
      .forEach((element) => element.remove());
    httpMock.verify();
    localStorage.clear();
  });

  /** Website preview `<iframe>` on the Home screen. */
  function previewFrame(fixture: ComponentFixture<Home>): HTMLIFrameElement {
    return (fixture.nativeElement as HTMLElement).querySelector('iframe') as HTMLIFrameElement;
  }

  /**
   * Modal + async requests finished, then re-render. ng-bootstrap renders the modal
   * directly in `document.body` through `ApplicationRef`, so `tick()` is required
   * (zoneless application).
   */
  async function settle(fixture: ComponentFixture<Home>): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
    await fixture.whenStable();
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
  }

  /** The open widget modal (its markup lives outside the fixture, in document.body). */
  function modalRoot(): HTMLElement {
    const modal = document.querySelector('ngb-modal-window');
    if (!modal) throw new Error('The widget modal is not open');
    return modal as HTMLElement;
  }

  /**
   * ngx-quill loads `quill` through a dynamic import() Angular does not track, so wait
   * until the modal's `.ql-editor` appears (the `content` form is ready to edit).
   */
  async function waitForEditor(fixture: ComponentFixture<Home>, modal: HTMLElement): Promise<void> {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      TestBed.inject(ApplicationRef).tick();
      if (modal.querySelector('#home-widget-content .ql-editor')) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error('The Quill editor did not initialise.');
  }

  /** Dispatch a `postMessage` as if sent by the website page inside the iframe. */
  function dispatchPreviewMessage(
    source: MessageEventInit['source'],
    url: string,
    options: { origin?: string; type?: string } = {},
  ): void {
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: options.type ?? PREVIEW_URL_MESSAGE, url },
        origin: options.origin ?? resolvePreviewOrigin(),
        source,
      }),
    );
  }

  /** Dispatch a widget "Edit" request (`{ type, id }`) as sent by the website's Edit button. */
  function dispatchWidgetMessage(
    source: MessageEventInit['source'],
    id: unknown,
    options: { origin?: string; type?: string } = {},
  ): void {
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: options.type ?? WIDGET_OPEN_REQUEST_MESSAGE, id },
        origin: options.origin ?? resolvePreviewOrigin(),
        source,
      }),
    );
  }

  it('renders the website preview iframe with its framing features allowed', () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const iframe = (fixture.nativeElement as HTMLElement).querySelector('iframe');

    expect(iframe?.getAttribute('src')).toBe('http://localhost:3000/');
    expect(iframe?.getAttribute('title')).toBe('Website preview');
    // `allow` + `allowfullscreen`: iframe features are not blocked for cross-origin content.
    expect(iframe?.getAttribute('allow')).toContain('fullscreen');
    expect(iframe?.hasAttribute('allowfullscreen')).toBe(true);
    // `.site-frame` (home.css) makes the iframe fill the remaining screen height.
    expect(iframe?.classList).toContain('site-frame');
  });

  it('follows the preview URL configured in SitePreviewService', () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const iframe = (fixture.nativeElement as HTMLElement).querySelector('iframe');

    expect(iframe?.getAttribute('src')).toBe('http://localhost:3000/');

    TestBed.inject(SitePreviewService).setUrl('http://localhost:3000/about');
    fixture.detectChanges();

    expect(iframe?.getAttribute('src')).toBe('http://localhost:3000/about');
  });

  it('reports the page URL sent by the previewed website through postMessage', () => {
    const preview = TestBed.inject(SitePreviewService);
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const iframe = previewFrame(fixture);

    dispatchPreviewMessage(iframe.contentWindow, 'http://localhost:3000/about');

    // The top navigator URL (currentUrl) follows navigation inside the iframe...
    expect(preview.currentUrl()).toBe('http://localhost:3000/about');
    // ...without changing the iframe `src`, so the page is not reloaded.
    expect(iframe.getAttribute('src')).toBe('http://localhost:3000/');
  });

  it('ignores preview messages from another origin, another frame or another type', () => {
    const preview = TestBed.inject(SitePreviewService);
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const iframe = previewFrame(fixture);

    dispatchPreviewMessage(iframe.contentWindow, 'http://evil.test/fake', {
      origin: 'http://evil.test',
    });
    dispatchPreviewMessage(window, 'http://localhost:3000/about');
    dispatchPreviewMessage(iframe.contentWindow, 'http://localhost:3000/about', { type: 'other' });

    expect(preview.currentUrl()).toBe(environment.siteUrl);
  });

  it('does not reload the iframe when the previewed website reports a navigation', () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const iframe = previewFrame(fixture);
    const srcSetter = vi.spyOn(HTMLIFrameElement.prototype, 'src', 'set');

    dispatchPreviewMessage(iframe.contentWindow, 'http://localhost:3000/about');
    fixture.detectChanges();

    // A URL report only updates the top navigator; the iframe `src` is not re-assigned.
    expect(srcSetter).not.toHaveBeenCalled();
    srcSetter.mockRestore();
  });

  it('asks the website for its URL again when the iframe finishes loading', () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const iframe = previewFrame(fixture);
    const postMessage = vi.spyOn(iframe.contentWindow!, 'postMessage');

    iframe.dispatchEvent(new Event('load'));

    expect(postMessage).toHaveBeenCalledWith(
      { type: PREVIEW_URL_REQUEST_MESSAGE },
      resolvePreviewOrigin(),
    );
  });

  it('does not request a profile without a session token', () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();

    httpMock.expectNone(() => true);
  });

  it('opens the widget modal for the widget requested by the previewed website', async () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const iframe = previewFrame(fixture);

    // The website's widget "Edit" button posts { type: 'mirrel9:open-widget-request', id }.
    dispatchWidgetMessage(iframe.contentWindow, 33);
    await settle(fixture);

    const req = httpMock.expectOne(`${WIDGETS_URL}/33`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Detail widget', data: makeWidget({ id: 33 }) });
    await settle(fixture);

    const modal = modalRoot();
    expect(modal.querySelector('#home-widget-modal-heading')?.textContent).toContain('Widget #33');
    expect(modal.querySelector('#home-widget-id')?.textContent).toContain('33');

    (modal.querySelector('#home-widget-close') as HTMLButtonElement).click();
    await settle(fixture);

    expect(document.querySelector('ngb-modal-window')).toBeNull();
  });

  it('ignores widget requests from another origin, another frame or with an invalid id', async () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const iframe = previewFrame(fixture);

    dispatchWidgetMessage(iframe.contentWindow, 33, { origin: 'http://evil.test' });
    dispatchWidgetMessage(window, 33);
    dispatchWidgetMessage(iframe.contentWindow, 0);
    dispatchWidgetMessage(iframe.contentWindow, -5);
    dispatchWidgetMessage(iframe.contentWindow, 1.5);
    dispatchWidgetMessage(iframe.contentWindow, '33');
    dispatchWidgetMessage(iframe.contentWindow, 33, { type: 'other:message' });
    await settle(fixture);

    // Nothing opened and no widget request was sent to the API.
    expect(document.querySelector('ngb-modal-window')).toBeNull();
    httpMock.expectNone(() => true);
  });

  it('does not open a second widget modal while one is already open', async () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const iframe = previewFrame(fixture);

    (
      (fixture.nativeElement as HTMLElement).querySelector('#home-widget-open') as HTMLButtonElement
    ).click();
    await settle(fixture);

    httpMock
      .expectOne(`${WIDGETS_URL}/22`)
      .flush({ success: true, message: 'Detail widget', data: makeWidget() });
    await settle(fixture);

    const modal = modalRoot();
    dispatchWidgetMessage(iframe.contentWindow, 33);
    await settle(fixture);

    // The open modal stays: widget #33 is not requested and no second modal is stacked.
    httpMock.expectNone(`${WIDGETS_URL}/33`);
    expect(document.querySelectorAll('ngb-modal-window').length).toBe(1);

    (modal.querySelector('#home-widget-close') as HTMLButtonElement).click();
    await settle(fixture);
  });

  it('opens the widget modal from the toolbar button and loads widget #22', async () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();

    const button = (fixture.nativeElement as HTMLElement).querySelector(
      '#home-widget-open',
    ) as HTMLButtonElement;
    expect(button.textContent).toContain('#22');

    button.click();
    await settle(fixture);

    const req = httpMock.expectOne(`${WIDGETS_URL}/22`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'Detail widget', data: makeWidget() });
    await settle(fixture);

    const modal = modalRoot();
    expect(modal.querySelector('#home-widget-modal-heading')?.textContent).toContain('Widget #22');
    expect(modal.querySelector('#home-widget-id')?.textContent).toContain('22');
    expect(modal.querySelector('#home-widget-category')?.textContent).toContain('pagesWidgets');
    expect(modal.querySelector('#home-widget-page')?.textContent).toContain('/about-us');

    // The modal holds the edit form: fields are filled from the stored data and `content` is in Quill.
    expect((modal.querySelector('#home-widget-title') as HTMLInputElement).value).toBe(
      'Widget Banner',
    );
    expect((modal.querySelector('#home-widget-h1') as HTMLInputElement).value).toBe(
      'Widget Banner',
    );
    expect((modal.querySelector('#home-widget-href') as HTMLInputElement).value).toBe(
      'https://example.com',
    );
    expect((modal.querySelector('#home-widget-img') as HTMLInputElement).value).toBe(
      '/uploads/foto.jpg',
    );
    await waitForEditor(fixture, modal);
    expect(modal.querySelector('#home-widget-content .ql-editor p')?.textContent).toBe('Halo');

    (modal.querySelector('#home-widget-close') as HTMLButtonElement).click();
    await settle(fixture);

    expect(document.querySelector('ngb-modal-window')).toBeNull();
  });

  it('saves the widget edited in the modal with PUT /widgets/22', async () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();

    (
      (fixture.nativeElement as HTMLElement).querySelector('#home-widget-open') as HTMLButtonElement
    ).click();
    await settle(fixture);

    httpMock
      .expectOne(`${WIDGETS_URL}/22`)
      .flush({ success: true, message: 'Detail widget', data: makeWidget() });
    await settle(fixture);

    const modal = modalRoot();
    await waitForEditor(fixture, modal);

    const titleInput = modal.querySelector('#home-widget-title') as HTMLInputElement;
    titleInput.value = 'Judul Baru';
    titleInput.dispatchEvent(new Event('input'));
    await settle(fixture);

    (modal.querySelector('#home-widget-save') as HTMLButtonElement).click();
    await settle(fixture);

    const req = httpMock.expectOne(`${WIDGETS_URL}/22`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.title).toBe('Judul Baru');
    req.flush({
      success: true,
      message: 'Widget berhasil diperbarui',
      data: makeWidget({ title: 'Judul Baru' }),
    });
    await settle(fixture);

    expect(modal.querySelector('#home-widget-saved')?.textContent).toContain(
      'Widget "Judul Baru" updated.',
    );
    expect(document.querySelector('ngb-modal-window')).not.toBeNull();

    (modal.querySelector('#home-widget-close') as HTMLButtonElement).click();
    await settle(fixture);
    expect(document.querySelector('ngb-modal-window')).toBeNull();
  });

  it('reloads the page shown in the iframe after the widget modal saves', async () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const iframe = previewFrame(fixture);

    // The user has already opened another page inside the iframe (reported via postMessage).
    dispatchPreviewMessage(iframe.contentWindow, 'http://localhost:3000/about');
    fixture.detectChanges();

    // Iframe reload = `src` re-assigned even when the URL is the same.
    const srcSetter = vi.spyOn(HTMLIFrameElement.prototype, 'src', 'set');

    (
      (fixture.nativeElement as HTMLElement).querySelector('#home-widget-open') as HTMLButtonElement
    ).click();
    await settle(fixture);

    httpMock
      .expectOne(`${WIDGETS_URL}/22`)
      .flush({ success: true, message: 'Detail widget', data: makeWidget() });
    await settle(fixture);

    const modal = modalRoot();
    (modal.querySelector('#home-widget-save') as HTMLButtonElement).click();
    await settle(fixture);

    const req = httpMock.expectOne(`${WIDGETS_URL}/22`);
    expect(req.request.method).toBe('PUT');
    // The save response has not arrived yet: the iframe has not been reloaded.
    expect(srcSetter).not.toHaveBeenCalled();

    req.flush({
      success: true,
      message: 'Widget berhasil diperbarui',
      data: makeWidget({ title: 'Judul Baru' }),
    });
    await settle(fixture);

    // What reloads is the page currently shown (`/about`), not the initial preview URL.
    expect(srcSetter).toHaveBeenCalledWith('http://localhost:3000/about');
    expect(iframe.getAttribute('src')).toBe('http://localhost:3000/about');

    (modal.querySelector('#home-widget-close') as HTMLButtonElement).click();
    await settle(fixture);
    srcSetter.mockRestore();
  });

  it('keeps the widget modal open and shows the API error when the request fails', async () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();

    (
      (fixture.nativeElement as HTMLElement).querySelector('#home-widget-open') as HTMLButtonElement
    ).click();
    await settle(fixture);

    httpMock
      .expectOne(`${WIDGETS_URL}/22`)
      .flush(
        { success: false, message: 'Widget tidak ditemukan' },
        { status: 404, statusText: 'Not Found' },
      );
    await settle(fixture);

    const modal = modalRoot();
    expect(modal.textContent).toContain('Widget tidak ditemukan');
    expect(modal.querySelector('#home-widget-id')).toBeNull();
  });
});
