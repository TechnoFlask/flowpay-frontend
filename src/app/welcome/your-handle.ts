import { Component } from '@angular/core';

/** What a handle is, taken apart: each part has its own colour, and says what it means. */
@Component({
  selector: 'app-your-handle',
  host: { class: 'block' },
  template: `
    <!-- Sized by the window's width, so the handle always fits on one line. -->
    <h2 class="text-[min(7.3vw,4rem)] leading-none font-bold tracking-tight whitespace-nowrap">
      <span class="text-word">calm</span>.<span class="text-thing">mango</span>.<span
        class="text-digits"
        >04821</span
      ><span class="font-normal text-quiet">&#64;flowpay</span>
    </h2>
    <p class="mt-5 max-w-2xl text-xl text-quiet">
      This is all anyone needs to pay you. Your name, phone number and bank details stay with you.
    </p>

    <dl class="mt-10 grid gap-6 text-lg sm:grid-cols-3 sm:gap-8">
      <div>
        <dt class="text-2xl font-semibold text-word">calm</dt>
        <dd class="mt-1 text-quiet">A describing word, picked at random.</dd>
      </div>
      <div>
        <dt class="text-2xl font-semibold text-thing">mango</dt>
        <dd class="mt-1 text-quiet">Something from food, space, sport or money.</dd>
      </div>
      <div>
        <dt class="text-2xl font-semibold text-digits">04821</dt>
        <dd class="mt-1 text-quiet">Five digits, so your handle is only yours.</dd>
      </div>
    </dl>
  `,
})
export class YourHandle {}
