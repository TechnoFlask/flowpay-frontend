import { Component, computed, input } from '@angular/core';

/** A handle with each of its parts in its own colour, so a wrong one is easier to see. */
@Component({
  selector: 'app-handle',
  template: `<span class="text-word">{{ part()[1] }}</span
    >{{ part()[2] }}<span class="text-thing">{{ part()[3] }}</span
    >{{ part()[4] }}<span class="text-digits">{{ part()[5] }}</span
    ><wbr /><span class="opacity-60">{{ part()[6] }}</span>`,
})
export class Handle {
  /** `calm.mango.04821@flowpay`, or as much of it as has been typed. */
  readonly handle = input.required<string>();

  protected readonly part = computed(() =>
    this.handle().match(/^([^.@]*)(\.?)([^.@]*)(\.?)([^@]*)(.*)$/)!,
  );
}
