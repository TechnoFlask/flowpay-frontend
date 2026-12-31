import { Component, computed, inject, input } from '@angular/core';
import { Handle } from '../shared/handle';
import { ContactService } from './contact-service';

/**
 * Somebody else: the Customer's own name for them, in ink, with the handle under it, or just the handle.
 * Print is what the bank wrote and ink is what the Customer wrote, so a name is never taken for one that
 * FlowPay has checked.
 */
@Component({
  selector: 'app-who',
  imports: [Handle],
  template: `
    @if (name(); as name) {
      <span
        class="inked leading-tight break-words"
        [class]="inText() ? 'text-[1.15em]' : 'block text-[1.4em]'"
        [class.being-signed]="contacts.isFresh(handle())"
        >{{ inText() ? name + ' ' : name }}</span
      >
      <app-handle
        class="text-[max(1rem,0.7em)] leading-snug font-medium break-words"
        [class.block]="!inText()"
        [handle]="short()"
      />
    } @else {
      <app-handle class="break-words" [handle]="handle()" />
    }
  `,
})
export class Who {
  readonly handle = input.required<string>();
  /** In the middle of a sentence. */
  readonly inText = input(false);

  protected readonly contacts = inject(ContactService);
  protected readonly name = computed(() => this.contacts.nameOf(this.handle()));
  protected readonly short = computed(() => this.handle().split('@')[0]);
}
