import { format, type Money } from '../domain/money';
import { getLocale, t, type StringKey } from '../i18n';

const KNOWN = new Set([
  'rentalAdded', 'unitAdded', 'paymentRecorded', 'paymentDeleted', 'chargeAmountSet', 'chargeDeleted',
  'advanceAdjusted', 'rentRaised', 'leaseExtended', 'leaseEnded', 'leaseSettled', 'unitRemoved', 'propertyRemoved', 'leaseDeleted', 'recordRestored',
  'landlordInvited', 'inviteAccepted', 'inviteDeclined', 'inviteRevoked', 'landlordRemoved', 'landlordLeft', 'creatorTransferred',
]);

export const activityStrings = {
  get open() { return t('activity.open'); },
  get title() { return t('activity.title'); },
  get back() { return t('activity.back'); },
  get empty() { return t('activity.empty'); },
  get offline() { return t('activity.offline'); },
  get restore() { return t('activity.restore'); },
  get restoreFailed() { return t('activity.error.restore'); },
  actor: (isYou: boolean) => t(isYou ? 'activity.actor.you' : 'activity.actor.other'),
  describe: (type: string, amount: number | null, subjectKind: string | null) =>
    t((KNOWN.has(type) ? `activity.type.${type}` : 'activity.type.unknown') as StringKey, {
      amount: amount === null ? '' : format(amount as Money, getLocale()),
      kind: subjectKind ? t(`activity.kind.${subjectKind}` as StringKey) : '',
    }),
};
