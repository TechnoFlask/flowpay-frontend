import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../core/session';
import { KycService } from '../kyc/kyc-service';
import { LoadFailed } from '../shared/load-failed';
import { Rupees } from '../shared/rupees';
import { UnfinishedPayment } from '../wallet/unfinished-payment';
import { WalletService } from '../wallet/wallet-service';
import { KycStatus } from './kyc-status';
import { WalletCard } from './wallet-card';

/** The Customer's home: their Wallet, or what still stands between them and one. */
@Component({
  selector: 'app-home',
  imports: [KycStatus, LoadFailed, RouterLink, Rupees, WalletCard],
  host: { class: 'mx-auto block max-w-2xl py-8 sm:py-12' },
  template: `
    @let wallet = wallets.wallet();
    @let application = kyc.application();

    <h1 class="mb-6 text-3xl font-bold tracking-tight sm:text-4xl">Hello, {{ name }}</h1>

    @if (unfinished()?.payment; as payment) {
      <p role="alert" class="mb-4 rounded-xl bg-accent px-5 py-4 text-on-accent">
        We couldn't confirm {{ payment | rupees }} to
        <span class="break-words">{{ payment.recipientHandle }}</span>.
        <a routerLink="/send" class="font-semibold underline underline-offset-4">
          Check this payment
        </a>
      </p>
    }

    @if (wallet.value) {
      @if (wallet.state === 'failed') {
        <p role="alert" class="mb-4 rounded-xl bg-card px-5 py-4">
          We couldn't refresh your balance, so it may be out of date.
          <button
            type="button"
            class="cursor-pointer font-semibold underline underline-offset-4"
            (click)="wallets.reload()"
          >
            Try again
          </button>
        </p>
      }
      <app-wallet-card [wallet]="wallet.value" />
    } @else if (wallet.state === 'failed') {
      <app-load-failed
        what="your wallet"
        [traceId]="wallet.traceId"
        [retrying]="wallet.loading"
        (retry)="wallets.reload()"
      />
    } @else if (wallet.state === 'none' && application.state === 'failed' && !application.value) {
      <app-load-failed
        what="your application"
        [traceId]="application.traceId"
        [retrying]="application.loading"
        (retry)="kyc.reload()"
      />
    } @else if (wallet.state === 'none' && application.state !== 'unknown') {
      <app-kyc-status [application]="application.value" />
    } @else {
      <div
        role="status"
        aria-label="Loading"
        class="h-64 rounded-3xl bg-card motion-safe:animate-pulse"
      ></div>
    }
  `,
})
export class Home {
  protected readonly name = inject(Session).me()?.displayName ?? 'there';
  protected readonly wallets = inject(WalletService);
  protected readonly kyc = inject(KycService);
  protected readonly unfinished = inject(UnfinishedPayment).current;
}
