import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Handle } from '../shared/handle';
import { Rupees } from '../shared/rupees';
import { SendService, Transfer } from './send-service';

/** The money has moved: the slip lies there as on the public page, a little askew. */
@Component({
  selector: 'app-send-done',
  imports: [Handle, RouterLink, Rupees],
  host: { class: 'block' },
  template: `
    <h1 class="mb-6 text-3xl font-bold tracking-tight sm:text-4xl">Sent</h1>

    <section role="status" class="slip sent">
      <p class="text-5xl leading-tight font-bold tracking-tight tabular-nums sm:text-6xl">
        {{ transfer().amount | rupees }}
      </p>
      <p class="mt-6 text-lg opacity-70">to</p>
      <app-handle
        class="block text-xl font-semibold sm:text-3xl"
        [handle]="transfer().counterpartyHandle"
      />
    </section>

    <div class="mt-10 flex flex-wrap gap-3">
      <a
        routerLink="/"
        class="rounded-xl bg-accent px-6 py-3 text-lg font-semibold text-on-accent outline-accent hover:opacity-90"
      >
        Back home
      </a>
      <button
        type="button"
        class="cursor-pointer rounded-xl px-6 py-3 text-lg font-medium outline-accent hover:bg-on-panel/10"
        (click)="sending.startOver()"
      >
        New payment
      </button>
    </div>
  `,
  styles: `
    .sent {
      rotate: -2deg;
    }
    @media (prefers-reduced-motion: no-preference) {
      .sent {
        animation: let-go 0.6s cubic-bezier(0.2, 0.8, 0.2, 1);
      }
    }
    @keyframes let-go {
      from {
        rotate: 0deg;
      }
      40% {
        translate: 1rem -1rem;
        rotate: 2deg;
      }
    }
  `,
})
export class SendDone {
  readonly transfer = input.required<Transfer>();

  protected readonly sending = inject(SendService);
}
