import { DOCUMENT, Service, effect, inject, signal } from '@angular/core';

/** `auto` follows the device. */
export const THEMES = ['auto', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

const STORAGE_KEY = 'theme';

/** The light or dark choice: kept in this browser, and applied by `styles.css` through `data-theme`. */
@Service()
export class ThemeChoice {
  private readonly root = inject(DOCUMENT).documentElement;

  readonly theme = signal(savedTheme());

  constructor() {
    effect(() => {
      this.root.dataset['theme'] = this.theme();
      localStorage.setItem(STORAGE_KEY, this.theme());
    });
  }
}

function savedTheme(): Theme {
  const saved = localStorage.getItem(STORAGE_KEY);
  return THEMES.find((theme) => theme === saved) ?? 'auto';
}
