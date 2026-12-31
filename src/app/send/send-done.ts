import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Handle } from '../shared/handle';
import { Rupees } from '../shared/rupees';
import { SendService, Transfer } from './send-service';
import { Signature } from '../shared/signature';

/** The money has moved: the slip is signed and torn out of the book, and its stub stays. */
@Component({
  selector: 'app-send-done',
  imports: [Handle, RouterLink, Rupees, Signature],
  host: { class: 'block pb-4' },
  template: `
    <section role="status" class="cheque torn-off">
      <p class="text-5xl leading-tight font-bold tracking-tight tabular-nums sm:text-6xl">
        {{ transfer().amount | rupees }}
      </p>
      <p class="mt-6 text-lg opacity-70">to</p>
      <app-handle
        class="block text-xl font-semibold sm:text-3xl"
        [handle]="transfer().counterpartyHandle"
      />
      <div class="slip-end">
        <app-signature [signed]="true" />
      </div>
    </section>

    <div class="mt-10 flex gap-2 sm:gap-3 lg:pl-9">
      <a routerLink="/" class="cover-button"> Back home </a>
      <button type="button" class="cover-link" (click)="sending.startOver()">New payment</button>
    </div>
  `,
})
export class SendDone {
  readonly transfer = input.required<Transfer>();

  protected readonly sending = inject(SendService);
}
