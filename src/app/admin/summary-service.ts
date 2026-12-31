import { httpResource } from '@angular/common/http';
import { DOCUMENT, Signal, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, fromEvent, interval, merge } from 'rxjs';
import { Latest, latest } from '../core/latest';
import { IN_BACKGROUND } from '../core/login-interceptor';

/** Totals and counts of everything on FlowPay. Never anything about one Customer. */
export interface Summary {
  /** Oldest first, with the days when nothing happened. */
  days: Day[];
  now: {
    wallets: number;
    /** Since the month began, by India's clock. */
    walletsThisMonth: number;
  };
}

export interface Day {
  /** `2026-12-31`, by India's clock. */
  day: string;
  payIns: Total[];
  transfers: Total[];
  /** Today: its totals still grow. */
  partial: boolean;
}

/** One for each currency, and none where nothing happened. FlowPay only has rupees so far. */
export interface Total {
  currency: string;
  sum: `${number}`;
  count: number;
}

export interface FollowedSummary {
  summary: Signal<Latest<Summary>>;
  reload: () => void;
}

const READ_EVERY_MS = 15_000;

/**
 * The summary of the last so many days, kept up to date for as long as the component that calls this
 * exists. Admins get no live events, so it asks again and again, but only while someone can see it:
 * every read is written to the audit log.
 */
export function followSummary(days: number): FollowedSummary {
  const document = inject(DOCUMENT);
  const resource = httpResource<Summary>(() => ({
    url: '/api/v1/admin/summary',
    params: { days },
    headers: IN_BACKGROUND,
  }));

  merge(interval(READ_EVERY_MS), fromEvent(document, 'visibilitychange'))
    .pipe(
      filter(() => !document.hidden),
      takeUntilDestroyed(),
    )
    .subscribe(() => resource.reload());

  return { summary: latest(resource, () => false), reload: () => resource.reload() };
}
