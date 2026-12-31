import { Component, computed, inject } from '@angular/core';
import { LimitStub } from '../wallet/limit-stub';
import { EarlierSlips } from './earlier-slips';
import { SendDone } from './send-done';
import { SendForm } from './send-form';
import { SendReview } from './send-review';
import { SendService, mayHavePaid } from './send-service';

/** Sending money: a cheque book. One slip, from writing it to tearing it off, beside its stubs. */
@Component({
  selector: 'app-send',
  imports: [EarlierSlips, LimitStub, SendDone, SendForm, SendReview],
  providers: [SendService],
  host: { class: 'mx-auto block max-w-5xl py-8 sm:py-12' },
  template: `
    @let step = sending.step();

    <article class="book">
      <header class="flex items-center gap-4 px-2 pt-2 pb-7 sm:gap-6 sm:px-4">
        <span class="foil-seal" aria-hidden="true">₹</span>
        <h1
          class="min-w-0 text-3xl leading-none font-extrabold tracking-tight text-accent sm:text-5xl"
        >
          {{ title() }}
        </h1>
      </header>

      <div class="cheque-book">
        <app-limit-stub class="stub" moving="send" [amount]="sending.amount()" />
        @switch (step.name) {
          @case ('form') {
            <app-send-form [refusal]="step.refusal" />
          }
          @case ('review') {
            <app-send-review [review]="step" />
          }
          @case ('done') {
            <app-send-done [transfer]="step.transfer" />
          }
        }
        <app-earlier-slips class="stub" />
      </div>
    </article>
  `,
})
export class Send {
  protected readonly sending = inject(SendService);

  protected readonly title = computed(() => {
    const step = this.sending.step();
    switch (step.name) {
      case 'form':
        return 'Send money';
      case 'done':
        return 'Sent';
      case 'review':
        if (step.problem === 'processing') {
          return 'Processing';
        }
        return mayHavePaid(step.problem) ? 'Not confirmed yet' : 'Check before you send';
    }
  });
}
