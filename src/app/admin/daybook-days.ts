import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  input,
  viewChild,
} from '@angular/core';
import { fromPaise, paise, rupees } from '../shared/rupees';
import { Figure } from '../shared/figure';
import { Day, Total } from './summary-service';

/** As long as `row-leaves` in styles.css. */
const ROLL = { duration: 600, easing: 'ease-in-out' };

/**
 * The daybook lying open: money added on the left page and money sent on the right, each with its total
 * on top and a line for each day. Without the room for two pages, it is one, with a single date column.
 * For more days it rolls out further, and for fewer it rolls back up.
 */
@Component({
  selector: 'app-daybook-days',
  imports: [DatePipe, Figure, NgTemplateOutlet],
  host: { class: 'block' },
  template: `
    <div #paper class="passbook">
      <table class="open-ledger w-full table-fixed text-left">
        <thead>
          <tr class="bg-on-accent/5 text-sm">
            <th scope="col" class="w-13 py-1.5 text-center sm:w-17">Date</th>
            <th scope="col" class="px-2 py-1.5 sm:px-4">Added by card</th>
            <td class="right-page w-17 py-1.5 text-center font-bold" aria-hidden="true">Date</td>
            <th scope="col" class="px-2 py-1.5 sm:px-4">Sent</th>
          </tr>
          <tr class="border-b-4 border-double border-on-accent align-top">
            <th scope="row" class="py-4 text-center text-sm">Total</th>
            @for (total of totals(); track $index) {
              @if ($last) {
                <td class="right-page py-4 text-center text-sm font-bold" aria-hidden="true">
                  Total
                </td>
              }
              <td class="px-2 py-3 sm:px-4">
                <app-figure
                  class="text-xl leading-tight font-bold tracking-tight sm:text-4xl"
                  [text]="total.amount"
                />
                <span class="text-on-accent/75">{{ total.count }}</span>
              </td>
            }
          </tr>
        </thead>
        <tbody #rows>
          @for (line of lines(); track line.day) {
            <tr
              animate.leave="row-leaves"
              class="align-top not-first:border-t not-first:border-on-accent/20"
            >
              <th scope="row" class="ledger-date">
                <ng-container [ngTemplateOutlet]="date" />
              </th>
              @for (cell of line.cells; track $index) {
                @if ($last) {
                  <td class="ledger-date right-page" aria-hidden="true">
                    <ng-container [ngTemplateOutlet]="date" />
                  </td>
                }
                <td class="px-2 py-3 sm:px-4" [class.@3xl:pr-12]="$first">
                  <span class="flex flex-wrap items-baseline justify-between gap-x-2">
                    <app-figure
                      [class]="
                        cell.count ? 'leading-snug font-bold sm:text-lg' : 'text-on-accent/70'
                      "
                      [text]="cell.amount"
                    />
                    <span class="text-on-accent/75">{{ cell.count }}</span>
                  </span>
                  @if (cell.count) {
                    <span
                      class="ink-bar"
                      [class]="$first ? 'bg-received' : 'bg-on-accent'"
                      [style.width.%]="cell.share"
                    ></span>
                  }
                </td>
              }
            </tr>

            <ng-template #date>
              @if (line.since; as since) {
                @if (since.slice(0, 7) === line.day.slice(0, 7)) {
                  <span class="block text-lg leading-none font-bold whitespace-nowrap">
                    {{ since | date: 'd' }}–{{ line.day | date: 'd' }}
                  </span>
                  {{ line.day | date: 'MMM' }}
                } @else {
                  {{ since | date: 'd MMM' }} – {{ line.day | date: 'd MMM' }}
                }
              } @else {
                <span class="block text-2xl leading-none font-bold">
                  {{ line.day | date: 'd' }}
                </span>
                {{ line.day | date: 'MMM' }}
              }
              @if (line.partial) {
                <span class="block font-normal">so far</span>
              }
            </ng-template>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class DaybookDays {
  /** Oldest first, as the backend sends them. */
  readonly days = input.required<Day[]>();

  /** Newest first, as in the passbook. */
  protected readonly lines = computed(() => {
    const sums = this.days().flatMap(({ payIns, transfers }) => [...payIns, ...transfers]);
    const largest = Math.max(...sums.map(({ sum }) => Number(sum)));
    return foldQuietDays(this.days().toReversed()).map((days) => {
      const [{ day, partial, payIns, transfers }] = days;
      const quiet = days.length > 1 ? `${days.length} quiet days` : 'Nothing';
      return {
        day,
        /** The first of several quiet days on one line. */
        since: days.length > 1 ? days.at(-1)!.day : undefined,
        partial,
        cells: [
          entry(payIns, 'top-up', largest, quiet),
          entry(transfers, 'payment', largest, quiet),
        ],
      };
    });
  });

  protected readonly totals = computed(() => [
    addUp(
      this.days().flatMap(({ payIns }) => payIns),
      'top-up',
    ),
    addUp(
      this.days().flatMap(({ transfers }) => transfers),
      'payment',
    ),
  ]);

  private readonly paper = viewChild.required<ElementRef<HTMLElement>>('paper');
  private readonly rows = viewChild.required<ElementRef<HTMLTableSectionElement>>('rows');
  private linesBefore = 0;

  constructor() {
    afterRenderEffect(() => {
      const before = this.linesBefore;
      const now = (this.linesBefore = this.lines().length);
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (before && before !== now && !calm) {
        // Rows that leave are still there, at the end.
        const height = [this.heightOf(before), this.heightOf(now)];
        this.paper().nativeElement.animate({ height }, ROLL);
      }
    });
  }

  /** From the top of the page to the end of this many lines. */
  private heightOf(lines: number): string {
    const last = this.rows().nativeElement.rows[lines - 1];
    return `${last.offsetTop + last.offsetHeight}px`;
  }
}

/** Days in a row when nothing happened go together. Not today, which isn't over. */
function foldQuietDays(days: Day[]): Day[][] {
  const isQuiet = (day: Day) => !day.partial && !day.payIns.length && !day.transfers.length;
  const lines: Day[][] = [];
  for (const day of days) {
    const before = lines.at(-1);
    if (before && isQuiet(before[0]) && isQuiet(day)) {
      before.push(day);
    } else {
      lines.push([day]);
    }
  }
  return lines;
}

/** No count: nothing happened. `share` is how long the bar is, of 100: only to draw with. */
function entry([total]: Total[], what: string, largest: number, whenNothing: string) {
  if (!total) {
    return { amount: whenNothing, count: '', share: 0 };
  }
  const { currency, sum, count } = total;
  return {
    amount: rupees({ amount: sum, currency }),
    count: howMany(count, what),
    share: (100 * Number(sum)) / largest,
  };
}

function addUp(totals: Total[], what: string) {
  const sum = totals.reduce((all, { sum }) => all + paise({ amount: sum }), 0n);
  const count = totals.reduce((all, { count }) => all + count, 0);
  return { amount: rupees(fromPaise(sum)), count: howMany(count, what) };
}

function howMany(count: number, what: string): string {
  return `${count.toLocaleString('en-IN')} ${what}${count === 1 ? '' : 's'}`;
}
