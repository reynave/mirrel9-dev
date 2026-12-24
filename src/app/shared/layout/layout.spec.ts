import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { User } from '../../core/models/auth.model';
import { Layout } from './layout';

@Component({ selector: 'app-home-stub', template: '<p>home screen</p>' })
class HomeStub {}

@Component({ selector: 'app-pages-stub', template: '<p>pages screen</p>' })
class PagesStub {}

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

describe('Layout', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(STORAGE_KEY, storedSession);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: '',
            component: Layout,
            children: [
              { path: 'home', component: HomeStub },
              { path: 'pages', component: PagesStub },
            ],
          },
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

  /** Navigates and settles change detection (zoneless signals need a manual detectChanges). */
  async function render(harness: RouterTestingHarness, url: string): Promise<HTMLElement> {
    await harness.navigateByUrl(url);
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
    return harness.fixture.nativeElement as HTMLElement;
  }

  it('renders the global top navigator above the home screen', async () => {
    const harness = await RouterTestingHarness.create();
    const root = await render(harness, '/home');

    expect(root.querySelector('app-top-nav')).toBeTruthy();
    expect(root.querySelector('app-top-nav .navbar-brand')?.textContent?.trim()).toBe(
      'Mirrel9 CMS',
    );
    expect(root.textContent).toContain('home screen');
  });

  it('keeps the same top navigator when switching to another screen', async () => {
    const harness = await RouterTestingHarness.create();
    const homeRoot = await render(harness, '/home');
    expect(homeRoot.querySelector('app-top-nav')).toBeTruthy();

    const pagesRoot = await render(harness, '/pages');

    expect(pagesRoot.querySelector('app-top-nav')).toBeTruthy();
    expect(pagesRoot.textContent).toContain('pages screen');
    expect(pagesRoot.querySelector('app-top-nav .nav-link.active')?.textContent?.trim()).toBe(
      'Pages',
    );
  });
});
