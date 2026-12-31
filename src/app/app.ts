import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Session } from './core/session';
import { NamePlate } from './frame/name-plate';
import { Signs } from './frame/signs';
import { Bell } from './notifications/bell';
import { LogoutWarning } from './shared/logout-warning';
import { ThemeSwitch } from './shared/theme-switch';
import { Toast } from './shared/toast';

/** The frame around every page: the beam with the signs that hang from it, and the page below. */
@Component({
  selector: 'app-root',
  imports: [Bell, LogoutWarning, NamePlate, RouterLink, RouterOutlet, Signs, ThemeSwitch, Toast],
  host: { class: 'block' },
  template: `
    <header class="beam">
      <div class="relative mx-auto flex h-full max-w-6xl items-center gap-3 px-5 sm:gap-5 sm:px-8">
        <a routerLink="/" class="mr-auto text-2xl font-extrabold tracking-tight text-accent">
          FlowPay
        </a>
        @if (me(); as me) {
          @if (!isAdmin()) {
            <app-bell />
          }
          <app-name-plate [name]="me.displayName ?? 'Your account'" (logOut)="logOut()" />
        } @else {
          <app-theme-switch />
        }
      </div>
    </header>
    @if (me() && !isAdmin()) {
      <app-signs />
    }

    <div class="mx-auto max-w-6xl px-5 sm:px-8">
      @if (logOutFailed()) {
        <p role="alert" class="mt-4 rounded-xl bg-card px-5 py-4">
          You're still logged in: we couldn't reach FlowPay. Try logging out again.
        </p>
      }
      <main>
        <router-outlet />
      </main>
    </div>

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
