import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';

// The Back button can bring back a frozen page from before a logout, balance and all. Load it again.
addEventListener('pageshow', (event) => {
  if (event.persisted) {
    location.reload();
  }
});

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
