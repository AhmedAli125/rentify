import type { ChargeKind } from '../domain/portfolio';
import { t } from '../i18n';

export type ChargeFormError = 'amount-invalid' | 'kind-invalid' | 'lease-not-found' | 'unknown';

export const chargeStrings = {
  get title() { return t('charges.title'); },
  get kind() { return t('charges.form.kind'); },
  get amount() { return t('charges.form.amount'); },
  get note() { return t('charges.form.note'); },
  get save() { return t('charges.form.save'); },
  get cancel() { return t('charges.form.cancel'); },
  get lateOffer() { return t('charges.lateOffer'); },
  get lateOfferAccept() { return t('charges.lateOffer.accept'); },
  get lateOfferIgnore() { return t('charges.lateOffer.ignore'); },
  kindName: (k: ChargeKind) => t(`charges.kind.${k}`),
  error: (code: ChargeFormError) => t(`charges.error.${code}`),
};
