import { DatePipe } from '@angular/common';
import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../core/session';
import { Handle } from '../shared/handle';
import { Rupees } from '../shared/rupees';
import { followMonthTotals } from '../wallet/month-totals';
import { dayInIndia } from '../wallet/passbook';
import { WalletService } from '../wallet/wallet-service';
import { ActivityMonth } from './month';

/** The whole passbook: a cover, a tab for each month, and a month to a page. */
@Component({
  selector: 'app-activity',
  imports: [ActivityMonth, DatePipe, Handle, RouterLink, Rupees],
  host: { class: 'mx-auto block max-w-5xl py-8 sm:py-12' },
  template: `
    <article class="book">
      <header class="flex flex-wrap items-center gap-x-4 gap-y-5 px-2 pt-2 pb-7 sm:gap-x-6 sm:px-4">
        <span class="foil-seal" aria-hidden="true">₹</span>
        <div class="min-w-0 flex-1">
          <h1 class="text-4xl leading-none font-extrabold tracking-tight text-accent sm:text-5xl">
            Passbook
          </h1>
          <p class="mt-1.5 text-lg leading-snug">
            {{ me()?.displayName }}
            @if (wallet().value; as wallet) {
              <app-handle class="block break-words" [handle]="wallet.handle" />
            }
          </p>
        </div>
        @if (wallet().state === 'here' && wallet().value; as wallet) {
          <p class="w-full sm:w-auto sm:text-right">
            <span class="block text-lg leading-snug">Balance</span>
            <span class="text-4xl leading-none font-bold text-accent tabular-nums">
              {{ wallet.mainBalance | rupees }}
            </span>
          </p>
        }
      </header>

      <nav #tabRow aria-label="Months" class="month-tabs">
        @for (month of tabs(); track month) {
          <a
            routerLink="."
            [queryParams]="{ month }"
            class="month-tab"
            [attr.aria-current]="month === shown() ? 'page' : null"
          >
            {{ month | date: 'MMM' }}
            <span [class.sr-only]="month.slice(0, 4) === thisMonth().slice(0, 4)">
              {{ month | date: 'y' }}
            </span>
          </a>
        }
      </nav>

      <div class="book-pages">
        @for (month of [shown()]; track month) {
          <app-activity-month
            [animate.enter]="turn() === 'newer' ? 'page-turns-back' : ''"
            [animate.leave]="turn() === 'older' ? 'page-turns-away' : 'page-stays'"
            [month]="month"
            [months]="months"
          />
        }
      </div>
    </article>

    <a
      routerLink="/"
      class="mt-6 inline-block rounded-xl bg-card px-6 py-3 text-lg font-semibold hover:opacity-90"
    >
      Back home
    </a>
  `,
})
export class ActivityPage {
  /** From the address, so that a reload and the Back button keep the month. */
  readonly month = input<string>();

  protected readonly months = followMonthTotals();
  protected readonly me = inject(Session).me;
  protected readonly wallet = inject(WalletService).wallet;

  /** Anything in the address that isn't a month so far means the current one. */
  protected readonly shown = computed(() => {
    const asked = this.month();
    const isMonth = asked && /^2\d{3}-(0[1-9]|1[0-2])$/.test(asked);
    return isMonth && asked <= this.thisMonth() ? asked : this.thisMonth();
  });

  /** Which way the page turns: the book has its newest month on top. */
  protected readonly turn = linkedSignal<string, 'older' | 'newer' | undefined>({
    source: this.shown,
    computation: (now, before) => before && (now < before.source ? 'older' : 'newer'),
  });

  private readonly tabRow = viewChild.required<ElementRef<HTMLElement>>('tabRow');

  constructor() {
    // A long book has more tabs than fit: the open one goes in the middle, with its neighbours in reach.
    afterRenderEffect(() => {
      this.shown();
      this.wallet();
      const row = this.tabRow().nativeElement;
      const open = row.querySelector<HTMLElement>('[aria-current]');
      if (open) {
        row.scrollLeft = open.offsetLeft - (row.clientWidth - open.offsetWidth) / 2;
      }
    });
  }

  /** Newest first, back to the month the Wallet was opened in. */
  protected tabs(): string[] {
    const openedAt = this.wallet().value?.provisionedAt;
    const opened = openedAt ? monthInIndia(openedAt) : this.shown();
    const first = opened < this.shown() ? opened : this.shown();
    const months = [this.thisMonth()];
    while (months.at(-1)! > first) {
      months.push(monthBefore(months.at(-1)!));
    }
    return months;
  }

  /** Asked again each time: a page may stay open past midnight. */
  protected thisMonth(): string {
    return monthInIndia(new Date());
  }
}

function monthBefore(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 2)).toISOString().slice(0, 7);
}

function monthInIndia(instant: string | Date): string {
  return dayInIndia(instant).slice(0, 7);
}
