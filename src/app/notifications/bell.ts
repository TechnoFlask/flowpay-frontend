import { DatePipe } from '@angular/common';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Handle } from '../shared/handle';
import { justPrinted } from '../shared/just-printed';
import { NotificationService } from './notification-service';

/** A bell that prints the Customer's notifications on a strip of receipt paper. */
@Component({
  selector: 'app-bell',
  imports: [DatePipe, Handle, RouterLink],
  host: {
    '(document:click)': 'closeFromOutside($event)',
    '(keydown.escape)': 'closeWithKey()',
  },
  template: `
    <button
      #bell
      type="button"
      class="relative grid size-11 cursor-pointer place-items-center rounded-full hover:bg-on-panel/10"
      [class.bg-on-panel/10]="isOpen()"
      [attr.aria-label]="service.hasUnread() ? 'Notifications, some unread' : 'Notifications'"
      [attr.aria-expanded]="isOpen()"
      (click)="toggle()"
    >
      <svg viewBox="0 0 24 24" class="size-6 fill-none stroke-current stroke-2" aria-hidden="true">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M18 9a6 6 0 0 0-12 0c0 6-2.5 7.5-2.5 7.5h17S18 15 18 9M10 20a2.2 2.2 0 0 0 4 0"
        />
      </svg>
      @if (service.hasUnread()) {
        <span
          class="absolute top-2 right-2 size-3 rounded-full border-2 border-panel bg-danger"
        ></span>
      }
    </button>

    <section class="roll" aria-label="Notifications" [attr.inert]="isOpen() ? null : ''">
      <div class="feed" [attr.inert]="isOpen() ? null : ''">
        <div>
          <div class="flow-root">
            @let notifications = service.notifications();
            <div class="roll-paper">
              <h2 class="text-2xl font-bold tracking-tight">Notifications</h2>

              @if (notifications.state === 'failed') {
                <p role="alert" class="mt-3 text-lg leading-snug">
                  We couldn't check for new notifications.
                  <button
                    type="button"
                    class="cursor-pointer font-semibold underline underline-offset-4 outline-on-accent"
                    (click)="service.reload()"
                  >
                    Try again
                  </button>
                </p>
              }
              @if (notifications.value; as page) {
                <ul class="mt-3 divide-y-2 divide-dashed divide-on-accent/25">
                  @for (notification of page.items; track notification.id) {
                    <li class="py-3" [class.just-printed]="justPrinted().has(notification.id)">
                      <p
                        class="text-lg leading-snug break-words"
                        [class.font-semibold]="!notification.readAt"
                      >
                        @for (part of parts(notification.body); track $index) {
                          @if ($odd) {
                            <app-handle [handle]="part" />
                          } @else {
                            <span>{{ part }}</span>
                          }
                        }
                      </p>
                      <p class="mt-1 flex items-center justify-between text-on-accent/75">
                        {{ notification.occurredAt | date: 'd MMM y, h:mm a' : '+0530' }}
                        @if (!notification.readAt) {
                          <span class="stamp text-received">New</span>
                        }
                      </p>
                    </li>
                  } @empty {
                    <li class="py-3 text-lg">Nothing yet. We'll tell you here when money moves.</li>
                  }
                </ul>
                <div class="mt-3 flex flex-wrap gap-2">
                  @if (page.nextCursor && notifications.state !== 'failed') {
                    <button
                      type="button"
                      class="slip-button"
                      [disabled]="notifications.loading"
                      (click)="service.showMore()"
                    >
                      Show more
                    </button>
                  }
                  <a routerLink="/activity" class="slip-link" (click)="toggle()">Open passbook</a>
                </div>
              } @else if (notifications.state !== 'failed') {
                <p role="status" class="mt-3 text-lg">One moment…</p>
              }
            </div>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class Bell {
  protected readonly service = inject(NotificationService);
  protected readonly isOpen = signal(false);
  protected readonly justPrinted = justPrinted(() => this.service.notifications().value?.items);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly bell = viewChild.required<ElementRef<HTMLButtonElement>>('bell');

  /**
   * Read when it is opened, and again when it is closed for what came meanwhile. Not as they come: the
   * roll may lie open with nobody there.
   */
  protected toggle(): void {
    this.isOpen.update((isOpen) => !isOpen);
    this.service.markRead();
  }

  protected closeFromOutside(click: Event): void {
    if (this.isOpen() && !click.composedPath().includes(this.host)) {
      this.toggle();
    }
  }

  protected closeWithKey(): void {
    if (this.isOpen()) {
      this.toggle();
      this.bell().nativeElement.focus();
    }
  }

  /** Every second part is a handle. */
  protected parts(body: string): string[] {
    return body.split(/([a-z]+\.[a-z]+\.\d+@flowpay)/);
  }
}
