import { httpResource } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { latest } from '../core/latest';
import { WalletService } from '../wallet/wallet-service';

export interface KycApplication {
  status: 'SUBMITTED' | 'VERIFIED' | 'REJECTED';
  rejection?: { message: string };
  /** They can't apply again until someone has looked at it. */
  reviewRequired: boolean;
  /** They can't apply again before this time. */
  canResubmitAt?: string;
}

/** The Customer's latest KYC application, asked for only once we know they have no Wallet. */
@Service()
export class KycService {
  private readonly wallets = inject(WalletService);

  private readonly resource = httpResource<KycApplication>(() =>
    this.wallets.wallet().state === 'none' ? '/api/v1/kyc/applications/current' : undefined,
  );

  readonly application = latest(this.resource, (error) => error.status === 404);

  reload(): void {
    this.resource.reload();
  }
}
