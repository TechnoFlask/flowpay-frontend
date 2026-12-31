import { Component, inject, input } from '@angular/core';
import { Handle } from '../shared/handle';
import { Rupees } from '../shared/rupees';
import { SendService, Step } from './send-service';

/** The finished slip: the last look before the money moves. */
@Component({
  selector: 'app-send-review',
  imports: [Handle, Rupees],
  host: { class: 'block' },
  template: `
    @let payment = review().payment;
    @let sendingNow = sending.form().submitting();

    <h1 class="mb-6 text-3xl font-bold tracking-tight sm:text-4xl">Check before you send</h1>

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

      @switch (review().problem) {
        @case ('busy') {
          <p role="alert" class="mt-6 rounded-xl bg-on-accent/10 px-5 py-4">
            That was too many payments in a short time. This one wasn't sent. Try again in a minute.
          </p>
        }
        @case ('unconfirmed') {
          <p role="alert" class="mt-6 rounded-xl bg-on-accent/10 px-5 py-4">
            We couldn't confirm this payment yet. It may have gone through. Send it again to find
            out: it can't be paid twice.
          </p>
        }
      }

      <div class="mt-8 flex flex-wrap gap-3">
        <button type="button" class="slip-button" [disabled]="sendingNow" (click)="sending.send()">
          {{ sendingNow ? 'Sending…' : review().problem ? 'Send again' : 'Send' }}
        </button>
        <!-- Not once it may have been paid: a changed payment would be a second one. -->
        @if (review().problem !== 'unconfirmed') {
          <button
            type="button"
            class="cursor-pointer rounded-xl px-6 py-3 text-lg font-medium hover:bg-on-accent/10 disabled:cursor-default disabled:opacity-60"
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
}
