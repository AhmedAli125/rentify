import type { PakistanDate } from '../platform/clock';
import { en, type StringKey } from './locales/en';

export type Locale = 'en' | 'ur';
export type { StringKey };

// Locales without a catalog yet fall back to English.
const catalogs: Record<Locale, Partial<Record<StringKey, string>>> = { en, ur: {} };

const RTL_LOCALES: readonly Locale[] = ['ur'];

export function isRTL(locale: Locale): boolean {
  return RTL_LOCALES.includes(locale);
}

export function translate(
  locale: Locale,
  key: StringKey,
  params: Record<string, string | number> = {},
): string {
  const template = catalogs[locale][key] ?? en[key];
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ''));
}

// Latin digits and Latin month names in every language (SPEC: Localisation).
export function formatDate(date: PakistanDate, locale: Locale): string {
  const [year, month, day] = date.split('-').map(Number);
  const monthKey = `month.${month}` as StringKey;
  return `${day} ${translate(locale, monthKey)} ${year}`;
}

// The active locale, for components. Switching language reloads the app (SPEC), so this is
// read once at startup; domain code and tests pass a Locale explicitly instead.
let activeLocale: Locale = 'en';
export const getLocale = (): Locale => activeLocale;
export function setLocale(locale: Locale): void {
  activeLocale = locale;
}
export const t = (key: StringKey, params?: Record<string, string | number>): string =>
  translate(activeLocale, key, params);
