import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage, isUnauthorizedError } from '../../core/helpers/api-error';
import { UserRole } from '../../core/models/auth.model';
import { AuthService } from '../../core/services/auth.service';
import {
  PREVIEW_URL_REQUEST_MESSAGE,
  SitePreviewService,
  readPreviewUrlMessage,
  resolvePreviewOrigin,
} from '../../core/services/site-preview.service';

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrator',
  editor: 'Editor',
  user: 'User',
};

/** CMS module card; `route` is set once the module screen is available. */
interface ModuleCard {
  title: string;
  description: string;
  endpoint: string;
  route?: string;
}

@Component({
  selector: 'app-home',
  // Template hanya berisi <iframe> preview website, jadi tidak ada directive yang di-import.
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

  /** `<iframe>` preview website (template ref `#siteFrame`). */
  private readonly siteFrame = viewChild<ElementRef<HTMLIFrameElement>>('siteFrame');

  protected readonly user = this.auth.user;
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  /**
   * URL website untuk `<iframe>` preview. Nilainya datang dari
   * `SitePreviewService.url()` (sama dengan yang ditampilkan top navigator) dan
   * harus lewat `bypassSecurityTrustResourceUrl()`: binding `[src]` pada
   * <iframe> masuk konteks `SecurityContext.RESOURCE_URL` sehingga Angular
   * menolak URL biasa.
   */
  protected readonly siteUrl = computed(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(this.preview.url()),
  );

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
      endpoint: '/api/v1/uploads',
    },
  ];

  /**
   * Terima URL halaman yang dilaporkan isi iframe lewat `postMessage` (lihat
   * `server/public/assets/js/preview-bridge.js`). Hanya pesan dari origin website
   * preview (`event.origin`) dan dari iframe layar ini (`event.source`) yang dipakai,
   * supaya frame/halaman lain tidak bisa memalsukan URL di top navigator.
   */
  private readonly onPreviewMessage = (event: MessageEvent): void => {
    if (event.origin !== resolvePreviewOrigin()) return;

    const frameWindow = this.siteFrame()?.nativeElement.contentWindow;
    if (!frameWindow || event.source !== frameWindow) return;

    const url = readPreviewUrlMessage(event.data);
    if (url) this.preview.reportUrl(url);
  };

  ngOnInit(): void {
    void this.loadProfile();

    // Iframe akan memuat ulang `url()` dari awal, jadi laporan URL sebelumnya basi.
    this.preview.reportUrl(null);
    window.addEventListener('message', this.onPreviewMessage);
    this.destroyRef.onDestroy(() => window.removeEventListener('message', this.onPreviewMessage));
  }

  /** Minta website mengirim URL halaman aktifnya begitu iframe selesai dimuat. */
  protected onFrameLoad(): void {
    this.siteFrame()?.nativeElement.contentWindow?.postMessage(
      { type: PREVIEW_URL_REQUEST_MESSAGE },
      resolvePreviewOrigin(),
    );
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
