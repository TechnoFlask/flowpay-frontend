import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { ThemeSwitch } from './shared/theme-switch';

/** The frame around every page: the top bar, and the page below it. */
@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet, ThemeSwitch],
  host: { class: 'mx-auto block max-w-6xl px-5 sm:px-8' },
  template: `
    <header class="flex items-center justify-between py-4">
      <a routerLink="/" class="text-xl font-bold tracking-tight">FlowPay</a>
      <app-theme-switch />
    </header>

    <main>
      <router-outlet />
    </main>
  `,
})
export class App {}
