import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER } from 'rxjs';
import { LiveChanges } from '../core/live-changes';
import { Session } from '../core/session';
import { UnfinishedPayment } from '../wallet/unfinished-payment';
import { Send } from './send';

const TRANSFERS = '/api/v1/transfers';
const inr = (amount: string) => ({ amount, currency: 'INR' });
const sent = { counterpartyHandle: 'calm.mango.04821@flowpay', amount: inr('500.00') };

describe('Send', () => {
  let fixture: ComponentFixture<Send>;
  let page: HTMLElement;
  let gateway: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: LiveChanges, useValue: { changes: NEVER } },
        {
          provide: Session,
          useValue: { me: () => ({ customerId: 'asha', displayName: 'Asha Rao' }) },
        },
      ],
    });
    gateway = TestBed.inject(HttpTestingController);
    open();
  });

  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.clear();
  });

  function open() {
    fixture = TestBed.createComponent(Send);
    page = fixture.nativeElement;
    fixture.detectChanges();
    gateway.match('/api/v1/wallets/me').forEach((call) =>
      call.flush({
        mainBalance: inr('1700.00'),
        limits: {
          transferMaximum: inr('5000.00'),
          outflow: { limit: inr('10000.00'), used: inr('1500.00'), remaining: inr('8500.00') },
        },
      }),
    );
  }

  async function settle() {
    await pass(0);
  }

  async function pass(seconds: number) {
    await vi.advanceTimersByTimeAsync(seconds * 1000);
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

  const stub = () => page.querySelector('app-limit-stub')!.textContent.replace(/\s+/g, ' ');
  const heading = () => page.querySelector('h1')!.textContent.trim();
  const valueOf = (id: string) => page.querySelector<HTMLInputElement>(`#${id}`)!.value;

  it('shows the balance, and asks for a handle and an amount', async () => {
    await settle();
    expect(page.textContent).toContain('₹1,700.00');
    expect(stub()).toContain('You can send up to ₹1,700.00');
    expect(stub()).toContain('₹1,500.00 of ₹10,000.00 sent in 24 hours');

    await review('', '', '');

    expect(page.textContent).toContain('Handle is required');
    expect(page.textContent).toContain('Amount is required');
    expect(heading()).toBe('Send money');
  });

  it('works out what is left while the amount is written, and says when it is too much', async () => {
    expect(stub()).not.toContain('After this');

    type('amount', '499.9');
    await settle();
    expect(stub()).toContain('After this₹1,200.10');

    type('amount', '1700.01');
    await settle();
    expect(stub()).toContain("That's more than you have.");
    expect(stub()).not.toContain('all the money you have');
    expect(stub()).not.toContain('After this');

    type('amount', '17oo');
    await settle();
    expect(stub()).not.toContain('more than you have');
  });

  it('does not work out what is left once the money may have moved', async () => {
    await review();
    expect(stub()).toContain('After this₹1,200.00');

    await click('Send');
    await answer(503, { code: 'SERVICE_UNAVAILABLE' });
    expect(stub()).not.toContain('After this');
  });

  it('is signed once it is sent, and not before', async () => {
    const signature = () => page.querySelector('.signature')!;
    expect(signature().className).toContain('invisible');
    expect(page.textContent).toContain('Signed when you send it');
    await review();
    expect(signature().className).toContain('invisible');

    await click('Send');
    await answer(201, sent);
    expect(signature().className).not.toContain('invisible');
    expect(page.textContent).toContain('Signed by Asha Rao');
  });

  it('can be cancelled, which leads home', () => {
    const cancel = page.querySelector('form a')!;

    expect(cancel.textContent).toBe('Cancel');
    expect(cancel.getAttribute('href')).toBe('/');
  });

  it('leaves the ending out of a pasted handle', async () => {
    type('recipientHandle', 'calm.mango.04821@flowpay ');
    await settle();

    expect(valueOf('recipientHandle')).toBe('calm.mango.04821');
  });

  describe('the earlier slips', () => {
    const ACTIVITY = '/api/v1/wallets/me/activity?limit=50';
    const slips = () => [...page.querySelectorAll<HTMLElement>('app-earlier-slips button')];
    const paid = (
      handle: string | null,
      amount: string,
      direction = 'OUT',
      status = 'COMPLETED',
    ) => ({
      status,
      direction,
      amount: inr(amount),
      counterpartyHandle: handle && `${handle}@flowpay`,
      occurredAt: '2026-12-30T19:00:00Z',
    });

    it('show the last payment with each person, and a tap writes their handle on the slip', async () => {
      gateway.expectOne(ACTIVITY).flush({
        items: [
          paid('brave.comet.20417', '100.00', 'IN'),
          paid(null, '900.00', 'IN'),
          paid('late.train.00001', '70.00', 'OUT', 'DECLINED'),
          paid('brave.comet.20417', '250.00'),
          paid('calm.mango.04821', '120.00'),
        ],
      });
      await settle();
      expect(slips().map((slip) => slip.textContent.replace(/\s+/g, ' ').trim())).toEqual([
        'brave.comet.20417₹100.00 Paid you, 31 Dec',
        'calm.mango.04821₹120.00 You paid, 31 Dec',
      ]);

      slips()[1].click();
      await settle();
      expect(valueOf('recipientHandle')).toBe('calm.mango.04821');
      expect(slips().map((slip) => slip.ariaPressed)).toEqual(['false', 'true']);
    });

    it('and every step after them, call people what the Customer calls them', async () => {
      gateway.expectOne(ACTIVITY).flush({ items: [paid('calm.mango.04821', '120.00')] });
      await settle();
      gateway
        .expectOne('/api/v1/wallets/me/contacts')
        .flush({ contacts: [{ handle: 'calm.mango.04821@flowpay', name: 'Harry' }] });
      await settle();
      const inInk = () =>
        [...page.querySelectorAll('.inked:not(input)')].map((name) => name.textContent);
      expect(inInk()).toEqual(['Harry']);

      slips()[0].click();
      await settle();
      expect(inInk()).toEqual(['Harry', 'Harry']);

      type('amount', '500');
      await review();
      expect(page.querySelector('app-send-review app-who')!.textContent).toBe(
        'Harrycalm.mango.04821',
      );

      await click('Send');
      await answer(201, sent);
      expect(page.querySelector('app-send-done app-who')!.textContent).toBe(
        'Harrycalm.mango.04821',
      );
    });

    it('give way to everyone who is found, by name or by handle', async () => {
      const find = async (text: string) => {
        const line = page.querySelector<HTMLInputElement>('#find-someone')!;
        line.value = text;
        line.dispatchEvent(new Event('input'));
        await settle();
        return line;
      };
      const handles = () => slips().map((slip) => slip.querySelector('app-handle')!.textContent);
      gateway.expectOne(ACTIVITY).flush({
        items: [paid('busy.kettle.07731', '100.00'), paid('calm.mango.04821', '120.00')],
      });
      await settle();
      await find('hermione');
      expect(page.querySelector('app-earlier-slips')!.textContent).toContain('still on their way');

      gateway.expectOne('/api/v1/wallets/me/contacts').flush({
        contacts: [
          { handle: 'thriving.kettle.66401@flowpay', name: 'Hermione' },
          { handle: 'calm.mango.04821@flowpay', name: 'Harry' },
        ],
      });
      await settle();
      expect(handles()).toEqual(['thriving.kettle.66401']);

      // Also someone who was paid and never named.
      let line = await find('kettle');
      expect(handles()).toEqual(['thriving.kettle.66401', 'busy.kettle.07731']);
      line.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await settle();
      expect(valueOf('recipientHandle')).toBe('');

      // Enter is enough once only one is left.
      line = await find('HERM');
      line.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await settle();
      expect(valueOf('recipientHandle')).toBe('thriving.kettle.66401');

      await find('nobody');
      expect(page.querySelector('app-earlier-slips h2')!.textContent).toBe('No people found');
      await find('');
      expect(handles()).toEqual(['busy.kettle.07731', 'calm.mango.04821']);
    });

    it('are left out when they cannot be loaded', async () => {
      gateway.expectOne(ACTIVITY).flush(null, { status: 503, statusText: 'down' });
      await settle();

      expect(page.querySelector('app-earlier-slips')!.textContent.trim()).toBe('');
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

    expect(page.querySelector('#recipientHandle-error')!.textContent).toContain(message);
    type('recipientHandle', 'brave.comet.20417');
    await settle();
    expect(page.querySelector('#recipientHandle-error')!.textContent.trim()).toBe('');
  });

  describe('without an answer', () => {
    const noAnswer = () => answer(503, { code: 'SERVICE_UNAVAILABLE' });

    async function giveUp() {
      const keys = [await noAnswer()];
      for (const seconds of [2, 4, 8]) {
        await pass(seconds);
        keys.push(await noAnswer());
      }
      return new Set(keys);
    }

    it('sends the same payment again after 2, 4 and 8 seconds, and then stops', async () => {
      await review();
      await click('Send');
      const keys = [await noAnswer()];
      expect(heading()).toBe('Processing');
      expect(button('Checking…')!.disabled).toBe(true);
      expect(button('Change')).toBeUndefined();

      for (const seconds of [2, 4, 8]) {
        await pass(seconds - 0.001);
        gateway.expectNone(TRANSFERS);
        await pass(0.001);
        keys.push(await noAnswer());
      }

      expect(new Set(keys).size).toBe(1);
      expect(page.textContent).toContain('It may have gone through.');
      await pass(600);
      gateway.expectNone(TRANSFERS);
    });

    it('is done when a later try is answered', async () => {
      await review();
      await click('Send');
      await noAnswer();
      await pass(2);
      await answer(201, sent);

      expect(heading()).toBe('Sent');
      expect(TestBed.inject(UnfinishedPayment).current()).toBeUndefined();
    });

    it('sends again when the connection breaks', async () => {
      await review();
      await click('Send');
      gateway.expectOne(TRANSFERS).error(new ProgressEvent('error'));
      await pass(2);

      gateway.expectOne(TRANSFERS);
    });

    it('checks again with the same key', async () => {
      await review();
      await click('Send');
      const keys = await giveUp();

      await click('Check again');
      expect(heading()).toBe('Processing');
      expect(keys).toContain(await answer(201, sent));
      expect(heading()).toBe('Sent');
    });

    it('does not take a 429 for "not sent" once it may have been paid', async () => {
      await review();
      await click('Send');
      await noAnswer();
      await pass(2);
      await answer(429, { code: 'TOO_MANY_REQUESTS' });

      expect(page.textContent).toContain('It may have gone through.');
      expect(button('Change')).toBeUndefined();
    });

    it.each([
      [404, null],
      [422, { code: 'IDEMPOTENCY_KEY_REUSED' }],
      [422, {}],
    ])('does not send again by itself after a %s it does not know', async (status, body) => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      await review();
      await click('Send');
      const key = await answer(status, body);
      await pass(60);
      gateway.expectNone(TRANSFERS);
      expect(button('Change')).toBeUndefined();

      await click('Check again');
      expect(await answer(201, sent)).toBe(key);
    });

    it('stops when the page is left, and offers the payment when it is opened again', async () => {
      await review();
      await click('Send');
      const key = await noAnswer();
      fixture.destroy();
      await vi.advanceTimersByTimeAsync(60_000);
      gateway.expectNone(TRANSFERS);

      open();
      await settle();
      expect(page.textContent).toContain('₹500.00');
      gateway.expectNone(TRANSFERS);
      await click('Check and finish');
      expect(await answer(201, sent)).toBe(key);
    });

    it('goes back to the filled-in form when a payment left behind is refused', async () => {
      await review();
      await click('Send');
      await noAnswer();
      fixture.destroy();
      open();

      await click('Check and finish');
      await answer(422, { code: 'WALLET_INSUFFICIENT_MAIN_BALANCE' });

      expect(page.textContent).toContain("You don't have enough money for this.");
      expect(valueOf('recipientHandle')).toBe('calm.mango.04821');
      expect(valueOf('amount')).toBe('500');
      expect(valueOf('note')).toBe('Lunch');
    });

    it('never sends a payment again after 12 hours', async () => {
      await review();
      await click('Send');
      await giveUp();
      vi.setSystemTime(Date.now() + 12 * 60 * 60 * 1000);

      await click('Check again');
      gateway.expectNone(TRANSFERS);
      expect(page.textContent).toContain('too late to check');
      expect(page.querySelector('[role=alert] a')?.getAttribute('href')).toBe('/activity');

      await click('New payment');
      expect(heading()).toBe('Send money');
      expect(TestBed.inject(UnfinishedPayment).current()).toBeUndefined();
    });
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
