import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Handle } from '../shared/handle';
import { Rupees } from '../shared/rupees';
import { SendService, Step, mayHavePaid } from './send-service';

/** The finished slip: the last look before the money moves. */
@Component({
  selector: 'app-send-review',
  imports: [Handle, RouterLink, Rupees],
  host: { class: 'block' },
  template: `
    @let payment = review().payment;
    @let problem = review().problem;
    @let sendingNow = sending.form().submitting();

    <h1 class="mb-6 text-3xl font-bold tracking-tight sm:text-4xl">
      {{
        problem === 'processing'
          ? 'Processing'
          : unsure()
            ? 'Not confirmed yet'
            : 'Check before you send'
      }}
    </h1>

    <section class="slip">
      <p class="text-5xl leading-tight font-bold tracking-tight tabular-nums sm:text-6xl">
        {{ payment | rupees }}
      </p>
      <p class="mt-6 text-lg opacity-70">to</p>
      <app-handle
        class="block text-xl font-semibold sm:text-3xl"
        [handle]="payment.recipientHandle"
      />
      @if (payment.note) {
        <p class="mt-6 text-lg opacity-70">for</p>
        <p class="text-xl break-words">{{ payment.note }}</p>
      }

      @if (problem) {
        <p role="alert" class="mt-6 rounded-xl bg-on-accent/10 px-5 py-4">
          @switch (problem) {
            @case ('busy') {
              That was too many payments in a short time. This one wasn't sent. Try again in a
              minute.
            }
            @case ('processing') {
              There's no answer yet, so we're checking. It can't be paid twice.
            }
            @case ('unconfirmed') {
              We couldn't confirm this payment yet. It may have gone through. Check again to find
              out: it can't be paid twice.
            }
            @case ('left-behind') {
              We never got an answer for this payment. If it didn't go through before, checking it
              sends it now. It can't be paid twice.
            }
            @case ('too-old') {
              We never got an answer for this payment, and it's too late to check it here. If it
              went through, it is
              <a routerLink="/activity" class="font-semibold underline underline-offset-4"
                >in your passbook</a
              >. Look there before you pay again.
            }
          }
        </p>
      }

      <div class="mt-8 flex flex-wrap gap-3">
        @if (problem === 'too-old') {
          <button type="button" class="slip-button" (click)="sending.startOver()">
            New payment
          </button>
        } @else {
          <button
            type="button"
            class="slip-button"
            [disabled]="sendingNow"
            (click)="sending.send()"
          >
            {{ sendingNow ? (unsure() ? 'Checking…' : 'Sending…') : buttonLabel() }}
          </button>
        }
        <!-- Not once it may have been paid: a changed payment would be a second one. -->
        @if (!unsure()) {
          <button
            type="button"
            class="slip-link"
            [disabled]="sendingNow"
            (click)="sending.change()"
          >
            Change
          </button>
        }
      </div>
    </section>
  `,
})
export class SendReview {
  readonly review = input.required<Extract<Step, { name: 'review' }>>();

  protected readonly sending = inject(SendService);
  protected readonly unsure = computed(() => mayHavePaid(this.review().problem));

  protected readonly buttonLabel = computed(() => {
    switch (this.review().problem) {
      case undefined:
        return 'Send';
      case 'busy':
        return 'Send again';
      case 'left-behind':
        return 'Check and finish';
      default:
        return 'Check again';
    }
  });
}
