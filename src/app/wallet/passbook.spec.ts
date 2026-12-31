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
    gateway.verify();
  });

  function show(...activity: Activity[]) {
    fixture.componentRef.setInput('activity', activity);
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
      await Promise.resolve();
      fixture.detectChanges();
    }
    const slip = () => page.querySelector('app-passbook-slip')!.textContent;

    it('is not loaded before its row is unfolded', () => {
      show(paidYou);

      gateway.expectNone('/api/v1/transfers/one');
      expect(page.querySelector('app-passbook-slip')).toBeNull();
    });

    it('has the note, the exact time and the id', async () => {
      unfold(paidYou);
      expect(slip()).toContain('One moment…');
      await answer({ note: 'Lunch' });

      expect(slip()).toContain('“Lunch”');
      expect(slip()).toContain('30 December 2026, 12:00 PM');
      expect(slip()).toContain('Payment id one');
      expect(page.querySelector('a')).toBeNull();
    });

    it('can be put away, out of reach, and comes back without loading again', async () => {
      unfold(paidYou);
      await answer({ note: 'Lunch' });

      press();
      expect(row().getAttribute('aria-expanded')).toBe('false');
      expect(page.querySelector('app-passbook-slip')!.closest('[inert]')).not.toBeNull();

      press();
      expect(slip()).toContain('“Lunch”');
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
      unfold(paidYou);
      await answer({ note: 'Lunch' });

      show({ ...paidYou, id: 'newer', occurredAt: '2026-12-31T11:00:00+05:30' }, { ...paidYou });

      expect(slip()).toContain('“Lunch”');
      expect(page.querySelectorAll('[aria-expanded=true]').length).toBe(1);
    });

    it.each([
      ['WALLET_TRANSFER_MAXIMUM_EXCEEDED', '₹5,000.00 at a time.'],
      ['WALLET_OUTFLOW_LIMIT_EXCEEDED', '₹5,000.00 in any 24 hours.'],
    ])('says which limit was in the way: %s', async (declineReason, limit) => {
      unfold({ ...youPaid, status: 'DECLINED', declineReason });
      await answer({ note: null, limitValue: inr('5000.00') });

      expect(slip()).toContain('No note with this one.');
      expect(slip().replace(/\s+/g, ' ')).toContain(`The most you could send was ${limit}`);
    });

    it('fails alone, and can be tried again', async () => {
      unfold(paidYou);
      await answer({}, 503);
      expect(slip()).toContain("We couldn't load the note.");
      expect(slip()).toContain('Payment id one');

      page.querySelector<HTMLElement>('app-passbook-slip button')!.click();
      fixture.detectChanges();
      await answer({ note: 'Lunch' });
      expect(slip()).toContain('“Lunch”');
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
