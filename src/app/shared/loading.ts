import { Component } from '@angular/core';

/** Stands where something is about to be. The page that uses it gives it its height. */
@Component({
  selector: 'app-loading',
  host: {
    class: 'grid place-items-center rounded-3xl bg-card p-7 text-center motion-safe:animate-pulse',
    role: 'status',
    'aria-label': 'Loading',
  },
  template: `
    <!-- Most loads are over long before this. -->
    @defer (on timer(4s)) {
      <p class="text-lg text-quiet">This is taking longer than usual. Nothing is lost.</p>
    }
  `,
})
export class Loading {}
