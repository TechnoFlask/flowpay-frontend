import { Money, paise, rupees } from '../shared/rupees';
import { Wallet, WindowLimit } from './wallet-service';

/** The most that can move at once right now, and which rule says so. */
export interface MostAllowed {
  most: Money;
  why: string;
  /** Said instead, once more than that is asked for. */
  whenOver: string;
  /** How much of the limit over 24 hours is used. */
  window: WindowLimit;
}

/** What wallet-service checks for a payment. A helping hand only: the backend has the last word. */
export function mostToSend({ mainBalance, limits }: Wallet): MostAllowed {
  const { transferMaximum, outflow } = limits;
  return smallest(outflow, [
    [mainBalance, "That's all the money you have.", "That's more than you have."],
    [transferMaximum, "That's the most for one payment.", "That's too much for one payment."],
    [
      outflow.remaining,
      `That's what's left of ${rupees(outflow.limit)} for 24 hours.`,
      "That's more than you have left for 24 hours.",
    ],
  ]);
}

/** The same for adding money by card. */
export function mostToAdd({ limits }: Wallet): MostAllowed {
  const { fundingMaximum, funding, balanceCap } = limits;
  return smallest(funding, [
    [
      balanceCap.remaining,
      `Your wallet can hold ${rupees(balanceCap.limit)} at most.`,
      "That's more than your wallet can hold.",
    ],
    [fundingMaximum, "That's the most for one payment.", "That's too much for one payment."],
    [
      funding.remaining,
      `That's what's left of ${rupees(funding.limit)} for 24 hours.`,
      "That's more than you have left for 24 hours.",
    ],
  ]);
}

/** How far a limit's bar is filled: only to draw with. */
export function percentOf(part: Pick<Money, 'amount'>, limit: Money): number {
  return (100 * Number(paise(part))) / Number(paise(limit));
}

function smallest(window: WindowLimit, rules: [Money, string, string][]): MostAllowed {
  const [most, why, whenOver] = rules.reduce((a, b) => (paise(b[0]) < paise(a[0]) ? b : a));
  return { most, why, whenOver, window };
}
