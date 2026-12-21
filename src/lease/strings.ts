import { t } from '../i18n';

export type EndLeaseFormError = 'end-before-start' | 'end-not-earlier' | 'already-ended' | 'lease-not-found' | 'date-invalid' | 'amount-invalid' | 'unknown';

export const leaseStrings = {
  get open() { return t('lease.end.open'); },
  get title() { return t('lease.end.title'); },
  get date() { return t('lease.end.date'); },
  get finalAmount() { return t('lease.end.finalAmount'); },
  get confirm() { return t('lease.end.confirm'); },
  get cancel() { return t('lease.end.cancel'); },
  finalMonth: (amount: string) => t('lease.end.finalMonth', { amount }),
  arrearsWarning: (amount: string) => t('lease.end.arrearsWarning', { amount }),
  error: (code: EndLeaseFormError) => t(`lease.end.error.${code}`),
};
