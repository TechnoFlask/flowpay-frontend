import { DatePipe } from '@angular/common';
import { Component, computed, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LoadFailed } from '../shared/load-failed';
import { Loading } from '../shared/loading';
import { DaybookDays } from './daybook-days';
import { Figure } from '../shared/figure';
import { followSummary } from './summary-service';

const RANGES = [7, 31];

/** The admins' page: FlowPay's own book, with a line for each day. They only read. */
@Component({
  selector: 'app-admin',
  imports: [DatePipe, DaybookDays, Figure, LoadFailed, Loading, RouterLink],
  host: { class: 'mx-auto block max-w-5xl py-8 sm:py-12' },
  template: `
    @let latest = book.summary();
    <article class="book">
      <header class="flex flex-wrap items-center gap-x-4 gap-y-6 px-2 pt-2 pb-7 sm:gap-x-6 sm:px-4">
        <span class="foil-seal" aria-hidden="true">₹</span>
        <div class="min-w-0 flex-1">
          <h1 class="text-4xl leading-none font-extrabold tracking-tight text-accent sm:text-5xl">
            Daybook
          </h1>
          <p class="mt-1.5 text-lg leading-snug">Everyone's money, day by day</p>
        </div>
        @if (latest.value; as summary) {
          <dl class="foil-plate">
            <div>
              <dt>Wallets opened</dt>
              <dd><app-figure [text]="summary.now.wallets.toLocaleString('en-IN')" /></dd>
            </div>
            <div>
              <dt>In {{ summary.days.at(-1)?.day | date: 'MMMM' }}</dt>
              <dd><app-figure [text]="summary.now.walletsThisMonth.toLocaleString('en-IN')" /></dd>
            </div>
          </dl>
        }
      </header>

      <div class="flex flex-wrap-reverse items-start justify-between gap-x-4">
        <nav aria-label="Days shown" class="month-tabs">
          @for (range of ranges; track range) {
            <a
              routerLink="."
              [queryParams]="{ days: range }"
              class="month-tab"
              [attr.aria-current]="range === shown() ? 'page' : null"
            >
              {{ range }} days
            </a>
          }
        </nav>
        @if (latest.value) {
          @if (latest.state === 'failed') {
            <p role="alert" class="px-2 pb-1.5">
              We couldn't refresh the daybook. This is how it was at
              {{ readAt() | date: 'h:mm a' : '+0530' }}.
              <button
                type="button"
                class="cursor-pointer font-semibold text-accent underline underline-offset-4 outline-accent"
                (click)="book.reload()"
              >
                Try again
              </button>
            </p>
          } @else {
            <p class="px-2 pb-1.5">As of {{ readAt() | date: 'h:mm a' : '+0530' }}</p>
          }
        }
      </div>

      @if (latest.value; as summary) {
        <div class="book-pages">
          @for (range of [shown()]; track range) {
            <app-daybook-days
              [animate.enter]="turn() === 'shorter' ? 'page-turns-back' : ''"
              [animate.leave]="turn() === 'longer' ? 'page-turns-away' : 'page-stays'"
              [days]="summary.days.slice(-range)"
            />
          }
        </div>
      } @else if (latest.state === 'failed') {
        <app-load-failed
          what="the daybook"
          [traceId]="latest.traceId"
          [retrying]="latest.loading"
          (retry)="book.reload()"
        />
      } @else {
        <div class="book-pages">
          <div class="passbook p-5"><app-loading class="h-96" /></div>
        </div>
      }
    </article>
  `,
})
export class Admin {
  /** From the address, so that a reload and the Back button keep it. */
  readonly days = input<string>();

  protected readonly ranges = RANGES;
  /** Read once for every range: the shorter one is the end of the longer. */
  protected readonly book = followSummary(Math.max(...RANGES));

  /** Anything else in the address means the first. */
  protected readonly shown = computed(
    () => RANGES.find((range) => String(range) === this.days()) ?? RANGES[0],
  );
  /** Which way the page turns: the shorter one lies on top. */
  protected readonly turn = linkedSignal<number, 'longer' | 'shorter' | undefined>({
    source: this.shown,
    computation: (now, before) => before && (now > before.source ? 'longer' : 'shorter'),
  });

  private readonly summary = computed(() => this.book.summary().value);
  /** When the numbers on the page came in. */
  protected readonly readAt = computed(() => this.summary() && new Date());
}
