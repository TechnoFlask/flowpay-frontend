import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Handle } from '../shared/handle';
import { LoadFailed } from '../shared/load-failed';
import { Loading } from '../shared/loading';
import { Rupees } from '../shared/rupees';
import { followActivity, unfinished } from '../wallet/activity-service';
import { Passbook } from '../wallet/passbook';
import { Wallet } from '../wallet/wallet-service';

const COPY = 'Copy handle';
const LATEST = 5;

/** The balance, the handle to share, and the latest that happened to the money. */
@Component({
  selector: 'app-wallet-card',
  imports: [Handle, LoadFailed, Loading, Passbook, RouterLink, Rupees],
  host: { class: 'block' },
  template: `
    @let wallet = this.wallet();

    <section class="overflow-hidden rounded-3xl bg-panel p-7 text-on-panel sm:p-9">
      <h2 class="text-lg opacity-80">Your balance</h2>
      <p class="text-5xl leading-tight font-bold tracking-tight tabular-nums sm:text-6xl">
        {{ wallet.mainBalance | rupees }}
      </p>
      @if (wallet.disputedBalance.amount !== '0.00') {
        <p class="mt-2">{{ wallet.disputedBalance | rupees }} more is on hold for a dispute.</p>
      }

      <div class="mt-9 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <!-- A panel is navy in light mode too, so the parts always need their light-on-dark colours. -->
        <app-handle class="text-xl scheme-dark sm:text-2xl" [handle]="wallet.handle" />
        <button
          type="button"
          class="cursor-pointer rounded-xl bg-accent px-5 py-2.5 font-semibold text-on-accent outline-accent hover:opacity-90"
          (click)="copy()"
        >
          <span aria-live="polite">{{ copyLabel() }}</span>
        </button>
      </div>

      @if (unfinished(); as topUps) {
        <a
          [routerLink]="topUps.length === 1 ? ['/top-ups', topUps[0].id] : '/activity'"
          class="-mx-7 mt-7 -mb-7 flex flex-wrap justify-between gap-x-6 bg-accent px-7 py-3.5 text-lg font-semibold text-on-accent -outline-offset-4 outline-on-accent sm:-mx-9 sm:-mb-9 sm:px-9"
        >
          @if (topUps.length === 1) {
            {{ topUps[0].amount | rupees }} not finished yet
          } @else {
            {{ topUps.length }} top-ups not finished yet
          }
          <span class="underline underline-offset-4">See where it stands</span>
        </a>
      }
    </section>

    @switch (wallet.status) {
      @case ('OPEN') {
        <a
          routerLink="/send"
          class="mt-5 mr-3 inline-block rounded-xl bg-button px-8 py-3 text-lg font-semibold text-on-button hover:opacity-90"
        >
          Send money
        </a>
        <a
          routerLink="/top-ups"
          class="mt-5 inline-block rounded-xl bg-card px-8 py-3 text-lg font-semibold hover:opacity-90"
        >
          Add money
        </a>
        <p class="mt-4 px-2 text-quiet">
          Sending limit for any 24 hours: {{ wallet.limits.outflow.remaining | rupees }} left of
          {{ wallet.limits.outflow.limit | rupees }}.
        </p>
      }
      @case ('FROZEN') {
        <p class="mt-4 rounded-xl bg-card px-5 py-4">
          Your wallet is frozen, so you can't send or add money right now.
        </p>
      }
      @case ('CLOSED') {
        <p class="mt-4 rounded-xl bg-card px-5 py-4">Your wallet is closed.</p>
      }
    }

    @let activity = followed.activity();
    @if (activity.value; as page) {
      <app-passbook class="mt-8" [activity]="latest()">
        <div class="flex items-baseline justify-between px-5 py-3.5">
          <h2 class="text-2xl font-bold tracking-tight">Passbook</h2>
          @if (page.items.length > latest().length) {
            <a
              routerLink="/activity"
              class="text-lg font-medium underline underline-offset-4 outline-on-accent"
            >
              See all
            </a>
          }
        </div>
      </app-passbook>
    } @else if (activity.state === 'failed') {
      <app-load-failed
        class="mt-8"
        what="your passbook"
        [traceId]="activity.traceId"
        [retrying]="activity.loading"
        (retry)="followed.reload()"
      />
    } @else {
      <app-loading class="mt-8 h-64" />
    }
  `,
})
export class WalletCard {
  readonly wallet = input.required<Wallet>();

  protected readonly copyLabel = signal(COPY);

  protected readonly followed = followActivity(signal(1));
  private readonly movements = computed(() => this.followed.activity().value?.items ?? []);
  protected readonly latest = computed(() => this.movements().slice(0, LATEST));
  protected readonly unfinished = computed(() => {
    const topUps = unfinished(this.movements());
    return topUps.length ? topUps : undefined;
  });

  protected async copy(): Promise<void> {
    const copied = await navigator.clipboard.writeText(this.wallet().handle).then(
      () => true,
      () => false, // The browser may refuse. The handle can still be selected.
    );
    this.copyLabel.set(copied ? 'Copied' : "Couldn't copy");
    setTimeout(() => this.copyLabel.set(COPY), 2000);
  }
}
