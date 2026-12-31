import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Service, inject, signal } from '@angular/core';
import {
  TreeValidationResult,
  form,
  maxLength,
  pattern,
  required,
  submit,
} from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { problemCode } from '../core/latest';
import { fieldErrors } from '../shared/field-errors';
import { Money, rupees } from '../shared/rupees';
import { WalletService } from '../wallet/wallet-service';

/** The body of a Transfer request. */
export interface Payment {
  recipientHandle: string;
  amount: Money['amount'];
  currency: 'INR';
  note?: string;
}

/** A Transfer that went through. */
export interface Transfer {
  counterpartyHandle: string;
  amount: Money;
}

export type Step =
  /** `refusal`: why the last attempt was refused, if it was. No money moved. */
  | { name: 'form'; refusal?: string }
  /**
   * `key` belongs to this one payment, not to a click: however often it is sent, it is paid once.
   * `problem`: there is no answer yet. After `unconfirmed`, the money may have moved.
   */
  | { name: 'review'; payment: Payment; key: string; problem?: 'busy' | 'unconfirmed' }
  | { name: 'done'; transfer: Transfer };

const NOTHING_YET = { recipientHandle: '', amount: '', note: '' };

/** The same rules as the backend's, except that `@flowpay` may be left out. */
const HANDLE = /^\s*[a-z0-9.]{3,32}(@flowpay)?\s*$/i;
const AMOUNT = /^\s*(?!0+(\.0+)?\s*$)(0|[1-9]\d{0,11})(\.\d{1,2})?\s*$/;

/** Longer than the gateway waits for an answer (15 s). */
const LONGEST_WAIT_MS = 20_000;

/** Sending money: a form, a review, and an answer. One of these lives as long as the page is open. */
@Service({ autoProvided: false })
export class SendService {
  private readonly http = inject(HttpClient);
  private readonly wallets = inject(WalletService);

  private readonly currentStep = signal<Step>({ name: 'form' });
  readonly step = this.currentStep.asReadonly();

  private readonly details = signal(NOTHING_YET);

  readonly form = form(
    this.details,
    (details) => {
      required(details.recipientHandle, { message: 'is required' });
      pattern(details.recipientHandle, HANDLE, { message: 'must look like calm.mango.04821' });
      required(details.amount, { message: 'is required' });
      pattern(details.amount, AMOUNT, { message: 'must look like 500 or 499.50' });
      maxLength(details.note, 100, { message: 'must be at most 100 characters' });
    },
    {
      submission: {
        action: async () => this.review(),
        onInvalid: (form) => form().errorSummary()[0]?.fieldTree().focusBoundControl(),
      },
    },
  );

  /** Every visit to the review is a new payment, so it gets a new key. */
  private review(): void {
    this.currentStep.set({
      name: 'review',
      payment: toPayment(this.details()),
      key: crypto.randomUUID(),
    });
  }

  payTo(handle: string): void {
    this.form.recipientHandle().value.set(handle);
  }

  change(): void {
    this.currentStep.set({ name: 'form' });
  }

  /** Sends the reviewed payment. Sending it again uses the same key. */
  async send(): Promise<void> {
    await submit(this.form, () => this.sendReviewed());
  }

  startOver(): void {
    this.form().reset(NOTHING_YET);
    this.currentStep.set({ name: 'form' });
  }

  private async sendReviewed(): Promise<TreeValidationResult> {
    const review = this.currentStep();
    if (review.name !== 'review') {
      return;
    }
    this.currentStep.set({ ...review, problem: undefined });
    try {
      const sending = this.http.post<Transfer>('/api/v1/transfers', review.payment, {
        headers: { 'Idempotency-Key': review.key },
        timeout: LONGEST_WAIT_MS,
      });
      this.currentStep.set({ name: 'done', transfer: await firstValueFrom(sending) });
      this.wallets.reload();
      return;
    } catch (error) {
      if (!(error instanceof HttpErrorResponse)) {
        throw error;
      }
      if (!isRefusal(error)) {
        const problem =
          error.status === 429 && review.problem !== 'unconfirmed' ? 'busy' : 'unconfirmed';
        this.currentStep.set({ ...review, problem });
        return;
      }
      const errors = this.errorsOnFields(error);
      this.currentStep.set({ name: 'form', refusal: errors.length ? undefined : reason(error) });
      this.wallets.reload();
      return errors;
    }
  }

  private errorsOnFields(error: HttpErrorResponse) {
    const fieldTree = this.form.recipientHandle;
    switch (problemCode(error)) {
      case 'WALLET_HANDLE_NOT_FOUND':
        return [
          { kind: 'server', message: "doesn't belong to anyone. Check the spelling.", fieldTree },
        ];
      case 'WALLET_SELF_TRANSFER':
        return [{ kind: 'server', message: 'is your own', fieldTree }];
      default:
        return fieldErrors(error, this.form);
    }
  }
}

function toPayment({ recipientHandle, amount, note }: typeof NOTHING_YET): Payment {
  const handle = recipientHandle.trim().toLowerCase();
  return {
    recipientHandle: handle.endsWith('@flowpay') ? handle : `${handle}@flowpay`,
    amount: amount.trim() as Money['amount'], // The form has checked it.
    currency: 'INR',
    note: note.trim() || undefined,
  };
}

/**
 * A definite no: no money moved, and none will. Everything else means "we don't know", and only the
 * same key may ask again. A reused key would be a bug of ours, never a reason to make a new one.
 */
function isRefusal(error: HttpErrorResponse): boolean {
  const code = problemCode(error);
  return (
    [404, 409, 422].includes(error.status) &&
    code !== undefined &&
    code !== 'IDEMPOTENCY_KEY_REUSED'
  );
}

function reason(error: HttpErrorResponse): string {
  const limit: Money | undefined = error.error.limitValue;
  switch (problemCode(error)) {
    case 'WALLET_INSUFFICIENT_MAIN_BALANCE':
      return "You don't have enough money for this.";
    case 'WALLET_TRANSFER_MAXIMUM_EXCEEDED':
      return `You can send at most ${limit && rupees(limit)} at a time.`;
    case 'WALLET_OUTFLOW_LIMIT_EXCEEDED':
      return `This would take you over your limit of ${limit && rupees(limit)} in 24 hours.`;
    case 'WALLET_SENDER_NOT_OPEN':
      return "Your wallet isn't open, so it can't send money.";
    case 'WALLET_RECIPIENT_CANNOT_RECEIVE':
      return "They can't receive this payment right now.";
    default:
      return error.error.detail;
  }
}
