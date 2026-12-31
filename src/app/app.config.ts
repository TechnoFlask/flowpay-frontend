import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { loginInterceptor } from './core/login-interceptor';
import { Session } from './core/session';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptors([loginInterceptor])),
    // Before the first page: which one it is depends on who is logged in.
    provideAppInitializer(() => inject(Session).load()),
    provideRouter(routes, withComponentInputBinding()),
  ],
};
