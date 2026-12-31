import { Component, computed, inject, input } from '@angular/core';
import { Rupees } from '../shared/rupees';
import { WalletService } from './wallet-service';

/** Stands beside a payment slip: what the Customer has, and what a limit still allows. */
@Component({
  selector: 'app-your-balance',
  imports: [Rupees],
  host: { class: 'block' },
  template: `
    @if (wallet(); as wallet) {
      <h2 class="text-lg opacity-70">You have</h2>
      <p class="text-4xl font-bold tracking-tight tabular-nums">
        {{ wallet.mainBalance | rupees }}
      </p>
      @let left = wallet.limits[limit()];
      <p class="mt-1 text-lg opacity-70">
        {{ limit() === 'outflow' ? 'Sending' : 'Adding' }} limit: {{ left.remaining | rupees }} left
        of {{ left.limit | rupees }} in any 24 hours
      </p>
    }
  `,
})
export class YourBalance {
  readonly limit = input.required<'outflow' | 'funding'>();

  private readonly wallets = inject(WalletService);
  protected readonly wallet = computed(() => this.wallets.wallet().value);
}
