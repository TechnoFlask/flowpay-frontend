import { Location } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LoadFailed } from '../shared/load-failed';
import { Loading } from '../shared/loading';
import { Rupees } from '../shared/rupees';
import { LimitStub } from '../wallet/limit-stub';
import { CardForm } from './card-form';
import { TopUp, TopUpService, followTopUp } from './top-up-service';

/**
 * One Top-up, from the card to the Wallet. It has its own address, so a refresh finds it again. What it
 * says is always our state, never Stripe's: a charged card is not yet money in the Wallet.
 */
@Component({
  selector: 'app-top-up',
  imports: [CardForm, LoadFailed, Loading, RouterLink, Rupees, LimitStub],
  host: { class: 'block pb-10' },
  template: `
    @if (topUp().value; as topUp) {
      @let story = this.story(topUp);

      <div class="desk">
        <div>
          <h1 class="mb-6 text-3xl font-bold tracking-tight sm:text-4xl">{{ story.title }}</h1>

          <section class="slip">
            <p class="text-5xl leading-tight font-bold tracking-tight tabular-nums sm:text-6xl">
              {{ topUp.amount | rupees }}
            </p>
            @if (topUp.state === 'AWAITING_PAYMENT' && topUp.clientSecret && !cardCharged()) {
              <app-card-form
                class="mt-6"
                [clientSecret]="topUp.clientSecret"
                [amount]="topUp.amount"
                (charged)="cardCharged.set(true)"
              />
            } @else {
              <p role="status" class="mt-6 text-xl">{{ story.text }}</p>
            }
            @if (story.quoteId) {
              <p class="mt-4 text-sm break-all opacity-70">
                If you contact us, quote {{ topUp.id }}
              </p>
            }
          </section>

          <div class="mt-10 flex flex-wrap gap-3">
            <a
              routerLink="/"
              class="rounded-xl bg-accent px-6 py-3 text-lg font-semibold text-on-accent outline-accent hover:opacity-90"
            >
              Back home
            </a>
            @if (story.over) {
              <a
                routerLink="/top-ups"
                class="rounded-xl px-6 py-3 text-lg font-medium outline-accent hover:bg-on-panel/10"
              >
                Add money again
              </a>
            }
          </div>
        </div>

        <aside class="px-2 lg:pt-16">
          <app-limit-stub class="stub rounded-xl" moving="add" />
        </aside>
      </div>
    } @else if (topUp().state === 'none') {
      <section class="mx-auto max-w-2xl rounded-3xl bg-card p-7 sm:p-9">
        <h1 class="text-3xl font-bold tracking-tight">There's no top-up here</h1>
        <p class="mt-2 text-lg text-quiet">The address may be wrong, or it isn't yours.</p>
        <a
          routerLink="/"
          class="mt-6 inline-block rounded-xl bg-button px-6 py-3 text-lg font-semibold text-on-button hover:opacity-90"
        >
          Back home
        </a>
      </section>
    } @else if (topUp().state === 'failed') {
      <!-- It keeps trying by itself. -->
      <app-load-failed class="mx-auto max-w-2xl" what="this top-up" [retrying]="true" />
    } @else {
      <app-loading class="h-96" />
    }
  `,
})
export class TopUpPage {
  /** From the address. */
  readonly id = input.required<string>();

  private readonly topUps = inject(TopUpService);
  protected readonly topUp = followTopUp(computed(() => this.id()));

  /** Stripe has charged the card, and our backend may not have heard of it yet. */
  protected readonly cardCharged = signal(false);

  constructor() {
    // A bank's own page sends the browser back with the client secret in the address: take it out.
    const location = inject(Location);
    location.replaceState(location.path().split('?')[0]);
  }

  protected story({ state, walletDeclineReason }: TopUp): Story {
    const reason = walletDeclineReason ? `${this.topUps.reason(walletDeclineReason)} ` : '';
    switch (state) {
      case 'CREATED':
        return { title: 'One moment', text: 'Getting your card payment ready.' };
      case 'AWAITING_PAYMENT':
        return this.cardCharged()
          ? { title: 'Payment received', text: 'Adding it to your wallet now.' }
          : { title: 'Pay by card', text: 'Getting your card payment ready.' };
      case 'PAID':
        return { title: 'Payment received', text: 'Adding it to your wallet now.' };
      case 'FUNDED':
        return { title: 'Added', text: "It's in your wallet.", over: true };
      case 'CANCELLED':
        return {
          title: 'Out of time',
          text: "This took too long, so we stopped it. Your card wasn't charged.",
          over: true,
        };
      case 'REFUSED':
        return {
          title: "We couldn't add this",
          text: `${reason}Your card wasn't charged.`,
          over: true,
        };
      case 'FAILED':
        return {
          title: "We couldn't add this",
          text: "Something went wrong on our side. Your card wasn't charged.",
          over: true,
          quoteId: true,
        };
      case 'REFUNDING':
        return { title: 'Going back to your card', text: `${reason}We're returning the money.` };
      case 'REFUNDED':
      case 'REFUNDED_MANUALLY':
        return {
          title: 'Returned to your card',
          text: `${reason}Your bank may take a few days to show it.`,
          over: true,
        };
      case 'REFUND_FAILED':
      case 'REFUND_NEEDS_ATTENTION':
        return {
          title: 'Your money is safe with us',
          text: "It couldn't go into your wallet, or back to your card yet. We're looking into it.",
          over: true,
          quoteId: true,
        };
      case 'DISPUTED':
        return {
          title: 'In dispute',
          text: 'This card payment was questioned at the bank, so the money is on hold.',
          over: true,
        };
    }
  }
}

interface Story {
  title: string;
  text: string;
  /** Nothing more will happen by itself. */
  over?: boolean;
  /** Only we can sort this out. */
  quoteId?: boolean;
}
