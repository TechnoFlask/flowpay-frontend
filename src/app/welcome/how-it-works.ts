import { Component } from '@angular/core';

/** The three steps from no account to a first payment, each with the thing it is done with. */
@Component({
  selector: 'app-how-it-works',
  host: { class: 'block' },
  template: `
    <h2 class="text-4xl font-bold tracking-tight sm:text-5xl">Three steps to your first payment</h2>

    <ol class="mt-12 grid gap-14 md:grid-cols-3 md:gap-8">
      <li>
        <div aria-hidden="true" class="step-picture">
          <div class="clipboard w-72 origin-left scale-70">
            <div class="board-sheet grid h-40 place-items-center">
              <p class="big-stamp text-received">Verified</p>
            </div>
          </div>
        </div>
        <h3 class="mt-6 text-2xl font-semibold">1. Open your wallet</h3>
        <p class="mt-2 text-lg text-quiet">
          Fill in one short form and sign it. We stamp it, usually within seconds.
        </p>
      </li>

      <li>
        <div aria-hidden="true" class="step-picture">
          <div class="relative h-36 w-60 text-on-accent *:pointer-events-none *:absolute *:w-44">
            <p class="banknote top-0 left-0 -rotate-6 bg-note-1000">₹1000</p>
            <p class="banknote top-6 left-9 rotate-3 bg-note-500">₹500</p>
            <p class="banknote top-13 left-16 -rotate-2 bg-note-100">₹100</p>
          </div>
        </div>
        <h3 class="mt-6 text-2xl font-semibold">2. Put money in</h3>
        <p class="mt-2 text-lg text-quiet">
          Pay with your card. If the money can't be added to your wallet, it goes back to the card.
        </p>
      </li>

      <li>
        <div aria-hidden="true" class="step-picture">
          <div class="example-cheque h-36! w-60! px-5! py-4!">
            <p class="text-3xl font-bold">₹</p>
            <p class="mt-auto border-t-2 border-dashed border-on-accent/35 pt-1">Your name here</p>
          </div>
        </div>
        <h3 class="mt-6 text-2xl font-semibold">3. Sign your first cheque</h3>
        <p class="mt-2 text-lg text-quiet">
          Write an amount and a handle, look it over, and send it on its way.
        </p>
      </li>
    </ol>
  `,
})
export class HowItWorks {}
