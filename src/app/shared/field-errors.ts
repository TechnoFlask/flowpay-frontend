import { HttpErrorResponse } from '@angular/common/http';
import { FieldTree, ValidationError } from '@angular/forms/signals';

/**
 * The backend's `errors[]`, each tied to its form field: `{ pointer: '#/pan', detail: 'is required' }`
 * belongs to `form.pan`. Empty when the answer isn't about any field of this form.
 */
export function fieldErrors(
  error: HttpErrorResponse,
  form: object,
): ValidationError.WithFieldTree[] {
  const violations: { pointer?: string; detail: string }[] = error.error?.errors ?? [];
  const fields = form as Record<string, FieldTree<unknown> | undefined>;

  return violations.flatMap(({ pointer, detail }) => {
    const fieldTree = pointer && fields[pointer.replace('#/', '')];
    return fieldTree ? [{ kind: 'server', message: detail, fieldTree }] : [];
  });
}
