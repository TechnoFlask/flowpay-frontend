import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LoadFailed } from '../shared/load-failed';
import { Loading } from '../shared/loading';
import { followActivity } from '../wallet/activity-service';
import { Passbook } from '../wallet/passbook';

/** Every movement of the Customer's money, a page at a time. */
@Component({
  selector: 'app-activity',
  imports: [LoadFailed, Loading, Passbook, RouterLink],
  host: { class: 'mx-auto block max-w-2xl py-8 sm:py-12' },
  template: `
    @let activity = followed.activity();

    <h1 class="mb-6 text-3xl font-bold tracking-tight sm:text-4xl">Passbook</h1>

    @if (activity.value; as page) {
      <app-passbook [activity]="page.items" />
      @if (activity.state === 'failed') {
        <p role="alert" class="mt-4 rounded-xl bg-card px-5 py-4">
          We couldn't refresh your passbook, so something may be missing.
          <button
            type="button"
            class="cursor-pointer font-semibold underline underline-offset-4"
            (click)="followed.reload()"
          >
            Try again
          </button>
        </p>
      }
      <div class="mt-6 flex flex-wrap gap-3">
        @if (page.nextCursor && activity.state !== 'failed') {
          <button
            type="button"
            class="cursor-pointer rounded-xl bg-button px-6 py-3 text-lg font-semibold text-on-button hover:opacity-90 disabled:cursor-default disabled:opacity-60"
            [disabled]="followed.isLoadingMore()"
            (click)="pages.set(pages() + 1)"
          >
            {{ followed.isLoadingMore() ? 'One moment…' : 'Show more' }}
          </button>
        }
        <a
          routerLink="/"
          class="rounded-xl bg-card px-6 py-3 text-lg font-semibold hover:opacity-90"
        >
          Back home
        </a>
      </div>
    } @else if (activity.state === 'failed') {
      <app-load-failed
        what="your passbook"
        [traceId]="activity.traceId"
        [retrying]="activity.loading"
        (retry)="followed.reload()"
      />
    } @else {
      <app-loading class="h-96" />
    }
  `,
})
export class ActivityPage {
  protected readonly pages = signal(1);
  protected readonly followed = followActivity(this.pages);
}
