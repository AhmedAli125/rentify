import { t } from '../i18n';

export const advanceStrings = {
  get title() { return t('advance.title'); },
  get nonRefundable() { return t('advance.nonRefundable'); },
  get markNonRefundable() { return t('advance.markNonRefundable'); },
  get markRefundable() { return t('advance.markRefundable'); },
  get noReceipts() { return t('advance.noReceipts'); },
  agreed: (amount: string) => t('advance.agreed', { amount }),
  received: (amount: string) => t('advance.received', { amount }),
  outstanding: (amount: string) => t('advance.outstanding', { amount }),
  held: (amount: string) => t('advance.held', { amount }),
  adjusted: (amount: string) => t('advance.adjusted', { amount }),
  adjustment: (date: string, amount: string, month: string) => t('advance.adjustment', { date, amount, month }),
  receipt: (date: string, amount: string, total: string) => t('advance.receipt', { date, amount, total }),
};
