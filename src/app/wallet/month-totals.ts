import { httpResource } from '@angular/common/http';
import { Signal, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Latest, latest } from '../core/latest';
import { LiveChanges } from '../core/live-changes';
import { IN_BACKGROUND } from '../core/login-interceptor';
import { Money } from '../shared/rupees';

/** What came in and went out of the Wallet in one month, by India's clock. */
export interface MonthTotals {
  /** `2026-12` */
  month: string;
  in: Money;
  out: Money;
  /** Negative when more went out. */
  net: Money;
}

export interface FollowedMonthTotals {
  totals: Signal<Latest<{ months: MonthTotals[] }>>;
  reload: () => void;
}

/**
 * Every month in which money moved, kept up to date for as long as the component that calls this
 * exists. The backend adds them up: the page only ever holds some of the movements.
 */
export function followMonthTotals(): FollowedMonthTotals {
  const resource = httpResource<{ months: MonthTotals[] }>(() => ({
    url: '/api/v1/wallets/me/months',
    headers: IN_BACKGROUND,
  }));

  inject(LiveChanges)
    .changes.pipe(takeUntilDestroyed())
    .subscribe(() => resource.reload());

  return { totals: latest(resource, () => false), reload: () => resource.reload() };
}
