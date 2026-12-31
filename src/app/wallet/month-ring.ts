import { Component, computed, input } from '@angular/core';
import { Money, Rupees, rupees } from '../shared/rupees';
import { MonthTotals } from './month-totals';

/** So that a very small part can still be seen. Of 100. */
const SMALLEST_PART = 3;
/** After each part, when there are two. Of 100. */
const GAP = 1;

/**
 * A month as a ring: how much of what moved came in and how much went out, with the net in the middle.
 * A ring only shows proportions, so the amounts stand beside it.
 */
@Component({
  selector: 'app-month-ring',
  imports: [Rupees],
  host: { class: 'flex flex-wrap items-center gap-x-6 gap-y-3' },
  template: `
    <svg
      viewBox="0 0 132 132"
      class="size-33 shrink-0"
      role="img"
      [attr.aria-label]="'Net ' + net()"
    >
      <g fill="none" stroke-width="12" transform="rotate(-90 66 66)">
        @let parts = this.parts();
        @if (!parts.in && !parts.out) {
          <circle cx="66" cy="66" r="58" class="stroke-on-accent/10" />
        }
        @if (parts.in) {
          <circle
            cx="66"
            cy="66"
            r="58"
            pathLength="100"
            class="ring-part stroke-received"
            [attr.stroke-dasharray]="parts.in + ' 100'"
          />
        }
        @if (parts.out) {
          <circle
            cx="66"
            cy="66"
            r="58"
            pathLength="100"
            class="ring-part stroke-on-accent"
            [attr.stroke-dasharray]="parts.out + ' 100'"
            [attr.stroke-dashoffset]="-parts.outStart"
          />
        }
      </g>
      <text x="66" y="59" text-anchor="middle" font-size="13" class="fill-on-accent/75">net</text>
      <text
        x="66"
        y="79"
        text-anchor="middle"
        class="font-bold"
        [class]="isPositive() ? 'fill-received' : 'fill-on-accent'"
        [attr.font-size]="netSize()"
      >
        {{ net() }}
      </text>
    </svg>

    <dl class="grid grid-cols-[auto_auto_auto] items-center gap-x-2.5 text-lg">
      <span class="size-3 rounded-sm bg-received" aria-hidden="true"></span>
      <dt>In</dt>
      <dd class="pl-4 text-right font-semibold tabular-nums">{{ totals().in | rupees }}</dd>
      <span class="size-3 rounded-sm bg-on-accent" aria-hidden="true"></span>
      <dt>Out</dt>
      <dd class="pl-4 text-right font-semibold tabular-nums">{{ totals().out | rupees }}</dd>
    </dl>
  `,
})
export class MonthRing {
  readonly totals = input.required<MonthTotals>();

  /** How long each part is, and where the second starts, of 100. Plain numbers are exact enough to draw with, never to show. */
  protected readonly parts = computed(() => {
    const moneyIn = Number(this.totals().in.amount);
    const moneyOut = Number(this.totals().out.amount);
    if (!moneyIn || !moneyOut) {
      return { in: moneyIn && 100, out: moneyOut && 100, outStart: 0 };
    }
    const share = (100 * moneyIn) / (moneyIn + moneyOut);
    const cameIn = Math.min(Math.max(share, SMALLEST_PART), 100 - SMALLEST_PART);
    return { in: cameIn - GAP, out: 100 - cameIn - GAP, outStart: cameIn };
  });

  protected readonly isPositive = computed(() => Number(this.totals().net.amount) > 0);
  protected readonly net = computed(() => signed(this.totals().net));
  /** A long amount still has to fit inside the ring. */
  protected readonly netSize = computed(() => Math.min(19, 165 / this.net().length));
}

/** With the same signs as the rows: `+₹873.00`, `−₹1,800.00`, `₹0.00`. */
function signed({ amount, currency }: Money): string {
  if (Number(amount) === 0) {
    return rupees({ amount, currency });
  }
  return amount.startsWith('-')
    ? '−' + rupees({ amount: amount.slice(1) as Money['amount'], currency })
    : '+' + rupees({ amount, currency });
}
