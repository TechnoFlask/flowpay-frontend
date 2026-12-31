import { HttpErrorResponse } from '@angular/common/http';
import { MonoTypeOperatorFunction, retry, throwError, timer } from 'rxjs';

/** For a request that moves money: longer than the gateway waits for an answer (15 s). */
export const LONGEST_WAIT_MS = 20_000;

/** The gateway takes only a few of these a minute, so not too many. */
const SEND_AGAIN_AFTER_MS = [2000, 4000, 8000];

/** The connection broke, it took too long, or the backend is in trouble: worth asking again. */
function isNoAnswer({ status }: HttpErrorResponse): boolean {
  return status === 0 || status >= 500;
}

/**
 * Sends the same request again a few times when no answer comes. Only for one with an
 * `Idempotency-Key`: the first may have arrived, and only its answer got lost.
 */
export function sendAgain<T>({
  unless = () => false,
  onNoAnswer = () => undefined,
}: {
  /** A 500 that is an answer: it would be the same every time. */
  unless?: (error: HttpErrorResponse) => boolean;
  onNoAnswer?: () => void;
} = {}): MonoTypeOperatorFunction<T> {
  return retry({
    count: SEND_AGAIN_AFTER_MS.length,
    delay: (error: HttpErrorResponse, attempt) => {
      if (!isNoAnswer(error) || unless(error)) {
        return throwError(() => error);
      }
      onNoAnswer();
      return timer(SEND_AGAIN_AFTER_MS[attempt - 1]);
    },
  });
}
