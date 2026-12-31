import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, submit } from '@angular/forms/signals';
import { problemCode } from '../core/latest';
import { ContactService } from './contact-service';

/** A line in the passbook on which the Customer writes who somebody is. */
@Component({
  selector: 'app-name-line',
  imports: [FormField, FormRoot],
  host: { class: 'block' },
  template: `
    <form [formRoot]="form">
      <div class="slip-line flex items-end gap-3">
        <input
          class="slip-input inked text-3xl"
          placeholder="Who is this?"
          autocomplete="off"
          enterkeyhint="done"
          [attr.aria-label]="'Your name for ' + handle()"
          [formField]="form.name"
        />
        @if (isChanged()) {
          <button type="submit" class="ink-link" [disabled]="form().submitting()">
            Write it in
          </button>
        }
      </div>
      <p class="mt-1 flex flex-wrap justify-between gap-x-4 text-on-accent/75">
        <span role="status" [class.text-danger]="problem()">
          {{ problem() ?? 'Only you see this name.' }}
        </span>
        @if (saved()) {
          <button
            type="button"
            class="ink-link"
            [disabled]="form().submitting()"
            (click)="crossOut()"
          >
            Cross it out
          </button>
        }
      </p>
    </form>
  `,
})
export class NameLine {
  readonly handle = input.required<string>();

  private readonly contacts = inject(ContactService);

  protected readonly saved = computed(() => this.contacts.nameOf(this.handle()) ?? '');
  private readonly written = linkedSignal(() => ({ name: this.saved() }));
  /** A pasted name can bring tabs along. */
  private readonly name = computed(() => this.written().name.trim().replace(/\s+/g, ' '));
  protected readonly isChanged = computed(() => this.name() !== this.saved());
  protected readonly problem = signal<string | undefined>(undefined);

  protected readonly form = form(this.written, (written) => maxLength(written.name, 40), {
    submission: { action: () => this.write(this.name()) },
  });

  protected crossOut(): void {
    void submit(this.form, () => this.write(''));
  }

  private async write(name: string): Promise<void> {
    if (name === this.saved()) {
      return;
    }
    this.problem.set(undefined);
    try {
      await this.contacts.write(this.handle(), name);
    } catch (error) {
      if (!(error instanceof HttpErrorResponse)) {
        throw error;
      }
      this.problem.set(whyNotWritten(error));
    }
  }
}

/** Why a name wasn't written down. */
export function whyNotWritten(error: HttpErrorResponse): string {
  switch (problemCode(error)) {
    case 'WALLET_TOO_MANY_CONTACTS':
      return "You can't name more than 500 people. Cross one out first.";
    case 'VALIDATION_FAILED':
      return "This name has something in it that can't be written here.";
    default:
      return "That wasn't written down. Try again.";
  }
}
