import { Location } from '@angular/common';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { LiveChanges } from '../core/live-changes';
import { LOAD_STRIPE } from './stripe';
import { CardForm } from './card-form';
import { TopUpPage } from './top-up';

const TOP_UP = '/api/v1/top-ups/top-up-1';
const WALLET = '/api/v1/wallets/me';

describe('TopUpPage', () => {
  let fixture: ComponentFixture<TopUpPage>;
  let opened: boolean;
  let gateway: HttpTestingController;
  let changes: Subject<void>;

  beforeEach(() => {
    vi.useFakeTimers();
    changes = new Subject();
    opened = false;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClientTesting(),
        { provide: LiveChanges, useValue: { changes } },
        // Never loads: the card form has tests of its own.
        { provide: LOAD_STRIPE, useValue: () => new Promise(() => undefined) },
        provideRouter([]),
      ],
    });
  });

  function open() {
    opened = true;
    fixture = TestBed.createComponent(TopUpPage);
    fixture.componentRef.setInput('id', 'top-up-1');
    gateway = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  }

  afterEach(() => vi.useRealTimers());

  async function pass(seconds: number) {
    await vi.advanceTimersByTimeAsync(seconds * 1000);
    fixture.detectChanges();
  }

  async function answer(topUp: object, status = 200) {
    if (!opened) {
      open();
    }
    const body = { id: 'top-up-1', amount: { amount: '500.00', currency: 'INR' }, ...topUp };
    gateway.expectOne(TOP_UP).flush(body, { status, statusText: 'answer' });
    await pass(0);
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent;

  it.each([
    ['CREATED', 'Getting your card payment ready.'],
    ['AWAITING_PAYMENT', 'Getting your card payment ready.'],
    ['PAID', 'Adding it to your wallet now.'],
    ['REFUNDING', "We're returning the money."],
  ])('%s: says so, and checks every 5 seconds', async (state, message) => {
    await answer({ state });
    expect(text()).toContain('₹500.00');
    expect(text()).toContain(message);
    expect(text()).not.toContain('Add money again');

    await pass(5);
    await answer({ state });
    await pass(5);
    gateway.expectOne(TOP_UP);
  });

  it.each([
    ['FUNDED', "It's in your wallet."],
    ['CANCELLED', "Your card wasn't charged."],
    ['REFUSED', "Your card wasn't charged."],
    ['FAILED', 'quote top-up-1'],
    ['REFUNDED', 'Returned to your card'],
    ['REFUNDED_MANUALLY', 'Returned to your card'],
    ['REFUND_FAILED', 'quote top-up-1'],
    ['REFUND_NEEDS_ATTENTION', 'quote top-up-1'],
    ['DISPUTED', 'the money is on hold'],
  ])('%s: says so, and stops checking', async (state, message) => {
    await answer({ state });
    expect(text()).toContain(message);
    expect(text()).toContain('Add money again');

    await pass(60);
    gateway.expectNone(TOP_UP);
  });

  it('says why the wallet did not take the money', async () => {
    await answer({ state: 'REFUNDED', walletDeclineReason: 'WALLET_BALANCE_CAP_EXCEEDED' });

    expect(text()).toContain("Your wallet can't hold that much.");
  });

  it('never calls charged money added, until it is', async () => {
    await answer({ state: 'PAID' });
    gateway.match(WALLET);
    expect(text()).toContain('Payment received');
    expect(text()).not.toContain("It's in your wallet.");
    gateway.expectNone(WALLET);

    changes.next();
    fixture.detectChanges();
    await answer({ state: 'FUNDED' });
    expect(text()).toContain("It's in your wallet.");
  });

  it('keeps showing the last state while it cannot be loaded', async () => {
    await answer({ state: 'PAID' });
    await pass(5);
    await answer({}, 503);
    expect(text()).toContain('Payment received');

    await pass(5);
    await answer({ state: 'FUNDED' });
    expect(text()).toContain("It's in your wallet.");
  });

  it('keeps trying when it cannot be loaded at all', async () => {
    await answer({}, 503);
    expect(text()).toContain("We couldn't load this top-up");

    await pass(5);
    await answer({ state: 'PAID' });
    expect(text()).toContain('Payment received');
  });

  it('is stamped and torn off once the money is in the wallet, and not before', async () => {
    const slip = () => (fixture.nativeElement as HTMLElement).querySelector('.cheque')!;
    await answer({ state: 'PAID' });
    expect(text()).not.toContain('Paid in');
    expect(slip().className).not.toContain('torn-off');

    await pass(5);
    await answer({ state: 'FUNDED' });
    expect(text()).toContain('Paid in');
    expect(slip().className).toContain('torn-off');
  });

  it('shows on the stub what the balance will be, until the card is charged', async () => {
    await answer({ state: 'AWAITING_PAYMENT', clientSecret: 'secret-1' });
    gateway.expectOne(WALLET).flush({ mainBalance: { amount: '1700.50', currency: 'INR' } });
    await pass(0);
    const stub = () => (fixture.nativeElement as HTMLElement).querySelector('.stub')!.textContent;
    expect(stub()).toContain('₹1,700.50');
    expect(stub()).toContain('₹2,200.50');

    fixture.debugElement.query(By.directive(CardForm)).componentInstance.charged.emit();
    fixture.detectChanges();
    expect(stub()).toContain('₹1,700.50');
    expect(stub()).not.toContain('After this');
  });

  it("says when there is none, or when it is someone else's", async () => {
    await answer({}, 404);

    expect(text()).toContain("There's no top-up here");
    await pass(60);
    gateway.expectNone(TOP_UP);
  });

  describe('while it can be paid', () => {
    const payable = { state: 'AWAITING_PAYMENT', clientSecret: 'secret-1' };
    const cardForm = () => fixture.debugElement.query(By.directive(CardForm));

    it('shows the card form, and keeps it while checking', async () => {
      await answer(payable);
      const form = cardForm().nativeElement;
      expect(form.textContent).toContain("Don't use a real card.");

      await pass(5);
      await answer(payable);
      expect(cardForm().nativeElement).toBe(form);
    });

    it('says the payment is received once the card is charged, and not that it is added', async () => {
      await answer(payable);
      cardForm().componentInstance.charged.emit();
      fixture.detectChanges();

      expect(cardForm()).toBeNull();
      expect(text()).toContain('Payment received');
      expect(text()).not.toContain("It's in your wallet.");
    });

    it("takes a bank's answer out of the address, and doesn't believe it", async () => {
      const location = TestBed.inject(Location);
      location.go(
        '/top-ups/top-up-1?payment_intent_client_secret=secret-1&redirect_status=succeeded',
      );
      await answer(payable);

      expect(location.path()).toBe('/top-ups/top-up-1');
      expect(cardForm()).not.toBeNull();
    });
  });

  it('checks in the background, so it never keeps a login alive', () => {
    open();
    expect(gateway.expectOne(TOP_UP).request.headers.has('X-Background')).toBe(true);
  });
});
