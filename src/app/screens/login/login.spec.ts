import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { AuthPayload } from '../../core/models/auth.model';
import { Login } from './login';

@Component({ selector: 'app-home-stub', template: '<p>home</p>' })
class HomeStub {}

const demoPayload: AuthPayload = {
  token: 'jwt-token',
  tokenType: 'Bearer',
  expiresIn: '7d',
  user: {
    id: 1,
    name: 'Administrator MIRREL',
    email: 'admin@mirrel9.local',
    role: 'admin',
    created_at: '2026-12-11 15:57:42',
    updated_at: '2026-12-11 15:57:42',
  },
};

describe('Login', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: Login },
          { path: 'home', component: HomeStub },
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

  async function openLoginPage(harness: RouterTestingHarness): Promise<HTMLElement> {
    await harness.navigateByUrl('/login', Login);
    return harness.routeDebugElement!.nativeElement as HTMLElement;
  }

  function fillCredentials(root: HTMLElement, email: string, password: string): void {
    const emailInput = root.querySelector('#email') as HTMLInputElement;
    const passwordInput = root.querySelector('#password') as HTMLInputElement;

    emailInput.value = email;
    emailInput.dispatchEvent(new Event('input'));
    passwordInput.value = password;
    passwordInput.dispatchEvent(new Event('input'));
  }

  it('shows validation messages and does not call the API when the form is empty', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openLoginPage(harness);

    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();

    expect(root.textContent).toContain('Email is required.');
    expect(root.textContent).toContain('Password is required.');
    httpMock.expectNone(`${environment.apiUrl}/auth/login`);
  });

  it('shows the server error message when login fails', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openLoginPage(harness);

    fillCredentials(root, 'admin@mirrel9.local', 'wrong');
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
    req.flush(
      { success: false, message: 'Invalid email or password' },
      { status: 401, statusText: 'Unauthorized' },
    );

    await harness.fixture.whenStable();

    expect(root.textContent).toContain('Invalid email or password');
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('stores the session and redirects to /home on successful login', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await openLoginPage(harness);

    fillCredentials(root, 'admin@mirrel9.local', 'Admin#12345');
    (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
    expect(req.request.body).toEqual({ email: 'admin@mirrel9.local', password: 'Admin#12345' });
    req.flush({ success: true, message: 'Login successful', data: demoPayload });

    await harness.fixture.whenStable();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/home'));

    expect(JSON.parse(localStorage.getItem('mirrel9.cms.session') ?? '{}').token).toBe('jwt-token');

    // Best-effort bridge to the EJS website session (cookie mirrel9.sid).
    const sessionReq = httpMock.expectOne(`${environment.apiUrl}/auth/session`);
    expect(sessionReq.request.method).toBe('POST');
    expect(sessionReq.request.withCredentials).toBe(true);
    sessionReq.flush({ success: true, message: 'Website session stored', data: null });
  });
});
