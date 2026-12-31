import { Component, computed, inject, input } from '@angular/core';
import { Figure } from '../shared/figure';
import { Rupees, fromPaise, paise, rupees } from '../shared/rupees';
import { WalletService } from '../wallet/wallet-service';
import { TopUp } from './top-up-service';

/** The stub of a Top-up: what the slip beside it says, and what it does to the balance. */
@Component({
  selector: 'app-top-up-stub',
  imports: [Figure, Rupees],
  host: { class: 'block' },
  template: `
    <h2 class="text-lg">Amount</h2>
    <p class="text-4xl leading-tight font-bold tracking-tight break-words tabular-nums">
      {{ topUp().amount | rupees }}
    </p>

    <dl
      class="mt-5 text-lg *:flex *:justify-between *:gap-3 *:border-t *:border-dashed *:border-on-accent/25 *:py-2"
    >
      <div>
        <dt>From</dt>
        <dd class="font-bold">Your card</dd>
      </div>
      <div>
        <dt>Into</dt>
        <dd class="font-bold">Your wallet</dd>
      </div>
      @if (balance(); as balance) {
        <div>
          <dt>You have</dt>
          <dd class="font-bold"><app-figure [text]="balance | rupees" /></dd>
        </div>
      }
      @if (after(); as after) {
        <div>
          <dt>After this</dt>
          <dd class="font-bold tabular-nums">{{ after }}</dd>
        </div>
      }
    </dl>
  `,
})
export class TopUpStub {
  readonly topUp = input.required<TopUp>();
  /** Once the card is charged, the balance may have the money in it at any moment. */
  readonly unpaid = input.required<boolean>();

  private readonly wallet = inject(WalletService).wallet;
  protected readonly balance = computed(() => this.wallet().value?.mainBalance);

  protected readonly after = computed(() => {
    const balance = this.balance();
    return balance && this.unpaid()
      ? rupees(fromPaise(paise(balance) + paise(this.topUp().amount)))
      : undefined;
  });
}
