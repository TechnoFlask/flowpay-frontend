import { httpResource } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LiveChanges } from '../core/live-changes';
import { IN_BACKGROUND } from '../core/login-interceptor';
import { Handle } from '../shared/handle';
import { SendService } from './send-service';

const MOST_SHOWN = 5;

/** The part of an Activity page that this list needs. */
interface Activity {
  items: { status: string; counterpartyHandle: string | null }[];
}

/** Who this Customer last paid or was paid by. One tap writes their handle on the slip. */
@Component({
  selector: 'app-send-people',
  imports: [Handle],
  host: { class: 'block' },
  template: `
    <!-- Only a help: if it can't be loaded, the slip works without it. -->
    @if (people(); as people) {
      <h2 class="text-lg opacity-70">Paid before, or paid you</h2>
      <ul class="mt-2 -ml-4">
        @for (handle of people; track handle) {
          <li>
            <button
              type="button"
              class="w-full cursor-pointer rounded-xl px-4 py-2.5 text-left text-xl outline-accent hover:bg-on-panel/10 disabled:cursor-default disabled:hover:bg-transparent"
              [disabled]="sending.step().name !== 'form'"
              (click)="sending.payTo(handle)"
            >
              <app-handle [handle]="handle" />
            </button>
          </li>
        } @empty {
          <li class="px-4 text-lg">Nobody yet. Ask a friend for their handle.</li>
        }
      </ul>
    }
  `,
})
export class SendPeople {
  protected readonly sending = inject(SendService);

  private readonly activity = httpResource<Activity>(() => ({
    url: '/api/v1/wallets/me/activity',
    params: { limit: 50 },
    headers: IN_BACKGROUND,
  }));

  protected readonly people = computed(() => {
    if (!this.activity.hasValue()) {
      return undefined;
    }
    const handles = this.activity
      .value()
      .items.filter(({ status }) => status === 'COMPLETED')
      .flatMap(({ counterpartyHandle }) => counterpartyHandle?.replace('@flowpay', '') ?? []);
    return [...new Set(handles)].slice(0, MOST_SHOWN);
  });

  constructor() {
    inject(LiveChanges)
      .changes.pipe(takeUntilDestroyed())
      .subscribe(() => this.activity.reload());
  }
}
