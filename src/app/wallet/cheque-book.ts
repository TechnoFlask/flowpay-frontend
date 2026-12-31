import { Component, input } from '@angular/core';

/** The book that sending and adding money happen in. It holds the stub, the slip, and maybe more stubs. */
@Component({
  selector: 'app-cheque-book',
  host: { class: 'mx-auto block max-w-5xl py-8 sm:py-12' },
  template: `
    <article class="book">
      <header class="flex items-center gap-4 px-2 pt-2 pb-7 sm:gap-6 sm:px-4">
        <span class="foil-seal" aria-hidden="true">₹</span>
        <h1
          class="min-w-0 text-3xl leading-none font-extrabold tracking-tight text-accent sm:text-5xl"
        >
          {{ title() }}
        </h1>
      </header>

      <div class="cheque-book"><ng-content /></div>
    </article>
  `,
})
export class ChequeBook {
  readonly title = input.required<string>();
}
