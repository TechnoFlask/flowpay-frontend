import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Me, Session } from './session';

const casey: Me = {
  customerId: '7d1f',
  displayName: 'Casey Customer',
  roles: [],
  loginEndsAt: '2026-12-30T10:00:00Z',
};

describe('Session', () => {
  let session: Session;
  let gateway: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClientTesting()] });
    session = TestBed.inject(Session);
    gateway = TestBed.inject(HttpTestingController);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('knows a Customer', async () => {
    const loading = session.load();
    gateway.expectOne('/api/v1/me').flush(casey);
    await loading;

    expect(session.me()).toEqual(casey);
    expect(session.isAdmin()).toBe(false);
  });

  it('knows an admin', async () => {
    const loading = session.load();
    gateway.expectOne('/api/v1/me').flush({ ...casey, roles: ['admin'] });
    await loading;

    expect(session.isAdmin()).toBe(true);
  });

  it.each([
    { status: 401, unreachable: false },
    { status: 429, unreachable: true },
    { status: 503, unreachable: true },
  ])('has nobody after a $status, unreachable: $unreachable', async ({ status, unreachable }) => {
    const loading = session.load();
    gateway.expectOne('/api/v1/me').flush(null, { status, statusText: 'refused' });
    await loading;

    expect(session.me()).toBeUndefined();
    expect(session.unreachable()).toBe(unreachable);
  });

  it('loads the page again after logging out', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { assign });

    const loggingOut = session.logOut();
    expect(assign).not.toHaveBeenCalled();
    gateway.expectOne({ method: 'POST', url: '/logout' }).flush(null, {
      status: 204,
      statusText: 'No Content',
    });
    await loggingOut;

    expect(assign).toHaveBeenCalledWith('/');
  });

  it('stays on the page when logging out fails', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { assign });

    const loggingOut = session.logOut();
    gateway.expectOne('/logout').flush(null, { status: 503, statusText: 'down' });

    await expect(loggingOut).rejects.toThrow();
    expect(assign).not.toHaveBeenCalled();
  });
});
