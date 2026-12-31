import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../core/session';
import { Figure } from '../shared/figure';
import { Handle } from '../shared/handle';
import { Rupees, paise } from '../shared/rupees';
import { mostToAdd, mostToSend, percentOf } from '../wallet/most-allowed';
import { Wallet } from '../wallet/wallet-service';

const COPY = 'Copy';

/** The smallest balance each note is seen at: an empty wallet has none. */
const NOTES = [
  { from: 1000, look: 'left-[9%] -rotate-3 bg-note-1000' },
  { from: 500, look: 'left-[27%] rotate-1 bg-note-500' },
  { from: 100, look: 'left-[45%] rotate-4 bg-note-100' },
];

/** The Wallet as the thing itself: the handle on a card in its pocket, and the money inside. */
@Component({
  selector: 'app-leather-wallet',
  imports: [Figure, Handle, RouterLink, Rupees],
  host: { class: 'leather-wallet' },
  template: `
    @let wallet = this.wallet();

    @for (note of notes(); track note.from) {
      <span class="wallet-note" [class]="note.look" aria-hidden="true"></span>
    }

    <div class="wallet-card" [class.pulled-out]="copyLabel() !== COPY">
      <div class="flex items-center justify-between gap-4">
        <span class="opacity-75">Get paid at</span>
        <button
          type="button"
          class="cursor-pointer rounded-md bg-on-accent px-4 py-1 font-semibold text-accent outline-on-accent hover:opacity-90"
          (click)="copy()"
        >
          <span aria-live="polite">{{ copyLabel() }}</span>
        </button>
      </div>
      <app-handle class="mt-1 block text-lg font-semibold sm:text-2xl" [handle]="wallet.handle" />
    </div>

    <div class="wallet-pocket">
      <h2 class="text-lg opacity-80">In your wallet</h2>
      <p class="text-5xl leading-tight font-bold tracking-tight sm:text-6xl">
        <app-figure [text]="wallet.mainBalance | rupees" />
      </p>
      @if (wallet.disputedBalance.amount !== '0.00') {
        <p class="mt-2">{{ wallet.disputedBalance | rupees }} more is on hold for a dispute.</p>
      }

      @switch (wallet.status) {
        @case ('OPEN') {
          <div class="mt-6 flex gap-2 sm:gap-3">
            <a routerLink="/send" class="cover-button">Send money</a>
            <a routerLink="/top-ups" class="cover-link ring-1 ring-accent/50">Add money</a>
          </div>
          <dl class="mt-6 grid grid-cols-2 gap-2 max-sm:-mx-2 sm:gap-3">
            @for (limit of limits(); track limit.name) {
              <div class="limit-pocket">
                <dt>{{ limit.name }}</dt>
                <dd
                  class="text-xl leading-tight font-bold tracking-tight sm:text-2xl"
                  [class]="limit.most.amount === '0.00' ? 'opacity-60' : 'text-accent'"
                >
                  <app-figure [text]="limit.most | rupees" />
                </dd>
                <dd class="mt-2.5">
                  <span class="flex h-2 overflow-hidden rounded-xs bg-accent/20" aria-hidden="true">
                    <span
                      class="limit-ink bg-accent"
                      [style.width.%]="percentOf(limit.window.used, limit.window.limit)"
                    ></span>
                  </span>
                  <span class="mt-1.5 block text-sm leading-snug opacity-80">
                    {{ limit.window.used | rupees }} of {{ limit.window.limit | rupees }}
                    {{ limit.done }} in 24 hours
                  </span>
                </dd>
              </div>
            }
          </dl>
        }
        @case ('FROZEN') {
          <p class="mt-6 text-lg font-semibold">
            Your wallet is frozen, so you can't send or add money right now.
          </p>
        }
        @case ('CLOSED') {
          <p class="mt-6 text-lg font-semibold">Your wallet is closed.</p>
        }
      }

      <h1 class="wallet-name">{{ owner ? owner + '’s wallet' : 'Your wallet' }}</h1>
    </div>
  `,
})
export class LeatherWallet {
  readonly wallet = input.required<Wallet>();

  protected readonly owner = inject(Session).me()?.displayName;

  /** What can move right now. Why it isn't more is said on the pages themselves. */
  protected readonly limits = computed(() => [
    { name: 'You can send', done: 'sent', ...mostToSend(this.wallet()) },
    { name: 'You can add', done: 'added', ...mostToAdd(this.wallet()) },
  ]);
  protected readonly percentOf = percentOf;

  protected readonly notes = computed(() => {
    const balance = paise(this.wallet().mainBalance);
    return NOTES.filter(({ from }) => balance >= BigInt(from) * 100n);
  });

  protected readonly COPY = COPY;
  protected readonly copyLabel = signal(COPY);

  protected async copy(): Promise<void> {
    const copied = await navigator.clipboard.writeText(this.wallet().handle).then(
      () => true,
      () => false, // The browser may refuse. The handle can still be selected.
    );
    this.copyLabel.set(copied ? 'Copied' : "Couldn't copy");
    setTimeout(() => this.copyLabel.set(COPY), 2000);
  }
}
