import { Component, inject, input } from '@angular/core';
import { Session } from '../core/session';

/** The last line of a slip. Letting the payment go is what signs it. */
@Component({
  selector: 'app-signature',
  host: { class: 'block max-w-full' },
  template: `
    @if (name) {
      <!-- There from the start, so that its font has come and nothing moves once it is written. -->
      <p aria-hidden="true" class="signature" [class]="signed() ? 'being-signed' : 'invisible'">
        {{ name }}
      </p>
      <p class="border-t-2 border-dashed border-on-accent/35 pt-1.5 break-words">
        {{ signed() ? 'Signed by ' + name : 'Signed when you send it' }}
      </p>
    }
  `,
})
export class Signature {
  readonly signed = input(false);

  protected readonly name = inject(Session).me()?.displayName;
}
