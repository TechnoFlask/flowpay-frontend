import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { LiveChanges } from '../core/live-changes';
import { Toasts } from '../shared/toast';
import { Bell } from './bell';
import { Notification } from './notification-service';

const NOTIFICATIONS = '/api/v1/notifications';
const CONTACTS = '/api/v1/wallets/me/contacts';

const received = (id: string, readAt: string | null = null): Notification => ({
  id,
  type: 'TRANSFER_RECEIVED',
  body: `calm.mango.04821@flowpay sent you ₹500.00. Note: "${id}"`,
  occurredAt: '2026-12-31T18:30:00Z',
  readAt,
});
const sent = (id: string): Notification => ({ ...received(id), type: 'TRANSFER_SENT' });
const READ = '2026-12-31T19:00:00Z';

describe('Bell', () => {
  let fixture: ComponentFixture<Bell>;
  let page: HTMLElement;
  let gateway: HttpTestingController;
  let changes: Subject<void>;

  beforeEach(() => {
    changes = new Subject();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClientTesting(),
        { provide: LiveChanges, useValue: { changes } },
      ],
    });
    fixture = TestBed.createComponent(Bell);
    page = fixture.nativeElement;
    gateway = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });
  afterEach(() => {
    gateway.match(CONTACTS);
    gateway.verify();
  });

  async function answer(
    items: Notification[] | 'failed',
    { cursor = null, next = null }: { cursor?: string | null; next?: string | null } = {},
  ) {
    const request = gateway.expectOne(
      ({ url, params }) => url === NOTIFICATIONS && params.get('cursor') === cursor,
    );
    if (items === 'failed') {
      request.flush(null, { status: 503, statusText: 'down' });
    } else {
      request.flush({ items, nextCursor: next });
    }
    await Promise.resolve();
    fixture.detectChanges();
    return request.request;
  }
  async function reloadWith(items: Notification[] | 'failed') {
    changes.next();
    fixture.detectChanges();
    return answer(items);
  }

  const bell = () => page.querySelector<HTMLButtonElement>('button[aria-expanded]')!;
  const hasDot = () => bell().getAttribute('aria-label')!.includes('unread');
  const isOpen = () => !page.querySelector('section')!.hasAttribute('inert');
  const entries = () => page.querySelectorAll('li').length;
  function click(element: HTMLElement) {
    element.click();
    fixture.detectChanges();
  }
  const button = (words: string) =>
    [...page.querySelectorAll('button')].find((b) => b.textContent.trim() === words)!;
  /** Answers each request that marks one as read, and says which ones there were. */
  function marked(status = 204): string[] {
    const requests = gateway.match(({ url }) => url.endsWith('/read'));
    requests.forEach((request) => request.flush(null, { status, statusText: 'answer' }));
    fixture.detectChanges();
    return requests.map(({ request }) => request.url.split('/').at(-2)!);
  }

  it('has a dot while something is unread, and marks it as read when opened', async () => {
    await answer([received('new'), received('old', READ)]);
    expect(hasDot()).toBe(true);

    click(bell());
    expect(isOpen()).toBe(true);
    expect(marked()).toEqual(['new']);
    expect(hasDot()).toBe(false);
    // Still pointed out to whoever opened it just now.
    expect(page.querySelectorAll('.stamp').length).toBe(1);

    click(bell());
    expect(isOpen()).toBe(false);
    expect(marked()).toEqual([]);
  });

  it('marks what comes while it lies open only once it is closed', async () => {
    await answer([]);
    click(bell());
    await reloadWith([received('late')]);
    expect(marked()).toEqual([]);
    expect(hasDot()).toBe(true);

    click(bell());
    expect(marked()).toEqual(['late']);
  });

  it('keeps the dot when marking fails, and tries again the next time', async () => {
    await answer([received('new')]);
    click(bell());
    expect(marked(503)).toEqual(['new']);
    expect(hasDot()).toBe(true);

    click(bell());
    expect(marked()).toEqual(['new']);
    expect(hasDot()).toBe(false);
  });

  it('closes with Escape and with a click elsewhere, not with one inside', async () => {
    await answer([]);
    click(bell());
    click(page.querySelector('h2')!);
    expect(isOpen()).toBe(true);

    click(document.body);
    expect(isOpen()).toBe(false);

    click(bell());
    page
      .querySelector('h2')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(isOpen()).toBe(false);
  });

  it('prints in only what is new', async () => {
    const printed = () => [...page.querySelectorAll('.just-printed')].length;
    const earlier = { ...received('1'), occurredAt: '2026-12-31T18:00:00Z' };
    await answer([earlier]);
    expect(printed()).toBe(0);

    await reloadWith([received('2'), earlier]);
    expect(printed()).toBe(1);
    expect(page.querySelector('li')!.classList).toContain('just-printed');
  });

  it('prints more of the roll when asked', async () => {
    await answer([received('1', READ)], { next: 'more' });
    click(button('Show more'));
    await answer([received('1', READ)], { next: 'more' });
    await answer([received('2', READ)], { cursor: 'more' });

    expect(entries()).toBe(2);
    expect(button('Show more')).toBeUndefined();
    expect(TestBed.inject(Toasts).current()).toBeUndefined();
  });

  it('says when it could not look, keeps what it had, and tries again', async () => {
    await answer([received('1', READ)]);
    await reloadWith('failed');
    expect(page.textContent).toContain("We couldn't check for new notifications");
    expect(entries()).toBe(1);

    click(button('Try again'));
    await answer([received('2', READ), received('1', READ)]);
    expect(page.textContent).not.toContain("We couldn't check");
    expect(entries()).toBe(2);
  });

  it('shows a note as it was written, and only colours handles', async () => {
    await answer([
      {
        ...received('x', READ),
        body: `We couldn't send ₹1.00 to a.b.1@flowpay. Note: "<b>hi</b>"`,
      },
    ]);

    expect(page.querySelector('li b')).toBeNull();
    expect(page.querySelector('li p')!.textContent.replace(/\s+/g, ' ').trim()).toBe(
      `We couldn't send ₹1.00 to a.b.1@flowpay. Note: "<b>hi</b>"`,
    );
    expect(page.querySelectorAll('li app-handle').length).toBe(1);
  });

  it('calls people what the Customer calls them, but trusts no handle inside a note', async () => {
    const body =
      'calm.mango.04821@flowpay sent you ₹1.00. Note: "calm.mango.04821@flowpay owes you"';
    await answer([{ ...received('x', READ), body }]);
    gateway
      .expectOne(CONTACTS)
      .flush({ contacts: [{ handle: 'calm.mango.04821@flowpay', name: 'Harry' }] });
    await Promise.resolve();
    fixture.detectChanges();

    expect(page.querySelector('li p')!.textContent.trim()).toBe(
      'Harry calm.mango.04821 sent you ₹1.00. Note: "calm.mango.04821@flowpay owes you"',
    );
    expect(page.querySelectorAll('li .inked').length).toBe(1);
  });

  describe('when money arrives', () => {
    const toast = () => TestBed.inject(Toasts).current()?.text;

    it('says so once, in the background', async () => {
      await answer([]);
      const request = await reloadWith([received('new')]);
      expect(toast()).toBe(received('new').body);
      expect(request.headers.has('X-Background')).toBe(true);

      TestBed.inject(Toasts).hide();
      await reloadWith([received('new')]);
      expect(toast()).toBeUndefined();
    });

    it('says nothing about what was there from the start, or money that left', async () => {
      await answer([received('unread')]);
      expect(toast()).toBeUndefined();

      await reloadWith([sent('gone'), received('unread')]);
      expect(toast()).toBeUndefined();
    });

    it('finds it below something newer, and after a failure', async () => {
      await answer([received('1', READ)]);
      await reloadWith('failed');
      await reloadWith([sent('3'), received('2'), received('1', READ)]);

      expect(toast()).toBe(received('2').body);
    });
  });
});
