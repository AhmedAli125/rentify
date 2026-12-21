import { add, allocate, format, money, prorate, subtract } from './money';

describe('money', () => {
  it('accepts whole rupees', () => {
    expect(money(25000)).toBe(25000);
  });

  it('refuses fractions and non-numbers', () => {
    expect(() => money(10.5)).toThrow();
    expect(() => money(NaN)).toThrow();
    expect(() => money(Infinity)).toThrow();
  });

  it('is a branded type: raw numbers do not type-check', () => {
    // @ts-expect-error a raw number is not Money
    add(1, 2);
    // @ts-expect-error a raw number is not Money
    const m: ReturnType<typeof money> = 5;
    void m;
  });

  it('adds and subtracts exactly, allowing negatives (arrears vs credit)', () => {
    expect(add(money(100), money(250))).toBe(350);
    expect(subtract(money(100), money(250))).toBe(-150);
  });
});

describe('prorate', () => {
  it('charges a share of the amount by days', () => {
    expect(prorate(money(30000), 10, 30)).toBe(10000);
  });

  it('rounds a fractional rupee to the nearest, halves away from zero', () => {
    expect(prorate(money(25000), 10, 31)).toBe(8065); // 8064.516...
    expect(prorate(money(25000), 11, 31)).toBe(8871); // 8870.967...
    expect(prorate(money(5), 1, 2)).toBe(3); // 2.5 -> 3
    expect(prorate(money(-5), 1, 2)).toBe(-3);
  });

  it('gives the whole amount for a full month and zero for no days', () => {
    expect(prorate(money(25000), 28, 28)).toBe(25000);
    expect(prorate(money(25000), 0, 28)).toBe(0);
  });

  it('refuses days outside the month', () => {
    expect(() => prorate(money(100), -1, 30)).toThrow();
    expect(() => prorate(money(100), 31, 30)).toThrow();
    expect(() => prorate(money(100), 1, 0)).toThrow();
    expect(() => prorate(money(100), 1.5, 30)).toThrow();
  });
});

describe('allocate', () => {
  it('splits by weight', () => {
    expect(allocate(money(100), [1, 1])).toEqual([50, 50]);
    expect(allocate(money(90), [1, 2])).toEqual([30, 60]);
  });

  it('gives leftover rupees to the largest remainders, earlier parts first on ties', () => {
    expect(allocate(money(100), [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(money(10), [1, 1, 1])).toEqual([4, 3, 3]);
    expect(allocate(money(100), [1, 2, 3, 4])).toEqual([10, 20, 30, 40]);
    expect(allocate(money(1), [3, 1, 1])).toEqual([1, 0, 0]);
    expect(allocate(money(7), [1, 6])).toEqual([1, 6]);
    expect(allocate(money(5), [2, 3, 3])).toEqual([1, 2, 2]);
  });

  it('always sums exactly to the original', () => {
    const amounts = [0, 1, 7, 99, 100, 25000, 33333, 1000003];
    const weightSets = [[1], [1, 1], [1, 1, 1], [3, 7, 11], [31, 28, 30], [1, 0, 5], [13, 17, 19, 23, 29]];
    for (const amount of amounts) {
      for (const weights of weightSets) {
        for (const sign of [1, -1]) {
          const parts = allocate(money(amount * sign), weights);
          expect(parts.reduce((a, b) => a + b, 0)).toBe(amount * sign + 0);
          expect(parts).toHaveLength(weights.length);
        }
      }
    }
  });

  it('gives a zero-weight part nothing', () => {
    expect(allocate(money(10), [0, 1])).toEqual([0, 10]);
  });

  it('handles negative amounts symmetrically', () => {
    expect(allocate(money(-100), [1, 1, 1])).toEqual([-34, -33, -33]);
  });

  it('refuses weights that cannot divide anything', () => {
    expect(() => allocate(money(10), [])).toThrow();
    expect(() => allocate(money(10), [0, 0])).toThrow();
    expect(() => allocate(money(10), [-1, 2])).toThrow();
    expect(() => allocate(money(10), [1.5, 2])).toThrow();
  });
});

describe('format', () => {
  it('groups thousands with Latin digits', () => {
    expect(format(money(25000), 'en')).toBe('Rs 25,000');
    expect(format(money(1250000), 'en')).toBe('Rs 1,250,000');
    expect(format(money(0), 'en')).toBe('Rs 0');
  });

  it('uses Latin digits in every locale', () => {
    expect(format(money(25000), 'ur')).toBe('Rs 25,000');
    expect(format(money(25000), 'ur')).toMatch(/^[\x20-\x7E]+$/);
  });

  it('puts the minus sign before the currency for negatives', () => {
    expect(format(money(-1500), 'en')).toBe('-Rs 1,500');
  });
});
