import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { KycForm } from '../kyc/kyc-form';
import { KycApplication } from '../kyc/kyc-service';

/** Where someone without a Wallet stands. Without an application, they haven't started yet. */
@Component({
  selector: 'app-kyc-status',
  imports: [DatePipe, KycForm],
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
        } @else if (!canApply()) {
          <p class="mt-2 text-lg text-quiet">
            You can try again after {{ application?.canResubmitAt | date: 'd MMMM, h:mm a' }}.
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

    @if (canApply()) {
      <app-kyc-form class="mt-6" />
    }
  `,
})
export class KycStatus {
  readonly application = input<KycApplication>();

  protected readonly canApply = computed(() => {
    const application = this.application();
    if (!application) {
      return true;
    }
    const { status, reviewRequired, canResubmitAt } = application;
    return (
      status === 'REJECTED' &&
      !reviewRequired &&
      (!canResubmitAt || new Date(canResubmitAt).getTime() <= Date.now())
    );
  });
}
