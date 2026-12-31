import { Component, ElementRef, effect, input, viewChild } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { FieldError, showsError } from './field-error';
import { Handle } from './handle';

/** The same rules as the backend's, except that `@flowpay` may be left out. */
export const HANDLE = /^\s*[a-z0-9.]{3,32}(@flowpay)?\s*$/i;
export const HANDLE_LOOK = 'must look like calm.mango.04821';

/** The line of a slip that a handle is written on, in the handle's colours. Its label is the slip's. */
@Component({
  selector: 'app-handle-field',
  imports: [FieldError, FormField, Handle],
  host: { class: 'block' },
  template: `
    <!-- An input can't colour parts of its text: it is clear, and lies over the same text in colour. -->
    <div
      class="slip-line grid text-xl font-semibold lowercase *:col-start-1 *:row-start-1 sm:text-3xl"
    >
      <app-handle
        #inColour
        aria-hidden="true"
        class="overflow-hidden whitespace-pre"
        [handle]="field()().value()"
      />
      <input
        #typed
        [id]="inputId()"
        class="slip-input text-transparent lowercase"
        placeholder="calm.mango.04821"
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
        [attr.aria-describedby]="inputId() + '-error'"
        [attr.aria-invalid]="showsError(field())"
        [formField]="field()"
        (scroll)="colours().nativeElement.scrollLeft = typed.scrollLeft"
      />
    </div>
    <app-field-error [id]="inputId() + '-error'" label="Handle" [field]="field()" />
  `,
})
export class HandleField {
  readonly field = input.required<FieldTree<string>>();
  /** For its label. */
  readonly inputId = input.required<string>();

  protected readonly colours = viewChild.required('inColour', { read: ElementRef });
  protected readonly showsError = showsError;

  constructor() {
    // A copied handle brings its ending along. Every handle has the same one, so nobody has to see it.
    effect(() => {
      const handle = this.field()().value;
      if (/@flowpay\s*$/i.test(handle())) {
        handle.set(
          handle()
            .replace(/@flowpay\s*$/i, '')
            .trim(),
        );
      }
    });
  }
}
