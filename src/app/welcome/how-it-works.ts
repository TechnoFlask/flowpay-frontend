import { Component } from '@angular/core';

/** The three steps from no account to a first payment, each with a small piece of the real screen. */
@Component({
  selector: 'app-how-it-works',
  host: { class: 'block' },
  template: `
    <h2 class="text-4xl font-bold tracking-tight sm:text-5xl">Three steps to your first payment</h2>

    <ol class="mt-12 grid gap-12 md:grid-cols-3 md:gap-8">
      <li>
        <div aria-hidden="true" class="flex h-40 items-center rounded-2xl bg-card px-6">
          <svg
            viewBox="0 0 24 24"
            class="size-12 shrink-0 rounded-full bg-button fill-none stroke-on-button stroke-2 p-2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
          <p class="ml-4 text-lg leading-snug">
            <span class="font-semibold">You're verified</span><br />
            <span class="text-quiet">Your wallet is open</span>
          </p>
        </div>
        <h3 class="mt-6 text-2xl font-semibold">1. Verify who you are</h3>
        <p class="mt-2 text-lg text-quiet">
          Fill in one short form. Your wallet opens as soon as you're verified.
        </p>
      </li>

      <li>
        <div aria-hidden="true" class="flex h-40 flex-col justify-center rounded-2xl bg-card px-6">
          <p class="text-quiet">Card ending 4242</p>
          <p class="mt-1 text-4xl font-bold tabular-nums">₹1,200.00</p>
          <p class="mt-2 font-medium">Added to your wallet</p>
        </div>
        <h3 class="mt-6 text-2xl font-semibold">2. Add money by card</h3>
        <p class="mt-2 text-lg text-quiet">
          Pay with your card, and your balance updates by itself.
        </p>
      </li>

      <li>
        <div aria-hidden="true" class="flex h-40 flex-col justify-center rounded-2xl bg-card px-6">
          <p class="text-lg"><span class="text-quiet">To</span> calm.mango.04821</p>
          <p
            class="mt-4 rounded-xl bg-button py-3 text-center font-semibold text-on-button tabular-nums"
          >
            Send ₹500.00
          </p>
        </div>
        <h3 class="mt-6 text-2xl font-semibold">3. Send it to a handle</h3>
        <p class="mt-2 text-lg text-quiet">
          Check the handle and confirm. They see the money arrive.
        </p>
      </li>
    </ol>
  `,
})
export class HowItWorks {}
