import { DatePipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { KycForm } from '../kyc/kyc-form';
import { KycApplication } from '../kyc/kyc-service';
import { Signature } from '../shared/signature';

/**
 * The account-opening form of someone without a Wallet, with the bank's stamp on it. Without an
 * application, they haven't filled it in yet.
 */
@Component({
  selector: 'app-kyc-status',
  imports: [DatePipe, KycForm, Signature],
  host: { class: 'clipboard mt-3 block' },
  template: `
    @let application = this.application();

    <article class="board-sheet">
      <header class="border-b-4 border-double border-on-accent/60 pb-4">
        <h1 class="text-4xl leading-none font-extrabold tracking-tight sm:text-5xl">
          Open your wallet
        </h1>
        <p class="mt-2 text-lg leading-snug">
          We need to check who you are first. It usually takes a few seconds.
        </p>
      </header>

      <div class="mt-6 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        @if (isFilledIn()) {
          <app-kyc-form class="@container" [handedIn]="!canApply()" />
        } @else {
          <app-signature class="order-last self-end" [signed]="true" />
        }

        <section #bank [class.bank-use]="isFilledIn()" role="status">
          @switch (application?.status) {
            @case ('SUBMITTED') {
              <p class="big-stamp sm:text-3xl whitespace-nowrap">Being checked</p>
              <h2 class="mt-6 text-2xl font-bold tracking-tight">We're checking your details</h2>
              <p class="mt-1 text-lg leading-snug">
                You can leave this page open. It changes by itself.
              </p>
            }
            @case ('VERIFIED') {
              <p class="big-stamp sm:text-3xl whitespace-nowrap text-received">Verified</p>
              <h2 class="mt-6 text-2xl font-bold tracking-tight">Setting up your wallet</h2>
              <p class="mt-1 text-lg leading-snug">Your handle is almost ready.</p>
            }
            @case ('REJECTED') {
              <p class="big-stamp sm:text-3xl whitespace-nowrap text-danger">Declined</p>
              <h2 class="mt-6 text-2xl font-bold tracking-tight">We couldn't open your wallet</h2>
              <p class="mt-1 text-lg leading-snug">{{ application?.rejection?.message }}</p>
              @if (application?.reviewRequired) {
                <p class="mt-3 text-lg leading-snug">
                  We need to look at your application before you can try again.
                </p>
              } @else if (!canApply()) {
                <p class="mt-3 text-lg leading-snug">
                  You can try again after {{ application?.canResubmitAt | date: 'd MMMM, h:mm a' }}.
                </p>
              }
            }
            @default {
              <p class="stamp-place">Our stamp goes here</p>
            }
          }
        </section>
      </div>
    </article>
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

  /** What was filled in stays on the sheet until the page is left. We never get it back from the backend. */
  protected readonly isFilledIn = linkedSignal<boolean, boolean>({
    source: this.canApply,
    computation: (canApply, before) => canApply || !!before?.value,
  });

  private readonly stamp = computed(() => this.application()?.status);
  private readonly bank = viewChild.required<ElementRef<HTMLElement>>('bank');

  constructor() {
    // The Wallet that comes in its place starts with the handle, at the top.
    inject(DestroyRef).onDestroy(() => (document.documentElement.scrollTop = 0));

    // On a phone each stamp lands under the form, out of sight for whoever just sent it.
    afterRenderEffect(() => {
      if (this.stamp() && this.isFilledIn() && !this.canApply()) {
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const behavior = calm ? 'instant' : 'smooth';
        this.bank().nativeElement.scrollIntoView({ block: 'nearest', behavior });
      }
    });
  }
}
