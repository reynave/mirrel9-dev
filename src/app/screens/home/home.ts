import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  computed,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage, isUnauthorizedError } from '../../core/helpers/api-error';
import { UserRole } from '../../core/models/auth.model';
import { AuthService } from '../../core/services/auth.service';
import {
  PREVIEW_URL_REQUEST_MESSAGE,
  SitePreviewService,
  readPreviewUrlMessage,
  readPreviewWidgetIdMessage,
  resolvePreviewOrigin,
} from '../../core/services/site-preview.service';
import { HOME_WIDGET_MODAL_ID, HomeWidgetModal } from './home-widget-modal/home-widget-modal';

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrator',
  editor: 'Editor',
  user: 'User',
};

/**
 * Sample widget id (`widget.id`) opened by the button above the website preview.
 * The modal loads its data through `GET /widgets/22`.
 */
const SAMPLE_WIDGET_ID = 22;

/** CMS module card; `route` is set once the module screen is available. */
interface ModuleCard {
  title: string;
  description: string;
  endpoint: string;
  route?: string;
}

@Component({
  selector: 'app-home',
  // The template only holds the toolbar button + the website preview <iframe>, so no directive
  // needs importing (the modal button is a plain `(click)`, `NgbModal` itself is a service).
  imports: [],
  templateUrl: './home.html',
  styleUrl: './home.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly preview = inject(SitePreviewService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly modalService = inject(NgbModal);
  /** Parent injector for `NgbModalOptions.injector` (passes the widget id to the modal). */
  private readonly injector = inject(Injector);

  /** The website preview `<iframe>` (template ref `#siteFrame`). */
  private readonly siteFrame = viewChild<ElementRef<HTMLIFrameElement>>('siteFrame');

  protected readonly user = this.auth.user;
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  /**
   * URL for the preview `<iframe>`. The value comes from `currentUrl()` (the same URL
   * shown in the top navigator) and must go through `bypassSecurityTrustResourceUrl()`:
   * the `[src]` binding on <iframe> lives in the `SecurityContext.RESOURCE_URL` context,
   * so Angular rejects a plain URL string.
   *
   * Two things make this computed re-evaluate:
   * - `reloadCount()` — every `SitePreviewService.reload()` (called by the widget modal
   *   after `PUT /widgets/:id` succeeds) yields a new SafeResourceUrl, so Angular
   *   assigns the iframe `src` again even for the same URL and the browser reloads the
   *   iframe content. What gets reloaded is the page currently shown in the iframe.
   * - `url()` — the configured preview URL (`environment.siteUrl` / `setUrl()`).
   *   `currentUrl()` is deliberately read through `untracked()`: navigation reports from
   *   the website (`reportUrl()`) must not trigger a recalculation that would reload the
   *   iframe, yet the reported URL is still used as the reload target.
   */
  protected readonly siteUrl = computed(() => {
    // Recalculation dependencies: the configured preview URL (`setUrl()`) and the reload
    // request (changes every time `SitePreviewService.reload()` is called).
    this.preview.url();
    this.preview.reloadCount();
    const url = untracked(() => this.preview.currentUrl());

    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  });

  protected readonly initials = computed(() => {
    const name = this.auth.user()?.name?.trim();
    if (!name) return '?';

    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  });

  protected readonly roleLabel = computed(() => {
    const role = this.auth.user()?.role;
    return role ? (ROLE_LABELS[role] ?? role) : '-';
  });

  /** CMS module placeholders, following the REST API routes in `server`. */
  protected readonly modules: ModuleCard[] = [
    {
      title: 'Pages',
      description: "Manage the website's static pages.",
      endpoint: '/api/v1/pages',
      route: '/pages',
    },
    {
      title: 'Posts',
      description: 'Manage blog posts and articles.',
      endpoint: '/api/v1/posts',
      route: '/posts',
    },
    {
      title: 'Widgets',
      description: 'Manage website display widgets.',
      endpoint: '/api/v1/widgets',
    },
    {
      title: 'Uploads',
      description: 'Manage uploaded files and media.',
      endpoint: '/api/v1/files',
      route: '/file-manager',
    },
  ];

  /**
   * Accepts the messages sent by the iframe content through `postMessage` (see the
   * preview bridge part of `server/system/public/js/cms-editor.js`). Only messages from
   * the preview website origin (`event.origin`) and from this screen's iframe
   * (`event.source`) are used, so
   * other frames/pages cannot spoof the URL shown in the top navigator or open a modal.
   *
   * Two message types are handled:
   * - `mirrel9:preview-url` (`{ type, url }`) — the page URL to show in the top navigator.
   * - `mirrel9:open-widget-request` (`{ type, id }`) — the website's widget "Edit" button
   *   (`server/themes/view/pages.ejs`) asks to open `HomeWidgetModal` for that widget id.
   */
  private readonly onPreviewMessage = (event: MessageEvent): void => {
    if (event.origin !== resolvePreviewOrigin()) return;

    const frameWindow = this.siteFrame()?.nativeElement.contentWindow;
    if (!frameWindow || event.source !== frameWindow) return;

    const url = readPreviewUrlMessage(event.data);
    if (url) {
      this.preview.reportUrl(url);
      return;
    }

    const widgetId = readPreviewWidgetIdMessage(event.data);
    if (widgetId !== null) void this.openWidgetModal(widgetId);
  };

  ngOnInit(): void {
    void this.loadProfile();

    // The iframe will load `url()` from scratch, so any previous URL report is stale.
    this.preview.reportUrl(null);
    window.addEventListener('message', this.onPreviewMessage);
    this.destroyRef.onDestroy(() => window.removeEventListener('message', this.onPreviewMessage));
  }

  /** Ask the website to report its active page URL once the iframe has finished loading. */
  protected onFrameLoad(): void {
    this.siteFrame()?.nativeElement.contentWindow?.postMessage(
      { type: PREVIEW_URL_REQUEST_MESSAGE },
      resolvePreviewOrigin(),
    );
  }

  /**
   * Opens the ng-bootstrap modal `HomeWidgetModal`
   * (see https://ng-bootstrap.github.io/releases/20.x/#/components/modal/api) for one
   * `widget` table row. Called from:
   * - the toolbar button above the preview (`#home-widget-open`) with the sample id `22`;
   * - the website inside the iframe: its widget "Edit" button
   *   (`server/themes/view/pages.ejs`) posts `{ type: 'mirrel9:open-widget-request', id }`
   *   (see the preview bridge part of `server/system/public/js/cms-editor.js`), handled in
   *   `onPreviewMessage`,
   *   which calls this method with that widget id.
   *
   * The id is passed through the injector because ng-bootstrap v20 has no `inputs` option
   * on `NgbModal.open()`; the modal then loads its own data via `GET /widgets/:id` and
   * saves it via `PUT /widgets/:id`.
   *
   * While a modal is already open further requests are ignored (`hasOpenModals()`), so a
   * double click in the iframe never stacks two modals.
   *
   * The modal is closed with `dismiss()` (Close / X / Esc / backdrop), so `ref.result`
   * rejects and nothing needs updating on the Home screen. The save effect on Home
   * comes from the modal itself: after `PUT /widgets/:id` succeeds it calls
   * `SitePreviewService.reload()`, so `siteUrl()` is recalculated and the preview
   * iframe content is reloaded.
   */
  protected async openWidgetModal(widgetId: number = SAMPLE_WIDGET_ID): Promise<void> {
    if (this.modalService.hasOpenModals()) return;

    const ref = this.modalService.open(HomeWidgetModal, {
      size: 'lg',
      centered: true,
      ariaLabelledBy: 'home-widget-modal-heading',
      injector: Injector.create({
        providers: [{ provide: HOME_WIDGET_MODAL_ID, useValue: widgetId }],
        parent: this.injector,
      }),
    });

    try {
      await ref.result;
    } catch {
      // Modal closed without a result (Close / X / Esc / backdrop): nothing changed.
    }
  }

  /**
   * MySQL returns `created_at` as "YYYY-MM-DD HH:mm:ss" (not ISO 8601), so it is
   * normalized before parsing to keep the output consistent across browsers.
   */
  protected formatDateTime(value: string | undefined): string {
    if (!value) return '-';

    const normalized = value.includes('T') ? value : value.replace(' ', 'T');
    const date = new Date(normalized);

    if (Number.isNaN(date.getTime())) return value;

    return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(
      date,
    );
  }

  /** Validates the stored token against GET /api/v1/auth/me and refreshes the user data. */
  private async loadProfile(): Promise<void> {
    if (!this.auth.token()) return;

    this.loading.set(true);

    try {
      await firstValueFrom(this.auth.fetchProfile());
    } catch (error) {
      // 401 is already handled by the interceptor (clear session + redirect to login).
      if (!isUnauthorizedError(error)) {
        this.errorMessage.set(apiErrorMessage(error, 'Failed to load the user profile.'));
      }
    } finally {
      this.loading.set(false);
    }
  }
}
