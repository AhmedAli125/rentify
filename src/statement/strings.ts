import type { ChargeKind, PaymentMethod } from '../domain/portfolio';
import { t } from '../i18n';

export const statementStrings = {
  get open() { return t('statement.open'); },
  get title() { return t('statement.title'); },
  get back() { return t('statement.back'); },
  get empty() { return t('statement.empty'); },
  get raiseRent() { return t('statement.raiseRent'); },
  get extendLease() { return t('statement.extendLease'); },
  get payDay() { return t('statement.payDay'); },
  get deleteLease() { return t('statement.deleteLease'); },
  get deleteEntry() { return t('statement.deleteEntry'); },
  get addCharge() { return t('statement.addCharge'); },
  get recordedByYou() { return t('statement.recordedBy.you'); },
  get recordedByOther() { return t('statement.recordedBy.other'); },
  balance: (amount: string) => t('statement.balance', { amount }),
  charged: (category: ChargeKind, date: string) => t('statement.charged', { category: t(`charges.kind.${category}`), date }),
  paid: (method: PaymentMethod | null, date: string) => method === null ? t('statement.paidFromAdvance', { date }) : t('statement.paid', { method: t(`payments.method.${method}`), date }),
  recordedBy: (isYou: boolean) => (isYou ? t('statement.recordedBy.you') : t('statement.recordedBy.other')),
};
