import { httpResource } from '@angular/common/http';
import { Service, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { latest, problemCode } from '../core/latest';
import { LiveChanges } from '../core/live-changes';
import { IN_BACKGROUND } from '../core/login-interceptor';
import { Money } from '../shared/rupees';

export interface Wallet {
  /** `calm.mango.04821@flowpay` */
  handle: string;
  status: 'OPEN' | 'FROZEN' | 'CLOSED';
  /** When it was opened: no money moved before this. */
  provisionedAt: string;
  mainBalance: Money;
  /** Held back while a dispute is decided. */
  disputedBalance: Money;
  limits: {
    /** For one payment, and for one Top-up. */
    transferMaximum: Money;
    fundingMaximum: Money;
    outflow: WindowLimit;
    funding: WindowLimit;
    /** What the Wallet may hold. Money on its way in already counts. */
    balanceCap: { limit: Money; remaining: Money };
  };
}

/** Over any 24 hours. */
export interface WindowLimit {
  limit: Money;
  used: Money;
  remaining: Money;
}

/** A change can arrive while the Wallet can't be loaded, and then nothing else would ask again. */
const TRY_AGAIN_MS = 5000;

/**
 * The one copy of the Customer's Wallet that every page reads. Nothing here ever works out a balance:
 * after a change, the Wallet is loaded again.
 */
@Service()
export class WalletService {
  private readonly resource = httpResource<Wallet>(() => ({
    url: '/api/v1/wallets/me',
    headers: IN_BACKGROUND,
  }));

  /** Only this code means "no Wallet yet". Anything else is a failure, never a reason to ask for KYC. */
  readonly wallet = latest(
    this.resource,
    (error) => problemCode(error) === 'WALLET_NOT_PROVISIONED',
  );

  constructor() {
    inject(LiveChanges)
      .changes.pipe(takeUntilDestroyed())
      .subscribe(() => this.reload());

    effect((onCleanup) => {
      const { state, loading } = this.wallet();
      if (state === 'failed' && !loading) {
        const timer = setTimeout(() => this.reload(), TRY_AGAIN_MS);
        onCleanup(() => clearTimeout(timer));
      }
    });
  }

  reload(): void {
    this.resource.reload();
  }
}
