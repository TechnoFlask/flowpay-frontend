import { Component, input } from '@angular/core';
import { FieldTree } from '@angular/forms/signals';

/** Not while someone is still filling the field in for the first time. */
export function showsError(field: FieldTree<string>): boolean {
  return field().touched() && field().invalid();
}

/** What is wrong with a field. A message finishes the label's sentence, as the backend's do: "PAN is required". */
@Component({
  selector: 'app-field-error',
  host: { class: 'mt-1.5 block text-danger empty:hidden', role: 'alert' },
  template: `@if (showsError(field())) {
    {{ label() }} {{ field()().errors()[0].message }}
  }`,
})
export class FieldError {
  readonly field = input.required<FieldTree<string>>();
  readonly label = input.required<string>();

  protected readonly showsError = showsError;
}
