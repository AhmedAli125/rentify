import type { SharingErrorCode } from './sharingCommands';
import { t } from '../i18n';

export type LandlordsError = SharingErrorCode | 'unknown';

export const landlordStrings = {
  get open() { return t('landlords.open'); },
  get title() { return t('landlords.title'); },
  get back() { return t('landlords.back'); },
  get yourInvites() { return t('landlords.yourInvites'); },
  get noInvites() { return t('landlords.noInvites'); },
  get invite() { return t('landlords.invite'); },
  get accept() { return t('landlords.accept'); },
  get decline() { return t('landlords.decline'); },
  get members() { return t('landlords.members'); },
  get you() { return t('landlords.you'); },
  get other() { return t('landlords.other'); },
  get creator() { return t('landlords.creator'); },
  get remove() { return t('landlords.remove'); },
  get leave() { return t('landlords.leave'); },
  get makeCreator() { return t('landlords.makeCreator'); },
  get sent() { return t('landlords.sent'); },
  get withdraw() { return t('landlords.withdraw'); },
  get email() { return t('landlords.email'); },
  get send() { return t('landlords.send'); },
  error: (code: LandlordsError) => t(`landlords.error.${code}`),
};
