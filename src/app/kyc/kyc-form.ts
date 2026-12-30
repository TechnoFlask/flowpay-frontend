import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import {
  FieldTree,
  FormField,
  FormRoot,
  TreeValidationResult,
  form,
  pattern,
  required,
} from '@angular/forms/signals';
import { fieldErrors } from '../shared/field-errors';
import { KycDetails, KycService } from './kyc-service';

const PERSONAL_PAN = /^\s*[a-z]{3}p[a-z]\d{4}[a-z]\s*$/i;

/**
 * Asks for the details a KYC application needs. They live only in this form: never in the URL or the
 * browser's storage. The backend has the last word on them, such as on the Customer's age.
 */
@Component({
  selector: 'app-kyc-form',
  imports: [FormField, FormRoot, NgTemplateOutlet],
  host: { class: 'block' },
  template: `
    <p class="rounded-xl bg-danger/10 px-5 py-4 font-semibold text-danger">
      Don't enter your real details. Please make them up.
    </p>

    <form [formRoot]="form" class="mt-6 grid gap-5">
      <div>
        <label for="legalName" class="font-semibold">Legal name</label>
        <input
          id="legalName"
          autocomplete="off"
          aria-describedby="legalName-error"
          [class]="inputClass"
          [attr.aria-invalid]="showsError(form.legalName)"
          [formField]="form.legalName"
        />
        <ng-container
          *ngTemplateOutlet="
            error;
            context: { $implicit: form.legalName, id: 'legalName', label: 'Legal name' }
          "
        />
      </div>

      <div>
        <label for="dateOfBirth" class="font-semibold">Date of birth</label>
        <input
          id="dateOfBirth"
          type="date"
          autocomplete="off"
          aria-describedby="dateOfBirth-error"
          [class]="inputClass"
          [attr.aria-invalid]="showsError(form.dateOfBirth)"
          [formField]="form.dateOfBirth"
        />
        <ng-container
          *ngTemplateOutlet="
            error;
            context: { $implicit: form.dateOfBirth, id: 'dateOfBirth', label: 'Date of birth' }
          "
        />
      </div>

      <div>
        <label for="pan" class="font-semibold">PAN</label>
        <span id="pan-hint" class="ml-2 text-quiet">for example ABCPE1234F</span>
        <input
          id="pan"
          autocomplete="off"
          spellcheck="false"
          aria-describedby="pan-hint pan-error"
          class="uppercase"
          [class]="inputClass"
          [attr.aria-invalid]="showsError(form.pan)"
          [formField]="form.pan"
        />
        <ng-container
          *ngTemplateOutlet="error; context: { $implicit: form.pan, id: 'pan', label: 'PAN' }"
        />
      </div>

      <div>
        <button
          type="submit"
          class="cursor-pointer rounded-xl bg-button px-6 py-3 text-lg font-semibold text-on-button hover:opacity-90 disabled:cursor-default disabled:opacity-60"
          [disabled]="form().submitting()"
        >
          {{ form().submitting() ? 'Sending…' : 'Verify my identity' }}
        </button>
        <p role="alert" class="mt-3 text-danger empty:hidden">{{ failure() }}</p>
      </div>
    </form>

    <!-- A message finishes the label's sentence, as the backend's do: "PAN" + "is required". -->
    <ng-template #error let-field let-id="id" let-label="label">
      <p [id]="id + '-error'" role="alert" class="mt-1.5 text-danger empty:hidden">
        @if (showsError(field)) {
          {{ label }} {{ field().errors()[0].message }}
        }
      </p>
    </ng-template>
  `,
})
export class KycForm {
  private readonly kyc = inject(KycService);

  private readonly details = signal<KycDetails>({ legalName: '', dateOfBirth: '', pan: '' });

  protected readonly form = form(
    this.details,
    (details) => {
      required(details.legalName, { message: 'is required' });
      required(details.dateOfBirth, { message: 'is required' });
      required(details.pan, { message: 'is required' });
      pattern(details.pan, PERSONAL_PAN, { message: 'must look like ABCPE1234F' });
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

  protected readonly inputClass =
    'mt-1.5 block h-12 w-full rounded-xl border border-quiet bg-page px-4 text-lg aria-invalid:border-danger';

  /** Not while they are still filling a field in for the first time. */
  protected showsError(field: FieldTree<string>): boolean {
    return field().touched() && field().invalid();
  }

  private async send(): Promise<TreeValidationResult> {
    this.failure.set('');
    try {
      await this.kyc.submit(this.details());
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
