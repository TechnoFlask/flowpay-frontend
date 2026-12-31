import { Signal, linkedSignal } from '@angular/core';

/**
 * The ids of what was added to a list, newest first, since it was first shown. What was there from the
 * start, or is older, just stands there. For the `just-printed` style.
 */
export function justPrinted<T extends { id: string; occurredAt: string }>(
  list: () => T[] | undefined,
): Signal<ReadonlySet<string>> {
  return linkedSignal<T[] | undefined, ReadonlySet<string>>({
    source: list,
    computation: (now, before) => {
      if (!now || !before?.source) {
        return before?.value ?? new Set();
      }
      const latest = before.source[0]?.occurredAt ?? '';
      const added = now.filter(({ occurredAt }) => occurredAt > latest).map(({ id }) => id);
      return new Set([...before.value, ...added]); // The next check mustn't cut a print short.
    },
  }).asReadonly();
}
