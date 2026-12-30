import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { IN_BACKGROUND, loginInterceptor } from './login-interceptor';
import { Session } from './session';

describe('loginInterceptor', () => {
  let session: Session;
  let gateway: HttpTestingController;
  const assign = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('location', { assign });
    assign.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([loginInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    session = TestBed.inject(Session);
    gateway = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  /** Asks who is logged in, then makes one more call. */
  async function callAfterMe(me: { status: number }, call: { url: string; status: number }) {
    const loading = session.load();
    gateway.expectOne('/api/v1/me').flush({}, { status: me.status, statusText: 'answer' });
    await loading;
    localStorage.clear();

    TestBed.inject(HttpClient)
      .get(call.url)
      .subscribe({ error: () => undefined });
    gateway.expectOne(call.url).flush({}, { status: call.status, statusText: 'answer' });
  }

  it('leaves the page when a login turns out to be over', async () => {
    await callAfterMe({ status: 200 }, { url: '/api/v1/wallets', status: 401 });

    expect(assign).toHaveBeenCalledExactlyOnceWith('/?logged-out');
  });

  it('stays when nobody was logged in', async () => {
    await callAfterMe({ status: 401 }, { url: '/api/v1/me', status: 401 });

    expect(assign).not.toHaveBeenCalled();
  });

  it.each([
    { what: 'an answer', url: '/api/v1/wallets', status: 200, used: true },
    { what: 'a server that is down', url: '/api/v1/wallets', status: 503, used: false },
    { what: 'a file of the app itself', url: '/favicon.svg', status: 200, used: false },
  ])('counts $what as using the login: $used', async ({ url, status, used }) => {
    await callAfterMe({ status: 200 }, { url, status });

    expect(session.lastUsed() > 0).toBe(used);
    expect(assign).not.toHaveBeenCalled();
  });

  it('does not count what the app loads by itself', async () => {
    TestBed.inject(HttpClient).get('/api/v1/wallets/me', { headers: IN_BACKGROUND }).subscribe();
    gateway.expectOne('/api/v1/wallets/me').flush({});

    expect(session.lastUsed()).toBe(0);
  });
});
