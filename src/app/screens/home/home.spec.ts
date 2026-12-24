import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Home } from './home';

describe('Home', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('renders the website preview iframe with its framing features allowed', () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const iframe = (fixture.nativeElement as HTMLElement).querySelector('iframe');

    expect(iframe?.getAttribute('src')).toBe('http://localhost:3000/');
    expect(iframe?.getAttribute('title')).toBe('Website preview');
    // `allow` + `allowfullscreen`: fitur iframe tidak diblokir untuk konten lintas origin.
    expect(iframe?.getAttribute('allow')).toContain('fullscreen');
    expect(iframe?.hasAttribute('allowfullscreen')).toBe(true);
    // `.site-frame` (home.css) yang membuat iframe mengisi sisa tinggi layar.
    expect(iframe?.classList).toContain('site-frame');
  });

  it('does not request a profile without a session token', () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();

    httpMock.expectNone(() => true);
  });
});
