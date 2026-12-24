import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { User } from '../models/auth.model';
import { authGuard } from './auth.guard';
import { guestGuard } from './guest.guard';

const STORAGE_KEY = 'mirrel9.cms.session';

const storedSession = JSON.stringify({
  token: 'stored-token',
  user: { id: 1, name: 'Administrator MIRREL', email: 'admin@mirrel9.local', role: 'admin' } satisfies User,
});

const route = {} as ActivatedRouteSnapshot;
const state = { url: '/home' } as RouterStateSnapshot;

describe('guards', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => localStorage.clear());

  it('authGuard redirects to /login when not logged in', () => {
    const router = TestBed.inject(Router);

    const result = TestBed.runInInjectionContext(() => authGuard(route, state));

    expect(result instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(result as UrlTree)).toBe('/login?redirect=%2Fhome');
  });

  it('authGuard allows access when logged in', () => {
    localStorage.setItem(STORAGE_KEY, storedSession);

    const result = TestBed.runInInjectionContext(() => authGuard(route, state));

    expect(result).toBe(true);
  });

  it('guestGuard redirects a logged-in user to /home', () => {
    localStorage.setItem(STORAGE_KEY, storedSession);
    const router = TestBed.inject(Router);

    const result = TestBed.runInInjectionContext(() => guestGuard(route, state));

    expect(result instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(result as UrlTree)).toBe('/home');
  });

  it('guestGuard allows guests to open the login page', () => {
    const result = TestBed.runInInjectionContext(() => guestGuard(route, state));

    expect(result).toBe(true);
  });
});
