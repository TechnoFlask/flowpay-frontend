import { Component, computed, inject, input, output } from '@angular/core';
import { AMOUNT } from '../shared/amount-field';
import { fromPaise, paise } from '../shared/rupees';
import { mostToAdd } from '../wallet/most-allowed';
import { WalletService } from '../wallet/wallet-service';

const NOTES = [
  { value: 100, look: 'bg-note-100 -rotate-2' },
  { value: 500, look: 'bg-note-500 rotate-1' },
  { value: 1000, look: 'bg-note-1000 -rotate-1' },
];

/** Notes to pay in: each tap puts one more on top of the amount. */
@Component({
  selector: 'app-banknotes',
  host: { class: 'block', role: 'group', 'aria-label': 'Add to the amount' },
  template: `
    <div class="grid grid-cols-3 gap-3 sm:gap-4">
      @for (note of notes(); track note.value) {
        <button
          type="button"
          class="banknote"
          [class]="note.look"
          [disabled]="!note.fits"
          [attr.aria-label]="'Add ₹' + note.value"
          (click)="amountChange.emit(note.total)"
        >
          ₹{{ note.value }}
        </button>
      }
    </div>
    <div class="mt-4 flex items-center justify-between gap-4 text-lg">
      <p class="opacity-70">Tap to add up</p>
      <button
        type="button"
        class="cursor-pointer font-medium underline underline-offset-4 outline-on-accent"
        [class.invisible]="!amount()"
        (click)="amountChange.emit('')"
      >
        Clear
      </button>
    </div>
  `,
})
export class Banknotes {
  /** As it was typed. */
  readonly amount = input.required<string>();
  readonly amountChange = output<string>();

  private readonly wallet = inject(WalletService).wallet;

  protected readonly notes = computed(() => {
    const amount = this.amount();
    const soFar = AMOUNT.test(amount) ? paise({ amount: amount.trim() }) : 0n;
    const wallet = this.wallet().value;
    return NOTES.map((note) => {
      const total = soFar + BigInt(note.value) * 100n;
      return {
        ...note,
        total: fromPaise(total).amount.replace('.00', ''),
        // Without the limits, the backend decides alone.
        fits: !wallet || total <= paise(mostToAdd(wallet).most),
      };
    });
  });
}
