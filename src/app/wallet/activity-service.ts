import { HttpClient } from '@angular/common/http';
import { Signal, computed, effect, inject } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Latest, latest } from '../core/latest';
import { LiveChanges } from '../core/live-changes';
import { IN_BACKGROUND } from '../core/login-interceptor';
import { Page, firstPages } from '../core/pages';
import { Money } from '../shared/rupees';

/** One movement of money, as the Wallet's owner may see it. */
export interface Activity {
  /** For a `FUNDING`, also the id of its Top-up. */
  id: string;
  kind: 'TRANSFER' | 'FUNDING' | 'DISPUTE_HOLD';
  direction: 'IN' | 'OUT';
  /** Always positive. */
  amount: Money;
  status: 'PENDING' | 'COMPLETED' | 'DECLINED' | 'HELD' | 'RELEASED' | 'LOST';
  declineReason?: string | null;
  counterpartyHandle?: string | null;
  occurredAt: string;
  /** For a `DISPUTE_HOLD`, the disputed Top-up. */
  fundingId?: string | null;
}

/** Every page shown is loaded again after each change, so small ones would soon meet the rate limit. */
const PAGE_SIZE = 20;

interface FollowedActivity {
  activity: Signal<Latest<Page<Activity>>>;
  /** Not merely checking again what is already shown. */
  isLoadingMore: Signal<boolean>;
  reload: () => void;
}

/** A Top-up that runs out of time sends no live event. */
const CHECK_EVERY_MS = 30_000;

/**
 * The newest pages of the Customer's activity, or of one month of it (`2026-03`), kept up to date for as
 * long as the component that calls this exists.
 */
export function followActivity(pages: Signal<number>, month?: Signal<string>): FollowedActivity {
  const http = inject(HttpClient);
  const page = (month?: string, cursor?: string) =>
    http.get<Page<Activity>>('/api/v1/wallets/me/activity', {
      params: { limit: PAGE_SIZE, ...(month && { month }), ...(cursor && { cursor }) },
      headers: IN_BACKGROUND,
    });

  const resource = rxResource({
    params: () => ({ count: pages(), month: month?.() }),
    stream: ({ params: { count, month } }) => firstPages(count, (cursor) => page(month, cursor)),
  });
  const activity = latest(resource, () => false);
  const isWaiting = computed(() => unfinished(activity().value?.items).length > 0);

  inject(LiveChanges)
    .changes.pipe(takeUntilDestroyed())
    .subscribe(() => resource.reload());

  effect((onCleanup) => {
    if (isWaiting()) {
      const timer = setInterval(() => resource.reload(), CHECK_EVERY_MS);
      onCleanup(() => clearInterval(timer));
    }
  });
  return {
    activity,
    isLoadingMore: computed(() => {
      const { value, loading } = activity();
      return loading && value !== undefined && value.items.length < pages() * PAGE_SIZE;
    }),
    reload: () => resource.reload(),
  };
}

/** Top-ups that are neither in the Wallet nor given up: paid just now, or never paid. */
export function unfinished(activity: Activity[] = []): Activity[] {
  return activity.filter(({ status }) => status === 'PENDING');
}
