import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Service, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** The gateway's answer to "who is logged in?". */
export interface Me {
  customerId: string;
  displayName: string | null;
  /** Staff roles only: a Customer has none. */
  roles: string[];
  loginEndsAt: string;
}

/** For calls that a page waits for: a gateway that hangs must not keep it waiting. */
const LONGEST_WAIT_MS = 5000;

/** Where the browser keeps the time of the last request. Every tab reads it; no value: logged out. */
export const LAST_USED = 'login-last-used';

/**
 * Who is logged in. The login itself is a cookie that this app can't read, so it asks the gateway, once
 * per page load. Logging in and out both load the page again.
 */
@Service()
export class Session {
  private readonly http = inject(HttpClient);

  private readonly currentMe = signal<Me | undefined>(undefined);
  private readonly noAnswer = signal(false);

  /** Undefined when nobody is logged in, or when we couldn't find out. */
  readonly me = this.currentMe.asReadonly();
  readonly unreachable = this.noAnswer.asReadonly();
  readonly isAdmin = computed(() => this.me()?.roles.includes('admin') ?? false);

  /** Never fails: the public page also has to work without the gateway. */
  async load(): Promise<void> {
    try {
      this.currentMe.set(
        await firstValueFrom(this.http.get<Me>('/api/v1/me', { timeout: LONGEST_WAIT_MS })),
      );
    } catch (error) {
      const loggedOut = error instanceof HttpErrorResponse && error.status === 401;
      this.noAnswer.set(!loggedOut);
    }
  }

  /** When a request last kept this login alive, from any tab, in milliseconds. */
  lastUsed(): number {
    return Number(localStorage.getItem(LAST_USED));
  }

  usedAt(time: number): void {
    localStorage.setItem(LAST_USED, String(time));
  }

  /** Fails if the gateway does: then the login is still there. */
  async logOut(): Promise<void> {
    await firstValueFrom(this.http.post('/logout', null));
    this.leave('/');
  }

  /** When time is up: leaves even if the gateway can't be reached, because nobody may be watching. */
  async end(): Promise<void> {
    const loggingOut = this.http.post('/logout', null, { timeout: LONGEST_WAIT_MS });
    await firstValueFrom(loggingOut).catch(() => undefined);
    this.leave();
  }

  /**
   * Loads the public page anew, so nothing of this person stays in memory. The other tabs follow
   * (LoginClock). Without a url, the page says that the login ended.
   */
  leave(url = '/?logged-out'): void {
    localStorage.removeItem(LAST_USED);
    location.assign(url);
  }
}
