import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { LiveChanges } from '../core/live-changes';
import { WalletService } from '../wallet/wallet-service';
import { ActivityPage } from './activity';

const ACTIVITY = '/api/v1/wallets/me/activity';
const MONTHS = '/api/v1/wallets/me/months';

const inr = (amount: string) => ({ amount, currency: 'INR' });

/** Twenty movements, each a minute older than the one before. */
const page = (from: number, nextCursor: string | null) => ({
  items: Array.from({ length: 20 }, (_, i) => ({
    id: `movement-${from + i}`,
    kind: 'FUNDING',
    direction: 'IN',
    status: 'COMPLETED',
    amount: { amount: '100.00', currency: 'INR' },
    occurredAt: new Date(Date.UTC(2026, 11, 30, 12, -from - i)).toISOString(),
  })),
  nextCursor,
});

describe('ActivityPage', () => {
  let fixture: ComponentFixture<ActivityPage>;
  let gateway: HttpTestingController;
  let changes: Subject<void>;
  let wallet: WritableSignal<object>;

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-31T12:00:00+05:30'), toFake: ['Date'] });
    changes = new Subject();
    // Opened on 1 November in India, though it was still October in London.
    wallet = signal({
      state: 'here',
      value: {
        handle: 'calm.mango.04821@flowpay',
        provisionedAt: '2026-10-31T18:30:00Z',
        mainBalance: inr('1234.50'),
      },
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClientTesting(),
        { provide: LiveChanges, useValue: { changes } },
        { provide: WalletService, useValue: { wallet } },
      ],
    });
    fixture = TestBed.createComponent(ActivityPage);
    gateway = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });
  // Never a page that nobody asked for.
  afterEach(() => {
    vi.useRealTimers();
    gateway.match(MONTHS);
    gateway.match('/api/v1/wallets/me/contacts');
    gateway.verify();
  });

  async function answer(cursor: string | null, body: object, status = 200, month = '2026-12') {
    const request = gateway.expectOne(
      ({ url, params }) =>
        url === ACTIVITY && params.get('month') === month && params.get('cursor') === cursor,
    );
    request.flush(body, { status, statusText: 'answer' });
    await Promise.resolve();
    fixture.detectChanges();
    return request.request;
  }

  const rows = () => fixture.nativeElement.querySelectorAll('li').length;
  const button = () =>
    fixture.nativeElement.querySelector('button:not([aria-expanded])') as HTMLButtonElement | null;

  it('adds a page at a time, until there are no more', async () => {
    await answer(null, page(0, 'next'));
    expect(rows()).toBe(20);

    button()!.click();
    fixture.detectChanges();
    expect(rows()).toBe(20);
    expect(button()!.disabled).toBe(true);

    await answer(null, page(0, 'next'));
    await answer('next', page(20, null));
    expect(rows()).toBe(40);
    expect(button()).toBeNull();
  });

  it('keeps what is shown while checking again, in the background', async () => {
    await answer(null, page(0, 'next'));
    changes.next();
    fixture.detectChanges();
    expect(rows()).toBe(20);
    expect(button()!.disabled).toBe(false);

    const request = await answer(null, {}, 503);
    expect(request.headers.has('X-Background')).toBe(true);
    expect(rows()).toBe(20);
  });

  it('says so when showing more fails, and tries the same again', async () => {
    await answer(null, page(0, 'next'));
    button()!.click();
    fixture.detectChanges();
    await answer(null, page(0, 'next'));
    await answer('next', {}, 503);
    expect(rows()).toBe(20);
    expect(fixture.nativeElement.textContent).toContain('something may be missing');

    button()!.click();
    fixture.detectChanges();
    await answer(null, page(0, 'next'));
    await answer('next', page(20, null));
    expect(rows()).toBe(40);
    expect(fixture.nativeElement.textContent).not.toContain('something may be missing');
  });

  it('has the balance on its cover, but never one that may be out of date', async () => {
    await answer(null, page(0, null));
    expect(fixture.nativeElement.textContent).toContain('₹1,234.50');

    wallet.update((last) => ({ ...last, state: 'failed' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('₹1,234.50');
  });

  describe('turning to another month', () => {
    const heading = () =>
      fixture.nativeElement.querySelector('h2').textContent.replace(/\s+/g, ' ').trim();
    /** The tabs, with the open one in brackets. */
    const tabs = () =>
      [...fixture.nativeElement.querySelectorAll('nav a')].map((tab) => {
        const month = tab.getAttribute('href').replace('/?month=', '');
        return tab.getAttribute('aria-current') ? `[${month}]` : month;
      });
    function turnTo(month: string) {
      fixture.componentRef.setInput('month', month);
      fixture.detectChanges();
    }

    it('has a tab for each month, back to the one the wallet was opened in', async () => {
      await answer(null, page(0, null));
      expect(heading()).toBe('December 2026');
      expect(tabs()).toEqual(['[2026-12]', '2026-11']);

      turnTo('2026-11');
      expect(heading()).toBe('November 2026');
      expect(tabs()).toEqual(['2026-12', '[2026-11]']);
      await answer(null, page(0, null), 200, '2026-11');
    });

    it("never shows the last month's rows, and starts at the first page again", async () => {
      await answer(null, page(0, 'next'));
      button()!.click();
      fixture.detectChanges();
      await answer(null, page(0, 'next'));
      await answer('next', page(20, null));

      turnTo('2026-11');
      expect(rows()).toBe(0);

      await answer(null, { items: [], nextCursor: null }, 200, '2026-11');
      expect(fixture.nativeElement.textContent).toContain('No money moved in November 2026.');
    });

    it("crosses New Year, and offers January only once it's January in India", async () => {
      vi.setSystemTime(new Date('2026-12-31T18:30:00Z'));
      turnTo('2026-12');
      await answer(null, page(0, null));
      expect(tabs()).toEqual(['2027-01', '[2026-12]', '2026-11']);

      turnTo('2027-01');
      expect(tabs()).toEqual(['[2027-01]', '2026-12', '2026-11']);
      await answer(null, page(0, null), 200, '2027-01');
    });

    it.each(['march', '2026-13', '2027-01', '9999-99'])(
      'takes "%s" as this month',
      async (month) => {
        turnTo(month);
        expect(heading()).toBe('December 2026');
        await answer(null, page(0, null));
      },
    );
  });

  describe('the totals of a month', () => {
    const totals = (net: string) => ({
      months: [{ month: '2026-12', in: inr('900.00'), out: inr('100.00'), net: inr(net) }],
    });
    async function answerMonths(body: object, status = 200) {
      gateway.expectOne(MONTHS).flush(body, { status, statusText: 'answer' });
      await Promise.resolve();
      fixture.detectChanges();
    }
    const net = () =>
      fixture.nativeElement.querySelector('app-month-ring svg')?.getAttribute('aria-label');

    it('are loaded again when something changes, and kept when that fails', async () => {
      await answer(null, page(0, null));
      await answerMonths(totals('800.00'));
      expect(net()).toBe('Net +₹800.00');

      for (const [body, status, expected] of [
        [totals('850.00'), 200, 'Net +₹850.00'],
        [{}, 503, 'Net +₹850.00'],
      ] as const) {
        changes.next();
        fixture.detectChanges();
        await answer(null, page(0, null));
        await answerMonths(body, status);
        expect(net()).toBe(expected);
      }
      expect(fixture.nativeElement.textContent).toContain('something may be missing');
    });

    it('are left out when they fail, with every row there, and come back on Try again', async () => {
      await answer(null, page(0, null));
      await answerMonths({}, 503);

      expect(net()).toBeUndefined();
      expect(rows()).toBe(20);
      expect(fixture.nativeElement.textContent).toContain('December 2026');

      const buttons: HTMLButtonElement[] = [...fixture.nativeElement.querySelectorAll('button')];
      buttons.find((button) => button.textContent.trim() === 'Try again')!.click();
      fixture.detectChanges();
      await answer(null, page(0, null));
      await answerMonths(totals('800.00'));

      expect(net()).toBe('Net +₹800.00');
      expect(fixture.nativeElement.textContent).not.toContain('something may be missing');
    });
  });

  it('offers to try again when nothing could be loaded', async () => {
    await answer(null, {}, 503);
    expect(fixture.nativeElement.textContent).toContain("We couldn't load your passbook");

    button()!.click();
    fixture.detectChanges();
    await answer(null, page(0, null));
    expect(rows()).toBe(20);
  });
});
