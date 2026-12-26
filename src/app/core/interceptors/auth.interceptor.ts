import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';

/**
 * - Adds the `Authorization: Bearer <token>` header to REST API requests.
 * - When the server responds 401 (expired/invalid token), the local session is cleared
 *   and the user is sent back to the login page.
 *
 * Login, logout and the website session bridge (`/auth/session`) are excluded from
 * the 401 redirect: `/auth/session` is a best-effort call for the EJS website, so a
 * failure there must never log the user out of the CMS.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const isApiRequest = req.url.startsWith(environment.apiUrl);
  const isLoginRequest = req.url.endsWith('/auth/login');
  const isLogoutRequest = req.url.endsWith('/auth/logout');
  const isSessionRequest = req.url.endsWith('/auth/session');

  const token = auth.token();
  const authReq =
    token && isApiRequest && !isLoginRequest
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

  return next(authReq).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !isLoginRequest &&
        !isLogoutRequest &&
        !isSessionRequest
      ) {
        auth.clearSession();
        void router.navigate(['/login'], { queryParams: { expired: '1' } });
      }
      return throwError(() => error);
    }),
  );
};
