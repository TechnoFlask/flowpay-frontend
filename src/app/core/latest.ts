import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { Signal, linkedSignal } from '@angular/core';

/** What the backend last told us about something, kept on screen while it is asked again. */
export interface Latest<T> {
  /** `none`: it clearly said there isn't one. `failed`: we don't know. */
  state: 'unknown' | 'here' | 'none' | 'failed';
  /** After a failure, the last value we had: possibly out of date. */
  value?: T;
  /** The id to quote for the last failure, if the backend gave one. */
  traceId?: string;
  loading: boolean;
}

/** A resource forgets its answer when a reload starts or fails. This remembers it. */
export function latest<T>(
  resource: HttpResourceRef<T | undefined>,
  meansNone: (error: HttpErrorResponse) => boolean,
): Signal<Latest<T>> {
  return linkedSignal<Answer<T>, Latest<T>>({
    source: () => ({
      value: resource.hasValue() ? resource.value() : undefined,
      error: resource.error(),
      loading: resource.isLoading(),
    }),
    computation: ({ value, error, loading }, previous) => {
      if (value !== undefined) {
        return { state: 'here', value, loading };
      }
      if (error instanceof HttpErrorResponse && meansNone(error)) {
        return { state: 'none', loading };
      }
      const before: Latest<T> = previous?.value ?? { state: 'unknown', loading };
      if (error && before.state === 'none') {
        // Still the last thing we were told, and someone may be filling in a form that depends on it.
        return { state: 'none', loading };
      }
      if (error) {
        return { state: 'failed', value: before.value, traceId: traceIdOf(error), loading };
      }
      return { ...before, loading };
    },
  });
}

interface Answer<T> {
  value: T | undefined;
  error: Error | undefined;
  loading: boolean;
}

/** The backend's stable name for what went wrong, such as `WALLET_NOT_PROVISIONED`. */
export function problemCode(error: HttpErrorResponse): string | undefined {
  return error.error?.code;
}

function traceIdOf(error: Error): string | undefined {
  return error instanceof HttpErrorResponse ? error.error?.traceId : undefined;
}
