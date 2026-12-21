import type { LeaseErrorCode } from '../commands/leaseCommands';
import { t } from '../i18n';

export type TermsFormError = LeaseErrorCode | 'month-invalid' | 'date-invalid' | 'amount-invalid' | 'day-invalid' | 'unknown';

export const termsStrings = {
  get raiseTitle() { return t('lease.terms.raise.title'); },
  get month() { return t('lease.terms.raise.month'); },
  get amount() { return t('lease.terms.raise.amount'); },
  get raiseSave() { return t('lease.terms.raise.save'); },
  get extendTitle() { return t('lease.terms.extend.title'); },
  get newEnd() { return t('lease.terms.extend.date'); },
  get extendSave() { return t('lease.terms.extend.save'); },
  get payTitle() { return t('lease.terms.payDay.title'); },
  get day() { return t('lease.terms.payDay.day'); },
  get paySave() { return t('lease.terms.payDay.save'); },
  get ok() { return t('lease.terms.ok'); },
  get cancel() { return t('lease.terms.cancel'); },
  kept: (months: string) => t('lease.terms.raise.kept', { months }),
  error: (code: TermsFormError) => t(`lease.terms.error.${code}`),
};
