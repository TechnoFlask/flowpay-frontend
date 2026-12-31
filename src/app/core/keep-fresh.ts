import { ResourceRef, Signal, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Latest } from './latest';
import { LiveChanges } from './live-changes';

/** A change can arrive while something can't be loaded, and then nothing else would ask again. */
const TRY_AGAIN_MS = 5000;

/**
 * Loads a resource again after every live change, and after a failure until it is there, for as long as
 * whoever calls this exists.
 */
export function keepFresh<T>(
  resource: ResourceRef<T | undefined>,
  latest: Signal<Latest<T>>,
): void {
  inject(LiveChanges)
    .changes.pipe(takeUntilDestroyed())
    .subscribe(() => resource.reload());

  effect((onCleanup) => {
    const { state, loading } = latest();
    if (state === 'failed' && !loading) {
      const timer = setTimeout(() => resource.reload(), TRY_AGAIN_MS);
      onCleanup(() => clearTimeout(timer));
    }
  });
}
