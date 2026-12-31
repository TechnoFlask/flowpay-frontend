import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { Service, Signal, computed, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { Latest, latest, problemCode } from '../core/latest';
import { LiveChanges } from '../core/live-changes';
import { IN_BACKGROUND } from '../core/login-interceptor';
import { LONGEST_WAIT_MS, sendAgain } from '../core/send-again';
import { Money, rupees } from '../shared/rupees';
import { WalletService } from '../wallet/wallet-service';

export interface TopUp {
  id: string;
  amount: Money;
  state: TopUpState;
  /** Why the Wallet didn't take the money. */
  walletDeclineReason?: string;
  /** While it can be paid. */
  clientSecret?: string;
}

export type TopUpState =
  | 'CREATED'
  | 'REFUSED'
  | 'FAILED'
  | 'AWAITING_PAYMENT'
  | 'CANCELLED'
  | 'PAID'
  | 'FUNDED'
  | 'REFUNDING'
  | 'REFUNDED'
  | 'REFUNDED_MANUALLY'
  | 'REFUND_FAILED'
  | 'REFUND_NEEDS_ATTENTION'
  | 'DISPUTED';

const STILL_MOVING: TopUpState[] = ['CREATED', 'AWAITING_PAYMENT', 'PAID', 'REFUNDING'];

/** Running out of time and going back to the card send no live event. */
const CHECK_EVERY_MS = 5000;

/** Adding money by card. */
@Service()
export class TopUpService {
  private readonly http = inject(HttpClient);
  private readonly wallets = inject(WalletService);

  /** Charges nothing yet. Asked for twice with the same key, it is still one Top-up. */
  start(amount: string, key: string): Observable<TopUp> {
    return this.http
      .post<TopUp>(
        '/api/v1/top-ups',
        { amount, currency: 'INR' },
        { headers: { 'Idempotency-Key': key }, timeout: LONGEST_WAIT_MS },
      )
      .pipe(sendAgain({ unless: hasFailed }));
  }

  /** Why a Wallet won't take a Top-up, by the backend's code for it. */
  reason(code: string | undefined): string {
    const limits = this.wallets.wallet().value?.limits;
    switch (code) {
      case 'WALLET_FUNDING_MAXIMUM_EXCEEDED':
        return limits
          ? `You can add at most ${rupees(limits.fundingMaximum)} at a time.`
          : "That's more than you can add at a time.";
      case 'WALLET_FUNDING_LIMIT_EXCEEDED':
        return "That's more than you can add in 24 hours.";
      case 'WALLET_BALANCE_CAP_EXCEEDED':
        return "Your wallet can't hold that much.";
      case 'WALLET_NOT_OPEN':
        return "Your wallet isn't open, so it can't take in money.";
      case 'WALLET_NOT_PROVISIONED':
        return "You don't have a wallet yet.";
      default:
        return 'Something went wrong on our side.';
    }
  }
}

/** A definite no, although it is a 500: the same key would only bring the same answer. */
export function hasFailed(error: HttpErrorResponse): boolean {
  return problemCode(error) === 'PAYMENT_TOP_UP_FAILED';
}

/** Keeps a Top-up up to date for as long as the component that calls this exists. */
export function followTopUp(id: Signal<string>): Signal<Latest<TopUp>> {
  const wallets = inject(WalletService);
  const resource = httpResource<TopUp>(() => ({
    url: `/api/v1/top-ups/${encodeURIComponent(id())}`,
    headers: IN_BACKGROUND,
  }));
  // Someone else's, or an address that was never a Top-up's.
  const topUp = latest(resource, ({ status }) => [400, 404, 422].includes(status));
  const state = computed(() => topUp().value?.state);
  const mayChange = computed(() => {
    const now = state();
    return now ? STILL_MOVING.includes(now) : topUp().state !== 'none';
  });

  inject(LiveChanges)
    .changes.pipe(takeUntilDestroyed())
    .subscribe(() => resource.reload());

  effect((onCleanup) => {
    if (mayChange()) {
      const timer = setInterval(() => resource.reload(), CHECK_EVERY_MS);
      onCleanup(() => clearInterval(timer));
    }
  });
  effect(() => {
    if (state() === 'FUNDED') {
      wallets.reload();
    }
  });
  return topUp;
}
