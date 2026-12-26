import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-logout',
  imports: [],
  templateUrl: './logout.html',
  styleUrl: './logout.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Logout implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly message = signal('Ending your session...');

  ngOnInit(): void {
    void this.logout();
  }

  private async logout(): Promise<void> {
    try {
      if (this.auth.token()) {
        // POST /api/v1/auth/logout; the local session is cleared via finalize in AuthService.
        await firstValueFrom(this.auth.logout());
      }
    } catch {
      // The token may already be expired; the local session must still be cleared.
    } finally {
      // Best-effort: also clear the EJS website session (cookie mirrel9.sid).
      await firstValueFrom(this.auth.clearWebsiteSession());
      this.auth.clearSession();
      this.message.set('You have logged out. Redirecting to the login page...');
      await this.router.navigate(['/login'], { queryParams: { loggedOut: '1' } });
    }
  }
}
