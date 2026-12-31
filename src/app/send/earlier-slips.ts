import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ContactService, matches } from '../wallet/contact-service';
import { Who } from '../wallet/who';
import { LiveChanges } from '../core/live-changes';
import { IN_BACKGROUND } from '../core/login-interceptor';
import { Page } from '../core/pages';
import { Rupees } from '../shared/rupees';
import { Activity } from '../wallet/activity-service';
import { SendService } from './send-service';

const MOST_SHOWN = 4;

/** One tap writes them on the slip. */
interface Stub {
  handle: string;
  /** The last payment with them, if it wasn't long ago. */
  last?: Activity;
}

/** The stubs of earlier payments, the last one with each person, and a search through everyone with a name. */
@Component({
  selector: 'app-earlier-slips',
  imports: [DatePipe, RouterLink, Rupees, Who],
  host: { class: 'block' },
  template: `
    <!-- Only a help: if they can't be loaded, the slip works without them. -->
    @if (slips() || contacts.people().length) {
      <div class="slip-line">
        <input
          #find
          id="find-someone"
          type="search"
          class="slip-input inked text-2xl"
          placeholder="Find someone"
          aria-label="Find someone you have paid or named"
          autocomplete="off"
          enterkeyhint="search"
          [disabled]="!isWriting()"
          [value]="text()"
          (input)="text.set(find.value)"
          (keydown.enter)="$event.preventDefault(); payTheOnlyOne()"
        />
      </div>
      <h2 class="mt-5 text-lg font-bold" role="status">{{ title() }}</h2>
      <ul class="mt-2">
        @for (stub of shown(); track stub.handle) {
          <li class="border-t border-dashed border-on-accent/40">
            <button
              type="button"
              class="-mx-2.5 grid w-[calc(100%+1.25rem)] cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-x-3 rounded-lg px-2.5 py-2.5 text-left -outline-offset-2 outline-on-accent hover:bg-on-accent/10 disabled:cursor-default disabled:hover:bg-transparent aria-pressed:bg-on-accent/10"
              [attr.aria-pressed]="sending.isTo(stub.handle)"
              [disabled]="!isWriting()"
              (click)="sending.payTo(stub.handle)"
            >
              <app-who class="text-lg font-semibold" [handle]="stub.handle" />
              @if (stub.last; as last) {
                <span class="text-lg font-semibold tabular-nums">{{ last.amount | rupees }}</span>
                <span class="col-span-2 leading-snug">
                  {{ last.direction === 'IN' ? 'Paid you' : 'You paid' }},
                  {{ last.occurredAt | date: 'd MMM' : '+0530' }}
                </span>
              }
            </button>
          </li>
        } @empty {
          <li class="text-lg">{{ whenNobody() }}</li>
        }
      </ul>
      <a routerLink="/people" class="ink-link mt-4 inline-block">Open your address book</a>
    }
  `,
})
export class EarlierSlips {
  protected readonly sending = inject(SendService);
  protected readonly contacts = inject(ContactService);

  private readonly activity = httpResource<Page<Activity>>(() => ({
    url: '/api/v1/wallets/me/activity',
    params: { limit: 50 },
    headers: IN_BACKGROUND,
  }));

  /** The last payment with each person, the newest first. */
  protected readonly slips = computed<Stub[] | undefined>(() => {
    if (!this.activity.hasValue()) {
      return undefined;
    }
    const slips = this.activity.value().items.flatMap((last) => {
      const handle = last.counterpartyHandle?.replace('@flowpay', '');
      return last.status === 'COMPLETED' && handle ? [{ handle, last }] : [];
    });
    return slips.filter(
      ({ handle }, i) => slips.findIndex((other) => other.handle === handle) === i,
    );
  });

  protected readonly text = signal('');

  private readonly found = computed<Stub[]>(() => {
    const slips = this.slips() ?? [];
    const named = this.contacts.people().map((person) => {
      const handle = person.handle.replace('@flowpay', '');
      return { ...person, handle, last: slips.find((slip) => slip.handle === handle)?.last };
    });
    const unnamed = slips
      .filter(({ handle }) => !this.contacts.nameOf(handle))
      .map((slip) => ({ ...slip, name: '' }));
    return [...named, ...unnamed].filter((person) => matches(this.text(), person));
  });

  protected readonly shown = computed(() => {
    const isSearching = this.text().trim() !== '';
    return (isSearching ? this.found() : (this.slips() ?? [])).slice(0, MOST_SHOWN);
  });

  protected readonly title = computed(() => {
    if (!this.text().trim()) {
      return 'Earlier slips';
    }
    const { length } = this.found();
    return length > MOST_SHOWN
      ? `${length} people, the first ${MOST_SHOWN} here`
      : `${length || 'No'} ${length === 1 ? 'person' : 'people'} found`;
  });

  protected readonly whenNobody = computed(() => {
    if (!this.text().trim()) {
      return 'None yet. Ask a friend for their handle.';
    }
    return this.contacts.isLoaded()
      ? 'Try a part of their name or handle.'
      : 'The names you wrote are still on their way.';
  });

  protected isWriting(): boolean {
    return this.sending.step().name === 'form';
  }

  protected payTheOnlyOne(): void {
    const [only, another] = this.found();
    if (this.text().trim() && only && !another) {
      this.sending.payTo(only.handle);
    }
  }

  constructor() {
    inject(LiveChanges)
      .changes.pipe(takeUntilDestroyed())
      .subscribe(() => this.activity.reload());
  }
}
