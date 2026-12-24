import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage, isUnauthorizedError } from '../../core/helpers/api-error';
import { UserRole } from '../../core/models/auth.model';
import { AuthService } from '../../core/services/auth.service';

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

  protected readonly user = this.auth.user;
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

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

  ngOnInit(): void {
    void this.loadProfile();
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
