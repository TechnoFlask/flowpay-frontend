import {
  Component,
  DestroyRef,
  ElementRef,
  Signal,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChildren,
} from '@angular/core';
import { Figure } from '../shared/figure';
import { Handle } from '../shared/handle';
import { ExampleCheque } from './example-cheque';
import { StartLinks } from './start-links';
import { Stop, drawThread, placeOnThread } from './thread';

/** How the cheque lies at each stop. */
const TILTS = [0, -4, 4, 0];

/**
 * One payment, from the signature to the other person's passbook, with a promise at every stop.
 *
 * Without room or motion, each stop has a cheque of its own. Otherwise those only keep the places, and one
 * cheque moves from place to place along a thread as the page is scrolled.
 */
@Component({
  selector: 'app-cheque-journey',
  imports: [ExampleCheque, Figure, Handle, StartLinks],
  host: { class: 'relative block', '(window:scroll)': 'scrolled.set(scrollY())' },
  template: `
    <!-- First, so that it passes under the paper. -->
    @if (travels() && stops().length) {
      <svg class="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
        <path [attr.d]="thread()" class="thread" />
      </svg>
    }

    <section
      class="grid gap-14 rounded-3xl bg-panel px-6 py-14 text-on-panel sm:px-12 lg:grid-cols-[1.1fr_1fr] lg:gap-10 lg:px-16 lg:py-20"
    >
      <div class="lg:self-center">
        <h1 class="text-5xl leading-none font-bold tracking-tight text-balance sm:text-6xl">
          Get paid without giving out your number.
        </h1>
        <p class="mt-6 max-w-md text-xl opacity-80">
          Share your FlowPay handle, and watch the money land in your wallet.
        </p>
        <app-start-links class="mt-10" />
      </div>
      <!-- What is under the cheque is the next one, still blank. -->
      <div class="open-book" aria-hidden="true">
        <app-example-cheque #stop [class.invisible]="travels()" />
      </div>
    </section>

    <section id="safety" class="journey-stop">
      <app-example-cheque #stop [torn]="true" class="-rotate-4" [class.invisible]="travels()" />
      <div>
        <h2 class="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
          Tap twice, pay once
        </h2>
        <p class="mt-5 max-w-md text-xl text-quiet">
          A cheque tears off only once. If your connection drops during a payment, trying again
          never sends it a second time.
        </p>
      </div>
    </section>

    <section id="your-handle" class="journey-stop">
      <div class="max-lg:order-last">
        <!-- Sized by the window's width, so the handle always fits on one line. -->
        <h2
          class="text-[min(7.3vw,3.5rem)] leading-none font-bold tracking-tight whitespace-nowrap lg:text-[min(3.6vw,2.6rem)]"
        >
          <app-handle handle="calm.mango.04821@flowpay" />
        </h2>
        <p class="mt-5 max-w-md text-xl text-quiet">
          This is all anyone needs to pay you. Your name, phone number and bank details stay with
          you.
        </p>
        <dl class="mt-8 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-lg">
          <dt class="font-semibold text-word">calm</dt>
          <dd class="text-quiet">A describing word, picked at random</dd>
          <dt class="font-semibold text-thing">mango</dt>
          <dd class="text-quiet">Something from food, space, sport or money</dd>
          <dt class="font-semibold text-digits">04821</dt>
          <dd class="text-quiet">Five digits, so your handle is only yours</dd>
        </dl>
      </div>
      <app-example-cheque #stop [torn]="true" class="rotate-4" [class.invisible]="travels()" />
    </section>

    <section class="journey-stop">
      <div class="passbook relative shadow-xl shadow-bezel/25" aria-hidden="true">
        <div class="flex items-end justify-between gap-4 px-5 py-4">
          <p class="text-2xl font-bold">Passbook</p>
          <div class="text-right">
            <p class="leading-snug opacity-75">Balance</p>
            <app-figure
              class="text-3xl leading-none font-bold"
              [text]="landed() ? '₹1,700.00' : '₹1,200.00'"
            />
          </div>
        </div>
        <div #stop class="example-row">
          <p>31<span>Dec</span></p>
          @if (landed()) {
            <div class="just-printed">
              <p><app-handle class="block font-semibold" handle="brave.comet.20417" />Paid you</p>
              <p class="text-received">+₹500.00</p>
            </div>
          }
        </div>
        <div class="example-row">
          <p>30<span>Dec</span></p>
          <div>
            <p><span class="font-semibold">Added by card</span></p>
            <p class="text-received">+₹1,200.00</p>
          </div>
        </div>
        <div class="example-row"><p></p></div>
        <div class="example-row"><p></p></div>
      </div>
      <div>
        <h2 class="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
          It's there before you look up
        </h2>
        <p class="mt-5 max-w-md text-xl text-quiet">
          The money is written into their passbook while the page is open. Nobody has to refresh
          anything.
        </p>
      </div>
    </section>

    @if (travels() && place(); as place) {
      <app-example-cheque
        class="travelling-cheque"
        [torn]="progress() > 0.02"
        [class.landed]="landed()"
        [style.translate]="'calc(' + place.x + 'px - 50%) calc(' + place.y + 'px - 50%)'"
        [style.rotate]="place.tilt + 'deg'"
      />
    }
  `,
})
export class ChequeJourney {
  private readonly page = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly stopElements = viewChildren('stop', { read: ElementRef<HTMLElement> });

  private readonly moves = matches('(prefers-reduced-motion: no-preference)');
  private readonly isWide = matches('(width >= 64rem)');
  protected readonly travels = computed(() => this.moves() && this.isWide());

  /** Measured, as they depend on the window and on how the text wraps. */
  protected readonly stops = signal<Stop[]>([]);
  /** How far the page is scrolled when the last stop is in the middle of the window. */
  private readonly lastScroll = signal(1);
  protected readonly scrolled = signal(0);

  /** From 0, in its book, to 1, in the passbook. */
  protected readonly progress = computed(() =>
    Math.min(1, Math.max(0, this.scrolled() / this.lastScroll())),
  );
  protected readonly landed = computed(() => !this.moves() || this.progress() === 1);
  protected readonly thread = computed(() => drawThread(this.stops()));
  protected readonly place = computed(() => {
    const stops = this.stops();
    if (!stops.length) {
      return undefined;
    }
    const [top, bottom] = [stops[0].y, stops.at(-1)!.y];
    return placeOnThread(stops, top + (bottom - top) * this.progress());
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(this.page);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  protected scrollY(): number {
    return window.scrollY;
  }

  private measure(): void {
    const page = this.page.getBoundingClientRect();
    const stops = this.stopElements().map(({ nativeElement }, i) => {
      const { left, top, width, height } = nativeElement.getBoundingClientRect();
      return { x: left - page.left + width / 2, y: top - page.top + height / 2, tilt: TILTS[i] };
    });
    this.stops.set(stops);
    const last = page.top + window.scrollY + stops.at(-1)!.y;
    this.lastScroll.set(Math.max(1, last - window.innerHeight / 2));
    this.scrolled.set(window.scrollY);
  }
}

/** Whether a media query holds, for as long as the component that calls this exists. */
function matches(query: string): Signal<boolean> {
  const media = matchMedia(query);
  const holds = signal(media.matches);
  const update = () => holds.set(media.matches);
  media.addEventListener('change', update);
  inject(DestroyRef).onDestroy(() => media.removeEventListener('change', update));
  return holds.asReadonly();
}
