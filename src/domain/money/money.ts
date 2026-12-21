import { translate, type Locale } from '../../i18n/i18n';

// Whole Pakistani rupees. Branded so a raw number cannot be passed where money is expected;
// the only way in is `money()`, which refuses fractions. Negative values are legal
// (a shortfall, or credit expressed as a negative balance).
export type Money = number & { readonly __brand: 'Money' };

export function money(rupees: number): Money {
  if (!Number.isSafeInteger(rupees)) {
    throw new Error(`Money must be a whole number of rupees: ${rupees}`);
  }
  return (rupees + 0) as Money; // + 0 turns -0 into 0
}

export const add = (a: Money, b: Money): Money => money(a + b);
export const subtract = (a: Money, b: Money): Money => money(a - b);

// Divide with rounding to the nearest rupee, halves away from zero. Integer-only.
function divideRounded(numerator: number, denominator: number): number {
  const sign = numerator < 0 ? -1 : 1;
  const n = Math.abs(numerator);
  return sign * Math.floor((2 * n + denominator) / (2 * denominator));
}

// A share of `amount`: `days` out of `ofDays`. A proposal, always overwritable (SPEC).
export function prorate(amount: Money, days: number, ofDays: number): Money {
  if (!Number.isInteger(days) || !Number.isInteger(ofDays) || ofDays < 1 || days < 0 || days > ofDays) {
    throw new Error(`Cannot prorate ${days} of ${ofDays} days`);
  }
  return money(divideRounded(amount * days, ofDays));
}

// Split `amount` in proportion to `weights` so the parts sum exactly to `amount`.
// Largest-remainder method: floor each share, then hand the leftover rupees one each to the
// largest remainders, earlier parts first on ties.
export function allocate(amount: Money, weights: readonly number[]): Money[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (weights.length === 0 || total <= 0 || weights.some((w) => !Number.isInteger(w) || w < 0)) {
    throw new Error('Weights must be non-negative whole numbers with a positive sum');
  }
  const sign = amount < 0 ? -1 : 1;
  const abs = Math.abs(amount);
  const shares = weights.map((w) => Math.floor((abs * w) / total));
  const remainders = weights.map((w, i) => ({ i, rem: abs * w - shares[i] * total }));
  let leftover = abs - shares.reduce((a, b) => a + b, 0);
  remainders.sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const { i } of remainders) {
    if (leftover === 0) break;
    shares[i] += 1;
    leftover -= 1;
  }
  return shares.map((s) => money(sign * s));
}

// Latin digits with thousands separators, in every locale (SPEC: Localisation).
export function format(amount: Money, locale: Locale): string {
  const digits = Math.abs(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const text = translate(locale, 'money.amount', { amount: digits });
  return amount < 0 ? `-${text}` : text;
}
