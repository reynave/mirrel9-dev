import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { SitePreviewService } from '../../core/services/site-preview.service';

/** One link in the global top navigator. */
interface NavItem {
  label: string;
  path: string;
}

/**
 * Global top navigator: rendered once by `Layout`, so every screen under the
 * layout route gets the same navigation. Add new module links to `navItems`
 * once the screen is available (keep it in sync with `Home.modules`).
 *
 * Saat route aktif adalah `/home`, navbar juga menampilkan URL halaman yang sedang
 * di-preview (`SitePreviewService.currentUrl()`): URL dari laporan `postMessage`
 * website bila ada, kalau belum melapor pakai `environment.siteUrl` / `setUrl()`.
 */
@Component({
  selector: 'app-top-nav',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './top-nav.html',
  styleUrl: './top-nav.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopNav {
  private readonly auth = inject(AuthService);
  private readonly preview = inject(SitePreviewService);
  private readonly router = inject(Router);

  protected readonly user = this.auth.user;

  /**
   * URL route aktif. `NavigationEnd` diubah ke signal supaya template bereaksi
   * saat pindah layar (`router.url` sendiri bukan signal).
   */
  private readonly activeUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** URL halaman preview; hanya ditampilkan saat route aktif adalah `/home`. */
  protected readonly previewUrl = computed(() =>
    isHomeUrl(this.activeUrl()) ? this.preview.currentUrl() : null,
  );

  protected readonly navItems: NavItem[] = [
    { label: 'Home', path: '/home' },
    { label: 'Pages', path: '/pages' },
    { label: 'Posts', path: '/posts' },
    { label: 'Files', path: '/file-manager' },
  ];
}

/** `/home` boleh diikuti query/fragment, tapi bukan path lain (mis. `/home-x`). */
function isHomeUrl(url: string): boolean {
  return url.split(/[?#]/)[0] === '/home';
}
