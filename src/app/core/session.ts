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

/** The public page hides the wait for this answer, so a gateway that hangs must not hide the page. */
const LONGEST_WAIT_MS = 5000;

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

  /** Loads the page again, so nothing of this person stays in memory. Fails if the gateway does. */
  async logOut(): Promise<void> {
    await firstValueFrom(this.http.post('/logout', null));
    location.assign('/');
  }
}
