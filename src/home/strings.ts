import type { CollectionState } from '../domain/ledger';
import { t } from '../i18n';

export const homeStrings = {
  get title() { return t('home.title'); },
  get empty() { return t('home.empty'); },
  get expectedToday() { return t('home.expectedToday'); },
  get endedLease() { return t('home.endedLease'); },
  get vacant() { return t('home.vacant'); },
  get back() { return t('home.back'); },
  get rentals() { return t('home.rentals'); },
  collectedOfExpected: (collected: string, expected: string) => t('home.collectedOfExpected', { collected, expected }),
  outstanding: (amount: string) => t('home.outstanding', { amount }),
  expiresOn: (date: string) => t('home.expiresOn', { date }),
  state: (state: CollectionState) => t(`home.state.${state}`),
};
