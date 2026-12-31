import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Session } from '../core/session';
import { ChequeJourney } from './cheque-journey';
import { HowItWorks } from './how-it-works';
import { PageFooter } from './page-footer';
import { StartLinks } from './start-links';

/** The public page, for anyone who isn't logged in. */
@Component({
  selector: 'app-welcome',
  imports: [ChequeJourney, HowItWorks, PageFooter, StartLinks],
  host: { class: 'block space-y-20 pt-5 sm:space-y-28 sm:pt-8' },
  template: `
    @if (problem) {
      <p role="alert" class="mb-4 rounded-xl bg-card px-5 py-4">{{ problem }}</p>
    }

    <app-cheque-journey />

    <app-how-it-works id="how-it-works" class="scroll-mt-8" />

    <section class="rounded-3xl bg-panel px-6 py-14 text-on-panel sm:px-12 lg:px-16">
      <h2 class="text-4xl font-bold tracking-tight sm:text-5xl">Your handle is waiting.</h2>
      <p class="mt-4 max-w-md text-xl opacity-80">
        And if you walk away, we close the book: after 10 minutes you're logged out.
      </p>
      <app-start-links class="mt-8" />
    </section>

    <app-page-footer />
  `,
})
export class Welcome {
  protected readonly problem = this.findProblem();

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
