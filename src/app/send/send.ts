import { Component, afterNextRender, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ChequeBook } from '../wallet/cheque-book';
import { LimitStub } from '../wallet/limit-stub';
import { EarlierSlips } from './earlier-slips';
import { SendDone } from './send-done';
import { SendForm } from './send-form';
import { SendReview } from './send-review';
import { SendService, mayHavePaid } from './send-service';

/** Sending money: a cheque book. One slip, from writing it to tearing it off, beside its stubs. */
@Component({
  selector: 'app-send',
  imports: [ChequeBook, EarlierSlips, LimitStub, SendDone, SendForm, SendReview],
  providers: [SendService],
  template: `
    @let step = sending.step();

    <app-cheque-book [title]="title()">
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
    </app-cheque-book>
  `,
})
export class Send {
  protected readonly sending = inject(SendService);

  constructor() {
    // From the address book. Not in the address, which ends up in histories and logs.
    const to: unknown = inject(Router).currentNavigation()?.extras.state?.['to'];
    if (typeof to === 'string' && this.sending.step().name === 'form') {
      afterNextRender(() => this.sending.payTo(to));
    }
  }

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
