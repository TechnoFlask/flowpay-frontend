import { EMPTY, Observable, expand, reduce } from 'rxjs';

/** A list as the API sends it: newest first, a page at a time. */
export interface Page<T> {
  items: T[];
  /** Asks for the page after this one. None: this was the last. */
  nextCursor: string | null;
}

/**
 * The first `count` pages as one. A list that is kept up to date always reads from the top, because a
 * later page never shows what is new.
 */
export function firstPages<T>(
  count: number,
  page: (cursor?: string) => Observable<Page<T>>,
): Observable<Page<T>> {
  return page().pipe(
    expand(({ nextCursor }, index) => (nextCursor && index + 1 < count ? page(nextCursor) : EMPTY)),
    reduce((all, next) => ({ ...next, items: [...all.items, ...next.items] })),
  );
}
