import { format, type Money } from '../domain/money';
import type { PaymentMethod } from '../domain/portfolio';
import type { PaymentErrorCode, PaymentWarning } from '../commands/paymentCommands';
import { getLocale, t } from '../i18n';

export type PaymentFormError = PaymentErrorCode | 'date-invalid' | 'unknown';

const rupees = (n: number) => format(n as Money, getLocale());

export const paymentStrings = {
  get settled() { return t('payments.settled'); },
  get record() { return t('payments.record'); },
  get title() { return t('payments.title'); },
  get amount() { return t('payments.form.amount'); },
  get methodLabel() { return t('payments.form.method'); },
  get dateReceived() { return t('payments.form.dateReceived'); },
  get note() { return t('payments.form.note'); },
  get toAdvance() { return t('payments.form.toAdvance'); },
  get toRent() { return t('payments.form.toRent'); },
  get noCharges() { return t('payments.form.noCharges'); },
  get save() { return t('payments.form.save'); },
  get cancel() { return t('payments.form.cancel'); },
  remaining: (formatted: string) => t('payments.remaining', { amount: formatted }),
  arrears: (formatted: string) => t('payments.arrears', { amount: formatted }),
  credit: (formatted: string) => t('payments.credit', { amount: formatted }),
  method: (m: PaymentMethod) => t(`payments.method.${m}`),
  warning: (w: PaymentWarning) =>
    w.code === 'overpays-charge' ? t('payments.warning.overpays-charge', { excess: rupees(w.excess) }) : t('payments.warning.before-lease-start'),
  error: (code: PaymentFormError) => t(`payments.error.${code}`),
};
