import { TestBed } from '@angular/core/testing';
import { Session } from '../core/session';
import { Payment, UnfinishedPayment } from './unfinished-payment';

const HOUR = 60 * 60 * 1000;
const payment: Payment = {
  recipientHandle: 'calm.mango.04821@flowpay',
  amount: '500',
  currency: 'INR',
};

describe('UnfinishedPayment', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.clear();
  });

  /** As after loading the page: everything in memory is gone. */
  function loadPageAs(customerId: string) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: Session, useValue: { me: () => ({ customerId }) } }],
    });
    return TestBed.inject(UnfinishedPayment);
  }

  it('is still there when the same Customer comes back', () => {
    loadPageAs('asha').remember(payment, 'key-1');

    expect(loadPageAs('asha').current()).toMatchObject({ payment, key: 'key-1' });
  });

  it('is deleted when someone else logs in, also for its owner', () => {
    loadPageAs('asha').remember(payment, 'key-1');

    expect(loadPageAs('ravi').current()).toBeUndefined();
    expect(loadPageAs('asha').current()).toBeUndefined();
  });

  it('is gone once it is answered', () => {
    const unfinished = loadPageAs('asha');
    unfinished.remember(payment, 'key-1');
    unfinished.forget();

    expect(unfinished.current()).toBeUndefined();
    expect(loadPageAs('asha').current()).toBeUndefined();
  });

  it('is too old 12 hours after it was first sent, however often it was sent since', () => {
    const unfinished = loadPageAs('asha');
    unfinished.remember(payment, 'key-1');
    vi.advanceTimersByTime(12 * HOUR);
    unfinished.remember(payment, 'key-1');
    expect(unfinished.isTooOld()).toBe(false);

    vi.advanceTimersByTime(1);
    expect(unfinished.isTooOld()).toBe(true);
    expect(loadPageAs('asha').isTooOld()).toBe(true);
  });
});
