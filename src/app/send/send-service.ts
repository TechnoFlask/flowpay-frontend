import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Service, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  TreeValidationResult,
  form,
  maxLength,
  pattern,
  required,
  submit,
} from '@angular/forms/signals';
import { Observable, firstValueFrom } from 'rxjs';
import { problemCode } from '../core/latest';
import { LONGEST_WAIT_MS, sendAgain } from '../core/send-again';
import { AMOUNT } from '../shared/amount-field';
import { HANDLE, HANDLE_LOOK } from '../shared/handle-field';
import { fieldErrors } from '../shared/field-errors';
import { Money, rupees } from '../shared/rupees';
import { Payment, UnfinishedPayment } from '../wallet/unfinished-payment';
import { WalletService } from '../wallet/wallet-service';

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
   */
  | { name: 'review'; payment: Payment; key: string; problem?: Problem }
  | { name: 'done'; transfer: Transfer };

/** Why a payment that was sent has no answer. After any of these but `busy`, the money may have moved. */
export type Problem =
  /** The gateway stopped it: too many payments in a minute. */
  | 'busy'
  /** Being sent again. */
  | 'processing'
  /** Sent again a few times, still without an answer. */
  | 'unconfirmed'
  /** Left behind by a refresh or an earlier login. */
  | 'left-behind'
  /** So old that sending it again could pay twice. */
  | 'too-old';

type Review = Extract<Step, { name: 'review' }>;

const NOTHING_YET = { recipientHandle: '', amount: '', note: '' };

/** Sending money: a form, a review, and an answer. One of these lives as long as the page is open. */
@Service({ autoProvided: false })
export class SendService {
  private readonly http = inject(HttpClient);
  private readonly wallets = inject(WalletService);
  private readonly unfinished = inject(UnfinishedPayment);
  private readonly destroyRef = inject(DestroyRef);

  private readonly currentStep = signal<Step>({ name: 'form' });
  readonly step = this.currentStep.asReadonly();

  private readonly details = signal(NOTHING_YET);

  readonly form = form(
    this.details,
    (details) => {
      required(details.recipientHandle, { message: 'is required' });
      pattern(details.recipientHandle, HANDLE, { message: HANDLE_LOOK });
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

  /** What this payment would take out of the Wallet. Empty once it has, or may have. */
  readonly amount = computed(() => {
    const step = this.step();
    const isOpen = step.name === 'form' || (step.name === 'review' && !mayHavePaid(step.problem));
    return isOpen ? this.details().amount : '';
  });

  constructor() {
    const leftBehind = this.unfinished.current();
    if (leftBehind) {
      const { payment, key } = leftBehind;
      // If the answer turns out to be a no, the form is filled in as it was.
      this.details.set({ note: '', ...payment });
      this.currentStep.set({
        name: 'review',
        payment,
        key,
        problem: this.unfinished.isTooOld() ? 'too-old' : 'left-behind',
      });
    }
  }

  /** Every visit to the review is a new payment, so it gets a new key. */
  private review(): void {
    this.currentStep.set({
      name: 'review',
      payment: toPayment(this.details()),
      key: crypto.randomUUID(),
    });
  }

  /** Whether this handle is on the slip. */
  isTo(handle: string): boolean {
    return this.details().recipientHandle.trim().toLowerCase() === handle;
  }

  payTo(handle: string): void {
    this.form.recipientHandle().value.set(handle);
    // On to what is still to be written.
    (this.details().amount ? this.form.note : this.form.amount)().focusBoundControl();
  }

  change(): void {
    this.currentStep.set({ name: 'form' });
  }

  /** Sends the reviewed payment. Sending it again uses the same key. */
  async send(): Promise<void> {
    await submit(this.form, () => this.sendReviewed());
  }

  startOver(): void {
    this.unfinished.forget();
    this.form().reset(NOTHING_YET);
    this.currentStep.set({ name: 'form' });
  }

  private async sendReviewed(): Promise<TreeValidationResult> {
    const review = this.currentStep();
    if (review.name !== 'review') {
      return;
    }
    if (this.unfinished.isTooOld()) {
      this.currentStep.set({ ...review, problem: 'too-old' });
      return;
    }
    const problem = mayHavePaid(review.problem) ? 'processing' : undefined;
    this.currentStep.set({ ...review, problem });
    this.unfinished.remember(review.payment, review.key);
    try {
      // Undefined: the page was left. The payment is still remembered.
      const transfer = await firstValueFrom(this.post(review), { defaultValue: undefined });
      if (transfer) {
        this.unfinished.forget();
        this.currentStep.set({ name: 'done', transfer });
        this.wallets.reload();
      }
      return;
    } catch (error) {
      if (!(error instanceof HttpErrorResponse)) {
        throw error;
      }
      if (!isRefusal(error)) {
        this.withoutAnswer(review, error);
        return;
      }
      this.unfinished.forget();
      const errors = this.errorsOnFields(error);
      this.currentStep.set({ name: 'form', refusal: errors.length ? undefined : reason(error) });
      this.wallets.reload();
      return errors;
    }
  }

  /** Sends it, and after no answer sends the same again a few times. */
  private post(review: Review): Observable<Transfer> {
    return this.http
      .post<Transfer>('/api/v1/transfers', review.payment, {
        headers: { 'Idempotency-Key': review.key },
        timeout: LONGEST_WAIT_MS,
      })
      .pipe(
        sendAgain({
          onNoAnswer: () => this.currentStep.set({ ...review, problem: 'processing' }),
        }),
        takeUntilDestroyed(this.destroyRef),
      );
  }

  private withoutAnswer(review: Review, error: HttpErrorResponse): void {
    if (problemCode(error) === 'IDEMPOTENCY_KEY_REUSED') {
      console.error('A payment was sent with the key of another one. That is a bug in this app.');
    }
    const step = this.currentStep();
    const mayBePaid = step.name === 'review' && mayHavePaid(step.problem);
    if (error.status === 429 && !mayBePaid) {
      this.unfinished.forget();
      this.currentStep.set({ ...review, problem: 'busy' });
    } else {
      this.currentStep.set({ ...review, problem: 'unconfirmed' });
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

export function mayHavePaid(problem: Problem | undefined): boolean {
  return problem !== undefined && problem !== 'busy';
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
