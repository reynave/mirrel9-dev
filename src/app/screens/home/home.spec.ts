import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import {
  PREVIEW_URL_MESSAGE,
  PREVIEW_URL_REQUEST_MESSAGE,
  SitePreviewService,
  resolvePreviewOrigin,
} from '../../core/services/site-preview.service';
import { Home } from './home';

describe('Home', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  /** `<iframe>` preview website di layar Home. */
  function previewFrame(fixture: ComponentFixture<Home>): HTMLIFrameElement {
    return (fixture.nativeElement as HTMLElement).querySelector('iframe') as HTMLIFrameElement;
  }

  /** Kirim pesan `postMessage` seolah-olah dari halaman website di dalam iframe. */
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

  it('renders the website preview iframe with its framing features allowed', () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const iframe = (fixture.nativeElement as HTMLElement).querySelector('iframe');

    expect(iframe?.getAttribute('src')).toBe('http://localhost:3000/');
    expect(iframe?.getAttribute('title')).toBe('Website preview');
    // `allow` + `allowfullscreen`: fitur iframe tidak diblokir untuk konten lintas origin.
    expect(iframe?.getAttribute('allow')).toContain('fullscreen');
    expect(iframe?.hasAttribute('allowfullscreen')).toBe(true);
    // `.site-frame` (home.css) yang membuat iframe mengisi sisa tinggi layar.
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

    // URL di top navigator (currentUrl) ikut navigasi di dalam iframe...
    expect(preview.currentUrl()).toBe('http://localhost:3000/about');
    // ...tanpa mengubah `src` iframe, jadi halaman tidak dimuat ulang.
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
});
