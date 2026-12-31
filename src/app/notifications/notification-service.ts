import { HttpClient } from '@angular/common/http';
import { Service, computed, effect, inject, signal, untracked } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { latest } from '../core/latest';
import { LiveChanges } from '../core/live-changes';
import { IN_BACKGROUND } from '../core/login-interceptor';
import { Page, firstPages } from '../core/pages';
import { Toasts } from '../shared/toast';

/** Something the Customer was told, in the words they were told it. */
export interface Notification {
  id: string;
  /** Such as `TRANSFER_SENT`. New ones may come: `body` always says enough. */
  type: string;
  body: string;
  occurredAt: string;
  readAt: string | null;
}

const NOTIFICATIONS = '/api/v1/notifications';

/** Small, because opening the bell marks each one on it as read with a request of its own. */
const PAGE_SIZE = 10;

const MONEY_ARRIVED = ['TRANSFER_RECEIVED', 'FUNDING_COMPLETED'];

/** The Customer's notifications, kept up to date. Says so when money arrives, whatever page is open. */
@Service()
export class NotificationService {
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(Toasts);

  private readonly pages = signal(1);
  private readonly resource = rxResource({
    params: this.pages,
    stream: ({ params: count }) => firstPages(count, (cursor) => this.page(cursor)),
  });
  readonly notifications = latest(this.resource, () => false);

  /** Marked by us since they were loaded. */
  private readonly marked = signal<ReadonlySet<string>>(new Set());
  /** The API gives no count, so this only knows about the ones that are loaded. */
  readonly hasUnread = computed(() => this.unread().length > 0);

  private readonly items = computed(() => this.notifications().value?.items);
  private readonly unread = computed(() =>
    (this.items() ?? []).filter(({ id, readAt }) => !readAt && !this.marked().has(id)),
  );

  constructor() {
    inject(LiveChanges)
      .changes.pipe(takeUntilDestroyed())
      .subscribe(() => this.reload());

    let known: Set<string> | undefined;
    effect(() => {
      const items = this.items();
      if (items) {
        const firstKnown = known && items.findIndex(({ id }) => known!.has(id));
        const arrived = items
          .slice(0, firstKnown === -1 ? undefined : (firstKnown ?? 0))
          .find(({ type }) => MONEY_ARRIVED.includes(type));
        if (arrived) {
          untracked(() => this.toasts.show(arrived.body));
        }
        known = new Set(items.map(({ id }) => id));
      }
    });
  }

  reload(): void {
    this.resource.reload();
  }

  showMore(): void {
    this.pages.update((count) => count + 1);
  }

  /** Everything loaded so far. One that fails stays unread, and is tried again the next time. */
  markRead(): void {
    for (const { id } of this.unread()) {
      this.marked.update((ids) => new Set(ids).add(id));
      this.http.post(`${NOTIFICATIONS}/${id}/read`, null).subscribe({
        error: () => this.marked.update((ids) => new Set([...ids].filter((other) => other !== id))),
      });
    }
  }

  private page(cursor?: string) {
    return this.http.get<Page<Notification>>(NOTIFICATIONS, {
      params: { limit: PAGE_SIZE, ...(cursor && { cursor }) },
      headers: IN_BACKGROUND,
    });
  }
}
