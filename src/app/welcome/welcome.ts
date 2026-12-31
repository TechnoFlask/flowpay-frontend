import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Session } from '../core/session';
import { HowItWorks } from './how-it-works';
import { LivePayment } from './live-payment';
import { PageFooter } from './page-footer';
import { StartLinks } from './start-links';
import { YourHandle } from './your-handle';

/** The public page, for anyone who isn't logged in. */
@Component({
  selector: 'app-welcome',
  imports: [HowItWorks, LivePayment, PageFooter, StartLinks, YourHandle],
  host: { class: 'block space-y-20 pt-5 sm:space-y-28 sm:pt-8' },
  template: `
    @if (problem) {
      <p role="alert" class="mb-4 rounded-xl bg-card px-5 py-4">{{ problem }}</p>
    }

    <section
      class="mb-14 grid gap-14 overflow-hidden rounded-3xl bg-panel px-6 pt-14 text-on-panel sm:mb-16 sm:px-12 lg:grid-cols-[1.15fr_1fr] lg:gap-8 lg:px-16"
    >
      <div class="lg:self-center lg:pb-16">
        <h1 class="text-5xl leading-none font-bold tracking-tight text-balance sm:text-6xl">
          Get paid without giving out your number.
        </h1>
        <p class="mt-6 max-w-md text-xl opacity-80">
          Share your FlowPay handle, and watch the money land in your wallet.
        </p>
        <app-start-links class="mt-10" />
      </div>
      <app-live-payment />
    </section>

    <app-your-handle id="your-handle" class="scroll-mt-8" />

    <app-how-it-works id="how-it-works" class="scroll-mt-8" />

    <section id="safety" class="grid scroll-mt-8 gap-10 lg:grid-cols-2">
      <h2 class="max-w-sm text-4xl font-bold tracking-tight text-balance sm:text-5xl">
        Careful with every rupee
      </h2>
      <dl class="space-y-8 text-lg">
        @for (promise of promises; track promise.title) {
          <div>
            <dt class="text-2xl font-semibold">{{ promise.title }}</dt>
            <dd class="mt-1 text-quiet">{{ promise.text }}</dd>
          </div>
        }
      </dl>
    </section>

    <section class="rounded-3xl bg-panel px-6 py-14 text-on-panel sm:px-12 lg:px-16">
      <h2 class="text-4xl font-bold tracking-tight sm:text-5xl">Your handle is waiting.</h2>
      <app-start-links class="mt-8" />
    </section>

    <app-page-footer />
  `,
})
export class Welcome {
  protected readonly problem = this.findProblem();

  protected readonly promises = [
    {
      title: 'Tap twice, pay once',
      text: 'If your connection drops during a payment, trying again never sends it a second time.',
    },
    {
      title: 'No money left hanging',
      text: "If a top-up can't be added to your wallet, it goes back to your card.",
    },
    {
      title: 'Locked when you walk away',
      text: "After 10 minutes without activity, you're logged out.",
    },
  ];

  private findProblem(): string | undefined {
    if (inject(Session).unreachable()) {
      return "We can't reach FlowPay right now. Try again in a minute.";
    }
    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    // Where the gateway sends the browser after a login that failed.
    if (params.get('login') === 'failed') {
      return "That login didn't go through. Please try again.";
    }
    // The same while logged in, mostly after the back button. The gateway then ends that login too.
    if (params.get('login') === 'old-one-ended') {
      return 'You went back to the login page, so we logged you out to be safe. Please log in again.';
    }
    // Where Session.leave() goes when a login ended by itself.
    if (params.has('logged-out')) {
      return "You've been logged out to keep your account safe.";
    }
    return undefined;
  }
}
