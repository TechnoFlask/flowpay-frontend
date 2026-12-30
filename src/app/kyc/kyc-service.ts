import { HttpClient, httpResource } from '@angular/common/http';
import { Service, computed, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { latest } from '../core/latest';
import { LiveChanges } from '../core/live-changes';
import { IN_BACKGROUND } from '../core/login-interceptor';
import { WalletService } from '../wallet/wallet-service';

/** In case the live event is missed, or never comes: some outcomes send none. */
const CHECK_EVERY_MS = 30_000;

export interface KycDetails {
  legalName: string;
  /** yyyy-MM-dd */
  dateOfBirth: string;
  pan: string;
}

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
  private readonly http = inject(HttpClient);
  private readonly wallets = inject(WalletService);

  private readonly noWallet = computed(() => this.wallets.wallet().state === 'none');

  private readonly resource = httpResource<KycApplication>(() =>
    this.noWallet()
      ? { url: '/api/v1/kyc/applications/current', headers: IN_BACKGROUND }
      : undefined,
  );

  readonly application = latest(this.resource, (error) => error.status === 404);

  /** For the result, or for the Wallet that follows it. */
  private readonly waiting = computed(() => {
    const status = this.application().value?.status;
    return this.noWallet() && (status === 'SUBMITTED' || status === 'VERIFIED');
  });

  constructor() {
    inject(LiveChanges)
      .changes.pipe(takeUntilDestroyed())
      .subscribe(() => this.reload());

    effect((onCleanup) => {
      if (this.waiting()) {
        const timer = setInterval(() => {
          this.wallets.reload();
          this.reload();
        }, CHECK_EVERY_MS);
        onCleanup(() => clearInterval(timer));
      }
    });
  }

  /** The answer is the new application, so it needs no reload. */
  async submit(details: KycDetails): Promise<void> {
    const application = this.http.post<KycApplication>('/api/v1/kyc/applications', details);
    this.resource.set(await firstValueFrom(application));
  }

  reload(): void {
    this.resource.reload();
  }
}
