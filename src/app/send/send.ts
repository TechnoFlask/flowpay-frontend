import { Component, inject } from '@angular/core';
import { YourBalance } from '../wallet/your-balance';
import { SendDone } from './send-done';
import { SendForm } from './send-form';
import { SendPeople } from './send-people';
import { SendReview } from './send-review';
import { SendService } from './send-service';

/** Sending money: one slip, from writing it to letting it go. Beside it, what helps to fill it in. */
@Component({
  selector: 'app-send',
  imports: [SendDone, SendForm, SendPeople, SendReview, YourBalance],
  providers: [SendService],
  host: { class: 'block pb-10' },
  template: `
    @let step = sending.step();

    <div class="desk">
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

      <aside class="space-y-9 px-2 lg:pt-16">
        <app-your-balance limit="outflow" />
        <app-send-people />
      </aside>
    </div>
  `,
})
export class Send {
  protected readonly sending = inject(SendService);
}
