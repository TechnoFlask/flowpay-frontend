import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import {
  FormField,
  FormRoot,
  TreeValidationResult,
  form,
  pattern,
  readonly as readOnly,
  required,
  validate,
} from '@angular/forms/signals';
import { FieldError, showsError } from '../shared/field-error';
import { fieldErrors } from '../shared/field-errors';
import { Signature } from '../shared/signature';
import { KycDetails, KycService } from './kyc-service';
import { LetterBoxes } from './letter-boxes';

const PERSONAL_PAN = /^\s*[a-z]{3}p[a-z]\d{4}[a-z]\s*$/i;

/** `1990-04-12` for `12041990`. Nothing for a day that never was, such as 31 February. */
function isoDate(typed: string): string | undefined {
  const iso = typed.replace(/^(\d\d)(\d\d)(\d{4})$/, '$3-$2-$1');
  const date = new Date(iso + 'T00:00Z');
  return !isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : undefined;
}

/**
 * The part of the account-opening form that the Customer fills in. The details live only here: never in
 * the URL or the browser's storage. The backend has the last word on them, such as on the Customer's age.
 */
@Component({
  selector: 'app-kyc-form',
  imports: [FieldError, FormField, FormRoot, LetterBoxes, Signature],
  host: { class: 'block' },
  template: `
    <p class="text-lg font-semibold text-danger">
      Don't enter your real details. Please make them up.
    </p>

    <form [formRoot]="form" class="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5">
      <div>
        <label for="legalName" class="text-lg">Legal name</label>
        <input
          id="legalName"
          autocomplete="off"
          aria-describedby="legalName-error"
          class="name-box"
          [attr.aria-invalid]="showsError(form.legalName)"
          [formField]="form.legalName"
        />
        <app-field-error id="legalName-error" label="Legal name" [field]="form.legalName" />
      </div>

      <div>
        <label for="dateOfBirth" class="text-lg">Date of birth</label>
        <input
          id="dateOfBirth"
          class="[--part:3px]"
          inputmode="numeric"
          placeholder="DDMMYYYY"
          aria-describedby="dateOfBirth-hint dateOfBirth-error"
          [appLetterBoxes]="8"
          [unwanted]="NOT_DIGITS"
          [attr.aria-invalid]="showsError(form.dateOfBirth)"
          [formField]="form.dateOfBirth"
        />
        <span id="dateOfBirth-hint" class="sr-only">Two digits for the day, two for the month</span>
        <app-field-error id="dateOfBirth-error" label="Date of birth" [field]="form.dateOfBirth" />
      </div>

      <div>
        <label for="pan" class="text-lg">PAN</label>
        <input
          id="pan"
          class="uppercase"
          placeholder="ABCPE1234F"
          aria-describedby="pan-error"
          [appLetterBoxes]="10"
          [unwanted]="NOT_LETTERS_OR_DIGITS"
          [attr.aria-invalid]="showsError(form.pan)"
          [formField]="form.pan"
        />
        <app-field-error id="pan-error" label="PAN" [field]="form.pan" />
      </div>

      <div class="slip-end">
        @if (!handedIn()) {
          <button type="submit" class="slip-button" [disabled]="form().submitting()">
            {{ form().submitting() ? 'Sending…' : 'Sign and send' }}
          </button>
        }
        <app-signature class="sm:mr-auto" [signed]="handedIn()" />
      </div>
      <p role="alert" class="text-lg text-danger empty:hidden">{{ failure() }}</p>
    </form>
  `,
})
export class KycForm {
  /** Then it can still be read, but not changed. */
  readonly handedIn = input(false);

  private readonly kyc = inject(KycService);

  /** The date as it was typed, the day first. */
  private readonly details = signal<KycDetails>({ legalName: '', dateOfBirth: '', pan: '' });

  protected readonly form = form(
    this.details,
    (details) => {
      required(details.legalName, { message: 'is required' });
      required(details.dateOfBirth, { message: 'is required' });
      required(details.pan, { message: 'is required' });
      validate(details.dateOfBirth, ({ value }) =>
        !value() || isoDate(value())
          ? undefined
          : { kind: 'date', message: 'must be a real date, with the day first' },
      );
      pattern(details.pan, PERSONAL_PAN, { message: 'must look like ABCPE1234F' });
      readOnly(details, { when: () => this.handedIn() });
    },
    {
      submission: {
        action: () => this.send(),
        onInvalid: (form) => form().errorSummary()[0]?.fieldTree().focusBoundControl(),
      },
    },
  );

  /** What went wrong when it isn't about one field. Kept outside the form, so it never blocks a retry. */
  protected readonly failure = signal('');

  protected readonly showsError = showsError;
  protected readonly NOT_DIGITS = /\D/g;
  protected readonly NOT_LETTERS_OR_DIGITS = /[^a-z\d]/gi;

  private async send(): Promise<TreeValidationResult> {
    this.failure.set('');
    try {
      const details = this.details();
      await this.kyc.submit({ ...details, dateOfBirth: isoDate(details.dateOfBirth)! });
      return;
    } catch (error) {
      if (!(error instanceof HttpErrorResponse)) {
        throw error;
      }
      const errors = fieldErrors(error, this.form);
      if (errors.length > 0) {
        return errors;
      }
      if (error.status === 409 || error.status === 429) {
        // They can't apply now, perhaps because they did in another tab: show where they stand.
        this.failure.set(error.error.detail);
        this.kyc.reload();
      } else {
        this.failure.set("We couldn't send your details. Please try again in a moment.");
      }
      return;
    }
  }
}
