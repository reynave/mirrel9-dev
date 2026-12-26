import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, AuthPayload, LoginRequest, User } from '../models/auth.model';

const STORAGE_KEY = 'mirrel9.cms.session';

interface StoredSession {
  token: string;
  user: User;
}

/**
 * Single source of truth for CMS authentication.
 *
 * The JWT token is stored in localStorage so the session survives a reload.
 * All state is exposed as signals: `user`, `token`, `isAuthenticated`.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly authUrl = `${environment.apiUrl}/auth`;

  private readonly session = signal<StoredSession | null>(readStoredSession());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.token ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);

  /**
   * POST /api/v1/auth/login
   * Body: { email, password } -> data: { token, tokenType, expiresIn, user }
   */
  login(credentials: LoginRequest): Observable<AuthPayload> {
    return this.http.post<ApiResponse<AuthPayload>>(`${this.authUrl}/login`, credentials).pipe(
      map((response) => response.data),
      tap((payload) => this.storeSession({ token: payload.token, user: payload.user })),
    );
  }

  /**
   * GET /api/v1/auth/me (requires a Bearer token)
   * Used to validate the stored token and refresh the user data.
   */
  fetchProfile(): Observable<User> {
    return this.http.get<ApiResponse<User>>(`${this.authUrl}/me`).pipe(
      map((response) => response.data),
      tap((user) => {
        const current = this.session();
        if (current) this.storeSession({ token: current.token, user });
      }),
    );
  }

  /**
   * POST /api/v1/auth/logout (requires a Bearer token)
   * Stateless JWT: the server only returns a success message, the local session is cleared.
   */
  logout(): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(`${this.authUrl}/logout`, {}).pipe(
      finalize(() => this.clearSession()),
    );
  }

  /**
   * POST /api/v1/auth/session (Bearer token + `withCredentials: true`)
   *
   * Single bridge to the EJS website: the server turns this JWT into
   * `req.session.user` and returns the `mirrel9.sid` cookie, so the website navbar
   * shows the signed-in user. Fire-and-forget: never fails the CMS login.
   */
  saveWebsiteSession(): void {
    this.http
      .post<ApiResponse<unknown>>(`${this.authUrl}/session`, {}, { withCredentials: true })
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  /**
   * DELETE /api/v1/auth/session (`withCredentials: true`)
   *
   * Clears the EJS website session + `mirrel9.sid` cookie (called by the logout
   * screen). Errors are swallowed so the CMS logout still completes when the
   * website API is unreachable or the token has already expired.
   */
  clearWebsiteSession(): Observable<unknown> {
    return this.http
      .delete<ApiResponse<null>>(`${this.authUrl}/session`, { withCredentials: true })
      .pipe(catchError(() => of(null)));
  }

  /** Clears the local session (token + user) without calling the server. */
  clearSession(): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
    this.session.set(null);
  }

  private storeSession(next: StoredSession): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
    this.session.set(next);
  }
}

function readStoredSession(): StoredSession | null {
  if (typeof localStorage === 'undefined') return null;

  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<StoredSession> | null;
    if (!parsed || typeof parsed.token !== 'string' || !parsed.user || typeof parsed.user.email !== 'string') {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return { token: parsed.token, user: parsed.user };
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}
