import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LiveChanges } from '../core/live-changes';
import { IN_BACKGROUND } from '../core/login-interceptor';
import { Page } from '../core/pages';
import { Handle } from '../shared/handle';
import { Rupees } from '../shared/rupees';
import { Activity } from '../wallet/activity-service';
import { SendService } from './send-service';

const MOST_SHOWN = 4;

/** The stubs of earlier payments, the last one with each person. One tap writes their handle on the slip. */
@Component({
  selector: 'app-earlier-slips',
  imports: [DatePipe, Handle, Rupees],
  host: { class: 'block' },
  template: `
    <!-- Only a help: if they can't be loaded, the slip works without them. -->
    @if (slips(); as slips) {
      <h2 class="text-lg font-bold">Earlier slips</h2>
      <ul class="mt-2">
        @for (slip of slips; track slip.handle) {
          <li class="border-t border-dashed border-on-accent/40">
            <button
              type="button"
              class="-mx-2.5 grid w-[calc(100%+1.25rem)] cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-x-3 rounded-lg px-2.5 py-2.5 text-left -outline-offset-2 outline-on-accent hover:bg-on-accent/10 disabled:cursor-default disabled:hover:bg-transparent aria-pressed:bg-on-accent/10"
              [attr.aria-pressed]="sending.isTo(slip.handle)"
              [disabled]="sending.step().name !== 'form'"
              (click)="sending.payTo(slip.handle)"
            >
              <app-handle class="text-lg font-semibold break-words" [handle]="slip.handle" />
              <span class="text-lg font-semibold tabular-nums">{{ slip.amount | rupees }}</span>
              <span class="col-span-2 leading-snug">
                {{ slip.direction === 'IN' ? 'Paid you' : 'You paid' }},
                {{ slip.occurredAt | date: 'd MMM' : '+0530' }}
              </span>
            </button>
          </li>
        } @empty {
          <li class="text-lg">None yet. Ask a friend for their handle.</li>
        }
      </ul>
    }
  `,
})
export class EarlierSlips {
  protected readonly sending = inject(SendService);

  private readonly activity = httpResource<Page<Activity>>(() => ({
    url: '/api/v1/wallets/me/activity',
    params: { limit: 50 },
    headers: IN_BACKGROUND,
  }));

  protected readonly slips = computed(() => {
    if (!this.activity.hasValue()) {
      return undefined;
    }
    const slips = this.activity.value().items.flatMap((item) => {
      const handle = item.counterpartyHandle?.replace('@flowpay', '');
      return item.status === 'COMPLETED' && handle ? [{ ...item, handle }] : [];
    });
    // Newest first, so the first one with somebody is the last.
    return slips
      .filter(({ handle }, i) => slips.findIndex((other) => other.handle === handle) === i)
      .slice(0, MOST_SHOWN);
  });

  constructor() {
    inject(LiveChanges)
      .changes.pipe(takeUntilDestroyed())
      .subscribe(() => this.activity.reload());
  }
}
