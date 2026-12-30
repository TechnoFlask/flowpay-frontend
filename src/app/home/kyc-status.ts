import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { KycApplication } from '../kyc/kyc-service';

/** Where someone without a Wallet stands. Without an application, they haven't started yet. */
@Component({
  selector: 'app-kyc-status',
  imports: [DatePipe],
  host: { class: 'block rounded-3xl bg-card p-7 sm:p-9' },
  template: `
    @let application = this.application();

    @switch (application?.status) {
      @case ('SUBMITTED') {
        <h2 class="text-3xl font-bold tracking-tight">We're checking your details</h2>
        <p class="mt-2 text-lg text-quiet">This usually takes a few seconds.</p>
      }
      @case ('VERIFIED') {
        <h2 class="text-3xl font-bold tracking-tight">Setting up your wallet</h2>
        <p class="mt-2 text-lg text-quiet">You're verified. Your handle is almost ready.</p>
      }
      @case ('REJECTED') {
        <h2 class="text-3xl font-bold tracking-tight">We couldn't open your wallet</h2>
        <p class="mt-2 text-lg">{{ application?.rejection?.message }}</p>
        @if (application?.reviewRequired) {
          <p class="mt-2 text-lg text-quiet">
            We need to look at your application before you can try again.
          </p>
        } @else if (application?.canResubmitAt; as time) {
          <p class="mt-2 text-lg text-quiet">
            You can try again after {{ time | date: 'd MMMM, h:mm a' }}.
          </p>
        }
      }
      @default {
        <h2 class="text-3xl font-bold tracking-tight">Verify your identity</h2>
        <p class="mt-2 text-lg text-quiet">
          Before we can open your wallet, we need to check who you are.
        </p>
      }
    }
  `,
})
export class KycStatus {
  readonly application = input<KycApplication>();
}
