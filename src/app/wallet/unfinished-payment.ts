import { Service, inject, signal } from '@angular/core';
import { Session } from '../core/session';
import { Money } from '../shared/rupees';

/** The body of a Transfer request. */
export interface Payment {
  recipientHandle: string;
  amount: Money['amount'];
  currency: 'INR';
  note?: string;
}

/** A payment that was sent, and not answered yet. */
export interface Unfinished {
  payment: Payment;
  /** Sent again with this same key, it is paid at most once. */
  key: string;
  customerId: string;
  firstSentAt: number;
}

const UNFINISHED = 'unfinished-payment';

/** The backend forgets a key after 24 hours, and would then pay again. This stops well before that. */
const LONGEST_CHECK_MS = 12 * 60 * 60 * 1000;

/**
 * Remembers the payment we have no answer for, through a refresh, a logout and the next login. It is the
 * only thing about a person that this app stores, and only in this tab.
 */
@Service()
export class UnfinishedPayment {
  private readonly customerId = inject(Session).me()?.customerId;

  private readonly remembered = signal(this.restore());
  readonly current = this.remembered.asReadonly();

  /** Called before the payment is sent. Sending it again doesn't make it any newer. */
  remember(payment: Payment, key: string): void {
    if (this.customerId && key !== this.current()?.key) {
      const { customerId } = this;
      this.remembered.set({ payment, key, customerId, firstSentAt: Date.now() });
      sessionStorage.setItem(UNFINISHED, JSON.stringify(this.current()));
    }
  }

  /** Once there is a definite answer. */
  forget(): void {
    this.remembered.set(undefined);
    sessionStorage.removeItem(UNFINISHED);
  }

  /** Whether sending it again is no longer safe. */
  isTooOld(): boolean {
    const unfinished = this.current();
    return unfinished !== undefined && Date.now() - unfinished.firstSentAt > LONGEST_CHECK_MS;
  }

  /** Keys are per Customer: anyone else sending this would pay it from their own Wallet. */
  private restore(): Unfinished | undefined {
    const stored = sessionStorage.getItem(UNFINISHED);
    const unfinished: Unfinished | undefined = stored ? JSON.parse(stored) : undefined;
    if (unfinished?.customerId === this.customerId) {
      return unfinished;
    }
    sessionStorage.removeItem(UNFINISHED);
    return undefined;
  }
}
