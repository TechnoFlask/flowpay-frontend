import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';

/**
 * A payment arriving on someone's phone: the slip lands, then the balance changes. It plays once, when
 * the balance is on screen: on a phone that is only after scrolling.
 *
 * The markup is the finished picture, so without motion that is simply what people see.
 */
@Component({
  selector: 'app-live-payment',
  host: {
    class: 'relative mx-auto block w-full max-w-sm tabular-nums',
    role: 'img',
    'aria-label': 'Example: ₹500 is sent to calm.mango.04821, and their balance goes up at once.',
    '[class.playing]': 'playing()',
  },
  template: `
    <!-- The phone, cut off by the bottom of the panel. -->
    <div
      class="ml-auto h-124 w-68 overflow-hidden rounded-t-[2.75rem] border-8 border-b-0 border-bezel bg-page px-5 pt-7 text-ink"
    >
      <p class="text-quiet">Your balance</p>
      <p #balance class="grid text-4xl font-bold *:col-start-1 *:row-start-1">
        <span class="before opacity-0">₹1,200.00</span>
        <span class="after">₹1,700.00</span>
      </p>

      <div class="mt-5 grid grid-cols-2 gap-2 text-center font-semibold">
        <p class="rounded-xl bg-button py-2.5 text-on-button">Send</p>
        <p class="rounded-xl bg-card py-2.5">Add money</p>
      </div>

      <p class="mt-7 font-semibold">Activity</p>
      <div class="after mt-2 rounded-xl bg-card px-4 py-3">
        <p>brave.comet.20417</p>
        <p class="text-lg font-semibold">+₹500.00</p>
      </div>
      <div class="mt-2 rounded-xl bg-card px-4 py-3">
        <p>Added by card</p>
        <p class="text-lg font-semibold">+₹1,200.00</p>
      </div>
    </div>

    <div
      class="slip absolute bottom-4 left-0 rounded-2xl bg-accent px-5 py-4 text-on-accent shadow-xl"
    >
      <p>Sent to calm.mango.04821</p>
      <p class="text-3xl font-bold">₹500.00</p>
    </div>
  `,
  styles: `
    @media (prefers-reduced-motion: no-preference) {
      .slip {
        animation: land 0.7s 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
      }
      .before {
        animation: leave 0.3s 1.1s ease-in both;
      }
      .after {
        animation: arrive 0.5s 1.3s ease-out both;
      }
      :host(:not(.playing)) :is(.slip, .before, .after) {
        animation-play-state: paused;
      }
    }

    @keyframes land {
      from {
        opacity: 0;
        translate: -4rem 3rem;
        rotate: -8deg;
      }
    }
    @keyframes leave {
      from {
        opacity: 1;
      }
    }
    @keyframes arrive {
      from {
        opacity: 0;
        translate: 0 0.5rem;
      }
    }
  `,
})
export class LivePayment {
  private readonly balance = viewChild.required<ElementRef<HTMLElement>>('balance');
  protected readonly playing = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const observer = new IntersectionObserver(
        ([balance]) => {
          if (balance.isIntersecting) {
            this.playing.set(true);
            observer.disconnect();
          }
        },
        { threshold: 1 },
      );
      observer.observe(this.balance().nativeElement);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
