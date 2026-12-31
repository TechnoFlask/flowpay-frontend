import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LoadFailed } from '../shared/load-failed';
import { Loading } from '../shared/loading';
import { Rupees } from '../shared/rupees';
import { followActivity, unfinished } from '../wallet/activity-service';
import { Passbook } from '../wallet/passbook';
import { Wallet } from '../wallet/wallet-service';
import { LeatherWallet } from './leather-wallet';

/** On a big screen, about as many as the Wallet beside them is high. */
const LATEST = 7;

/**
 * The Wallet, and beside it the latest that happened to the money, in a book exactly as high (no height
 * of its own, but at least all there is). Under each other on a phone, the book is as long as it needs.
 */
@Component({
  selector: 'app-wallet-and-passbook',
  imports: [LeatherWallet, LoadFailed, Loading, Passbook, RouterLink, Rupees],
  host: {
    class:
      'grid grid-cols-[minmax(0,1fr)] items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12',
  },
  template: `
    <div>
      <app-leather-wallet [wallet]="wallet()" />
      @if (unfinished(); as topUps) {
        <a
          [routerLink]="topUps.length === 1 ? ['/top-ups', topUps[0].id] : '/activity'"
          class="mx-4 mt-6 flex flex-wrap justify-between gap-x-6 rounded-md bg-accent px-5 py-3.5 text-lg font-semibold text-on-accent shadow-md shadow-bezel/25 sm:-rotate-1"
        >
          @if (topUps.length === 1) {
            {{ topUps[0].amount | rupees }} not finished yet
          } @else {
            {{ topUps.length }} top-ups not finished yet
          }
          <span class="underline underline-offset-4">See where it stands</span>
        </a>
      }
    </div>

    @let activity = followed.activity();
    @if (activity.value; as page) {
      <app-passbook class="lg:flex lg:h-0 lg:min-h-full lg:flex-col" [activity]="latest()">
        <h2 class="px-5 py-3.5 text-2xl font-bold tracking-tight">Passbook</h2>
        @if (page.items.length) {
          <a
            foot
            routerLink="/activity"
            class="block border-t border-on-accent/20 py-3.5 text-center text-lg font-semibold underline underline-offset-4 -outline-offset-2 outline-on-accent hover:bg-on-accent/5"
          >
            See all
          </a>
        }
      </app-passbook>
    } @else if (activity.state === 'failed') {
      <app-load-failed
        what="your passbook"
        [traceId]="activity.traceId"
        [retrying]="activity.loading"
        (retry)="followed.reload()"
      />
    } @else {
      <app-loading class="h-96" />
    }
  `,
})
export class WalletAndPassbook {
  readonly wallet = input.required<Wallet>();

  protected readonly followed = followActivity(signal(1));
  private readonly movements = computed(() => this.followed.activity().value?.items ?? []);
  protected readonly latest = computed(() => this.movements().slice(0, LATEST));
  protected readonly unfinished = computed(() => {
    const topUps = unfinished(this.movements());
    return topUps.length ? topUps : undefined;
  });
}
