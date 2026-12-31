import { DatePipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';
import { LoadFailed } from '../shared/load-failed';
import { Loading } from '../shared/loading';
import { followActivity } from '../wallet/activity-service';
import { MonthRing } from '../wallet/month-ring';
import { FollowedMonthTotals, MonthTotals } from '../wallet/month-totals';
import { Passbook } from '../wallet/passbook';

/** One month of the passbook: its ring, and its movements a page at a time. */
@Component({
  selector: 'app-activity-month',
  imports: [DatePipe, LoadFailed, Loading, MonthRing, Passbook],
  host: { class: 'block' },
  template: `
    @let activity = followed.activity();

    @if (activity.value; as page) {
      <app-passbook
        [activity]="page.items"
        [whenEmpty]="'No money moved in ' + (month() | date: 'MMMM y') + '.'"
      >
        <header class="flex flex-wrap items-center gap-x-10 gap-y-4 px-5 py-6 sm:px-7">
          <h2 class="text-3xl leading-none font-extrabold tracking-tight sm:w-46 sm:text-4xl">
            {{ month() | date: 'MMMM' }}
            <span class="block text-xl font-medium">{{ month() | date: 'y' }}</span>
          </h2>
          @if (totals(); as totals) {
            <app-month-ring [totals]="totals" />
          }
        </header>
        @if (page.items.length) {
          <div class="passbook-columns" aria-hidden="true">
            <span class="text-center">Date</span>
            <span class="flex pr-9 pl-3.5 sm:pr-11">
              <span class="mr-auto">Details</span>
              <span class="@3xl:hidden">Amount</span>
              <span class="hidden w-38 text-right @3xl:block">Paid out</span>
              <span class="hidden w-38 text-right @3xl:block">Paid in</span>
            </span>
          </div>
        }

        @if (
          page.items.length || activity.state === 'failed' || months().totals().state === 'failed'
        ) {
          <footer
            foot
            class="flex min-h-16 items-center justify-center border-t border-on-accent/20 p-4"
          >
            @if (activity.state === 'failed' || months().totals().state === 'failed') {
              <p role="alert" class="text-lg">
                We couldn't refresh your passbook, so something may be missing.
                <button
                  type="button"
                  class="cursor-pointer font-semibold underline underline-offset-4 outline-on-accent"
                  (click)="reload()"
                >
                  Try again
                </button>
              </p>
            } @else if (page.nextCursor) {
              <button
                type="button"
                class="slip-button"
                [disabled]="followed.isLoadingMore()"
                (click)="pages.set(pages() + 1)"
              >
                {{ followed.isLoadingMore() ? 'One moment…' : 'Show more' }}
              </button>
            } @else {
              <p class="text-on-accent/75">That's all of {{ month() | date: 'MMMM' }}.</p>
            }
          </footer>
        }
      </app-passbook>
    } @else if (activity.state === 'failed') {
      <app-load-failed
        what="your passbook"
        [traceId]="activity.traceId"
        [retrying]="activity.loading"
        (retry)="reload()"
      />
    } @else {
      <div class="passbook px-5 py-6 sm:px-7">
        <h2 class="text-3xl leading-none font-extrabold tracking-tight sm:text-4xl">
          {{ month() | date: 'MMMM' }}
          <span class="block text-xl font-medium">{{ month() | date: 'y' }}</span>
        </h2>
        <app-loading class="mt-6 h-96" />
      </div>
    }
  `,
})
export class ActivityMonth {
  /** `2026-03`. Each month gets a component of its own, so one never shows another's rows. */
  readonly month = input.required<string>();
  /** Of every month: the page loads them once, however many months are looked at. */
  readonly months = input.required<FollowedMonthTotals>();

  protected readonly pages = signal(1);
  protected readonly followed = followActivity(this.pages, this.month);

  /** The backend leaves out a month in which nothing moved: one with only refusals, say. */
  protected readonly totals = computed<MonthTotals | undefined>(() => {
    const month = this.month();
    const nothing = { amount: '0.00', currency: 'INR' } as const;
    const known = this.months().totals().value?.months;
    return (
      known &&
      (known.find((totals) => totals.month === month) ?? {
        month,
        in: nothing,
        out: nothing,
        net: nothing,
      })
    );
  });

  protected reload(): void {
    this.followed.reload();
    this.months().reload();
  }
}
