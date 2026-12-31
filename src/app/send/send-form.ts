import { Component, computed, inject, input } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { ContactService } from '../wallet/contact-service';
import { AmountField } from '../shared/amount-field';
import { FieldError, showsError } from '../shared/field-error';
import { HandleField } from '../shared/handle-field';
import { SendService } from './send-service';
import { Signature } from '../shared/signature';

/** The slip, still being written: how much, and to whom. */
@Component({
  selector: 'app-send-form',
  imports: [AmountField, FieldError, FormField, FormRoot, HandleField, RouterLink, Signature],
  host: { class: 'grid grid-cols-[minmax(0,1fr)]' },
  template: `
    <form [formRoot]="form" class="cheque flex flex-col">
      @if (refusal(); as reason) {
        <p role="alert" class="mb-6 rounded-xl bg-danger/10 px-5 py-4 font-semibold text-danger">
          {{ reason }} No money was sent.
        </p>
      }

      <app-amount-field [field]="form.amount" />

      <div class="mt-6 flex items-baseline justify-between gap-4">
        <label for="recipientHandle" class="text-lg opacity-70">
          to<span class="sr-only"> this handle</span>
        </label>
        <!-- The stub with the search is beside the slip, but on a phone it is a long way down. -->
        <label for="find-someone" class="ink-link lg:hidden">Find someone</label>
      </div>
      @if (name(); as name) {
        <p role="status" class="inked text-xl break-words sm:text-3xl">{{ name }}</p>
      }
      <app-handle-field inputId="recipientHandle" [field]="form.recipientHandle" />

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

      <div class="slip-end">
        <app-signature />
        <div class="mr-auto flex gap-3">
          <button type="submit" class="slip-button">Review</button>
          <a routerLink="/" class="slip-link">Cancel</a>
        </div>
      </div>
    </form>
  `,
})
export class SendForm {
  /** Why the last attempt was refused. */
  readonly refusal = input<string>();

  protected readonly form = inject(SendService).form;
  protected readonly showsError = showsError;

  private readonly contacts = inject(ContactService);
  /** Who the handle belongs to, if the Customer has named them. */
  protected readonly name = computed(() =>
    this.contacts.nameOf(this.form.recipientHandle().value().trim().toLowerCase()),
  );
}
