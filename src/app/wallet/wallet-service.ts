import { httpResource } from '@angular/common/http';
import { Service } from '@angular/core';
import { latest, problemCode } from '../core/latest';
import { Money } from '../shared/rupees';

export interface Wallet {
  /** `calm.mango.04821@flowpay` */
  handle: string;
  status: 'OPEN' | 'FROZEN' | 'CLOSED';
  mainBalance: Money;
  /** Held back while a dispute is decided. */
  disputedBalance: Money;
  limits: { outflow: { limit: Money; remaining: Money } };
}

/**
 * The one copy of the Customer's Wallet that every page reads. Nothing here ever works out a balance:
 * after a change, the Wallet is loaded again.
 */
@Service()
export class WalletService {
  private readonly resource = httpResource<Wallet>(() => '/api/v1/wallets/me');

  /** Only this code means "no Wallet yet". Anything else is a failure, never a reason to ask for KYC. */
  readonly wallet = latest(
    this.resource,
    (error) => problemCode(error) === 'WALLET_NOT_PROVISIONED',
  );

  reload(): void {
    this.resource.reload();
  }
}
