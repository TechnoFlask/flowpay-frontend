import { Component } from '@angular/core';

/** The admins' dashboard. They only read. */
@Component({
  selector: 'app-admin',
  host: { class: 'block py-10' },
  template: `<h1 class="text-4xl font-bold tracking-tight">Admin</h1>`,
})
export class Admin {}
