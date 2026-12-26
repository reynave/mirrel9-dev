import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NgbAlert } from '@ng-bootstrap/ng-bootstrap';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../core/helpers/api-error';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, NgbAlert],
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly formBuilder = inject(FormBuilder);

  protected readonly submitting = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly infoMessage = signal<string | null>(null);

  protected readonly form = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  constructor() {
    const params = this.route.snapshot.queryParamMap;

    if (params.has('expired')) {
      this.infoMessage.set('Your session has expired. Please log in again.');
    } else if (params.has('loggedOut')) {
      this.infoMessage.set('You have logged out.');
    }
  }

  protected get email(): AbstractControl {
    return this.form.controls.email;
  }

  protected get password(): AbstractControl {
    return this.form.controls.password;
  }

  protected isInvalid(control: AbstractControl): boolean {
    return control.invalid && (control.touched || control.dirty);
  }

  protected togglePassword(): void {
    this.showPassword.update((visible) => !visible);
  }

  protected async submit(): Promise<void> {
    this.errorMessage.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);

    try {
      const { email, password } = this.form.getRawValue();
      await firstValueFrom(this.auth.login({ email: email.trim(), password }));
      // Best-effort: turn the JWT into the EJS website session (cookie mirrel9.sid).
      this.auth.saveWebsiteSession();
      await this.router.navigateByUrl(this.redirectTarget());
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error, 'Login failed, please try again.'));
    } finally {
      this.submitting.set(false);
    }
  }

  /** Target URL from the `redirect` query param (set by authGuard); internal paths only. */
  private redirectTarget(): string {
    const redirect = this.route.snapshot.queryParamMap.get('redirect');

    if (redirect && redirect.startsWith('/') && !redirect.startsWith('//')) {
      return redirect;
    }

    return '/home';
  }
}
