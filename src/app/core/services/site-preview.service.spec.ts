import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import {
  PREVIEW_URL_MESSAGE,
  SitePreviewService,
  WIDGET_OPEN_REQUEST_MESSAGE,
  readPreviewUrlMessage,
  readPreviewWidgetIdMessage,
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
    // `url` stays the configured preview URL, so the iframe does not reload.
    expect(service.url()).toBe(environment.siteUrl);
  });

  it('drops the reported URL when the preview is pointed at another URL', () => {
    const service = TestBed.inject(SitePreviewService);
    service.reportUrl(`${environment.siteUrl}about`);

    service.setUrl(`${environment.siteUrl}post`);

    expect(service.url()).toBe(`${environment.siteUrl}post`);
    expect(service.currentUrl()).toBe(`${environment.siteUrl}post`);
  });

  it('counts reload requests without changing the preview or the shown URL', () => {
    const service = TestBed.inject(SitePreviewService);
    service.reportUrl(`${environment.siteUrl}about`);

    expect(service.reloadCount()).toBe(0);
    service.reload();
    service.reload();

    // `reload()` only asks Home to re-assign the iframe `src`; the URLs do not change.
    expect(service.reloadCount()).toBe(2);
    expect(service.url()).toBe(environment.siteUrl);
    expect(service.currentUrl()).toBe(`${environment.siteUrl}about`);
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

  it('accepts only positive integer widget ids carrying the open-widget message type', () => {
    expect(readPreviewWidgetIdMessage({ type: WIDGET_OPEN_REQUEST_MESSAGE, id: 22 })).toBe(22);
    // Not a widget request / not a positive integer id.
    expect(readPreviewWidgetIdMessage({ type: WIDGET_OPEN_REQUEST_MESSAGE, id: 0 })).toBeNull();
    expect(readPreviewWidgetIdMessage({ type: WIDGET_OPEN_REQUEST_MESSAGE, id: -3 })).toBeNull();
    expect(readPreviewWidgetIdMessage({ type: WIDGET_OPEN_REQUEST_MESSAGE, id: 1.5 })).toBeNull();
    expect(readPreviewWidgetIdMessage({ type: WIDGET_OPEN_REQUEST_MESSAGE, id: '22' })).toBeNull();
    expect(readPreviewWidgetIdMessage({ type: PREVIEW_URL_MESSAGE, id: 22 })).toBeNull();
    expect(readPreviewWidgetIdMessage('22')).toBeNull();
    expect(readPreviewWidgetIdMessage(null)).toBeNull();
  });
});
