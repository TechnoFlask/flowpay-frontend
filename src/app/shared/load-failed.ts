import { Component, input, output } from '@angular/core';

/** Stands where something should have been, and offers to load it again. */
@Component({
  selector: 'app-load-failed',
  host: { class: 'block rounded-3xl bg-card p-7', role: 'alert' },
  template: `
    <p class="text-2xl font-semibold">We couldn't load {{ what() }}</p>
    <p class="mt-1 text-lg text-quiet">Nothing is lost. Please try again in a moment.</p>
    <button
      type="button"
      class="mt-6 cursor-pointer rounded-xl bg-button px-6 py-3 text-lg font-semibold text-on-button hover:opacity-90 disabled:cursor-default disabled:opacity-60"
      [disabled]="retrying()"
      (click)="retry.emit()"
    >
      {{ retrying() ? 'Trying again…' : 'Try again' }}
    </button>
    @if (traceId(); as id) {
      <p class="mt-5 text-sm break-all text-quiet">If you report this, quote {{ id }}</p>
    }
  `,
})
export class LoadFailed {
  /** As in "We couldn't load …". */
  readonly what = input.required<string>();
  readonly traceId = input<string>();
  readonly retrying = input(false);
  readonly retry = output();
}
