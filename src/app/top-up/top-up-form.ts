import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormRoot, TreeValidationResult, form, pattern, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { problemCode } from '../core/latest';
import { AMOUNT, AmountField } from '../shared/amount-field';
import { fieldErrors } from '../shared/field-errors';
import { rupees } from '../shared/rupees';
import { LimitStub } from '../wallet/limit-stub';
import { TopUpService, hasFailed } from './top-up-service';

/** Asks how much to add. The card comes on the Top-up's own page. */
@Component({
  selector: 'app-top-up-form',
  imports: [AmountField, FormRoot, RouterLink, LimitStub],
  host: { class: 'block pb-10' },
  template: `
    <div class="desk">
      <div>
        <h1 class="mb-6 text-3xl font-bold tracking-tight sm:text-4xl">Add money</h1>

        <form [formRoot]="form" class="slip">
          <app-amount-field [field]="form.amount" />
          <p class="mt-6 text-xl">from your card, into your wallet</p>

          @if (problem(); as problem) {
            <p
              role="alert"
              class="mt-6 rounded-xl bg-danger/10 px-5 py-4 font-semibold text-danger"
            >
              {{ problem }}
            </p>
          }
          <div class="mt-8 flex flex-wrap gap-3">
            <button type="submit" class="slip-button" [disabled]="form().submitting()">
              {{ form().submitting() ? 'One moment…' : 'Continue' }}
            </button>
            <a routerLink="/" class="slip-link">Cancel</a>
          </div>
        </form>
      </div>

      <aside class="space-y-9 px-2 lg:pt-16">
        <app-limit-stub class="stub rounded-xl" moving="add" [amount]="form.amount().value()" />
        <div>
          <h2 class="text-lg opacity-70">Common amounts</h2>
          <div class="mt-3 flex flex-wrap gap-3">
            @for (amount of commonAmounts; track amount) {
              <button
                type="button"
                class="cursor-pointer rounded-xl bg-on-panel/10 px-5 py-2.5 text-xl font-semibold tabular-nums outline-accent hover:bg-on-panel/20"
                (click)="form.amount().value.set(amount)"
              >
                ₹{{ amount }}
              </button>
            }
          </div>
        </div>
      </aside>
    </div>
  `,
})
export class TopUpForm {
  private readonly topUps = inject(TopUpService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly commonAmounts = ['500', '1000', '2000'];

  private readonly details = signal({ amount: '' });

  protected readonly form = form(
    this.details,
    (details) => {
      required(details.amount, { message: 'is required' });
      pattern(details.amount, AMOUNT, { message: 'must look like 500 or 499.50' });
    },
    {
      submission: {
        action: () => this.start(),
        onInvalid: (form) => form().errorSummary()[0]?.fieldTree().focusBoundControl(),
      },
    },
  );

  /** Another amount is another Top-up. A lost key costs nothing: no card has been charged yet. */
  private readonly key = linkedSignal({
    source: this.details,
    computation: () => crypto.randomUUID(),
  });

  /** Kept outside the form, so it never blocks another try. */
  protected readonly problem = signal('');

  private async start(): Promise<TreeValidationResult> {
    this.problem.set('');
    try {
      const starting = this.topUps
        .start(this.details().amount.trim(), this.key())
        .pipe(takeUntilDestroyed(this.destroyRef));
      // Undefined: the page was left.
      const topUp = await firstValueFrom(starting, { defaultValue: undefined });
      if (topUp) {
        // Going back should lead home, not to a filled-in form that starts another one.
        await this.router.navigate(['/top-ups', topUp.id], { replaceUrl: true });
      }
      return;
    } catch (error) {
      if (!(error instanceof HttpErrorResponse)) {
        throw error;
      }
      return this.explain(error);
    }
  }

  private explain(error: HttpErrorResponse): TreeValidationResult {
    if (error.status === 429) {
      this.problem.set('That was too many tries in a short time. Try again in a minute.');
      return;
    }
    if (!hasFailed(error) && (error.status === 0 || error.status >= 500)) {
      this.problem.set("We couldn't start this. Your card wasn't charged. Please try again.");
      return;
    }
    // A definite no: the same key would bring the same answer.
    this.key.set(crypto.randomUUID());

    if (problemCode(error) === 'PAYMENT_TOP_UP_BELOW_MINIMUM') {
      const message = `must be at least ${rupees(error.error.minimum)}`;
      return [{ kind: 'server', message, fieldTree: this.form.amount }];
    }
    const errors = fieldErrors(error, this.form);
    if (errors.length === 0) {
      this.problem.set(`${this.topUps.reason(problemCode(error))} Your card wasn't charged.`);
    }
    return errors;
  }
}
