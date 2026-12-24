import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

/** One link in the global top navigator. */
interface NavItem {
  label: string;
  path: string;
}

/**
 * Global top navigator: rendered once by `Layout`, so every screen under the
 * layout route gets the same navigation. Add new module links to `navItems`
 * once the screen is available (keep it in sync with `Home.modules`).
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

  protected readonly user = this.auth.user;

  protected readonly navItems: NavItem[] = [
    { label: 'Home', path: '/home' },
    { label: 'Pages', path: '/pages' },
    { label: 'Posts', path: '/posts' },
  ];
}
