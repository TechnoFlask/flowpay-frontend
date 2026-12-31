import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { LiveChanges } from '../core/live-changes';
import { Session } from '../core/session';
import { Payment, UnfinishedPayment } from '../wallet/unfinished-payment';
import { WalletService } from '../wallet/wallet-service';
import { Home } from './home';

const WALLET = '/api/v1/wallets/me';
const ACTIVITY = '/api/v1/wallets/me/activity';
const KYC = '/api/v1/kyc/applications/current';

const inr = (amount: string) => ({ amount, currency: 'INR' });
const wallet = {
  handle: 'calm.mango.04821@flowpay',
  status: 'OPEN',
  mainBalance: inr('1700.00'),
  disputedBalance: inr('0.00'),
  limits: {
    transferMaximum: inr('5000.00'),
    fundingMaximum: inr('5000.00'),
    outflow: { limit: inr('10000.00'), used: inr('1500.00'), remaining: inr('8500.00') },
    funding: { limit: inr('10000.00'), used: inr('6000.00'), remaining: inr('4000.00') },
    balanceCap: { limit: inr('10000.00'), remaining: inr('8300.00') },
  },
};
const noWallet = { status: 409, body: { code: 'WALLET_NOT_PROVISIONED' } };

const rejectedUntil = (canResubmitAt: string) => ({ status: 'REJECTED', canResubmitAt });

describe('Home', () => {
  let fixture: ComponentFixture<Home>;
  let gateway: HttpTestingController;
  let changes: Subject<void>;

  beforeEach(() => {
    changes = new Subject();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClientTesting(),
        { provide: LiveChanges, useValue: { changes } },
        { provide: Session, useValue: { me: () => ({ customerId: 'asha' }) } },
      ],
    });
    fixture = TestBed.createComponent(Home);
    gateway = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  // Nothing was asked that the test didn't expect: above all, no KYC when the Wallet failed.
  afterEach(() => {
    gateway.match(({ url }) => url === ACTIVITY); // Has tests of its own, below.
    gateway.match('/api/v1/wallets/me/contacts');
    gateway.verify();
  });

  async function answer(url: string, { status = 200, body }: { status?: number; body: object }) {
    gateway.expectOne(url).flush(body, { status, statusText: 'answer' });
    // The answer to one question can lead to the next.
    await Promise.resolve();
    fixture.detectChanges();
  }

  async function reload() {
    TestBed.inject(WalletService).reload();
    fixture.detectChanges();
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent;
  const all = (selector: string): HTMLElement[] => [
    ...fixture.nativeElement.querySelectorAll(selector),
  ];
  const limits = () =>
    all('.limit-pocket').map((limit) =>
      [...limit.children].map((line) => line.textContent.trim().replace(/\s+/g, ' ')).join(' '),
    );
  const inkOf = () => all('.limit-pocket .limit-ink').map((ink) => ink.style.width);

  it('shows the balance, the handle and what can still be sent', async () => {
    await answer(WALLET, { body: wallet });

    expect(text()).toContain('₹1,700.00');
    expect(text()).toContain('calm.mango.04821@flowpay');
    expect(limits()).toEqual([
      'You can send ₹1,700.00 ₹1,500.00 of ₹10,000.00 sent in 24 hours',
      'You can add ₹4,000.00 ₹6,000.00 of ₹10,000.00 added in 24 hours',
    ]);
    expect(inkOf()).toEqual(['15%', '60%']);
    expect(text()).not.toContain('on hold');
  });

  it.each([
    { allowed: true, label: 'Copied' },
    { allowed: false, label: "Couldn't copy" },
  ])('says "$label" when copying is allowed: $allowed', async ({ allowed, label }) => {
    const writeText = vi.fn(() => (allowed ? Promise.resolve() : Promise.reject(new Error())));
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await answer(WALLET, { body: wallet });

    const button = fixture.nativeElement.querySelector('app-leather-wallet button');
    button.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(button.textContent.trim()).toBe(label);
    });

    expect(writeText).toHaveBeenCalledWith('calm.mango.04821@flowpay');
    vi.unstubAllGlobals();
  });

  describe('the passbook', () => {
    const topUp = (id: string, status: string) => ({
      id,
      kind: 'FUNDING',
      direction: 'IN',
      status,
      amount: inr('201.00'),
      occurredAt: '2026-12-31T06:00:00Z',
    });

    async function open(items: object[] | undefined) {
      await answer(WALLET, { body: wallet });
      const [request] = gateway.match(({ url }) => url === ACTIVITY);
      request.flush(items ? { items, nextCursor: null } : {}, {
        status: items ? 200 : 503,
        statusText: 'answer',
      });
      await Promise.resolve();
      fixture.detectChanges();
    }
    const link = (words: string) =>
      [...fixture.nativeElement.querySelectorAll('a')]
        .find((a) => a.textContent.includes(words))
        ?.getAttribute('href');

    it('says where money is that is not finished, and opens it', async () => {
      await open([topUp('one', 'PENDING'), topUp('two', 'COMPLETED')]);

      expect(text()).toContain('₹201.00 not finished yet');
      expect(link('not finished yet')).toBe('/top-ups/one');
    });

    it('counts them when there are more', async () => {
      await open([topUp('one', 'PENDING'), topUp('two', 'PENDING')]);

      expect(text()).toContain('2 top-ups not finished yet');
      expect(link('not finished yet')).toBe('/activity');
    });

    it('shows the latest seven, and where the rest is', async () => {
      await open(['1', '2', '3', '4', '5', '6', '7', '8'].map((id) => topUp(id, 'COMPLETED')));

      expect(fixture.nativeElement.querySelectorAll('li').length).toBe(7);
      expect(link('See all')).toBe('/activity');
      expect(text()).not.toContain('not finished yet');
    });

    it('leads to the full passbook, with its totals, from the first row on', async () => {
      await open([topUp('one', 'COMPLETED')]);

      expect(link('See all')).toBe('/activity');
    });

    it('has nothing to open while it is empty', async () => {
      await open([]);

      expect(link('See all')).toBeUndefined();
    });

    it('fails alone: the balance and the buttons stay', async () => {
      await open(undefined);

      expect(text()).toContain("We couldn't load your passbook");
      expect(text()).toContain('₹1,700.00');
      expect(link('Send money')).toBe('/send');
    });
  });

  it.each([
    ['0.00', 0],
    ['99.99', 0],
    ['100.00', 1],
    ['999.99', 2],
    ['1000.00', 3],
  ])('with ₹%s in it, shows %i kinds of notes', async (balance, notes) => {
    await answer(WALLET, { body: { ...wallet, mainBalance: inr(balance) } });

    expect(fixture.nativeElement.querySelectorAll('.wallet-note').length).toBe(notes);
  });

  it('says which payment has no answer, until it has one', async () => {
    const unfinished = TestBed.inject(UnfinishedPayment);
    await answer(WALLET, { body: wallet });
    expect(text()).not.toContain("We couldn't confirm");

    const payment = { recipientHandle: 'brave.comet.20417@flowpay', ...inr('250') };
    unfinished.remember(payment as Payment, 'key-1');
    fixture.detectChanges();
    expect(text()).toContain("We couldn't confirm ₹250.00 to");

    unfinished.forget();
    fixture.detectChanges();
    expect(text()).not.toContain("We couldn't confirm");
  });

  it('shows money that a dispute holds back', async () => {
    await answer(WALLET, { body: { ...wallet, disputedBalance: inr('300.00') } });

    expect(text()).toContain('₹300.00 more is on hold');
  });

  it.each([
    ['FROZEN', 'Your wallet is frozen'],
    ['CLOSED', 'Your wallet is closed'],
  ])('says when the wallet is %s', async (status, message) => {
    await answer(WALLET, { body: { ...wallet, status } });

    expect(text()).toContain(message);
    expect(text()).toContain('₹1,700.00');
  });

  it.each([
    { status: 503, body: {} },
    { status: 500, body: { code: 'INTERNAL_ERROR', traceId: 'abc123' } },
    { status: 409, body: { code: 'SOMETHING_ELSE' } },
  ])('never asks for KYC after a $status that is not "no wallet"', async (failure) => {
    await answer(WALLET, failure);

    expect(text()).toContain("couldn't load your wallet");
    expect(text()).not.toContain('Verify');
  });

  it('gives the id to quote, and loads again', async () => {
    await answer(WALLET, { status: 500, body: { traceId: 'abc123' } });
    expect(text()).toContain('quote abc123');

    fixture.nativeElement.querySelector('app-load-failed button').click();
    fixture.detectChanges();
    expect(text()).toContain('Trying again…');

    await answer(WALLET, { body: wallet });
    expect(text()).toContain('₹1,700.00');
  });

  it('keeps the last balance when refreshing it fails, and says so', async () => {
    await answer(WALLET, { body: wallet });
    reload();
    expect(text()).toContain('₹1,700.00');

    await answer(WALLET, { status: 503, body: {} });

    expect(text()).toContain('₹1,700.00');
    expect(text()).toContain('may be out of date');
  });

  it.each([
    [{ status: 404, body: { code: 'NOT_FOUND' } }, 'Our stamp goes here'],
    [{ body: { status: 'SUBMITTED' } }, "We're checking your details"],
    [{ body: { status: 'VERIFIED' } }, 'Setting up your wallet'],
    [{ body: { status: 'REJECTED', rejection: { message: 'Link your PAN.' } } }, 'Link your PAN.'],
    [
      { body: { status: 'REJECTED', reviewRequired: true } },
      'We need to look at your application before you can try again.',
    ],
    [
      { body: { status: 'REJECTED', canResubmitAt: '2999-01-01T00:00:00Z' } },
      'You can try again after',
    ],
    [{ status: 503, body: {} }, "couldn't load your application"],
  ])('without a wallet, after %o, says "%s"', async (application, message) => {
    await answer(WALLET, noWallet);
    await answer(KYC, application);

    expect(text()).toContain(message);
  });

  it('keeps what was filled in on the sheet once it is sent, and brings the stamp into sight', async () => {
    const scrollIntoView = vi.fn();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    await answer(WALLET, noWallet);
    await answer(KYC, { status: 404, body: {} });
    const name = fixture.nativeElement.querySelector('#legalName');
    expect(scrollIntoView).not.toHaveBeenCalled();

    changes.next();
    fixture.detectChanges();
    await answer(KYC, { body: { status: 'SUBMITTED' } });
    await answer(WALLET, noWallet);

    expect(fixture.nativeElement.querySelector('#legalName')).toBe(name);
    expect(name.readOnly).toBe(true);
    expect(text()).toContain('Being checked');
    expect(scrollIntoView).toHaveBeenCalledOnce();

    changes.next();
    fixture.detectChanges();
    await answer(KYC, { body: { status: 'VERIFIED' } });
    await answer(WALLET, noWallet);
    expect(text()).toContain('Verified');
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it.each([
    ['never applied', { status: 404, body: {} }, true],
    ['being checked', { body: { status: 'SUBMITTED' } }, false],
    ['verified', { body: { status: 'VERIFIED' } }, false],
    ['rejected, no wait', { body: { status: 'REJECTED' } }, true],
    ['rejected, wait over', { body: rejectedUntil('2000-01-01T00:00:00Z') }, true],
    ['rejected, must wait', { body: rejectedUntil('2999-01-01T00:00:00Z') }, false],
    ['needs a review', { body: { status: 'REJECTED', reviewRequired: true } }, false],
  ])('%s: offers the KYC form or not', async (_, application, offered) => {
    await answer(WALLET, noWallet);
    await answer(KYC, application);

    expect(fixture.nativeElement.querySelector('app-kyc-form') !== null).toBe(offered);
  });

  describe('when something changes', () => {
    async function change() {
      changes.next();
      fixture.detectChanges();
    }

    it('shows the new balance', async () => {
      await answer(WALLET, { body: wallet });
      await change();
      await answer(WALLET, { body: { ...wallet, mainBalance: inr('1900.00') } });

      expect(text()).toContain('₹1,900.00');
    });

    it('goes from checking to the wallet without a refresh', async () => {
      await answer(WALLET, noWallet);
      await answer(KYC, { body: { status: 'SUBMITTED' } });

      await change();
      await answer(KYC, { body: { status: 'VERIFIED' } });
      await answer(WALLET, noWallet);
      expect(text()).toContain('Setting up your wallet');

      await change();
      await answer(KYC, { body: { status: 'VERIFIED' } });
      await answer(WALLET, { body: wallet });
      expect(text()).toContain('₹1,700.00');
    });

    it('keeps a half-filled KYC form when loading again fails', async () => {
      await answer(WALLET, noWallet);
      await answer(KYC, { status: 404, body: {} });
      const input = fixture.nativeElement.querySelector('#legalName');

      await change();
      await answer(KYC, { status: 503, body: {} });
      await answer(WALLET, { status: 503, body: {} });

      expect(fixture.nativeElement.querySelector('#legalName')).toBe(input);
    });

    it('loads in the background, so it never keeps a login alive', async () => {
      await answer(WALLET, noWallet);
      await answer(KYC, { body: { status: 'SUBMITTED' } });
      await change();

      for (const url of [WALLET, KYC]) {
        expect(gateway.expectOne(url).request.headers.has('X-Background')).toBe(true);
      }
    });
  });

  describe('without any live event', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('checks an unfinished top-up every 30 seconds, until it is over', async () => {
      const activity = (status: string) => ({
        items: [
          { id: 'one', kind: 'FUNDING', status, amount: inr('201.00'), occurredAt: '2026-12-31' },
        ],
        nextCursor: null,
      });
      const request = () => gateway.expectOne(({ url }) => url === ACTIVITY);
      await answer(WALLET, { body: wallet });
      request().flush(activity('PENDING'));
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();

      await vi.advanceTimersByTimeAsync(30_000);
      fixture.detectChanges();
      request().flush({ items: [], nextCursor: null });
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(text()).not.toContain('not finished yet');

      await vi.advanceTimersByTimeAsync(60_000);
      fixture.detectChanges();
      gateway.expectNone(({ url }) => url === ACTIVITY);
    });

    it('loads the passbook again after a failure, without being asked', async () => {
      const answerActivity = async (body: object, status: number) => {
        gateway
          .expectOne(({ url }) => url === ACTIVITY)
          .flush(body, { status, statusText: 'answer' });
        await vi.advanceTimersByTimeAsync(0);
        fixture.detectChanges();
      };
      await answer(WALLET, { body: wallet });
      await answerActivity({}, 503);
      expect(text()).toContain("couldn't load your passbook");

      await vi.advanceTimersByTimeAsync(5000);
      fixture.detectChanges();
      await answerActivity({ items: [], nextCursor: null }, 200);
      expect(text()).toContain('Nothing here yet');
    });

    it('loads the application again after a failure, without being asked', async () => {
      await answer(WALLET, noWallet);
      await answer(KYC, { status: 503, body: {} });
      expect(text()).toContain("couldn't load your application");

      await vi.advanceTimersByTimeAsync(5000);
      fixture.detectChanges();
      await answer(KYC, { status: 404, body: {} });
      expect(text()).toContain('Our stamp goes here');
    });

    it('checks every 30 seconds while waiting, and stops when there is a wallet', async () => {
      await answer(WALLET, noWallet);
      await answer(KYC, { body: { status: 'SUBMITTED' } });

      vi.advanceTimersByTime(30_000);
      fixture.detectChanges();
      await answer(KYC, { body: { status: 'VERIFIED' } });
      await answer(WALLET, { body: wallet });

      vi.advanceTimersByTime(60_000);
      fixture.detectChanges();
      expect(text()).toContain('₹1,700.00');
    });

    it('does not check while there is nothing to wait for', async () => {
      await answer(WALLET, noWallet);
      await answer(KYC, { status: 404, body: {} });

      vi.advanceTimersByTime(60_000);
      fixture.detectChanges();
    });
  });
});
