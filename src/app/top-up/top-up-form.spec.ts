import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { NEVER } from 'rxjs';
import { LiveChanges } from '../core/live-changes';
import { TopUpForm } from './top-up-form';

const TOP_UPS = '/api/v1/top-ups';
const inr = (amount: string) => ({ amount, currency: 'INR' });

describe('TopUpForm', () => {
  let fixture: ComponentFixture<TopUpForm>;
  let page: HTMLElement;
  let gateway: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: LiveChanges, useValue: { changes: NEVER } },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(TopUpForm);
    page = fixture.nativeElement;
    gateway = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    gateway.expectOne('/api/v1/wallets/me').flush({
      mainBalance: inr('1700.00'),
      limits: {
        fundingMaximum: inr('5000.00'),
        funding: { limit: inr('10000.00'), used: inr('5000.00'), remaining: inr('5000.00') },
        balanceCap: { limit: inr('10000.00'), remaining: inr('8300.00') },
      },
    });
    await pass(0);
  });

  afterEach(() => vi.useRealTimers());

  async function pass(seconds: number) {
    await vi.advanceTimersByTimeAsync(seconds * 1000);
    fixture.detectChanges();
  }

  async function start(amount = '500') {
    const input = page.querySelector<HTMLInputElement>('#amount')!;
    input.value = amount;
    input.dispatchEvent(new Event('input'));
    await submit();
  }

  async function submit() {
    page.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await pass(0);
  }

  /** The gateway's answer. Returns the key the request was sent with. */
  async function answer(status: number, body: object | null) {
    const call = gateway.expectOne(TOP_UPS);
    const key = call.request.headers.get('Idempotency-Key');
    call.flush(body, { status, statusText: 'answer' });
    await pass(0);
    return key;
  }

  it('shows the balance and what can still be added', () => {
    expect(page.textContent).toContain('₹1,700.00');
    expect(page.textContent).toContain('₹5,000.00 of ₹10,000.00 added in 24 hours');
    expect(page.querySelector('p[role=alert]')).toBeNull();
  });

  it.each(['', '0', '1.999', 'ten'])('does not start with "%s"', async (amount) => {
    await start(amount);

    gateway.expectNone(TOP_UPS);
    expect(page.querySelector('app-field-error')!.textContent).toContain('Amount');
  });

  it('can be cancelled, which leads home', () => {
    const cancel = page.querySelector('form a')!;

    expect(cancel.textContent).toBe('Cancel');
    expect(cancel.getAttribute('href')).toBe('/');
  });

  describe('the banknotes', () => {
    const note = (value: number) =>
      page.querySelector<HTMLButtonElement>(`[aria-label="Add ₹${value}"]`)!;
    const amount = () => page.querySelector<HTMLInputElement>('#amount')!.value;

    async function type(text: string) {
      const input = page.querySelector<HTMLInputElement>('#amount')!;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await pass(0);
    }

    async function tap(value: number) {
      note(value).click();
      await pass(0);
    }

    it('add up, and are what is asked for', async () => {
      await tap(500);
      await tap(100);
      await tap(100);
      expect(amount()).toBe('700');

      await submit();
      expect(gateway.expectOne(TOP_UPS).request.body.amount).toBe('700');
    });

    it('go on top of what was typed, to the paisa', async () => {
      await type('49.5');
      await tap(100);

      expect(amount()).toBe('149.50');
    });

    it('start over from something that is no amount', async () => {
      await type('ten');
      await tap(100);

      expect(amount()).toBe('100');
    });

    it('can be used only while they fit in the limit', async () => {
      await type('4500');
      expect([100, 500, 1000].map((value) => note(value).disabled)).toEqual([false, false, true]);

      await tap(500);
      expect([100, 500, 1000].every((value) => note(value).disabled)).toBe(true);
    });

    it('can be taken back', async () => {
      await tap(500);
      [...page.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Clear')!.click();
      await pass(0);

      expect(amount()).toBe('');
    });
  });

  it.each([201, 202])('opens the page of the new top-up after a %s', async (status) => {
    await start(' 500 ');
    expect(page.querySelector<HTMLButtonElement>('form [type=submit]')!.disabled).toBe(true);
    const call = gateway.expectOne(TOP_UPS);
    expect(call.request.body).toEqual({ amount: '500', currency: 'INR' });
    call.flush({ id: 'top-up-1' }, { status, statusText: 'answer' });
    await pass(0);

    expect(navigate).toHaveBeenCalledWith(['/top-ups', 'top-up-1'], { replaceUrl: true });
  });

  it('asks again by itself with the same key, and after that when told to', async () => {
    await start();
    const keys = [await answer(503, null)];
    for (const seconds of [2, 4, 8]) {
      await pass(seconds);
      keys.push(await answer(503, null));
    }
    expect(page.textContent).toContain("We couldn't start this. Your card wasn't charged.");

    await submit();
    keys.push(await answer(429, { code: 'TOO_MANY_REQUESTS' }));
    expect(page.textContent).toContain('Try again in a minute.');

    await submit();
    keys.push(await answer(201, { id: 'top-up-1' }));
    expect(new Set(keys).size).toBe(1);
  });

  it('uses a new key for another amount', async () => {
    await start('500');
    const first = await answer(429, null);
    await start('600');

    expect(await answer(429, null)).not.toBe(first);
  });

  it.each([
    [422, 'WALLET_FUNDING_MAXIMUM_EXCEEDED', 'You can add at most ₹5,000.00 at a time.'],
    [422, 'WALLET_FUNDING_LIMIT_EXCEEDED', "That's more than you can add in 24 hours."],
    [422, 'WALLET_BALANCE_CAP_EXCEEDED', "Your wallet can't hold that much."],
    [422, 'WALLET_NOT_OPEN', "Your wallet isn't open"],
    [409, 'WALLET_NOT_PROVISIONED', "You don't have a wallet yet."],
    [500, 'PAYMENT_TOP_UP_FAILED', 'Something went wrong on our side.'],
  ])('after a %s %s, says why and uses a new key', async (status, code, message) => {
    await start();
    const first = await answer(status, { code });
    await pass(60);
    gateway.expectNone(TOP_UPS);
    expect(page.textContent).toContain(message);
    expect(page.textContent).toContain("Your card wasn't charged.");

    await submit();
    expect(await answer(201, { id: 'top-up-1' })).not.toBe(first);
  });

  it('shows the smallest amount next to the field', async () => {
    await start('5');
    await answer(422, { code: 'PAYMENT_TOP_UP_BELOW_MINIMUM', minimum: inr('100.00') });

    expect(page.querySelector('app-field-error')!.textContent).toContain(
      'Amount must be at least ₹100.00',
    );
  });
});
