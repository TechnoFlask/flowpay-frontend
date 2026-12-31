import { Money } from '../shared/rupees';
import { mostToAdd, mostToSend } from './most-allowed';
import { Wallet } from './wallet-service';

const inr = (amount: Money['amount']): Money => ({ amount, currency: 'INR' });

interface Left {
  balance?: Money['amount'];
  outflow?: Money['amount'];
  funding?: Money['amount'];
  room?: Money['amount'];
}

/** A Wallet nothing has happened to, except for what a test says. */
function wallet({
  balance = '10000.00',
  outflow = '10000.00',
  funding = '10000.00',
  room = '10000.00',
}: Left): Wallet {
  const window = (remaining: Money['amount']) => ({
    limit: inr('10000.00'),
    used: inr('0.00'),
    remaining: inr(remaining),
  });
  return {
    handle: 'calm.mango.04821@flowpay',
    status: 'OPEN',
    provisionedAt: '2026-12-01T00:00:00Z',
    mainBalance: inr(balance),
    disputedBalance: inr('0.00'),
    limits: {
      transferMaximum: inr('5000.00'),
      fundingMaximum: inr('5000.00'),
      outflow: window(outflow),
      funding: window(funding),
      balanceCap: { limit: inr('10000.00'), remaining: inr(room) },
    },
  };
}

describe('mostToSend', () => {
  it.each<[string, Left, string, string, string]>([
    ['the maximum', {}, '5000.00', 'most for one payment', 'too much for one payment'],
    [
      'the balance',
      { balance: '4999.99' },
      '4999.99',
      'all the money you have',
      'more than you have.',
    ],
    [
      'the 24 hours',
      { outflow: '20.00' },
      '20.00',
      "what's left of ₹10,000.00",
      'left for 24 hours',
    ],
    [
      'an empty wallet',
      { balance: '0.00' },
      '0.00',
      'all the money you have',
      'more than you have.',
    ],
    // As text, 900 would come after 5000.
    [
      'numbers, not text',
      { balance: '900.00' },
      '900.00',
      'all the money you have',
      'more than you have.',
    ],
  ])('is held back by %s', (_, left, most, why, whenOver) => {
    const allowed = mostToSend(wallet(left));

    expect(allowed.most.amount).toBe(most);
    expect(allowed.why).toContain(why);
    expect(allowed.whenOver).toContain(whenOver);
  });
});

describe('mostToAdd', () => {
  it.each<[string, Left, string, string, string]>([
    ['the maximum', {}, '5000.00', 'most for one payment', 'too much for one payment'],
    [
      'the room in the wallet',
      { room: '1547.00' },
      '1547.00',
      'can hold ₹10,000.00 at most',
      'more than your wallet can hold',
    ],
    [
      'the 24 hours',
      { funding: '20.00' },
      '20.00',
      "what's left of ₹10,000.00",
      'left for 24 hours',
    ],
    [
      'a full wallet',
      { room: '0.00' },
      '0.00',
      'can hold ₹10,000.00 at most',
      'more than your wallet can hold',
    ],
  ])('is held back by %s', (_, left, most, why, whenOver) => {
    const allowed = mostToAdd(wallet(left));

    expect(allowed.most.amount).toBe(most);
    expect(allowed.why).toContain(why);
    expect(allowed.whenOver).toContain(whenOver);
  });
});
