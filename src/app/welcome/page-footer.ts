import { Component } from '@angular/core';

@Component({
  selector: 'app-page-footer',
  host: { class: 'block' },
  template: `
    <footer
      class="flex flex-col gap-6 border-t border-quiet/25 py-8 text-quiet sm:flex-row sm:items-center sm:justify-between"
    >
      <p>© 2026 FlowPay</p>
      <nav aria-label="Footer" class="flex flex-wrap gap-x-6 gap-y-3">
        @for (link of links; track link.href) {
          <a [href]="link.href" class="hover:text-ink">{{ link.label }}</a>
        }
      </nav>
    </footer>
  `,
})
export class PageFooter {
  protected readonly links = [
    { label: 'Your handle', href: '/#your-handle' },
    { label: 'How it works', href: '/#how-it-works' },
    { label: 'Safety', href: '/#safety' },
    { label: 'GitHub', href: 'https://github.com/TechnoFlask/flowpay' },
  ];
}
