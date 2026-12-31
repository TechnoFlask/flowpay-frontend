import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { NEVER } from 'rxjs';
import { App } from './app';
import { routes } from './app.routes';
import { LiveChanges } from './core/live-changes';
import { loginInterceptor } from './core/login-interceptor';
import { Session } from './core/session';

const PUBLIC_PAGE = 'Get paid without giving out your number.';
const HOME = 'Hello, Casey Customer';

describe('App', () => {
  /** Opens the app at a url. `meStatus` is the gateway's answer about who is logged in. */
  async function open(url: string, meStatus: number, roles: string[] = []) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([loginInterceptor])),
        provideHttpClientTesting(),
        { provide: LiveChanges, useValue: { changes: NEVER } },
      ],
    });
    const loading = TestBed.inject(Session).load();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/me')
      .flush(
        meStatus === 200
          ? { displayName: 'Casey Customer', roles, loginEndsAt: '2100-01-01T00:00:00Z' }
          : null,
        {
          status: meStatus,
          statusText: 'answer',
        },
      );
    await loading;

    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl(url);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .match(({ url }) =>
        ['/api/v1/wallets/me', '/api/v1/notifications', '/api/v1/admin/summary'].includes(url),
      )
      .forEach((request) => request.flush(null, { status: 503, statusText: 'not of interest' }));
    await fixture.whenStable();
    return { page: fixture.nativeElement as HTMLElement, fixture };
  }

  it.each([
    { who: 'a visitor', url: '/', status: 401, roles: [], title: PUBLIC_PAGE, endsAt: '/' },
    { who: 'a visitor', url: '/admin', status: 401, roles: [], title: PUBLIC_PAGE, endsAt: '/' },
    { who: 'a Customer', url: '/', status: 200, roles: [], title: HOME, endsAt: '/' },
    { who: 'a Customer', url: '/admin', status: 200, roles: [], title: HOME, endsAt: '/' },
    { who: 'ops', url: '/admin', status: 200, roles: ['ops'], title: HOME, endsAt: '/' },
    {
      who: 'an admin',
      url: '/',
      status: 200,
      roles: ['admin'],
      title: 'Daybook',
      endsAt: '/admin',
    },
    { who: 'a Customer', url: '/no-page', status: 200, roles: [], title: HOME, endsAt: '/' },
  ])('sends $who from $url to $endsAt', async ({ url, status, roles, title, endsAt }) => {
    const { page } = await open(url, status, roles);

    expect(page.querySelector('h1')?.textContent?.trim()).toBe(title);
    expect(TestBed.inject(Router).url).toBe(endsAt);
  });

  it('offers a visitor sign-up and login, and no logout', async () => {
    const { page } = await open('/', 401);

    const links = [...page.querySelectorAll('app-start-links a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(links).toContain('/oauth2/authorization/keycloak');
    expect(links).toContain('/oauth2/authorization/keycloak?sign-up');
    expect(page.querySelector('header')?.textContent).not.toContain('Log out');
    expect(page.querySelector('[role=alert]')).toBeNull();
  });

  it.each([
    { who: 'a visitor', status: 401, roles: [], hasBell: false },
    { who: 'a Customer', status: 200, roles: [], hasBell: true },
    { who: 'an admin', status: 200, roles: ['admin'], hasBell: false },
  ])('has a bell for $who: $hasBell', async ({ status, roles, hasBell }) => {
    const { page } = await open('/', status, roles);

    expect(page.querySelector('app-bell') !== null).toBe(hasBell);
  });

  it('says when a login failed', async () => {
    const { page } = await open('/?login=failed', 401);

    expect(page.querySelector('[role=alert]')?.textContent).toContain("didn't go through");
  });

  it('says when a login ended by itself', async () => {
    const { page } = await open('/?logged-out', 401);

    expect(page.querySelector('[role=alert]')?.textContent).toContain("You've been logged out");
  });

  it('says when the gateway gives no answer, and still shows the public page', async () => {
    const { page } = await open('/', 503);

    expect(page.querySelector('[role=alert]')?.textContent).toContain("can't reach FlowPay");
    expect(page.querySelector('h1')?.textContent?.trim()).toBe(PUBLIC_PAGE);
  });

  it('says when logging out failed', async () => {
    const { page, fixture } = await open('/', 200);

    [...page.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Log out')!.click();
    TestBed.inject(HttpTestingController)
      .expectOne('/logout')
      .flush(null, { status: 503, statusText: 'down' });
    await fixture.whenStable();

    expect(page.querySelector('[role=alert]:not(app-bell *, main *)')?.textContent).toContain(
      "You're still logged in",
    );
  });
});
