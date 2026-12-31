import { DatePipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';
import { Who } from './who';
import { justPrinted } from '../shared/just-printed';
import { Rupees } from '../shared/rupees';
import { Activity } from './activity-service';
import { PassbookSlip } from './passbook-slip';

const DATE_IN_INDIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });

/** `2026-12-31`. The passbook keeps one clock, India's, as the backend does for where a month starts. */
export function dayInIndia(instant: string | Date): string {
  return DATE_IN_INDIA.format(new Date(instant));
}

/**
 * Movements of money, written like a bank passbook: dates in the margin, amounts on the right, and a
 * rubber stamp on whatever didn't simply go through. Where there is room, money out and money in have a
 * column each. Every row unfolds a slip with the rest. In a page that limits its height, the rows scroll.
 */
@Component({
  selector: 'app-passbook',
  imports: [DatePipe, PassbookSlip, Rupees, Who],
  host: { class: 'passbook' },
  template: `
    <ng-content />

    <div #rows class="passbook-rows">
      @for (day of days(); track day.date) {
        <section
          class="money-columns grid grid-cols-[3.75rem_minmax(0,1fr)] border-on-accent/20 not-first:border-t"
        >
          <h3 class="sticky top-0 self-start py-3.5 text-center text-sm leading-tight">
            <span class="block text-2xl leading-none font-bold">{{ day.date | date: 'd' }}</span>
            {{ day.date | date: (isThisYear(day.date) ? 'MMM' : 'MMM y') }}
          </h3>
          <ul class="divide-y divide-on-accent/20 border-l-2 border-danger/40">
            @for (entry of day.entries; track entry.movement.id) {
              <li #row [class.just-printed]="justPrinted().has(entry.movement.id)">
                @let id = entry.movement.id;
                @let isOpen = slips().get(id) ?? false;
                <button
                  type="button"
                  [attr.aria-expanded]="isOpen"
                  (click)="toggle(id)"
                  class="grid min-h-17 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_auto] content-center items-center gap-x-3 py-2.5 pr-3 pl-3.5 text-left -outline-offset-2 outline-on-accent hover:bg-on-accent/5 sm:pr-5"
                >
                  <span class="min-w-0">
                    <span class="flex flex-wrap items-center gap-x-3 gap-y-1 text-lg leading-snug">
                      @if (entry.handle) {
                        <app-who class="min-w-0 font-semibold" [handle]="entry.handle" />
                      } @else {
                        <span class="font-semibold">{{ entry.title }}</span>
                      }
                      @if (entry.stamp; as stamp) {
                        <span class="stamp" [class]="stamp.look">{{ stamp.text }}</span>
                      }
                    </span>
                    @if (entry.text) {
                      <span class="block leading-snug text-on-accent/75">{{ entry.text }}</span>
                    }
                  </span>
                  <span
                    class="text-xl font-bold tabular-nums @lg:row-span-2"
                    [class.@3xl:mr-38]="entry.sign === '−'"
                    [class.text-received]="entry.moved && entry.sign === '+'"
                    [class.text-on-accent/70]="!entry.moved"
                    [class.line-through]="entry.movement.status === 'DECLINED'"
                  >
                    <span class="@3xl:sr-only">{{ entry.moved ? entry.sign : '' }}</span>{{
                      entry.movement.amount | rupees
                    }}
                  </span>
                  <span class="fold-mark @lg:row-span-2" aria-hidden="true"></span>
                  @if (entry.movement.note; as note) {
                    <!-- Under the amount too, where the page is too narrow for both side by side. -->
                    <span
                      class="col-span-3 leading-snug break-words text-on-accent/75 @lg:col-span-1 @lg:col-start-1"
                      >“{{ note }}”</span
                    >
                  }
                </button>
                <div
                  class="feed"
                  [attr.inert]="isOpen ? null : ''"
                  (transitionend)="scrollTo(row, rows)"
                >
                  <div>
                    <div class="flow-root">
                      @if (slips().has(id)) {
                        <app-passbook-slip
                          class="mr-3 mb-4 ml-3.5 max-w-lg"
                          [movement]="entry.movement"
                        />
                      }
                    </div>
                  </div>
                </div>
              </li>
            }
          </ul>
        </section>
      } @empty {
        <p class="px-5 py-8 text-lg">
          {{ whenEmpty() }}
        </p>
      }
      <div class="blank-lines" aria-hidden="true"></div>
    </div>

    <ng-content select="[foot]" />
  `,
})
export class Passbook {
  /** Newest first. */
  readonly activity = input.required<Activity[]>();

  readonly whenEmpty = input(
    'Nothing here yet. Money you add, send or receive is written down here.',
  );

  protected readonly days = computed(() => byDay(this.activity()));

  protected readonly justPrinted = justPrinted(this.activity);

  /** Every row that was ever unfolded, and whether it still is: folding it again keeps its slip. */
  protected readonly slips = signal<ReadonlyMap<string, boolean>>(new Map());

  /** A slip can unfold below the edge of rows that scroll. Its row stays in sight, however long it is. */
  protected scrollTo(row: HTMLElement, rows: HTMLElement): void {
    const edge = rows.getBoundingClientRect();
    const { top, bottom } = row.getBoundingClientRect();
    const hidden = Math.min(bottom - edge.bottom, top - edge.top);
    if (hidden > 0) {
      rows.scrollBy({ top: hidden });
    }
  }

  protected toggle(id: string): void {
    this.slips.update((slips) => new Map(slips).set(id, !slips.get(id)));
  }

  protected isThisYear(date: string): boolean {
    return date.slice(0, 4) === dayInIndia(new Date()).slice(0, 4);
  }
}

interface Entry {
  movement: Activity;
  /** Who it was with, or else what it was. */
  handle?: string;
  title?: string;
  text?: string;
  stamp?: { text: string; look: string };
  sign: '+' | '−';
  /** Whether it changed the balance. */
  moved: boolean;
}

function byDay(activity: Activity[]): { date: string; entries: Entry[] }[] {
  const days = Map.groupBy(activity, ({ occurredAt }) => dayInIndia(occurredAt));
  return [...days].map(([date, movements]) => ({ date, entries: movements.map(entryOf) }));
}

function entryOf(movement: Activity): Entry {
  const { status, direction } = movement;
  return {
    movement,
    sign: direction === 'IN' ? '+' : '−',
    moved: status !== 'PENDING' && status !== 'DECLINED',
    ...wording(movement),
  };
}

const DECLINED = { text: 'Declined', look: 'text-danger' };
const NOT_FINISHED = { text: 'Not finished', look: 'text-on-accent border-dashed' };
const ON_HOLD = { text: 'On hold', look: 'text-thing' };

function wording(movement: Activity): Partial<Entry> {
  const { kind, direction, status, declineReason, note } = movement;
  switch (kind) {
    case 'TRANSFER': {
      const handle = movement.counterpartyHandle?.split('@')[0];
      if (status === 'DECLINED') {
        return { handle, text: reason(declineReason), stamp: DECLINED };
      }
      return { handle, text: note ? undefined : direction === 'IN' ? 'Paid you' : 'You paid' };
    }
    case 'FUNDING':
      switch (status) {
        case 'PENDING':
          return { title: 'Adding by card', stamp: NOT_FINISHED };
        case 'DECLINED':
          return {
            title: 'Adding by card',
            text: reason(declineReason),
            stamp: DECLINED,
          };
        default:
          return { title: 'Added by card' };
      }
    case 'DISPUTE_HOLD':
      return { title: 'Card payment in dispute', ...disputeWording(movement) };
  }
}

function disputeWording({ status }: Activity): Partial<Entry> {
  switch (status) {
    case 'HELD':
      return { text: 'Until the bank decides', stamp: ON_HOLD };
    case 'RELEASED':
      return { text: 'Held until the bank decided' };
    case 'LOST':
      return { text: 'The bank gave it back to the card' };
    default:
      return { text: 'Decided for you, so the money is back' };
  }
}

function reason(code: Activity['declineReason']): string {
  switch (code) {
    case 'WALLET_INSUFFICIENT_MAIN_BALANCE':
      return "You didn't have enough money";
    case 'WALLET_TRANSFER_MAXIMUM_EXCEEDED':
      return 'More than you can send at a time';
    case 'WALLET_OUTFLOW_LIMIT_EXCEEDED':
      return 'More than you can send in 24 hours';
    case 'WALLET_RECIPIENT_CANNOT_RECEIVE':
      return "They couldn't receive it";
    case 'WALLET_FUNDING_MAXIMUM_EXCEEDED':
      return 'More than you can add at a time';
    case 'WALLET_FUNDING_LIMIT_EXCEEDED':
      return 'More than you can add in 24 hours';
    case 'WALLET_BALANCE_CAP_EXCEEDED':
      return "Your wallet couldn't hold that much";
    case 'WALLET_NOT_OPEN':
    case 'WALLET_SENDER_NOT_OPEN':
      return "Your wallet wasn't open";
    default:
      return 'Something went wrong on our side';
  }
}
