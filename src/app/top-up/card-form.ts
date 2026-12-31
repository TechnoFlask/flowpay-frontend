import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { Stripe, StripeElements, StripeError } from '@stripe/stripe-js';
import { Money, Rupees } from '../shared/rupees';
import { APPEARANCE, FONTS, LOAD_STRIPE } from './stripe';

/**
 * Stripe's card form. The card's number goes from Stripe's own frame straight to Stripe: neither this
 * app nor our backend ever sees it. The bank's extra check, if it wants one, opens on top of the page.
 */
@Component({
  selector: 'app-card-form',
  imports: [Rupees],
  host: { class: 'block' },
  template: `
    <p class="rounded-xl bg-danger/10 px-5 py-4 text-danger">
      <strong class="font-semibold">This is a demo. Don't use a real card.</strong>
      Pick a test card from the Stripe button in the corner, or type
      <span class="whitespace-nowrap">4242 4242 4242 4242</span> with any future date and any CVC.
    </p>

    <form (submit)="$event.preventDefault(); pay()">
      @if (status() === 'loading') {
        <p role="status" class="mt-6 opacity-70">Loading the card form…</p>
      }
      @if (status() === 'failed') {
        <p role="alert" class="mt-6">
          We couldn't load the card form. If you've already paid, your money is safe.
        </p>
      }
      <div #card class="mt-6" [hidden]="status() === 'failed'"></div>
      @if (problem(); as problem) {
        <p role="alert" class="mt-4 font-semibold text-danger">{{ problem }}</p>
      }
      <div class="mt-6 flex flex-wrap gap-2 sm:gap-3">
        @if (status() === 'failed') {
          <button type="button" class="slip-button" (click)="show()">Try again</button>
        } @else {
          <button type="submit" class="slip-button" [disabled]="status() !== 'ready'">
            @if (status() === 'paying') {
              Paying…
            } @else {
              Pay {{ amount() | rupees }}
            }
          </button>
        }
        <!-- What else can be done, beside paying. -->
        <ng-content />
      </div>
    </form>
  `,
})
export class CardForm {
  /** Lets the browser pay this one Top-up, and nothing else. */
  readonly clientSecret = input.required<string>();
  readonly amount = input.required<Money>();
  /** Stripe has charged the card. Whether the money is in the Wallet is for our backend to say. */
  readonly charged = output();

  protected readonly status = signal<'loading' | 'ready' | 'paying' | 'failed'>('loading');
  protected readonly problem = signal('');

  private readonly loadStripe = inject(LOAD_STRIPE);
  private readonly destroyRef = inject(DestroyRef);
  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');

  private stripe?: Stripe;
  private elements?: StripeElements;

  constructor() {
    afterNextRender(() => this.show());
  }

  protected async show(): Promise<void> {
    this.status.set('loading');
    const stripe = await this.loadStripe().catch(() => null);
    // Our backend may not know yet that this was paid, for example after a refresh.
    const payment = (await stripe?.retrievePaymentIntent(this.clientSecret()))?.paymentIntent;
    if (this.destroyRef.destroyed) {
      return;
    }
    if (!stripe || !payment) {
      this.status.set('failed');
      return;
    }
    if (payment.status === 'succeeded') {
      this.charged.emit();
      return;
    }
    const elements = stripe.elements({
      clientSecret: this.clientSecret(),
      appearance: APPEARANCE,
      fonts: FONTS,
    });
    // Cards only: without Link, Stripe's own sign-up that asks for an email and a phone number.
    const fields = elements.create('payment', { layout: 'tabs', wallets: { link: 'never' } });
    fields.on('ready', () => this.status.set('ready'));
    fields.on('loaderror', () => {
      fields.destroy();
      this.status.set('failed');
    });
    fields.mount(this.card().nativeElement);
    this.destroyRef.onDestroy(() => elements.getElement('payment')?.destroy());
    this.stripe = stripe;
    this.elements = elements;
  }

  protected async pay(): Promise<void> {
    if (!this.stripe || !this.elements || this.status() !== 'ready') {
      return;
    }
    this.status.set('paying');
    this.problem.set('');
    const { error } = await this.stripe.confirmPayment({
      elements: this.elements,
      // Only for a bank that insists on a page of its own: it sends the browser back here.
      confirmParams: { return_url: location.origin + location.pathname },
      redirect: 'if_required',
    });
    if (!error || isAlreadyPaid(error)) {
      this.charged.emit();
      return;
    }
    // The same Top-up can be paid with another card.
    this.problem.set(explain(error));
    this.status.set('ready');
  }
}

/** It was paid before, and the answer to that got lost. */
function isAlreadyPaid({ code, payment_intent }: StripeError): boolean {
  return code === 'payment_intent_unexpected_state' && payment_intent?.status === 'succeeded';
}

function explain({ type, code }: StripeError): string {
  if (code === 'payment_intent_authentication_failure') {
    return "Your bank's check didn't go through, so the card wasn't charged. Try again, or use another card.";
  }
  if (code === 'payment_intent_unexpected_state') {
    return "This can't be paid any more. Your card wasn't charged.";
  }
  // For these two, Stripe itself says what is wrong, at the field.
  if (type === 'validation_error') {
    return '';
  }
  if (type === 'card_error') {
    return "The card wasn't charged. Check its details, or use another card.";
  }
  return "We couldn't reach Stripe. Try again: you can't be charged twice for this.";
}
