import { fixedClock } from '../platform/clock';
import { formatDate, isRTL, translate } from './i18n';

describe('translate', () => {
  it('returns the English string for a key', () => {
    expect(translate('en', 'app.title')).toBe('Rentify');
  });

  it('fills in {named} parameters', () => {
    expect(translate('en', 'money.amount', { amount: '12,500' })).toBe('Rs 12,500');
  });

  it('falls back to English when a locale has no catalog yet', () => {
    expect(translate('ur', 'app.title')).toBe('Rentify');
  });
});

describe('isRTL', () => {
  it('is false for English and true for Urdu', () => {
    expect(isRTL('en')).toBe(false);
    expect(isRTL('ur')).toBe(true);
  });
});

describe('formatDate', () => {
  it('uses Latin digits and a Latin month name in every locale', () => {
    const date = fixedClock('2026-03-05').today();
    expect(formatDate(date, 'en')).toBe('5 Mar 2026');
    expect(formatDate(date, 'ur')).toBe('5 Mar 2026');
  });
});
