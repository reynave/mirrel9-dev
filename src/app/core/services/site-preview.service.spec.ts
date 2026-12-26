import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import {
  PREVIEW_URL_MESSAGE,
  SitePreviewService,
  readPreviewUrlMessage,
  resolvePreviewOrigin,
} from './site-preview.service';

describe('SitePreviewService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it('starts from environment.siteUrl for both the iframe src and the shown URL', () => {
    const service = TestBed.inject(SitePreviewService);

    expect(service.url()).toBe(environment.siteUrl);
    expect(service.currentUrl()).toBe(environment.siteUrl);
  });

  it('shows the URL reported by the website without changing the iframe src', () => {
    const service = TestBed.inject(SitePreviewService);

    service.reportUrl(`${environment.siteUrl}about`);

    expect(service.currentUrl()).toBe(`${environment.siteUrl}about`);
    // `url` tetap URL preview yang dikonfigurasi, jadi iframe tidak ikut reload.
    expect(service.url()).toBe(environment.siteUrl);
  });

  it('drops the reported URL when the preview is pointed at another URL', () => {
    const service = TestBed.inject(SitePreviewService);
    service.reportUrl(`${environment.siteUrl}about`);

    service.setUrl(`${environment.siteUrl}post`);

    expect(service.url()).toBe(`${environment.siteUrl}post`);
    expect(service.currentUrl()).toBe(`${environment.siteUrl}post`);
  });

  it('resolves the preview origin from environment.siteUrl', () => {
    const expected = new URL(environment.siteUrl, window.location.origin).origin;

    expect(resolvePreviewOrigin()).toBe(expected);
  });

  it('accepts only http(s) URLs carrying the preview message type', () => {
    expect(
      readPreviewUrlMessage({ type: PREVIEW_URL_MESSAGE, url: 'http://localhost:3000/post' }),
    ).toBe('http://localhost:3000/post');
    expect(readPreviewUrlMessage({ type: PREVIEW_URL_MESSAGE, url: 'javascript:alert(1)' })).toBe(
      null,
    );
    expect(
      readPreviewUrlMessage({ type: 'other:message', url: 'http://localhost:3000/post' }),
    ).toBe(null);
    expect(readPreviewUrlMessage('http://localhost:3000/post')).toBeNull();
    expect(readPreviewUrlMessage(null)).toBeNull();
  });
});
