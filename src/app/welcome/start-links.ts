import { Component } from '@angular/core';

/** "Create your account" and "Log in", for use on a navy panel. */
@Component({
  selector: 'app-start-links',
  host: { class: 'flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6' },
  template: `
    <!-- Plain links, not routerLink: the gateway starts a login, not this app. -->
    <a
      [href]="loginUrl"
      class="rounded-xl bg-accent px-7 py-3.5 text-center text-lg font-semibold text-on-accent outline-accent hover:opacity-90"
    >
      Create your account
    </a>
    <a
      [href]="loginUrl"
      class="py-3 text-center text-lg font-medium underline underline-offset-4 outline-accent"
    >
      Log in
    </a>
  `,
})
export class StartLinks {
  protected readonly loginUrl = '/oauth2/authorization/keycloak';
}
