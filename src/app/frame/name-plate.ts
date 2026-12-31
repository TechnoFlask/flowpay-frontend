import { Component, input, output } from '@angular/core';
import { ThemeSwitch } from '../shared/theme-switch';

/** Whose login this is. Below the plate: the theme, and the way out. The browser opens and closes it. */
@Component({
  selector: 'app-name-plate',
  imports: [ThemeSwitch],
  host: { class: 'block min-w-0' },
  template: `
    <button type="button" class="name-plate" popovertarget="account">
      <span class="truncate">{{ name() }}</span>
    </button>

    <div id="account" popover class="account">
      <div class="flex items-center justify-between gap-6">
        <span class="text-lg" aria-hidden="true">Theme</span>
        <app-theme-switch />
      </div>
      <button
        type="button"
        class="mt-4 w-full cursor-pointer rounded-xs bg-accent py-2.5 text-lg font-semibold text-on-accent outline-accent hover:opacity-90"
        popovertarget="account"
        popovertargetaction="hide"
        (click)="logOut.emit()"
      >
        Log out
      </button>
    </div>
  `,
})
export class NamePlate {
  readonly name = input.required<string>();
  readonly logOut = output();
}
