import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthPayload, User } from '../models/auth.model';
import { AuthService } from './auth.service';

const STORAGE_KEY = 'mirrel9.cms.session';

const demoUser: User = {
  id: 1,
  name: 'Administrator MIRREL',
  email: 'admin@mirrel9.local',
  role: 'admin',
  created_at: '2026-12-11 15:57:42',
  updated_at: '2026-12-11 15:57:42',
};

const demoPayload: AuthPayload = {
  token: 'jwt-token',
  tokenType: 'Bearer',
  expiresIn: '7d',
  user: demoUser,
};

describe('AuthService', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('starts without a session', () => {
    const service = TestBed.inject(AuthService);

    expect(service.isAuthenticated()).toBe(false);
    expect(service.user()).toBeNull();
    expect(service.token()).toBeNull();
  });

  it('POST /auth/login stores the token and user in localStorage', () => {
    const service = TestBed.inject(AuthService);
    let received: AuthPayload | undefined;

    service.login({ email: 'admin@mirrel9.local', password: 'Admin#12345' }).subscribe((payload) => {
      received = payload;
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'admin@mirrel9.local', password: 'Admin#12345' });
    req.flush({ success: true, message: 'Login successful', data: demoPayload });

    expect(received).toEqual(demoPayload);
    expect(service.isAuthenticated()).toBe(true);
    expect(service.token()).toBe('jwt-token');
    expect(service.user()).toEqual(demoUser);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toEqual({ token: 'jwt-token', user: demoUser });
  });

  it('GET /auth/me refreshes the user data on a stored session', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: 'jwt-token', user: demoUser }));
    const service = TestBed.inject(AuthService);
    const updatedUser: User = { ...demoUser, name: 'New Admin', role: 'editor' };

    service.fetchProfile().subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/me`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'User profile', data: updatedUser });

    expect(service.user()).toEqual(updatedUser);
    expect(service.token()).toBe('jwt-token');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').user).toEqual(updatedUser);
  });

  it('logout clears the session even when the request fails (expired token)', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: 'jwt-token', user: demoUser }));
    const service = TestBed.inject(AuthService);
    let failed = false;

    service.logout().subscribe({ error: () => (failed = true) });

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/logout`);
    expect(req.request.method).toBe('POST');
    req.flush(
      { success: false, message: 'Token has expired, please log in again' },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect(failed).toBe(true);
    expect(service.isAuthenticated()).toBe(false);
    expect(service.user()).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('saveWebsiteSession POSTs /auth/session with credentials and swallows errors', () => {
    const service = TestBed.inject(AuthService);

    service.saveWebsiteSession();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/session`);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    req.flush(
      { success: false, message: 'Session store failed' },
      { status: 500, statusText: 'Server Error' },
    );
  });

  it('clearWebsiteSession DELETEs /auth/session with credentials and resolves when the request fails', async () => {
    const service = TestBed.inject(AuthService);

    const result = firstValueFrom(service.clearWebsiteSession());

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/session`);
    expect(req.request.method).toBe('DELETE');
    expect(req.request.withCredentials).toBe(true);
    req.flush(
      { success: false, message: 'Unauthorized' },
      { status: 401, statusText: 'Unauthorized' },
    );

    await expect(result).resolves.toBeNull();
  });

  it('restores a valid session from localStorage', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: 'stored-token', user: demoUser }));
    const service = TestBed.inject(AuthService);

    expect(service.isAuthenticated()).toBe(true);
    expect(service.token()).toBe('stored-token');
    expect(service.user()).toEqual(demoUser);
  });

  it('ignores corrupted stored session data', () => {
    localStorage.setItem(STORAGE_KEY, 'not-json');
    const service = TestBed.inject(AuthService);

    expect(service.isAuthenticated()).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
