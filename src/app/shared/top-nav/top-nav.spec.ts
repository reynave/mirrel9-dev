import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { User } from '../../core/models/auth.model';
import { TopNav } from './top-nav';

@Component({ selector: 'app-stub-screen', template: '' })
class StubScreen {}

const STORAGE_KEY = 'mirrel9.cms.session';

const storedSession = JSON.stringify({
  token: 'stored-token',
  user: {
    id: 1,
    name: 'Administrator MIRREL',
    email: 'admin@mirrel9.local',
    role: 'admin',
  } satisfies User,
});

describe('TopNav', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'home', component: StubScreen },
          { path: 'pages', component: StubScreen },
          { path: 'logout', component: StubScreen },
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

  /** The session must exist before AuthService is created (on first inject). */
  function seedSession(): void {
    localStorage.setItem(STORAGE_KEY, storedSession);
  }

  it('shows the brand, module links, user name and logout button', () => {
    seedSession();
    const fixture = TestBed.createComponent(TopNav);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    const brand = root.querySelector('.navbar-brand');
    expect(brand?.textContent?.trim()).toBe('Mirrel9 CMS');
    expect(brand?.getAttribute('href')).toBe('/home');
    expect(root.textContent).toContain('Administrator MIRREL');

    const links = Array.from(root.querySelectorAll('a')).map((link) => ({
      label: link.textContent?.trim(),
      href: link.getAttribute('href'),
    }));

    expect(links).toContainEqual({ label: 'Home', href: '/home' });
    expect(links).toContainEqual({ label: 'Pages', href: '/pages' });
    expect(links).toContainEqual({ label: 'Posts', href: '/posts' });
    expect(links).toContainEqual({ label: 'Logout', href: '/logout' });
  });

  it('marks the link of the active route', async () => {
    seedSession();
    const fixture = TestBed.createComponent(TopNav);
    fixture.detectChanges();

    await TestBed.inject(Router).navigateByUrl('/pages');
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const activeLinks = Array.from(root.querySelectorAll('.nav-link.active'));

    expect(activeLinks.length).toBe(1);
    expect(activeLinks[0].textContent?.trim()).toBe('Pages');
    expect(activeLinks[0].getAttribute('aria-current')).toBe('page');
  });

  it('still renders the navigation without a session, hiding the user name', () => {
    const fixture = TestBed.createComponent(TopNav);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.navbar-text')?.textContent?.trim() ?? '').toBe('');
    expect(root.querySelectorAll('.nav-link').length).toBe(3);
    expect(root.textContent).toContain('Logout');
  });
});
