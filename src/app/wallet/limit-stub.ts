import { Component, computed, inject, input } from '@angular/core';
import { AMOUNT } from '../shared/amount-field';
import { Money, Rupees, fromPaise, paise } from '../shared/rupees';
import { mostToAdd, mostToSend } from './most-allowed';
import { WalletService } from './wallet-service';

/** The top of a stub in the cheque book: how much can move, and what that leaves in the Wallet. */
@Component({
  selector: 'app-limit-stub',
  imports: [Rupees],
  host: { class: 'block' },
  template: `
    @if (allowed(); as allowed) {
      <h2 class="text-lg">You can {{ moving() }} up to</h2>
      <p class="text-4xl leading-tight font-bold tracking-tight break-words tabular-nums">
        {{ allowed.most | rupees }}
      </p>
      <p
        role="status"
        class="text-lg leading-snug"
        [class]="isOver() ? 'font-semibold text-danger' : ''"
      >
        {{ isOver() ? allowed.whenOver : allowed.why }}
      </p>

      <div class="mt-5 flex h-2.5 overflow-hidden rounded-xs bg-on-accent/15" aria-hidden="true">
        <span class="limit-ink bg-on-accent" [style.width.%]="shares().used"></span>
        <span
          class="limit-ink"
          [class]="isOver() ? 'bg-danger' : 'bg-on-accent/50'"
          [style.width.%]="shares().asked"
        ></span>
      </div>
      <p class="mt-1.5 leading-snug">
        {{ allowed.window.used | rupees }} of {{ allowed.window.limit | rupees }}
        {{ moving() === 'send' ? 'sent' : 'added' }} in 24 hours
      </p>

      <dl class="mt-5 border-t border-on-accent/25 text-lg *:flex *:justify-between *:gap-3">
        <div class="py-2">
          <dt>You have</dt>
          <dd class="font-bold tabular-nums">{{ balance() | rupees }}</dd>
        </div>
        @if (after(); as after) {
          <div class="border-t border-dashed border-on-accent/25 py-2">
            <dt>After this</dt>
            <dd class="font-bold tabular-nums">{{ after | rupees }}</dd>
          </div>
        }
      </dl>
    } @else if (wallet().state === 'failed') {
      <!-- It is loaded again with the next change. The slip works without it. -->
      <p role="status" class="text-lg">We can't show your balance and limits right now.</p>
    }
  `,
})
export class LimitStub {
  readonly moving = input.required<'send' | 'add'>();
  /** What is on the slip so far, as it was typed. */
  readonly amount = input('');

  protected readonly wallet = inject(WalletService).wallet;

  protected readonly allowed = computed(() => {
    const wallet = this.wallet().value;
    return wallet && (this.moving() === 'send' ? mostToSend(wallet) : mostToAdd(wallet));
  });
  protected readonly balance = computed(() => this.wallet().value!.mainBalance);

  /** Nothing until it is an amount. */
  private readonly asked = computed(() =>
    AMOUNT.test(this.amount()) ? paise({ amount: this.amount().trim() }) : 0n,
  );
  protected readonly isOver = computed(() => this.asked() > paise(this.allowed()!.most));

  protected readonly after = computed<Money | undefined>(() => {
    if (this.asked() === 0n || this.isOver()) {
      return undefined;
    }
    const balance = paise(this.balance());
    return fromPaise(this.moving() === 'send' ? balance - this.asked() : balance + this.asked());
  });

  /** Of the bar, in percent: only to draw with. */
  protected readonly shares = computed(() => {
    const { used, limit } = this.allowed()!.window;
    const share = (part: bigint) => (100 * Number(part)) / Number(paise(limit));
    return { used: share(paise(used)), asked: share(this.asked()) };
  });
}
