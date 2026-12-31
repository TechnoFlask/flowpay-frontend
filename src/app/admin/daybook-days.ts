import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { Money, rupees } from '../shared/rupees';
import { Figure } from './figure';
import { Day, Total } from './summary-service';

/** A page of the daybook: a line for each day, and what they add up to. */
@Component({
  selector: 'app-daybook-days',
  imports: [DatePipe, Figure],
  host: { class: 'block' },
  template: `
    <div class="passbook">
      <table class="w-full table-fixed text-left">
        <thead class="bg-on-accent/5 text-sm">
          <tr>
            <th scope="col" class="w-13 py-1.5 text-center sm:w-17">Date</th>
            <th scope="col" class="px-2 py-1.5 sm:px-3">Added by card</th>
            <th scope="col" class="px-2 py-1.5 sm:px-3">Sent</th>
          </tr>
        </thead>
        <tbody>
          @for (line of lines(); track line.day) {
            <tr class="border-t border-on-accent/20 align-top">
              <th
                scope="row"
                class="border-r-2 border-danger/40 py-3 text-center text-sm leading-tight"
              >
                <span class="block text-2xl leading-none font-bold">
                  {{ line.day | date: 'd' }}
                </span>
                {{ line.day | date: 'MMM' }}
                @if (line.partial) {
                  <span class="block font-normal">so far</span>
                }
              </th>
              @for (cell of line.cells; track $index) {
                <td class="px-2 py-3 sm:px-3">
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
          }
        </tbody>
        <tfoot>
          <tr class="border-t-4 border-double border-on-accent align-top">
            <th scope="row" class="py-3 text-center text-sm">Total</th>
            @for (total of totals(); track $index) {
              <td class="px-2 py-3 leading-snug font-bold sm:px-3 sm:text-lg">
                <app-figure [text]="total" />
              </td>
            }
          </tr>
        </tfoot>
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
    return this.days()
      .toReversed()
      .map(({ day, partial, payIns, transfers }) => ({
        day,
        partial,
        cells: [entry(payIns, 'top-up', largest), entry(transfers, 'payment', largest)],
      }));
  });

  protected readonly totals = computed(() => [
    addUp(this.days().flatMap(({ payIns }) => payIns)),
    addUp(this.days().flatMap(({ transfers }) => transfers)),
  ]);
}

/** No count: nothing happened. `share` is how long the bar is, of 100: only to draw with. */
function entry([total]: Total[], what: string, largest: number) {
  if (!total) {
    return { amount: 'Nothing', count: '', share: 0 };
  }
  const { currency, sum, count } = total;
  return {
    amount: rupees({ amount: sum, currency }),
    count: `${count.toLocaleString('en-IN')} ${what}${count === 1 ? '' : 's'}`,
    share: (100 * Number(sum)) / largest,
  };
}

/** In paise, as whole numbers, because adding up decimals isn't exact. */
function addUp(totals: Total[]): string {
  const paise = totals.reduce((all, { sum }) => all + BigInt(sum.replace('.', '')), 0n);
  const digits = String(paise).padStart(3, '0');
  const amount = `${digits.slice(0, -2)}.${digits.slice(-2)}` as Money['amount'];
  return rupees({ amount, currency: 'INR' });
}
