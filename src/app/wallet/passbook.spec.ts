import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Activity } from './activity-service';
import { Passbook } from './passbook';

const inr = (amount: `${number}`) => ({ amount, currency: 'INR' });
const paidYou: Activity = {
  id: 'one',
  kind: 'TRANSFER',
  direction: 'IN',
  status: 'COMPLETED',
  amount: inr('500.00'),
  counterpartyHandle: 'calm.mango.04821@flowpay',
  occurredAt: '2026-12-30T12:00:00+05:30',
};
const youPaid: Activity = { ...paidYou, direction: 'OUT' };
const byCard: Activity = { ...paidYou, kind: 'FUNDING', counterpartyHandle: null };
const dispute: Activity = {
  ...byCard,
  id: 'journal-entry',
  kind: 'DISPUTE_HOLD',
  direction: 'OUT',
  fundingId: 'top-up-9',
};

const CONTACTS = '/api/v1/wallets/me/contacts';

describe('Passbook', () => {
  let fixture: ComponentFixture<Passbook>;
  let page: HTMLElement;
  let gateway: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-31T12:00:00+05:30'), toFake: ['Date'] });
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClientTesting()] });
    fixture = TestBed.createComponent(Passbook);
    page = fixture.nativeElement;
    gateway = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    vi.useRealTimers();
    gateway.match(CONTACTS);
    gateway.verify();
  });

  function show(...activity: Activity[]) {
    fixture.componentRef.setInput('activity', activity);
    fixture.detectChanges();
  }
  async function settle() {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }
  const stamp = () => page.querySelector('.stamp')?.textContent;

  it.each<[string, Activity, string, string, string | undefined]>([
    ['received', paidYou, 'Paid you', '+₹500.00', undefined],
    ['sent', youPaid, 'You paid', '−₹500.00', undefined],
    [
      'not sent',
      { ...youPaid, status: 'DECLINED', declineReason: 'WALLET_INSUFFICIENT_MAIN_BALANCE' },
      "You didn't have enough money",
      '₹500.00',
      'Declined',
    ],
    ['added', byCard, 'Added by card', '+₹500.00', undefined],
    ['on its way', { ...byCard, status: 'PENDING' }, 'Adding by card', '₹500.00', 'Not finished'],
    [
      'not added',
      { ...byCard, status: 'DECLINED', declineReason: 'WALLET_FUNDING_LIMIT_EXCEEDED' },
      'More than you can add in 24 hours',
      '₹500.00',
      'Declined',
    ],
    ['held', { ...dispute, status: 'HELD' }, 'Until the bank decides', '−₹500.00', 'On hold'],
    ['held before', { ...dispute, status: 'RELEASED' }, 'Held until', '−₹500.00', undefined],
    ['lost', { ...dispute, status: 'LOST' }, 'gave it back to the card', '−₹500.00', undefined],
    ['won', { ...dispute, direction: 'IN' }, 'Decided for you', '+₹500.00', undefined],
  ])('writes down money that was %s', (_, movement, wording, amount, stamped) => {
    show(movement);

    expect(page.textContent).toContain(wording);
    expect(/[+−]?₹500\.00/.exec(page.textContent)?.[0]).toBe(amount);
    expect(stamp()).toBe(stamped);
  });

  it('gives a reason even for a code it does not know', () => {
    show({ ...youPaid, status: 'DECLINED', declineReason: 'SOMETHING_NEW' });

    expect(page.textContent).toContain('Something went wrong on our side');
  });

  describe('a slip', () => {
    const row = () => page.querySelector<HTMLElement>('[aria-expanded]')!;
    function press() {
      row().click();
      fixture.detectChanges();
    }
    function unfold(movement: Activity) {
      show(movement);
      press();
    }
    async function answer(body: object, status = 200) {
      gateway.expectOne('/api/v1/transfers/one').flush(body, { status, statusText: 'answer' });
      await settle();
    }
    const slip = () => page.querySelector('app-passbook-slip')!.textContent;

    const overLimit: Activity = {
      ...youPaid,
      status: 'DECLINED',
      declineReason: 'WALLET_TRANSFER_MAXIMUM_EXCEEDED',
    };

    it('has the exact time and the id, and has nothing to load', () => {
      show(paidYou);
      expect(page.querySelector('app-passbook-slip')).toBeNull();
      press();

      expect(slip()).toContain('30 December 2026, 12:00 PM');
      expect(slip()).toContain('Payment id one');
      expect(page.querySelector('a')).toBeNull();
    });

    it('can be put away, out of reach, and comes back without loading again', async () => {
      unfold(overLimit);
      expect(slip()).toContain('One moment…');
      await answer({ limitValue: inr('5000.00') });

      press();
      expect(row().getAttribute('aria-expanded')).toBe('false');
      expect(page.querySelector('app-passbook-slip')!.closest('[inert]')).not.toBeNull();

      press();
      expect(slip()).toContain('₹5,000.00');
      expect(page.querySelector('app-passbook-slip')!.closest('[inert]')).toBeNull();
    });

    it.each([
      ['unfolds below the edge', { top: 250, bottom: 420 }, 120],
      ['is longer than the book', { top: 250, bottom: 900 }, 150],
      ['is in sight', { top: 150, bottom: 300 }, undefined],
    ])('scrolls the book as far as needed when it %s', (_, place, distance) => {
      show(paidYou);
      const feed = page.querySelector('.feed')!;
      const scrolled = feed.closest('section')!.parentElement!;
      const scrollBy = (scrolled.scrollBy = vi.fn());
      scrolled.getBoundingClientRect = () => ({ top: 100, bottom: 300 }) as DOMRect;
      page.querySelector('li')!.getBoundingClientRect = () => place as DOMRect;

      feed.dispatchEvent(new Event('transitionend'));

      expect(scrollBy.mock.calls).toEqual(distance ? [[{ top: distance }]] : []);
    });

    it('stays as it is, and loads nothing again, when the list is refreshed', async () => {
      unfold(overLimit);
      await answer({ limitValue: inr('5000.00') });

      show({ ...paidYou, id: 'newer', occurredAt: '2026-12-31T11:00:00+05:30' }, { ...overLimit });

      expect(slip()).toContain('₹5,000.00');
      expect(page.querySelectorAll('[aria-expanded=true]').length).toBe(1);
    });

    it.each([
      ['WALLET_TRANSFER_MAXIMUM_EXCEEDED', '₹5,000.00 at a time.'],
      ['WALLET_OUTFLOW_LIMIT_EXCEEDED', '₹5,000.00 in any 24 hours.'],
    ])('says which limit was in the way: %s', async (declineReason, limit) => {
      unfold({ ...youPaid, status: 'DECLINED', declineReason });
      await answer({ limitValue: inr('5000.00') });

      expect(slip().replace(/\s+/g, ' ')).toContain(`The most you could send was ${limit}`);
    });

    it('fails alone, and can be tried again', async () => {
      unfold(overLimit);
      await answer({}, 503);
      expect(slip()).toContain("We couldn't load the limit.");
      expect(slip()).toContain('Payment id one');

      page.querySelector<HTMLElement>('app-passbook-slip [role=alert] button')!.click();
      fixture.detectChanges();
      await answer({ limitValue: inr('5000.00') });
      expect(slip()).toContain('₹5,000.00');
    });

    it.each<[string, Activity, string | undefined]>([
      ['not finished', { ...byCard, status: 'PENDING' }, '/top-ups/one'],
      ['not added', { ...byCard, status: 'DECLINED' }, '/top-ups/one'],
      ['added', byCard, undefined],
      ['in dispute', { ...dispute, status: 'HELD' }, undefined],
    ])('leads to a top-up only if there is more to know: %s', (_, movement, address) => {
      unfold(movement);

      expect(page.querySelector('a')?.getAttribute('href')).toBe(address);
    });
  });

  it('shows the note in the row, beside the reason if there is one', () => {
    show({ ...paidYou, note: 'Lunch' });
    expect(page.textContent).toContain('“Lunch”');
    expect(page.textContent).not.toContain('Paid you');

    show({
      ...youPaid,
      note: 'Lunch',
      status: 'DECLINED',
      declineReason: 'WALLET_INSUFFICIENT_MAIN_BALANCE',
    });
    expect(page.textContent).toContain("You didn't have enough money");
    expect(page.textContent).toContain('“Lunch”');
  });

  describe('a name for somebody', () => {
    const HANDLE = 'calm.mango.04821@flowpay';
    const twice = [paidYou, { ...youPaid, id: 'two' }];
    const names = () =>
      [...page.querySelectorAll('li .inked:not(input)')].map((n) => n.textContent);
    const line = () => page.querySelector<HTMLInputElement>('app-name-line input')!;
    const button = (label: string) =>
      [...page.querySelectorAll<HTMLButtonElement>('app-name-line button')].find(
        (b) => b.textContent.trim() === label,
      );

    async function open(...contacts: { handle: string; name: string }[]) {
      show(...twice);
      gateway.expectOne(CONTACTS).flush({ contacts });
      await settle();
      page.querySelector<HTMLElement>('[aria-expanded]')!.click();
      fixture.detectChanges();
    }
    function write(name: string) {
      line().value = name;
      line().dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }
    function send() {
      page.querySelector('app-name-line form')!.dispatchEvent(new Event('submit'));
    }
    async function answered(method: string, status = 204, body: object | null = null) {
      const call = gateway.expectOne({ method, url: `${CONTACTS}/${HANDLE}` });
      call.flush(body, { status, statusText: 'answer' });
      await settle();
      return call.request.body;
    }

    it('is written once and stands in every row, over the handle', async () => {
      await open();
      expect(names()).toEqual([]);
      expect(button('Write it in')).toBeUndefined();

      write('  Harry\tJ ');
      button('Write it in')!.click();
      expect(await answered('PUT')).toEqual({ name: 'Harry J' });

      expect(names()).toEqual(['Harry J', 'Harry J']);
      expect(page.querySelector('li app-handle')!.textContent).toBe('calm.mango.04821');
      expect(line().value).toBe('Harry J');
      expect(button('Write it in')).toBeUndefined();
    });

    it('can be changed, and crossed out', async () => {
      await open({ handle: HANDLE, name: 'Harry' });
      write('Potter');
      send();
      expect(await answered('PUT')).toEqual({ name: 'Potter' });
      expect(names()).toEqual(['Potter', 'Potter']);

      button('Cross it out')!.click();
      await answered('DELETE');
      expect(names()).toEqual([]);
      expect(line().value).toBe('');
    });

    it('is crossed out by an empty line too', async () => {
      await open({ handle: HANDLE, name: 'Harry' });
      write('  ');
      send();
      await answered('DELETE');

      expect(names()).toEqual([]);
    });

    it('sends nothing when nothing changed, and only one request at a time', async () => {
      await open({ handle: HANDLE, name: 'Harry' });
      send();
      await settle();
      gateway.expectNone(`${CONTACTS}/${HANDLE}`);

      write('Potter');
      send();
      send();
      await answered('PUT');
    });

    it.each([
      [503, 'SERVICE_UNAVAILABLE', 'Try again.'],
      [422, 'VALIDATION_FAILED', "can't be written here"],
      [422, 'WALLET_TOO_MANY_CONTACTS', 'Cross one out first'],
    ])('keeps what was typed when it fails: %s %s', async (status, code, words) => {
      await open({ handle: HANDLE, name: 'Harry' });
      write('Potter');
      send();
      await answered('PUT', status, { code });

      expect(page.querySelector('app-name-line [role=status]')!.textContent).toContain(words);
      expect(line().value).toBe('Potter');
      expect(names()).toEqual(['Harry', 'Harry']);
    });

    it('is not lost while it is being written and the list is refreshed', async () => {
      await open();
      write('Har');
      show({ ...paidYou, id: 'newer', occurredAt: '2026-12-31T11:00:00+05:30' }, ...twice);

      expect(line().value).toBe('Har');
    });

    it('goes by the handle until the names can be loaded', async () => {
      show(paidYou);
      gateway.expectOne(CONTACTS).flush(null, { status: 503, statusText: 'down' });
      await settle();

      expect(names()).toEqual([]);
      expect(page.querySelector('li app-handle')!.textContent).toContain('calm.mango.04821');

      // One written meanwhile is there at once.
      page.querySelector<HTMLElement>('[aria-expanded]')!.click();
      fixture.detectChanges();
      write('Harry');
      send();
      await answered('PUT');
      expect(names()).toEqual(['Harry']);
    });
  });

  it('writes each day once, and the year only when it is another one', () => {
    show(
      { ...paidYou, id: 'a', occurredAt: '2026-12-31T09:00:00+05:30' },
      { ...paidYou, id: 'b', occurredAt: '2026-12-31T08:00:00+05:30' },
      { ...paidYou, id: 'c', occurredAt: '2025-01-02T08:00:00+05:30' },
    );

    const days = [...page.querySelectorAll('h3')].map((day) => day.textContent.trim());
    expect(days).toEqual(['31 Dec', '2 Jan 2025']);
    expect(page.querySelectorAll('li').length).toBe(3);
  });

  it('starts a day at midnight in India, whatever clock the reader has', () => {
    show(
      { ...paidYou, id: 'after', occurredAt: '2026-11-30T18:30:00Z' },
      { ...paidYou, id: 'before', occurredAt: '2026-11-30T18:29:59Z' },
    );

    const days = [...page.querySelectorAll('h3')].map((day) =>
      day.textContent.replace(/\s+/g, ' ').trim(),
    );
    expect(days).toEqual(['1 Dec', '30 Nov']);
  });

  it('prints only what is new, not what was there or what is older', () => {
    const older = { ...paidYou, id: 'older', occurredAt: '2026-12-29T12:00:00+05:30' };
    const newer = { ...paidYou, id: 'newer', occurredAt: '2026-12-31T11:00:00+05:30' };
    const printed = () => page.querySelectorAll('.just-printed').length;

    show(paidYou);
    expect(printed()).toBe(0);
    show(paidYou, older);
    expect(printed()).toBe(0);
    show(newer, paidYou, older);
    expect(printed()).toBe(1);
    expect(page.querySelector('li')!.classList).toContain('just-printed');

    // Checking again straight away doesn't cut it short.
    show(newer, paidYou, older);
    expect(printed()).toBe(1);
  });

  it('says so when nothing has happened yet', () => {
    show();

    expect(page.textContent).toContain('Nothing here yet.');
  });
});
