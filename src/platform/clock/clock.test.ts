import { fixedClock } from './fixedClock';
import { systemClock } from './systemClock';

describe('fixedClock', () => {
  it('always returns the date it was given', () => {
    const clock = fixedClock('2026-03-05');
    expect(clock.today()).toBe('2026-03-05');
    expect(clock.today()).toBe('2026-03-05');
  });

  it('rejects a date that is not a real calendar date', () => {
    expect(() => fixedClock('2026-02-30')).toThrow();
    expect(() => fixedClock('05/03/2026')).toThrow();
  });
});

describe('systemClock', () => {
  // Karachi is UTC+5 all year, no DST.
  it('reads the date in Asia/Karachi, not UTC', () => {
    // 19:30 UTC on 31 March is already 00:30 on 1 April in Karachi.
    const clock = systemClock(() => Date.UTC(2026, 2, 31, 19, 30));
    expect(clock.today()).toBe('2026-04-01');
  });

  it('is still the previous day in Karachi just before local midnight', () => {
    const clock = systemClock(() => Date.UTC(2026, 2, 31, 18, 59, 59));
    expect(clock.today()).toBe('2026-03-31');
  });

  it('rolls over the year in Karachi time', () => {
    const clock = systemClock(() => Date.UTC(2026, 11, 31, 19, 0));
    expect(clock.today()).toBe('2027-01-01');
  });

  it('ignores the device timezone', () => {
    const original = process.env.TZ;
    try {
      const instant = Date.UTC(2026, 5, 15, 21, 0); // 02:00 on the 16th in Karachi
      const results = ['America/Los_Angeles', 'Pacific/Auckland', 'UTC'].map((tz) => {
        process.env.TZ = tz;
        return systemClock(() => instant).today();
      });
      expect(results).toEqual(['2026-06-16', '2026-06-16', '2026-06-16']);
    } finally {
      process.env.TZ = original;
    }
  });
});
