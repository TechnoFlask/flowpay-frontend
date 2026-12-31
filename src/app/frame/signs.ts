import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { WalletService } from '../wallet/wallet-service';

const MOVING_MONEY = ['/send', '/top-ups'];

/** The Customer's pages, as the signs over the counters of a bank. The one they are at hangs lower. */
@Component({
  selector: 'app-signs',
  imports: [RouterLink, RouterLinkActive],
  host: { '[class.signs]': "wallet().state !== 'none'" },
  template: `
    @if (signs(); as signs) {
      <nav aria-label="Pages" class="signs-row">
        @for (sign of signs; track sign.path) {
          <a
            class="sign"
            [routerLink]="sign.path"
            routerLinkActive
            [routerLinkActiveOptions]="{ exact: sign.path === '/' }"
            ariaCurrentWhenActive="page"
          >
            {{ sign.name }}
          </a>
        }
      </nav>
    }
  `,
})
export class Signs {
  protected readonly wallet = inject(WalletService).wallet;

  /** None without a Wallet: then home is all there is. */
  protected readonly signs = computed(() => {
    const { state, value } = this.wallet();
    if (state === 'none' || state === 'unknown') {
      return undefined;
    }
    const canMoveMoney = !value || value.status === 'OPEN';
    return [
      { path: '/', name: 'Wallet' },
      { path: '/send', name: 'Send' },
      { path: '/top-ups', name: 'Add money' },
      { path: '/activity', name: 'Passbook' },
      { path: '/people', name: 'People' },
    ].filter(({ path }) => canMoveMoney || !MOVING_MONEY.includes(path));
  });
}
