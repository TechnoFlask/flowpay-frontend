import { Component, input } from '@angular/core';
import { Handle } from '../shared/handle';

/** The cheque that the public page follows: ₹500 from Asha to calm.mango.04821. Only a picture. */
@Component({
  selector: 'app-example-cheque',
  imports: [Handle],
  host: { class: 'example-cheque', 'aria-hidden': 'true', '[class.torn-side]': 'torn()' },
  template: `
    <p class="text-4xl leading-tight font-bold tracking-tight tabular-nums sm:text-5xl">₹500.00</p>
    <p class="mt-3 text-lg opacity-70">to</p>
    <app-handle class="block text-xl font-semibold sm:text-2xl" handle="calm.mango.04821" />
    <div class="mt-auto ml-auto w-1/2">
      <p class="signature" [class.being-signed]="!torn()">Asha</p>
      <p class="border-t-2 border-dashed border-on-accent/35 pt-1">Signed by Asha</p>
    </div>
  `,
})
export class ExampleCheque {
  /** Out of its book. */
  readonly torn = input(false);
}
