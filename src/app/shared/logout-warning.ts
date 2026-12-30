import { Component, ElementRef, afterRenderEffect, inject, output, viewChild } from '@angular/core';
import { LoginClock } from '../core/login-clock';

/** The box that asks "Still there?" before an idle logout, or says that the login's hour is over soon. */
@Component({
  selector: 'app-logout-warning',
  template: `
    <!-- The browser's own dialog: it keeps the keyboard inside, and blocks the page behind it. -->
    <dialog
      #dialog
      role="alertdialog"
      aria-labelledby="logout-warning-title"
      aria-describedby="logout-warning-text"
      class="m-auto w-[min(26rem,calc(100%-2.5rem))] rounded-3xl bg-card p-7 text-ink backdrop:bg-bezel/70"
      (cancel)="$event.preventDefault(); clock.stay()"
    >
      @if (clock.warning(); as warning) {
        @if (warning.because === 'idle') {
          <h2 id="logout-warning-title" class="text-3xl font-bold tracking-tight">Still there?</h2>
          <p id="logout-warning-text" class="mt-2 text-lg text-quiet tabular-nums">
            You'll be logged out in {{ warning.secondsLeft }}
            {{ warning.secondsLeft === 1 ? 'second' : 'seconds' }}.
          </p>
          <div class="mt-7 flex flex-col gap-3 sm:flex-row">
            <button type="button" [class]="mainButton" (click)="clock.stay()">
              Stay logged in
            </button>
            <button type="button" [class]="otherButton" (click)="logOut.emit()">Log out</button>
          </div>
        } @else {
          <h2 id="logout-warning-title" class="text-3xl font-bold tracking-tight">
            Your login ends soon
          </h2>
          <p id="logout-warning-text" class="mt-2 text-lg text-quiet">
            To keep your account safe, a login lasts one hour. Finish what you're doing in the next
            few minutes, or log in again now.
          </p>
          <div class="mt-7 flex flex-col gap-3 sm:flex-row">
            <button type="button" [class]="mainButton" (click)="clock.stay()">Got it</button>
            <a href="/oauth2/authorization/keycloak" [class]="otherButton">Log in again</a>
          </div>
        }
      }
    </dialog>
  `,
})
export class LogoutWarning {
  protected readonly clock = inject(LoginClock);
  readonly logOut = output();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly mainButton =
    'flex-1 cursor-pointer rounded-xl bg-button px-5 py-3 text-center text-lg font-semibold text-on-button hover:opacity-90';
  protected readonly otherButton =
    'flex-1 cursor-pointer rounded-xl px-5 py-3 text-center text-lg font-medium hover:bg-page';

  constructor() {
    afterRenderEffect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.clock.warning() && !dialog.open) {
        dialog.showModal();
      } else if (!this.clock.warning() && dialog.open) {
        dialog.close();
      }
    });
  }
}
