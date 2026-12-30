import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LoginClock } from './login-clock';
import { loginInterceptor } from './login-interceptor';
import { LAST_USED, Session } from './session';

const MINUTE = 60_000;

describe('LoginClock', () => {
  let clock: LoginClock;
  let gateway: HttpTestingController;
  const assign = vi.fn();

  /** A login that starts now, with its hour ending after `minutes`. The clock is a fake one. */
  async function logIn({ endsAfter: minutes } = { endsAfter: 60 }) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([loginInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    gateway = TestBed.inject(HttpTestingController);
    const loading = TestBed.inject(Session).load();
    const loginEndsAt = new Date(Date.now() + minutes * MINUTE).toISOString();
    gateway.expectOne('/api/v1/me').flush({ displayName: 'Casey', roles: [], loginEndsAt });
    await loading;
    clock = TestBed.inject(LoginClock);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('location', { assign });
    assign.mockClear();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('warns after 9 minutes and counts down', async () => {
    await logIn();

    vi.advanceTimersByTime(9 * MINUTE - 1000);
    expect(clock.warning()).toBeUndefined();

    vi.advanceTimersByTime(1000);
    expect(clock.warning()).toEqual({ because: 'idle', secondsLeft: 60 });

    vi.advanceTimersByTime(15_000);
    expect(clock.warning()?.secondsLeft).toBe(45);
  });

  it('logs out after 10 minutes and leaves', async () => {
    await logIn();

    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    gateway.expectOne({ method: 'POST', url: '/logout' }).flush(null);
    await vi.advanceTimersByTimeAsync(0);

    expect(assign).toHaveBeenCalledExactlyOnceWith('/?logged-out');
    expect(localStorage.getItem(LAST_USED)).toBeNull();
  });

  it('leaves after 10 minutes even when the gateway is down', async () => {
    await logIn();

    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    gateway.expectOne('/logout').error(new ProgressEvent('error'));
    await vi.advanceTimersByTimeAsync(0);

    expect(assign).toHaveBeenCalledExactlyOnceWith('/?logged-out');
  });

  it('knows how long a laptop slept as soon as it wakes', async () => {
    await logIn();

    vi.setSystemTime(Date.now() + 45 * MINUTE); // Time passes, but no tick runs.
    document.dispatchEvent(new Event('visibilitychange'));

    gateway.expectOne('/logout');
  });

  it('starts over with "Stay logged in"', async () => {
    await logIn();
    vi.advanceTimersByTime(9.5 * MINUTE);

    clock.stay();
    gateway.expectOne('/api/v1/me').flush({ loginEndsAt: '2100-01-01T00:00:00Z' });
    vi.advanceTimersByTime(1000);
    expect(clock.warning()).toBeUndefined();

    vi.advanceTimersByTime(9 * MINUTE);
    expect(clock.warning()?.because).toBe('idle');
  });

  it.each(['keydown', 'pointerdown'])(
    'asks nothing after a %s, and tells the gateway',
    async (type) => {
      await logIn();
      vi.advanceTimersByTime(5 * MINUTE);
      document.dispatchEvent(new Event(type));

      vi.advanceTimersByTime(4 * MINUTE);

      expect(clock.warning()).toBeUndefined();
      gateway.expectOne('/api/v1/me');
    },
  );

  it('warns after all when the gateway could not be told', async () => {
    await logIn();
    document.dispatchEvent(new Event('keydown'));
    vi.advanceTimersByTime(1000);
    document.dispatchEvent(new Event('keydown'));

    vi.advanceTimersByTime(9 * MINUTE - 1000);
    gateway.expectOne('/api/v1/me').error(new ProgressEvent('error'));
    vi.advanceTimersByTime(1000);

    expect(clock.warning()?.because).toBe('idle');
    gateway.expectNone('/api/v1/me');
  });

  it('counts what another tab did', async () => {
    await logIn();
    vi.advanceTimersByTime(8 * MINUTE);
    localStorage.setItem(LAST_USED, String(Date.now()));

    vi.advanceTimersByTime(8 * MINUTE);

    expect(clock.warning()).toBeUndefined();
  });

  it('leaves when another tab logs out', async () => {
    await logIn();

    window.dispatchEvent(new StorageEvent('storage', { key: LAST_USED, newValue: null }));

    expect(assign).toHaveBeenCalledWith('/?logged-out');
  });

  it('says once that the hour is almost over, then ends the login', async () => {
    await logIn({ endsAfter: 8 });

    vi.advanceTimersByTime(3 * MINUTE);
    expect(clock.warning()?.because).toBe('login-ends');

    clock.stay();
    vi.advanceTimersByTime(MINUTE);
    expect(clock.warning()).toBeUndefined();

    vi.advanceTimersByTime(4 * MINUTE);
    gateway.expectOne('/logout');
  });
});
