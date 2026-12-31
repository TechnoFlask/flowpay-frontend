import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Session } from './core/session';
import { Bell } from './notifications/bell';
import { LogoutWarning } from './shared/logout-warning';
import { ThemeSwitch } from './shared/theme-switch';
import { Toast } from './shared/toast';

/** The frame around every page: the top bar, and the page below it. */
@Component({
  selector: 'app-root',
  imports: [Bell, LogoutWarning, RouterLink, RouterOutlet, ThemeSwitch, Toast],
  host: { class: 'mx-auto block max-w-6xl px-5 sm:px-8' },
  template: `
    <header class="relative flex items-center gap-3 py-4 sm:gap-6">
      <a routerLink="/" class="mr-auto text-xl font-bold tracking-tight">FlowPay</a>
      @if (me(); as me) {
        <span class="hidden text-quiet sm:inline">{{ me.displayName }}</span>
        @if (!isAdmin()) {
          <app-bell />
        }
        <button type="button" class="cursor-pointer font-medium hover:underline" (click)="logOut()">
          Log out
        </button>
      }
      <app-theme-switch />
    </header>

    @if (logOutFailed()) {
      <p role="alert" class="mb-4 rounded-xl bg-card px-5 py-4">
        You're still logged in: we couldn't reach FlowPay. Try logging out again.
      </p>
    }

    <main>
      <router-outlet />
    </main>

    @if (me()) {
      <app-logout-warning (logOut)="logOut()" />
      <app-toast />
    }
  `,
})
export class App {
  private readonly session = inject(Session);

  protected readonly me = this.session.me;
  /** Admins have no wallet, so nothing to be told about. */
  protected readonly isAdmin = this.session.isAdmin;
  protected readonly logOutFailed = signal(false);

  protected async logOut(): Promise<void> {
    this.logOutFailed.set(false);
    try {
      await this.session.logOut();
    } catch {
      this.logOutFailed.set(true);
    }
  }
}
