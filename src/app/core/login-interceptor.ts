import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { Session } from './session';

/**
 * For what the app loads by itself, such as after a live event. Neither this app nor the gateway counts
 * it as using the login, or an open tab with nobody there would never be logged out.
 */
export const IN_BACKGROUND = { 'X-Background': 'true' };

/**
 * Watches every call to the API. An answer means the login was just used. A 401 means it is over, so
 * the page is left; when nobody was logged in to begin with, a 401 is just the answer to "who am I?".
 */
export const loginInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) {
    return next(request);
  }
  const session = inject(Session);
  const inBackground = request.headers.has('X-Background');
  const sentAt = Date.now();

  return next(request).pipe(
    tap({
      next: (event) => {
        if (event instanceof HttpResponse && !inBackground) {
          session.usedAt(sentAt);
        }
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 401 && session.me()) {
          session.leave();
        }
      },
    }),
  );
};
