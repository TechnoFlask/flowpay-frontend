import { Component, computed, input } from '@angular/core';
import { Who } from './who';

/**
 * A sentence from the backend, with whoever it is about by name. That is the first handle: a later one
 * is in the note, where the sender can write any handle they like.
 */
@Component({
  selector: 'app-told',
  imports: [Who],
  template: `
    <span>{{ parts().before }}</span>
    @if (parts().handle; as handle) {
      <app-who [handle]="handle" [inText]="true" />
    }
    <span>{{ parts().after }}</span>
  `,
})
export class Told {
  readonly text = input.required<string>();

  protected readonly parts = computed(() => {
    const [before, handle, ...after] = this.text().split(/([a-z]+\.[a-z]+\.\d+@flowpay)/);
    return { before, handle, after: after.join('') };
  });
}
