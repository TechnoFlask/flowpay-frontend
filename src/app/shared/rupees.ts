import { Pipe, PipeTransform } from '@angular/core';

/** An amount as the API sends it. It stays text: JavaScript numbers can't hold every amount exactly. */
export interface Money {
  amount: `${number}`;
  currency: string;
}

/** `"120000.00"` becomes ₹1,20,000.00. The browser's formatter reads the text as it is. */
export function rupees({ amount, currency }: Money): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(amount);
}

/** For exact sums and comparisons, which decimals in JavaScript are not. */
export function paise({ amount }: { amount: string }): bigint {
  const [whole, part = ''] = amount.split('.');
  return BigInt(whole + part.padEnd(2, '0'));
}

export function fromPaise(paise: bigint): Money {
  const digits = String(paise).padStart(3, '0');
  return {
    amount: `${digits.slice(0, -2)}.${digits.slice(-2)}` as Money['amount'],
    currency: 'INR',
  };
}

@Pipe({ name: 'rupees' })
export class Rupees implements PipeTransform {
  transform(money: Money): string {
    return rupees(money);
  }
}
