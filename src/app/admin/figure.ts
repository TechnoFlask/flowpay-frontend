import { Component, input, linkedSignal } from '@angular/core';

/** A number in the daybook. When it changes, the new one is printed in its place. */
@Component({
  selector: 'app-figure',
  host: { class: 'block break-all tabular-nums' },
  template: `
    @for (text of [text()]; track text) {
      <span class="block" [class.just-printed]="hasChanged()">{{ text }}</span>
    }
  `,
})
export class Figure {
  readonly text = input.required<string>();

  protected readonly hasChanged = linkedSignal<string, boolean>({
    source: this.text,
    computation: (_, before) => before !== undefined,
  });
}
