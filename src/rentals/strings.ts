import { t } from '../i18n';
import type { RentalErrorCode } from '../commands/rentalCommands';

export type RentalFormError = RentalErrorCode | 'date-invalid' | 'amount-invalid' | 'unknown';

export const rentalStrings = {
  get title() { return t('rentals.title'); },
  get addRental() { return t('rentals.add'); },
  get empty() { return t('rentals.empty'); },
  get offline() { return t('rentals.offline'); },
  get loading() { return t('rentals.loading'); },
  get address() { return t('rentals.form.address'); },
  get useExistingProperty() { return t('rentals.form.useExisting'); },
  get useNewProperty() { return t('rentals.form.useNew'); },
  get pickUnits() { return t('rentals.form.pickUnits'); },
  get newUnitName() { return t('rentals.form.newUnitName'); },
  get addUnit() { return t('rentals.form.addUnit'); },
  get tenantName() { return t('rentals.form.tenantName'); },
  get tenantPhone() { return t('rentals.form.tenantPhone'); },
  get cnic() { return t('rentals.form.cnic'); },
  get alternate() { return t('rentals.form.alternate'); },
  get notes() { return t('rentals.form.notes'); },
  get rent() { return t('rentals.form.rent'); },
  get advance() { return t('rentals.form.advance'); },
  get startDate() { return t('rentals.form.startDate'); },
  get returningTenant() { return t('rentals.form.returningTenant'); },
  get newTenant() { return t('rentals.form.newTenant'); },
  get pastLeases() { return t('rentals.form.pastLeases'); },
  endsOn: (date: string) => t('rentals.endsOn', { date }),
  endedOn: (date: string) => t('rentals.endedOn', { date }),
  pastLease: (places: string, start: string, end: string | null) =>
    end ? t('rentals.form.pastLease', { places, start, end }) : t('rentals.form.pastLeaseOpen', { places, start }),
  get save() { return t('rentals.form.save'); },
  get cancel() { return t('rentals.form.cancel'); },
  error: (code: RentalFormError) => t(`rentals.error.${code}`),
};
