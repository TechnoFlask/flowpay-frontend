import { Component, inject } from '@angular/core';
import { Session } from '../core/session';

/** The Customer's home. */
@Component({
  selector: 'app-home',
  host: { class: 'block py-10' },
  template: `<h1 class="text-4xl font-bold tracking-tight">Hello, {{ name }}</h1>`,
})
export class Home {
  protected readonly name = inject(Session).me()?.displayName ?? 'there';
}
