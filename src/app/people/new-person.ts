import { HttpErrorResponse } from '@angular/common/http';
import { Component, afterNextRender, computed, inject, output, signal } from '@angular/core';
import {
  FormField,
  FormRoot,
  form,
  maxLength,
  pattern,
  required,
  validate,
} from '@angular/forms/signals';
import { FieldError, showsError } from '../shared/field-error';
import { HANDLE, HANDLE_LOOK, HandleField } from '../shared/handle-field';
import { ContactService } from '../wallet/contact-service';
import { whyNotWritten } from '../wallet/name-line';
import { WalletService } from '../wallet/wallet-service';

/** A slip for someone no money has moved with yet: their name, and the handle they gave. */
@Component({
  selector: 'app-new-person',
  imports: [FieldError, FormField, FormRoot, HandleField],
  host: {
    class: 'torn block rounded-t-lg bg-on-panel px-5 pt-5 pb-8 text-on-accent scheme-light sm:px-7',
  },
  template: `
    <form [formRoot]="form">
      <div class="grid gap-x-10 gap-y-5 lg:grid-cols-2">
        <div>
          <label for="name" class="block text-lg opacity-70">You call them</label>
          <div class="slip-line">
            <input
              id="name"
              class="slip-input inked text-2xl sm:text-3xl"
              autocomplete="off"
              aria-describedby="name-error"
              [attr.aria-invalid]="showsError(form.name)"
              [formField]="form.name"
            />
          </div>
          <app-field-error id="name-error" label="Name" [field]="form.name" />
        </div>
        <div>
          <label for="handle" class="block text-lg opacity-70">Their handle</label>
          <app-handle-field inputId="handle" [field]="form.handle" />
        </div>
      </div>

      <p class="mt-4" role="status" [class.text-danger]="problem()">
        @if (problem(); as problem) {
          {{ problem }}
        } @else if (before(); as name) {
          They are already in here, as <span class="inked text-xl">{{ name }}</span>. This takes its
          place.
        } @else {
          Copy the handle carefully. A wrong one only shows when you pay.
        }
      </p>

      <div class="mt-5 flex gap-3">
        <button type="submit" class="slip-button" [disabled]="form().submitting()">
          Write it in
        </button>
        <button type="button" class="slip-link" (click)="done.emit()">Cancel</button>
      </div>
    </form>
  `,
})
export class NewPerson {
  /** Written in, or given up. */
  readonly done = output();

  private readonly contacts = inject(ContactService);
  private readonly wallet = inject(WalletService).wallet;

  private readonly written = signal({ name: '', handle: '' });
  private readonly handle = computed(() => this.written().handle.trim().toLowerCase());

  protected readonly before = computed(() => this.contacts.nameOf(this.handle()));
  protected readonly problem = signal<string | undefined>(undefined);
  protected readonly showsError = showsError;

  protected readonly form = form(
    this.written,
    (written) => {
      required(written.name, { message: 'is required' });
      pattern(written.name, /\S/, { message: 'is required' });
      maxLength(written.name, 40, { message: 'must be at most 40 characters' });
      required(written.handle, { message: 'is required' });
      pattern(written.handle, HANDLE, { message: HANDLE_LOOK });
      validate(written.handle, () =>
        this.wallet().value?.handle === `${this.handle()}@flowpay`
          ? { kind: 'own', message: 'is your own' }
          : undefined,
      );
    },
    {
      submission: {
        action: () => this.write(),
        onInvalid: (form) => form().errorSummary()[0]?.fieldTree().focusBoundControl(),
      },
    },
  );

  constructor() {
    afterNextRender(() => this.form.name().focusBoundControl());
  }

  private async write(): Promise<void> {
    this.problem.set(undefined);
    try {
      await this.contacts.write(this.handle(), this.written().name.trim().replace(/\s+/g, ' '));
      this.done.emit();
    } catch (error) {
      if (!(error instanceof HttpErrorResponse)) {
        throw error;
      }
      this.problem.set(whyNotWritten(error));
    }
  }
}
