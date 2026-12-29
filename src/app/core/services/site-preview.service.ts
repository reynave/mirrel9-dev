import { Injectable, computed, signal } from '@angular/core';
import { environment } from '../../../environments/environment';

/**
 * `postMessage` message type from the previewed website to the CMS:
 * `{ type: 'mirrel9:preview-url', url }` (sent by the preview bridge part of
 * `server/system/public/js/cms-editor.js`, printed by the login-only
 * `system/view/admin/partials/cms-footer.ejs` through `cmsFooter`, so it loads only
 * for a logged-in website session).
 */
export const PREVIEW_URL_MESSAGE = 'mirrel9:preview-url';

/** Reply message type from the CMS to the iframe: ask the website to report its active page URL. */
export const PREVIEW_URL_REQUEST_MESSAGE = 'mirrel9:preview-url-request';

/**
 * `postMessage` message type from the previewed website to the CMS: ask the CMS to open
 * its widget edit modal (`Home.openWidgetModal(id)`) for one `widget` table row,
 * `{ type: 'mirrel9:open-widget-request', id: 22 }` — sent by the "Edit" button of the
 * widget grid in `server/themes/view/pages.ejs` through the preview bridge part of
 * `server/system/public/js/cms-editor.js`.
 */
export const WIDGET_OPEN_REQUEST_MESSAGE = 'mirrel9:open-widget-request';

/**
 * Origin of the preview website, used to validate `event.origin` of `postMessage`
 * messages and as `targetOrigin` when requesting the URL. `environment.siteUrl` may be
 * relative (`/` = same origin as the CMS), so it is resolved against the CMS origin.
 */
export function resolvePreviewOrigin(): string {
  return new URL(environment.siteUrl, window.location.origin).origin;
}

/**
 * Read a preview message payload; `null` when it is not a valid URL message (other
 * type, URL is not http/https, or unknown data shape).
 */
export function readPreviewUrlMessage(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;

  const message = data as { type?: unknown; url?: unknown };
  if (message.type !== PREVIEW_URL_MESSAGE || typeof message.url !== 'string') return null;

  return /^https?:\/\//i.test(message.url) ? message.url : null;
}

/**
 * Read a widget edit request payload; `null` when it is not a valid widget request
 * (other type, unknown data shape, or `id` is not a positive integer). The id is the
 * `widget.id` the CMS should open in `HomeWidgetModal` (`GET /widgets/:id`).
 */
export function readPreviewWidgetIdMessage(data: unknown): number | null {
  if (typeof data !== 'object' || data === null) return null;

  const message = data as { type?: unknown; id?: unknown };
  if (message.type !== WIDGET_OPEN_REQUEST_MESSAGE) return null;

  const id = message.id;
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : null;
}

/**
 * Single source of truth for the website URL previewed in the Home screen `<iframe>`.
 *
 * There are two values:
 * - `url`: the configured preview URL (`environment.siteUrl` or `setUrl()`) —
 *   used as the iframe `src`.
 * - `currentUrl`: the URL of the page currently open inside the iframe. A cross-origin
 *   iframe cannot read `contentWindow.location`, so the website reports it through
 *   `postMessage` (`reportUrl()` from the Home screen); until a report arrives the
 *   value falls back to `url`.
 *
 * The Home screen uses `url` for the iframe and the top navigator shows `currentUrl`
 * while the active route is `/home`, so both always match.
 *
 * `reloadCount` is a counter of iframe reload requests (`reload()`): it changes
 * neither `url` nor `currentUrl`, it is only used by the Home screen to re-assign the
 * iframe `src` (how a browser reloads iframe content without changing the URL).
 */
@Injectable({ providedIn: 'root' })
export class SitePreviewService {
  private readonly previewUrl = signal(environment.siteUrl);
  private readonly reportedUrl = signal<string | null>(null);
  private readonly reloadRequests = signal(0);

  /** URL of the previewed website (default: `environment.siteUrl`), source of the iframe `src`. */
  readonly url = this.previewUrl.asReadonly();

  /** URL of the page active inside the iframe; `url` until the website reports one. */
  readonly currentUrl = computed(() => this.reportedUrl() ?? this.previewUrl());

  /**
   * Number of iframe reload requests (`reload()`). The Home screen reads this signal in
   * `siteUrl()`, so every `reload()` yields a new SafeResourceUrl and the iframe `[src]`
   * binding is assigned again even for the same URL — the browser reloads its content.
   */
  readonly reloadCount = this.reloadRequests.asReadonly();

  /**
   * Change the preview URL, e.g. `http://localhost:3000/about` or `/about` (relative to
   * the CMS origin, so use an absolute URL when the website is on another origin). Old
   * URL reports are dropped because the iframe will load the new URL.
   */
  setUrl(url: string): void {
    this.previewUrl.set(url);
    this.reportedUrl.set(null);
  }

  /**
   * Store the page URL reported by the website through `postMessage`
   * (`null` = not reported yet/at all, e.g. when the Home screen is first opened).
   */
  reportUrl(url: string | null): void {
    this.reportedUrl.set(url);
  }

  /**
   * Ask the preview iframe on the Home screen to reload the page currently shown
   * (`currentUrl()`), e.g. after the widget modal saves `PUT /widgets/:id` so the widget
   * change is immediately visible on the website. `url()` and `currentUrl()` are left
   * untouched: the page the user is on inside the iframe stays the same.
   */
  reload(): void {
    this.reloadRequests.update((count) => count + 1);
  }
}
