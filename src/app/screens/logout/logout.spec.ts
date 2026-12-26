import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { Logout } from './logout';

@Component({ selector: 'app-login-stub', template: '<p>login</p>' })
class LoginStub {}

const STORAGE_KEY = 'mirrel9.cms.session';

const storedSession = JSON.stringify({
  token: 'jwt-token',
  user: { id: 1, name: 'Administrator MIRREL', email: 'admin@mirrel9.local', role: 'admin' },
});

describe('Logout', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: LoginStub },
          { path: 'logout', component: Logout },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('clears the CMS session and the EJS website session, then redirects to /login', async () => {
    localStorage.setItem(STORAGE_KEY, storedSession);
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/logout', Logout);

    const logoutReq = httpMock.expectOne(`${environment.apiUrl}/auth/logout`);
    expect(logoutReq.request.method).toBe('POST');
    logoutReq.flush({ success: true, message: 'Logout successful', data: null });

    // The finally block of Logout.logout() fires the website session request next.
    await harness.fixture.whenStable();

    // Best-effort bridge: DELETE /auth/session removes the mirrel9.sid cookie.
    const sessionReq = httpMock.expectOne(`${environment.apiUrl}/auth/session`);
    expect(sessionReq.request.method).toBe('DELETE');
    expect(sessionReq.request.withCredentials).toBe(true);
    sessionReq.flush({ success: true, message: 'Website session cleared', data: null });

    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/login?loggedOut=1'));

    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('still redirects to /login when the website session call fails', async () => {
    localStorage.setItem(STORAGE_KEY, storedSession);
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/logout', Logout);

    httpMock.expectOne(`${environment.apiUrl}/auth/logout`).flush(
      { success: false, message: 'Token has expired, please log in again' },
      { status: 401, statusText: 'Unauthorized' },
    );

    await harness.fixture.whenStable();

    httpMock.expectOne(`${environment.apiUrl}/auth/session`).flush(
      { success: false, message: 'Website API unreachable' },
      { status: 500, statusText: 'Server Error' },
    );

    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/login?loggedOut=1'));

    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
