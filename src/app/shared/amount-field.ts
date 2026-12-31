import { Component, input } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { FieldError, showsError } from './field-error';

/** What an amount may look like. The backend has the last word. */
export const AMOUNT = /^\s*(?!0+(\.0+)?\s*$)(0|[1-9]\d{0,11})(\.\d{1,2})?\s*$/;

/** The first line of a payment slip: how much. */
@Component({
  selector: 'app-amount-field',
  imports: [FieldError, FormField],
  host: { class: 'block' },
  template: `
    <label for="amount" class="sr-only">Amount in rupees</label>
    <div
      class="slip-line flex text-5xl leading-tight font-bold tracking-tight tabular-nums sm:text-6xl"
    >
      <span aria-hidden="true">₹</span>
      <input
        id="amount"
        class="slip-input"
        placeholder="0"
        autocomplete="off"
        inputmode="decimal"
        aria-describedby="amount-error"
        [attr.aria-invalid]="showsError(field())"
        [formField]="field()"
      />
    </div>
    <app-field-error id="amount-error" label="Amount" [field]="field()" />
  `,
})
export class AmountField {
  readonly field = input.required<FieldTree<string>>();

  protected readonly showsError = showsError;
}
