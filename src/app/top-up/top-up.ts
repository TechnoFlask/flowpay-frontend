import { Location } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Rupees } from '../shared/rupees';
import { ChequeBook } from '../wallet/cheque-book';
import { LimitStub } from '../wallet/limit-stub';
import { CardForm } from './card-form';
import { TopUp, TopUpService, followTopUp } from './top-up-service';
import { TopUpStub } from './top-up-stub';

/**
 * One Top-up, from the card to the Wallet. It has its own address, so a refresh finds it again. What it
 * says is always our state, never Stripe's: a charged card is not yet money in the Wallet.
 */
@Component({
  selector: 'app-top-up',
  imports: [CardForm, ChequeBook, LimitStub, RouterLink, Rupees, TopUpStub],
  template: `
    <app-cheque-book [title]="title()">
      @if (topUp().value; as topUp) {
        @let story = this.story(topUp);
        @let isIn = topUp.state === 'FUNDED';

        <app-top-up-stub class="stub" [topUp]="topUp" [unpaid]="isUnpaid()" />

        <div [class]="isIn ? 'pb-4' : 'grid grid-cols-[minmax(0,1fr)]'">
          <!-- As tall as the card form from the start, and it shrinks once that is gone. -->
          <section
            class="cheque flex flex-col transition-[min-height] duration-500 motion-reduce:transition-none"
            [class]="
              isUnpaid()
                ? 'min-h-[41rem] sm:min-h-[33rem] lg:min-h-[39rem] xl:min-h-[33rem]'
                : 'min-h-0'
            "
            [class.torn-off]="isIn"
          >
            <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <p class="text-5xl leading-tight font-bold tracking-tight tabular-nums sm:text-6xl">
                {{ topUp.amount | rupees }}
              </p>
              @if (isIn) {
                <span class="big-stamp text-received">Paid in</span>
              }
            </div>
            @if (isUnpaid() && topUp.clientSecret) {
              <app-card-form
                class="mt-6"
                [clientSecret]="topUp.clientSecret"
                [amount]="topUp.amount"
                (charged)="cardCharged.set(true)"
              >
                <a routerLink="/" class="slip-link">Not now</a>
              </app-card-form>
            } @else {
              <p role="status" class="mt-6 text-xl">{{ story.text }}</p>
              @if (story.quoteId) {
                <p class="mt-4 text-sm break-all opacity-70">
                  If you contact us, quote {{ topUp.id }}
                </p>
              }
              @if (!isIn) {
                <div class="slip-end">
                  <div class="mr-auto flex flex-wrap gap-2 sm:gap-3">
                    @if (story.over) {
                      <a routerLink="/top-ups" class="slip-button">Add money again</a>
                    }
                    <a routerLink="/" [class]="story.over ? 'slip-link' : 'slip-button'"
                      >Back home</a
                    >
                  </div>
                </div>
              }
            }
          </section>

          @if (isIn) {
            <div class="mt-10 flex gap-2 sm:gap-3 lg:pl-9">
              <a routerLink="/" class="cover-button">Back home</a>
              <a routerLink="/top-ups" class="cover-link">Add money again</a>
            </div>
          }
        </div>
      } @else {
        <app-limit-stub class="stub" moving="add" />
        <section class="cheque flex min-h-80 flex-col">
          @switch (topUp().state) {
            @case ('none') {
              <p role="status" class="text-xl">The address may be wrong, or it isn't yours.</p>
            }
            @case ('failed') {
              <!-- It keeps trying by itself. -->
              <p role="alert" class="text-xl">
                We couldn't load this top-up. Nothing is lost, and we're trying again.
              </p>
            }
            @default {
              <p role="status" class="text-xl opacity-70">Finding your top-up…</p>
            }
          }
          <div class="slip-end">
            <a routerLink="/" class="slip-button mr-auto">Back home</a>
          </div>
        </section>
      }
    </app-cheque-book>
  `,
})
export class TopUpPage {
  /** From the address. */
  readonly id = input.required<string>();

  private readonly topUps = inject(TopUpService);
  protected readonly topUp = followTopUp(computed(() => this.id()));

  /** Stripe has charged the card, and our backend may not have heard of it yet. */
  protected readonly cardCharged = signal(false);
  protected readonly isUnpaid = computed(
    () => this.topUp().value?.state === 'AWAITING_PAYMENT' && !this.cardCharged(),
  );

  protected readonly title = computed(() => {
    const { state, value } = this.topUp();
    if (value) {
      return this.story(value).title;
    }
    return state === 'none' ? "There's no top-up here" : 'One moment';
  });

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
