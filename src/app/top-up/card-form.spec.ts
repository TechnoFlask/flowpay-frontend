import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CardForm } from './card-form';
import { LOAD_STRIPE } from './stripe';

describe('CardForm', () => {
  let fixture: ComponentFixture<CardForm>;
  let page: HTMLElement;
  const charged = vi.fn<() => void>();
  /** What Stripe's fields tell the page: `ready` or `loaderror`. */
  let tell: Record<string, () => void>;

  const fields = {
    on: vi.fn((event: string, listener: () => void) => (tell[event] = listener)),
    mount: vi.fn(),
    destroy: vi.fn(),
  };
  const elements = { create: () => fields, getElement: () => fields };
  const stripe = {
    retrievePaymentIntent: vi.fn(),
    elements: vi.fn(() => elements),
    confirmPayment: vi.fn(),
  };
  const loadStripe = vi.fn();

  beforeEach(async () => {
    vi.clearAllMocks();
    tell = {};
    loadStripe.mockResolvedValue(stripe);
    stripe.retrievePaymentIntent.mockResolvedValue({
      paymentIntent: { status: 'requires_payment_method' },
    });
    TestBed.configureTestingModule({
      providers: [{ provide: LOAD_STRIPE, useValue: loadStripe }],
    });
    fixture = TestBed.createComponent(CardForm);
    page = fixture.nativeElement;
    fixture.componentInstance.charged.subscribe(charged);
    fixture.componentRef.setInput('clientSecret', 'secret-1');
    fixture.componentRef.setInput('amount', { amount: '500.00', currency: 'INR' });
  });

  const payButton = () => page.querySelector<HTMLButtonElement>('button[type=submit]')!;

  /** Waits until Stripe has answered and its fields are being drawn. */
  async function drawn() {
    await vi.waitFor(() => expect(tell['ready']).toBeDefined());
  }

  async function ready() {
    await drawn();
    tell['ready']();
    await fixture.whenStable();
  }

  async function pay(answer: object) {
    stripe.confirmPayment.mockResolvedValue(answer);
    payButton().click();
    await fixture.whenStable();
  }

  it('can be paid once the fields are there', async () => {
    await drawn();
    expect(stripe.elements).toHaveBeenCalledWith(
      expect.objectContaining({ clientSecret: 'secret-1' }),
    );
    expect(payButton().disabled).toBe(true);

    await ready();
    expect(payButton().disabled).toBe(false);
    expect(payButton().textContent).toContain('Pay ₹500.00');
  });

  it('asks Stripe first, and shows no form for what is already paid', async () => {
    stripe.retrievePaymentIntent.mockResolvedValue({ paymentIntent: { status: 'succeeded' } });
    await vi.waitFor(() => expect(charged).toHaveBeenCalledOnce());

    expect(stripe.elements).not.toHaveBeenCalled();
    expect(page.textContent).not.toContain("wasn't charged");
  });

  it('never says the card was not charged when Stripe gives no answer', async () => {
    stripe.retrievePaymentIntent.mockResolvedValue({ error: { type: 'api_connection_error' } });
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(page.textContent).toContain("We couldn't load the card form.");
    });

    expect(page.textContent).not.toContain("wasn't charged");
  });

  it('pays once, however often it is clicked', async () => {
    await ready();
    stripe.confirmPayment.mockReturnValue(new Promise(() => undefined));
    payButton().click();
    payButton().click();
    await fixture.whenStable();

    expect(stripe.confirmPayment).toHaveBeenCalledOnce();
    expect(payButton().textContent).toContain('Paying…');
    expect(charged).not.toHaveBeenCalled();
  });

  it('says when the card is charged', async () => {
    await ready();
    await pay({ paymentIntent: { status: 'succeeded' } });

    expect(charged).toHaveBeenCalledOnce();
  });

  it('counts a payment whose answer got lost as charged', async () => {
    await ready();
    const code = 'payment_intent_unexpected_state';
    await pay({ error: { code, payment_intent: { status: 'succeeded' } } });

    expect(charged).toHaveBeenCalledOnce();
  });

  it.each([
    [{ type: 'card_error', message: 'x' }, "The card wasn't charged."],
    [{ code: 'payment_intent_authentication_failure' }, "Your bank's check didn't go through"],
    [{ type: 'api_connection_error', message: 'x' }, "We couldn't reach Stripe."],
    [
      { code: 'payment_intent_unexpected_state', payment_intent: { status: 'canceled' } },
      "This can't be paid any more.",
    ],
  ])('after %o, says so and lets another card be tried', async (error, message) => {
    await ready();
    await pay({ error });
    expect(page.querySelector('[role=alert]')!.textContent).toContain(message);
    expect(charged).not.toHaveBeenCalled();
    expect(payButton().disabled).toBe(false);

    await pay({ paymentIntent: { status: 'succeeded' } });
    expect(page.querySelector('[role=alert]')).toBeNull();
    expect(charged).toHaveBeenCalledOnce();
  });

  it('leaves an unfinished field to Stripe, which says so there', async () => {
    await ready();
    await pay({ error: { type: 'validation_error', message: 'x' } });

    expect(page.querySelector('[role=alert]')).toBeNull();
    expect(payButton().disabled).toBe(false);
  });

  it('offers to load the form again when Stripe cannot be reached', async () => {
    loadStripe.mockRejectedValueOnce(new Error('blocked'));
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(page.textContent).toContain("We couldn't load the card form.");
    });

    page.querySelector<HTMLButtonElement>('button[type=button]')!.click();
    await ready();
    expect(payButton().disabled).toBe(false);
  });

  it('offers it as well when the fields do not load', async () => {
    await drawn();
    tell['loaderror']();
    await fixture.whenStable();

    expect(page.textContent).toContain("We couldn't load the card form.");
  });

  it('clears the fields away with the page', async () => {
    await ready();
    fixture.destroy();

    expect(fields.destroy).toHaveBeenCalled();
  });
});
