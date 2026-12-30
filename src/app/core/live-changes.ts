import { Service } from '@angular/core';
import { Observable, retry, share } from 'rxjs';

const RETRY_AFTER_MS = 30_000;

/**
 * Says when something may have changed for this Customer, so that whoever shows it loads it again. An
 * event is only a hint and can be missed: that's why every (re)connection counts as a change too.
 */
@Service()
export class LiveChanges {
  /** One stream per tab, open while anyone listens. */
  readonly changes = new Observable<void>((listener) => {
    const stream = new EventSource('/api/v1/events');
    stream.onopen = () => listener.next();
    stream.onmessage = () => listener.next();
    stream.onerror = () => {
      // The browser reconnects by itself after a lost connection, but gives up after an error answer.
      if (stream.readyState === EventSource.CLOSED) {
        listener.error(new Error('The event stream was refused'));
      }
    };
    return () => stream.close();
  }).pipe(retry({ delay: RETRY_AFTER_MS }), share());
}
