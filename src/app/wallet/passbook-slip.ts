import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Money, Rupees } from '../shared/rupees';
import { Activity } from './activity-service';

/** What only the Transfer itself knows. The list leaves it out. */
interface TransferDetails {
  note: string | null;
  /** The sender's own limit that this went over, as it was then. */
  limitValue: Money | null;
}

/** Tucked into the passbook under a row: what the row has no room for. Loads only once it exists. */
@Component({
  selector: 'app-passbook-slip',
  imports: [DatePipe, RouterLink, Rupees],
  host: { class: 'torn block bg-on-panel px-4 pt-3.5 pb-6 text-on-accent' },
  template: `
    @let movement = this.movement();

    @if (movement.kind === 'TRANSFER') {
      @if (transfer.hasValue()) {
        @let details = transfer.value();
        <p class="text-lg break-words">
          {{ details.note ? '“' + details.note + '”' : 'No note with this one.' }}
        </p>
        @if (details.limitValue; as limit) {
          <p>
            The most you could send was {{ limit | rupees }}
            {{ isDailyLimit() ? 'in any 24 hours' : 'at a time' }}.
          </p>
        }
      } @else if (transfer.error()) {
        <p role="alert">
          We couldn't load the note.
          <button
            type="button"
            class="cursor-pointer font-semibold underline underline-offset-4"
            (click)="transfer.reload()"
          >
            Try again
          </button>
        </p>
      } @else {
        <p role="status" class="text-lg opacity-70">One moment…</p>
      }
    } @else if (movement.status === 'PENDING' || movement.status === 'DECLINED') {
      <a
        [routerLink]="['/top-ups', id()]"
        class="text-lg font-semibold underline underline-offset-4 outline-on-accent"
      >
        See where it stands
      </a>
    }

    <p class="mt-2 text-on-accent/75">
      {{ movement.occurredAt | date: 'd MMMM y, h:mm a' : '+0530' }}
    </p>
    <p class="text-sm break-all text-on-accent/75">
      {{ movement.kind === 'TRANSFER' ? 'Payment' : 'Top-up' }} id
      <span class="select-all">{{ id() }}</span>
    </p>
  `,
})
export class PassbookSlip {
  readonly movement = input.required<Activity>();

  /** A dispute has no page or id of its own to show, only its Top-up's. */
  protected readonly id = computed(() => this.movement().fundingId ?? this.movement().id);
  protected readonly isDailyLimit = computed(
    () => this.movement().declineReason === 'WALLET_OUTFLOW_LIMIT_EXCEEDED',
  );

  /** On its own, so that a refreshed list, with the same movement in it, doesn't load this again. */
  private readonly address = computed(() =>
    this.movement().kind === 'TRANSFER' ? `/api/v1/transfers/${this.id()}` : undefined,
  );
  /** Not in the background: opening a slip is a sign of someone being there. */
  protected readonly transfer = httpResource<TransferDetails>(() => this.address());
}
