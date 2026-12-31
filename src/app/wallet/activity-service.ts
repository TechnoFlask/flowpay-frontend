import { HttpClient } from '@angular/common/http';
import { Signal, computed, effect, inject } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, expand, reduce } from 'rxjs';
import { Latest, latest } from '../core/latest';
import { LiveChanges } from '../core/live-changes';
import { IN_BACKGROUND } from '../core/login-interceptor';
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

interface Page {
  items: Activity[];
  nextCursor: string | null;
}

/** Every page shown is loaded again after each change, so small ones would soon meet the rate limit. */
const PAGE_SIZE = 20;

interface FollowedActivity {
  activity: Signal<Latest<Page>>;
  /** Not merely checking again what is already shown. */
  isLoadingMore: Signal<boolean>;
  reload: () => void;
}

/** A Top-up that runs out of time sends no live event. */
const CHECK_EVERY_MS = 30_000;

/**
 * The newest pages of the Customer's activity, or of one month of it (`2026-03`), kept up to date for as
 * long as the component that calls this exists. It always reads from the top, because a later page never
 * shows what is new.
 */
export function followActivity(pages: Signal<number>, month?: Signal<string>): FollowedActivity {
  const http = inject(HttpClient);
  const page = (month?: string, cursor?: string) =>
    http.get<Page>('/api/v1/wallets/me/activity', {
      params: { limit: PAGE_SIZE, ...(month && { month }), ...(cursor && { cursor }) },
      headers: IN_BACKGROUND,
    });

  const resource = rxResource({
    params: () => ({ count: pages(), month: month?.() }),
    stream: ({ params: { count, month } }) =>
      page(month).pipe(
        expand(({ nextCursor }, index) =>
          nextCursor && index + 1 < count ? page(month, nextCursor) : EMPTY,
        ),
        reduce((all, next) => ({ ...next, items: [...all.items, ...next.items] })),
      ),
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
