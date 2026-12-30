import { DestroyRef, Service, inject, signal } from '@angular/core';
import { LAST_USED, Session } from './session';

const SECOND = 1000;
const MINUTE = 60 * SECOND;

/** The gateway's limit: it ends a login this long after its last request (session.timeout). */
const IDLE_LIMIT = 10 * MINUTE;
const WARN_BEFORE_IDLE = 1 * MINUTE;
/** The end of the login's one hour, which nothing extends. */
const WARN_BEFORE_END = 5 * MINUTE;

export interface LogoutWarning {
  because: 'idle' | 'login-ends';
  secondsLeft: number;
}

/**
 * Warns before the gateway ends a login, and leaves the page when it does. It compares times and
 * doesn't count ticks, so a laptop that wakes up knows at once how long it was away.
 */
@Service()
export class LoginClock {
  private readonly session = inject(Session);

  private readonly currentWarning = signal<LogoutWarning | undefined>(undefined);
  readonly warning = this.currentWarning.asReadonly();

  /** When someone last typed or clicked here. The gateway can't see that. */
  private lastTouched = 0;
  private knowsTheEnd = false;
  private leaving = false;

  constructor() {
    if (!this.session.me()) {
      return;
    }
    const timer = setInterval(() => this.check(), SECOND);
    const listeners = new AbortController();
    const { signal } = listeners;
    // A tab in the background gets few ticks.
    document.addEventListener('visibilitychange', () => this.check(), { signal });
    document.addEventListener('pointerdown', () => this.touch(), { signal });
    document.addEventListener('keydown', () => this.touch(), { signal });
    window.addEventListener('storage', (event) => this.followOtherTab(event), { signal });

    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      listeners.abort();
    });
  }

  /** The answer to a warning. Being idle ends with a request; the hour can only be accepted. */
  stay(): void {
    if (this.warning()?.because === 'idle') {
      void this.session.load();
    } else {
      this.knowsTheEnd = true;
      this.currentWarning.set(undefined);
    }
  }

  private check(): void {
    const me = this.session.me();
    if (!me || this.leaving) {
      return;
    }
    const now = Date.now();
    const lastUsed = this.session.lastUsed();
    const idleLeft = lastUsed + IDLE_LIMIT - now;
    const loginLeft = Date.parse(me.loginEndsAt) - now;

    if (idleLeft <= 0 || loginLeft <= 0) {
      this.leaving = true;
      void this.session.end();
    } else if (idleLeft <= WARN_BEFORE_IDLE && this.lastTouched > lastUsed) {
      // Busy with a long form, not away. One try: if it fails, the warning shows.
      this.lastTouched = 0;
      void this.session.load();
    } else if (idleLeft <= WARN_BEFORE_IDLE) {
      this.warn('idle', idleLeft);
    } else if (loginLeft <= WARN_BEFORE_END && !this.knowsTheEnd) {
      this.warn('login-ends', loginLeft);
    } else {
      this.currentWarning.set(undefined);
    }
  }

  private warn(because: LogoutWarning['because'], left: number): void {
    this.currentWarning.set({ because, secondsLeft: Math.ceil(left / SECOND) });
  }

  /** While a warning shows, only its buttons count. */
  private touch(): void {
    if (!this.warning()) {
      this.lastTouched = Date.now();
    }
  }

  private followOtherTab(event: StorageEvent): void {
    if (event.key === LAST_USED && event.newValue === null) {
      this.session.leave();
    }
  }
}
