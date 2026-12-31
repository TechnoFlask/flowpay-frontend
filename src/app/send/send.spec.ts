import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER } from 'rxjs';
import { LiveChanges } from '../core/live-changes';
import { Send } from './send';

const TRANSFERS = '/api/v1/transfers';
const inr = (amount: string) => ({ amount, currency: 'INR' });

describe('Send', () => {
  let fixture: ComponentFixture<Send>;
  let page: HTMLElement;
  let gateway: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: LiveChanges, useValue: { changes: NEVER } },
      ],
    });
    fixture = TestBed.createComponent(Send);
    page = fixture.nativeElement;
    gateway = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    gateway.expectOne('/api/v1/wallets/me').flush({
      mainBalance: inr('1700.00'),
      limits: { outflow: { limit: inr('10000.00'), remaining: inr('8500.00') } },
    });
  });

  async function settle() {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  function type(id: string, value: string) {
    const input = page.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  const button = (label: string) =>
    [...page.querySelectorAll('button')].find((b) => b.textContent.trim() === label);

  async function click(label: string) {
    button(label)!.click();
    await settle();
  }

  async function review(handle = ' Calm.Mango.04821 ', amount = '500', note = ' Lunch ') {
    type('recipientHandle', handle);
    type('amount', amount);
    type('note', note);
    page.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  }

  /** The gateway's answer to the payment being sent. Returns the key it was sent with. */
  async function answer(status: number, body: object | null) {
    const { request, flush } = bound(gateway.expectOne(TRANSFERS));
    flush(body, { status, statusText: 'answer' });
    await settle();
    return request.headers.get('Idempotency-Key');
  }

  const bound = (call: ReturnType<HttpTestingController['expectOne']>) => ({
    request: call.request,
    flush: call.flush.bind(call),
  });

  const heading = () => page.querySelector('h1')!.textContent;
  const valueOf = (id: string) => page.querySelector<HTMLInputElement>(`#${id}`)!.value;

  it('shows the balance, and asks for a handle and an amount', async () => {
    await settle();
    expect(page.textContent).toContain('₹1,700.00');
    expect(page.textContent).toContain('₹8,500.00 left of');

    await review('', '', '');

    expect(page.textContent).toContain('Handle is required');
    expect(page.textContent).toContain('Amount is required');
    expect(heading()).toBe('Send money');
  });

  it('leaves the ending out of a pasted handle', async () => {
    type('recipientHandle', 'calm.mango.04821@flowpay ');
    await settle();

    expect(valueOf('recipientHandle')).toBe('calm.mango.04821');
  });

  describe('the people paid before', () => {
    const ACTIVITY = '/api/v1/wallets/me/activity?limit=50';
    const people = () =>
      [...page.querySelectorAll('app-send-people button')].map((b) => b.textContent.trim());

    it('are each listed once, and a tap writes their handle on the slip', async () => {
      gateway.expectOne(ACTIVITY).flush({
        items: [
          { status: 'COMPLETED', counterpartyHandle: 'brave.comet.20417@flowpay' },
          { status: 'COMPLETED', counterpartyHandle: null },
          { status: 'DECLINED', counterpartyHandle: 'late.train.00001@flowpay' },
          { status: 'COMPLETED', counterpartyHandle: 'brave.comet.20417@flowpay' },
          { status: 'COMPLETED', counterpartyHandle: 'calm.mango.04821@flowpay' },
        ],
      });
      await settle();
      expect(people()).toEqual(['brave.comet.20417', 'calm.mango.04821']);

      await click('calm.mango.04821');
      expect(valueOf('recipientHandle')).toBe('calm.mango.04821');
    });

    it('are left out when they cannot be loaded', async () => {
      gateway.expectOne(ACTIVITY).flush(null, { status: 503, statusText: 'down' });
      await settle();

      expect(page.querySelector('app-send-people')!.textContent.trim()).toBe('');
      expect(heading()).toBe('Send money');
    });
  });

  it.each(['0', '0.00', '-5', '1.999', '1,000', '007', 'ten'])(
    'does not take %s as an amount',
    async (amount) => {
      await review('calm.mango.04821', amount);

      expect(page.textContent).toContain('Amount must look like 500 or 499.50');
    },
  );

  it('shows what will be sent before sending anything', async () => {
    await review();

    expect(heading()).toBe('Check before you send');
    expect(page.textContent).toContain('₹500.00');
    expect(page.textContent).toContain('calm.mango.04821@flowpay');
    expect(page.querySelector('.text-thing')?.textContent).toBe('mango');
    expect(page.textContent).toContain('Lunch');
    gateway.expectNone(TRANSFERS);
  });

  it('sends it once, however often it is clicked, and says so', async () => {
    await review();
    button('Send')!.click();
    button('Send')!.click();
    fixture.detectChanges();
    expect(button('Sending…')!.disabled).toBe(true);

    const call = gateway.expectOne(TRANSFERS);
    expect(call.request.body).toEqual({
      recipientHandle: 'calm.mango.04821@flowpay',
      amount: '500',
      currency: 'INR',
      note: 'Lunch',
    });
    call.flush({ counterpartyHandle: 'calm.mango.04821@flowpay', amount: inr('500.00') });
    await settle();

    expect(heading()).toBe('Sent');
    expect(page.textContent).toContain('₹500.00');
    gateway.expectOne('/api/v1/wallets/me');

    await click('New payment');
    expect(valueOf('recipientHandle')).toBe('');
  });

  it.each([
    ['WALLET_INSUFFICIENT_MAIN_BALANCE', "You don't have enough money for this."],
    ['WALLET_TRANSFER_MAXIMUM_EXCEEDED', 'You can send at most ₹5,000.00 at a time.'],
    ['WALLET_OUTFLOW_LIMIT_EXCEEDED', 'over your limit of ₹5,000.00 in 24 hours.'],
    ['WALLET_SENDER_NOT_OPEN', "Your wallet isn't open"],
    ['WALLET_RECIPIENT_CANNOT_RECEIVE', "They can't receive this payment right now."],
    ['SOMETHING_NEW', 'What the backend says.'],
  ])('after %s, goes back to the filled-in form with the reason', async (code, message) => {
    await review();
    await click('Send');
    const detail = 'What the backend says.';
    const firstKey = await answer(422, { code, detail, limitValue: inr('5000.00') });

    expect(heading()).toBe('Send money');
    expect(page.querySelector('[role=alert]')!.textContent).toContain(message);
    expect(valueOf('amount')).toBe('500');

    // The same details again are a new payment: the old key would only repeat the old no.
    await review();
    await click('Send');
    expect(await answer(503, null)).not.toBe(firstKey);
  });

  it.each([
    [404, 'WALLET_HANDLE_NOT_FOUND', "Handle doesn't belong to anyone. Check the spelling."],
    [422, 'WALLET_SELF_TRANSFER', 'Handle is your own'],
  ])('after a %s %s, says so next to the handle', async (status, code, message) => {
    await review();
    await click('Send');
    await answer(status, { code });

    expect(page.querySelector('#handle-error')!.textContent).toContain(message);
    type('recipientHandle', 'brave.comet.20417');
    await settle();
    expect(page.querySelector('#handle-error')!.textContent.trim()).toBe('');
  });

  it.each([
    [0, null],
    [500, { code: 'INTERNAL_ERROR' }],
    [503, null],
    [404, null],
    [422, { code: 'IDEMPOTENCY_KEY_REUSED' }],
  ])('after a %s it does not know: only the same payment can be sent', async (status, body) => {
    await review();
    await click('Send');
    let firstKey: string | null;
    if (status === 0) {
      const call = gateway.expectOne(TRANSFERS);
      firstKey = call.request.headers.get('Idempotency-Key');
      call.error(new ProgressEvent('error'));
      await settle();
    } else {
      firstKey = await answer(status, body);
    }

    expect(page.textContent).toContain('It may have gone through.');
    expect(button('Change')).toBeUndefined();

    await click('Send again');
    expect(await answer(429, { code: 'TOO_MANY_REQUESTS' })).toBe(firstKey);
    expect(page.textContent).toContain('It may have gone through.');
  });

  it('after a 429, keeps the payment and its key', async () => {
    await review();
    await click('Send');
    const firstKey = await answer(429, { code: 'TOO_MANY_REQUESTS' });
    expect(page.textContent).toContain("This one wasn't sent.");

    await click('Send again');
    expect(await answer(429, { code: 'TOO_MANY_REQUESTS' })).toBe(firstKey);
    expect(page.textContent).toContain("This one wasn't sent.");

    await click('Change');
    expect(valueOf('recipientHandle')).toBe(' Calm.Mango.04821 ');
  });
});
