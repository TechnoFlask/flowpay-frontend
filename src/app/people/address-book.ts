import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Loading } from '../shared/loading';
import { Contact, ContactService, byName, matches } from '../wallet/contact-service';
import { NameLine } from '../wallet/name-line';
import { WalletService } from '../wallet/wallet-service';
import { Who } from '../wallet/who';
import { NewPerson } from './new-person';

/** Everyone the Customer has given a name, from A to Z, with a tab for each letter. */
@Component({
  selector: 'app-address-book',
  imports: [Loading, NameLine, NewPerson, RouterLink, Who],
  host: { class: 'mx-auto block max-w-5xl py-8 sm:py-12' },
  template: `
    <article class="book">
      <header class="flex flex-wrap items-center gap-4 px-2 pt-2 pb-6 sm:gap-6 sm:px-4">
        <span class="foil-seal" aria-hidden="true">₹</span>
        <h1
          class="min-w-0 flex-1 text-3xl leading-none font-extrabold tracking-tight text-accent sm:text-5xl"
        >
          Address book
        </h1>
        @if (!isWriting()) {
          <div class="flex w-full sm:w-auto">
            <button type="button" class="cover-button cursor-pointer" (click)="isWriting.set(true)">
              Write someone in
            </button>
          </div>
        }
      </header>

      @if (isWriting()) {
        <app-new-person class="mb-6 sm:mx-3" (done)="isWriting.set(false)" />
      }

      @if (everyone().length) {
        <!-- A card tucked in behind the pages. -->
        <div
          class="mr-14 ml-3 rounded-t-lg bg-on-panel px-5 pt-3 pb-4 text-on-accent scheme-light sm:max-w-md"
        >
          <div class="slip-line">
            <input
              #find
              type="search"
              class="slip-input inked text-2xl"
              placeholder="Find someone"
              aria-label="Find someone in your address book"
              autocomplete="off"
              [value]="text()"
              (input)="search(find.value)"
              (keydown.enter)="payTheOnlyOne()"
            />
          </div>
        </div>
      }

      <div class="grid grid-cols-[minmax(0,1fr)_auto]">
        <div class="book-pages">
          @for (open of [letter()]; track open) {
            <section
              class="passbook min-h-80 px-5 py-4 sm:px-8"
              [animate.enter]="turn() === 'back' ? 'page-turns-back' : ''"
              [animate.leave]="turn() === 'on' ? 'page-turns-away' : 'page-stays'"
            >
              @if (everyone().length) {
                <div class="grid grid-cols-[minmax(0,1fr)] items-start gap-x-12 lg:grid-cols-2">
                  @for (column of columns(open); track $index) {
                    <ul>
                      @for (person of column; track person.handle) {
                        @let isOpen = unfolded().get(person.handle) ?? false;
                        @let isCrossedOut = !contacts.nameOf(person.handle);
                        <li class="border-b border-on-accent/20">
                          <div class="flex items-center gap-3">
                            <button
                              type="button"
                              class="-ml-2.5 flex min-h-17 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2.5 text-left -outline-offset-2 outline-on-accent hover:bg-on-accent/5"
                              [attr.aria-expanded]="isOpen"
                              (click)="toggle(person.handle)"
                            >
                              <span class="min-w-0 flex-1 text-lg leading-snug font-semibold">
                                @if (isCrossedOut) {
                                  <s
                                    class="inked block text-[1.4em] leading-tight break-words opacity-60"
                                  >
                                    {{ person.name }}
                                  </s>
                                }
                                <app-who [handle]="person.handle.split('@')[0]" />
                              </span>
                              <span class="fold-mark" aria-hidden="true"></span>
                            </button>
                            @if (canPay()) {
                              <a
                                routerLink="/send"
                                [state]="{ to: person.handle.split('@')[0] }"
                                class="ink-link py-3"
                                [attr.aria-label]="'Pay ' + person.name"
                                >Pay</a
                              >
                            }
                          </div>
                          <div class="feed" [attr.inert]="isOpen ? null : ''">
                            <div>
                              <div class="flow-root">
                                @if (unfolded().has(person.handle)) {
                                  <app-name-line
                                    class="torn mb-4 bg-on-panel px-4 pt-3.5 pb-6"
                                    [handle]="person.handle"
                                  />
                                }
                              </div>
                            </div>
                          </div>
                        </li>
                      }
                    </ul>
                  }
                </div>
                @if (!under(open).length) {
                  <p class="py-4 text-lg" role="status">
                    Nobody here by that name. Try a part of their name or handle.
                  </p>
                }
              } @else if (contacts.isLoaded()) {
                <p class="max-w-prose py-4 text-lg">
                  Nobody yet. Write someone in, or open a payment in your
                  <a routerLink="/activity" class="ink-link">passbook</a> and write down who it was.
                </p>
              } @else {
                <app-loading class="h-72" />
              }
            </section>
          }
        </div>

        @if (letters().length > 1) {
          <nav class="letter-tabs" aria-label="Letters">
            @for (tab of letters(); track tab) {
              <button
                type="button"
                class="letter-tab"
                [attr.aria-pressed]="tab === letter()"
                (click)="open(tab)"
              >
                {{ tab }}
              </button>
            }
          </nav>
        }
      </div>
    </article>

    <a
      routerLink="/"
      class="mt-6 inline-block rounded-xl bg-card px-6 py-3 text-lg font-semibold hover:opacity-90"
    >
      Back home
    </a>
  `,
})
export class AddressBook {
  protected readonly contacts = inject(ContactService);
  private readonly wallet = inject(WalletService).wallet;

  private readonly router = inject(Router);

  protected readonly isWriting = signal(false);
  protected readonly text = signal('');

  /** Also whoever was crossed out since the page was opened: their handle may be nowhere else. */
  protected readonly everyone = linkedSignal<Contact[], Contact[]>({
    source: this.contacts.people,
    computation: (now, before) => {
      const handles = new Set(now.map(({ handle }) => handle));
      const crossedOut = before?.value.filter(({ handle }) => !handles.has(handle)) ?? [];
      return [...now, ...crossedOut].sort(byName);
    },
  });

  protected readonly letters = computed(() => [
    ...new Set(this.everyone().map(({ name }) => letterOf(name))),
  ]);
  private readonly asked = signal('');
  /** Empty for everyone. So it is, too, when nobody is left under the letter that was open. */
  protected readonly letter = computed(() =>
    this.letters().includes(this.asked()) ? this.asked() : '',
  );
  /** On to a later letter, or back to an earlier one. */
  protected readonly turn = linkedSignal<string, 'on' | 'back' | undefined>({
    source: this.letter,
    computation: (now, before) =>
      before && (this.pageOf(now) > this.pageOf(before.source) ? 'on' : 'back'),
  });

  /** Everyone who was ever unfolded, and whether they still are. */
  protected readonly unfolded = signal<ReadonlyMap<string, boolean>>(new Map());

  private readonly find = viewChild<ElementRef<HTMLInputElement>>('find');

  constructor() {
    // Ready to type in. Not by touch: a keyboard would cover the names.
    effect(() => {
      const find = this.find()?.nativeElement;
      if (find && !untracked(this.isWriting) && matchMedia('(pointer: fine)').matches) {
        find.focus();
      }
    });
  }

  protected canPay(): boolean {
    const { state, value } = this.wallet();
    return state !== 'none' && (!value || value.status === 'OPEN');
  }

  protected under(letter: string): Contact[] {
    return this.everyone().filter(
      (person) => (!letter || letterOf(person.name) === letter) && matches(this.text(), person),
    );
  }

  /** Down one column and then the other, so that unfolding someone moves only who is below them. */
  protected columns(letter: string): Contact[][] {
    const people = this.under(letter);
    const half = Math.ceil(people.length / 2);
    return [people.slice(0, half), people.slice(half)];
  }

  /** Enter is enough once the search has left one person. */
  protected payTheOnlyOne(): void {
    const [only, another] = this.under('');
    if (this.text().trim() && only && !another && this.canPay()) {
      void this.router.navigate(['/send'], { state: { to: only.handle.split('@')[0] } });
    }
  }

  /** The open letter again closes it. */
  protected open(letter: string): void {
    this.text.set('');
    this.asked.set(letter === this.letter() ? '' : letter);
  }

  /** Through everyone, whichever letter is open. */
  protected search(text: string): void {
    this.asked.set('');
    this.text.set(text);
  }

  protected toggle(handle: string): void {
    this.unfolded.update((people) => new Map(people).set(handle, !people.get(handle)));
  }

  private pageOf(letter: string): number {
    return this.letters().indexOf(letter);
  }
}

/** `É` is under E, and whatever isn't a letter is under #. */
function letterOf(name: string): string {
  const [first] = name.normalize('NFD').toUpperCase();
  return /\p{L}/u.test(first) ? first : '#';
}
