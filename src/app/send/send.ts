import { Component, inject } from '@angular/core';
import { Rupees } from '../shared/rupees';
import { WalletService } from '../wallet/wallet-service';
import { SendDone } from './send-done';
import { SendForm } from './send-form';
import { SendPeople } from './send-people';
import { SendReview } from './send-review';
import { SendService } from './send-service';

/** Sending money: one slip, from writing it to letting it go. Beside it, what helps to fill it in. */
@Component({
  selector: 'app-send',
  imports: [Rupees, SendDone, SendForm, SendPeople, SendReview],
  providers: [SendService],
  host: { class: 'block pb-10' },
  template: `
    @let step = sending.step();

    <!-- A panel is navy in light mode too, so what lies on it is always in its dark-mode colours. -->
    <div
      class="grid gap-12 rounded-3xl bg-panel px-4 py-8 text-on-panel scheme-dark sm:p-12 lg:grid-cols-[1.35fr_1fr] lg:gap-16 lg:p-16"
    >
      @switch (step.name) {
        @case ('form') {
          <app-send-form [refusal]="step.refusal" />
        }
        @case ('review') {
          <app-send-review [review]="step" />
        }
        @case ('done') {
          <app-send-done [transfer]="step.transfer" />
        }
      }

      <aside class="space-y-9 px-2 lg:pt-16">
        @if (wallets.wallet().value; as wallet) {
          <div>
            <h2 class="text-lg opacity-70">You have</h2>
            <p class="text-4xl font-bold tracking-tight tabular-nums">
              {{ wallet.mainBalance | rupees }}
            </p>
            <p class="mt-1 text-lg opacity-70">
              Sending limit: {{ wallet.limits.outflow.remaining | rupees }} left of
              {{ wallet.limits.outflow.limit | rupees }} in any 24 hours
            </p>
          </div>
        }
        <app-send-people />
      </aside>
    </div>
  `,
})
export class Send {
  protected readonly sending = inject(SendService);
  protected readonly wallets = inject(WalletService);
}
