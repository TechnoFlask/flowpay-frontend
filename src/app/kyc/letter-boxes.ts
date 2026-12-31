import { Directive, input } from '@angular/core';

/**
 * Draws a box for each letter of an input, as on a paper form. It stays one ordinary input, so the
 * caret, selecting and screen readers work as ever. What can't be in a box, such as the slashes of a
 * pasted date, is left out.
 */
@Directive({
  selector: 'input[appLetterBoxes]',
  host: {
    class: 'letter-boxes',
    autocomplete: 'off',
    spellcheck: 'false',
    '[style.--boxes]': 'count()',
    '[attr.maxlength]': 'count()',
    '(beforeinput)': 'leaveOut($event)',
  },
})
export class LetterBoxes {
  readonly count = input.required<number>({ alias: 'appLetterBoxes' });
  readonly unwanted = input.required<RegExp>();

  protected leaveOut(event: InputEvent): void {
    const kept = event.data?.replace(this.unwanted(), '');
    if (kept === undefined || kept === event.data) {
      return;
    }
    event.preventDefault();
    if (kept) {
      const box = event.target as HTMLInputElement;
      const start = box.selectionStart!;
      const end = box.selectionEnd!;
      const room = this.count() - (box.value.length - (end - start));
      box.setRangeText(kept.slice(0, room), start, end, 'end');
      box.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
}
