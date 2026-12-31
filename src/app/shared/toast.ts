import { Component, Service, effect, inject, signal } from '@angular/core';
import { Told } from '../wallet/told';

const SHOWN_FOR_MS = 7000;

/** For passing news only: a toast goes away, so it never carries a problem the person has to solve. */
@Service()
export class Toasts {
  /** A new object each time, so that the same words twice are shown twice. */
  readonly current = signal<{ text: string } | undefined>(undefined);

  show(text: string): void {
    this.current.set({ text });
  }

  hide(): void {
    this.current.set(undefined);
  }
}

/** A small paper note that slides in, on top of any page. */
@Component({
  selector: 'app-toast',
  imports: [Told],
  // Always there, because a screen reader only reads out what changes inside it.
  host: { class: 'toast-place', role: 'status' },
  template: `
    @for (toast of toasts.current() ? [toasts.current()!] : []; track toast) {
      <div class="toast" animate.enter="toast-in" animate.leave="toast-out">
        <p class="min-w-0 text-lg leading-snug font-semibold break-words">
          <app-told [text]="toast.text" />
        </p>
        <button
          type="button"
          aria-label="Close"
          class="-mt-1 -mr-2 ml-auto size-9 shrink-0 cursor-pointer rounded-lg text-2xl leading-none outline-on-accent hover:bg-on-accent/10"
          (click)="toasts.hide()"
        >
          ×
        </button>
      </div>
    }
  `,
})
export class Toast {
  protected readonly toasts = inject(Toasts);

  constructor() {
    effect((onCleanup) => {
      if (this.toasts.current()) {
        const timer = setTimeout(() => this.toasts.hide(), SHOWN_FOR_MS);
        onCleanup(() => clearTimeout(timer));
      }
    });
  }
}
