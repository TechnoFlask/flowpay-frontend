import { Component, ElementRef, effect, inject, input, viewChild } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { FieldError, showsError } from '../shared/field-error';
import { Handle } from '../shared/handle';
import { SendService } from './send-service';

/** The slip, still being written: how much, and to whom. */
@Component({
  selector: 'app-send-form',
  imports: [FieldError, FormField, FormRoot, Handle],
  host: { class: 'block' },
  template: `
    <h1 class="mb-6 text-3xl font-bold tracking-tight sm:text-4xl">Send money</h1>

    <form [formRoot]="form" class="slip">
      @if (refusal(); as reason) {
        <p role="alert" class="mb-6 rounded-xl bg-danger/10 px-5 py-4 font-semibold text-danger">
          {{ reason }} No money was sent.
        </p>
      }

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
          [attr.aria-invalid]="showsError(form.amount)"
          [formField]="form.amount"
        />
      </div>
      <app-field-error id="amount-error" label="Amount" [field]="form.amount" />

      <label for="recipientHandle" class="mt-6 block text-lg opacity-70">
        to<span class="sr-only"> this handle</span>
      </label>
      <!-- An input can't colour parts of its text: it is clear, and lies over the same text in colour. -->
      <div
        class="slip-line grid text-xl font-semibold lowercase *:col-start-1 *:row-start-1 sm:text-3xl"
      >
        <app-handle
          #inColour
          aria-hidden="true"
          class="overflow-hidden whitespace-pre"
          [handle]="form.recipientHandle().value()"
        />
        <input
          #typed
          id="recipientHandle"
          class="slip-input text-transparent lowercase"
          placeholder="calm.mango.04821"
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
          aria-describedby="handle-error"
          [attr.aria-invalid]="showsError(form.recipientHandle)"
          [formField]="form.recipientHandle"
          (scroll)="colours().nativeElement.scrollLeft = typed.scrollLeft"
        />
      </div>
      <app-field-error id="handle-error" label="Handle" [field]="form.recipientHandle" />

      <label for="note" class="mt-6 block text-lg opacity-70">
        for<span class="sr-only"> (a note they will see, optional)</span>
      </label>
      <div class="slip-line text-xl">
        <input
          id="note"
          class="slip-input"
          placeholder="a note, if you like"
          autocomplete="off"
          aria-describedby="note-error"
          [attr.aria-invalid]="showsError(form.note)"
          [formField]="form.note"
        />
      </div>
      <app-field-error id="note-error" label="Note" [field]="form.note" />

      <button type="submit" class="slip-button mt-8">Review</button>
    </form>
  `,
})
export class SendForm {
  /** Why the last attempt was refused. */
  readonly refusal = input<string>();

  protected readonly colours = viewChild.required('inColour', { read: ElementRef });
  protected readonly form = inject(SendService).form;
  protected readonly showsError = showsError;

  constructor() {
    // A copied handle brings its ending along. Every handle has the same one, so nobody has to see it.
    effect(() => {
      const handle = this.form.recipientHandle().value;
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
