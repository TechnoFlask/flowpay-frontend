import { Component, inject } from '@angular/core';
import { ThemeChoice } from '../core/theme';

/** Auto, light or dark. Radio buttons underneath, so the keyboard and screen readers work by themselves. */
@Component({
  selector: 'app-theme-switch',
  template: `
    <fieldset class="flex rounded-full bg-card p-1">
      <legend class="sr-only">Theme</legend>
      @for (option of options; track option.theme) {
        <label
          [title]="option.label"
          class="relative grid size-9 cursor-pointer place-items-center rounded-full text-quiet has-checked:bg-button has-checked:text-on-button has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-button"
        >
          <input
            type="radio"
            name="theme"
            class="sr-only"
            [attr.aria-label]="option.label"
            [checked]="theme() === option.theme"
            (change)="theme.set(option.theme)"
          />
          <svg
            viewBox="0 0 24 24"
            class="size-5 fill-none stroke-current stroke-2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path [attr.d]="option.icon" />
          </svg>
        </label>
      }
    </fieldset>
  `,
})
export class ThemeSwitch {
  protected readonly theme = inject(ThemeChoice).theme;

  protected readonly options = [
    {
      theme: 'auto',
      label: 'Same as device',
      icon: 'M4 4h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM12 16v4M8 20h8',
    },
    {
      theme: 'light',
      label: 'Light',
      icon: 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    },
    {
      theme: 'dark',
      label: 'Dark',
      icon: 'M12 3a6 6 0 0 0 9 9a9 9 0 1 1-9-9Z',
    },
  ] as const;
}
