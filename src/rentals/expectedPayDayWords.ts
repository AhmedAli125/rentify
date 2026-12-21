// The Expected Pay Day in plain words, so the landlord can judge whether the prediction is right.
import { translate, type Locale } from '../i18n';
import type { DayOfMonth } from '../domain/expectedPayDay';

function ordinal(day: DayOfMonth, locale: Locale): string {
  const last = day % 10;
  const tens = day % 100;
  const form = tens >= 11 && tens <= 13 ? 'other' : last === 1 ? 'one' : last === 2 ? 'two' : last === 3 ? 'few' : 'other';
  return translate(locale, `ordinal.${form}`, { n: day });
}

export function describeExpectedPayDay(day: DayOfMonth, overridden: boolean, locale: Locale): string {
  return translate(locale, overridden ? 'payDay.override' : 'payDay.usually', { day: ordinal(day, locale) });
}
