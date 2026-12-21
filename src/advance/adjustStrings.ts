import type { AdvanceAdjustmentErrorCode, AdvanceAdjustmentWarning } from '../commands/advanceCommands';
import { format, type Money } from '../domain/money';
import { getLocale, t } from '../i18n';

export type AdjustFormError = AdvanceAdjustmentErrorCode | 'unknown';

export const adjustStrings = {
  get open() { return t('advance.adjust.open'); },
  get title() { return t('advance.adjust.title'); },
  get amount() { return t('advance.adjust.amount'); },
  get note() { return t('advance.adjust.note'); },
  get save() { return t('advance.adjust.save'); },
  get cancel() { return t('advance.adjust.cancel'); },
  get noCharges() { return t('advance.adjust.noCharges'); },
  held: (amount: string) => t('advance.adjust.held', { amount }),
  charge: (month: string) => t('advance.adjust.charge', { month }),
  warning: (w: AdvanceAdjustmentWarning) =>
    w.code === 'charge-already-settled'
      ? t('advance.adjust.warning.charge-already-settled')
      : t('advance.adjust.warning.overpays-charge', { excess: format(w.excess as Money, getLocale()) }),
  error: (code: AdjustFormError) => t(`advance.adjust.error.${code}`),
};
