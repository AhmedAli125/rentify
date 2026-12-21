import { t } from '../i18n';

export type SettlementFormError = 'lease-not-found' | 'lease-running' | 'already-settled' | 'deduction-invalid' | 'unknown';

export const settlementStrings = {
  get open() { return t('settlement.open'); },
  get view() { return t('settlement.view'); },
  get title() { return t('settlement.title'); },
  get deductionsHeading() { return t('settlement.deductionsHeading'); },
  get deductionDescription() { return t('settlement.deductionDescription'); },
  get deductionAmount() { return t('settlement.deductionAmount'); },
  get addDeduction() { return t('settlement.addDeduction'); },
  get nothingToSettle() { return t('settlement.nothingToSettle'); },
  get frozenNote() { return t('settlement.frozenNote'); },
  get confirm() { return t('settlement.confirm'); },
  get confirmWarning() { return t('settlement.confirmWarning'); },
  get back() { return t('settlement.back'); },
  advanceHeld: (amount: string) => t('settlement.advanceHeld', { amount }),
  arrears: (amount: string) => t('settlement.arrears', { amount }),
  deduction: (description: string, amount: string) => t('settlement.deduction', { description, amount }),
  owed: (amount: string) => t('settlement.owed', { amount }),
  handBack: (amount: string) => t('settlement.handBack', { amount }),
  tenantOwes: (amount: string) => t('settlement.tenantOwes', { amount }),
  nonRefundable: (amount: string) => t('settlement.nonRefundable', { amount }),
  settledOn: (date: string) => t('settlement.settledOn', { date }),
  error: (code: SettlementFormError) => t(`settlement.error.${code}`),
};
