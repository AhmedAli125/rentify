/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('../test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { AppRoot } from '../AppRoot';
import { rentalStrings as s } from './strings';

beforeEach(() => {
  fake.reset();
  fake.restoreSession({ uid: 'uid-1', email: 'a@example.com' });
  fake.docs.set('portfolios/p_uid-1', { createdBy: 'uid-1', memberUids: ['uid-1'], members: {} });
});

const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);

async function openForm() {
  await render(<AppRoot initialView="rentals" />);
  await waitFor(() => screen.getByRole('button', { name: s.addRental }));
  await fireEvent.press(screen.getByRole('button', { name: s.addRental }));
}

async function fillAndSave(address: string, tenant: string, rent: string) {
  await type(s.address, address);
  await type(s.tenantName, tenant);
  await type(s.tenantPhone, '0300-1234567');
  await type(s.rent, rent);
  await type(s.advance, '60000');
  await type(s.startDate, '2026-01-10');
  await fireEvent.press(screen.getByRole('button', { name: s.save }));
}

describe('adding a rental', () => {
  it('one form adds a rental that then appears in the list with tenant, place and rent', async () => {
    await openForm();
    await fillAndSave('12 Garden Road', 'Bilal', '30000');

    await waitFor(() => expect(screen.getByText('Bilal')).toBeTruthy());
    expect(screen.getByText('12 Garden Road')).toBeTruthy();
    expect(screen.getByText('Rs 30,000')).toBeTruthy();
    // a silent unit exists but nothing about units shows for the single-unit case
    expect([...fake.docs.keys()].filter((k) => k.includes('/units/'))).toHaveLength(1);
    expect(screen.queryByText(s.addUnit)).toBeNull();
  });

  it('shows what is wrong and writes nothing when the form is incomplete', async () => {
    await openForm();
    await fireEvent.press(screen.getByRole('button', { name: s.save }));

    expect(screen.getByText(s.error('address-required'))).toBeTruthy();
    expect([...fake.docs.keys()].filter((k) => k.includes('/leases/'))).toHaveLength(0);
  });

  it('rejects a start date that is not a real calendar date', async () => {
    await openForm();
    await type(s.address, 'x');
    await type(s.tenantName, 'y');
    await type(s.rent, '100');
    await type(s.startDate, '2026-02-31');
    await fireEvent.press(screen.getByRole('button', { name: s.save }));

    expect(screen.getByText(s.error('date-invalid'))).toBeTruthy();
  });

  it('a second lease on an occupied unit is refused with a clear message', async () => {
    await openForm();
    await fillAndSave('12 Garden Road', 'Bilal', '30000');
    await waitFor(() => screen.getByText('Bilal'));
    await fireEvent.press(screen.getByRole('button', { name: s.addRental }));

    await fireEvent.press(screen.getByRole('button', { name: s.useExistingProperty }));
    await fireEvent.press(screen.getByRole('button', { name: '12 Garden Road' }));
    await type(s.tenantName, 'Second');
    await type(s.rent, '1000');
    await type(s.startDate, '2026-03-01');
    await fireEvent.press(screen.getByRole('button', { name: s.save }));

    await waitFor(() => expect(screen.getByText(s.error('unit-occupied'))).toBeTruthy());
    expect([...fake.docs.keys()].filter((k) => k.includes('/leases/'))).toHaveLength(1);
  });

  it('adds a further unit to an existing property and lists it by name', async () => {
    await openForm();
    await fillAndSave('12 Garden Road', 'Bilal', '30000');
    await waitFor(() => screen.getByText('Bilal'));
    await fireEvent.press(screen.getByRole('button', { name: s.addRental }));
    await fireEvent.press(screen.getByRole('button', { name: s.useExistingProperty }));
    await type(s.newUnitName, 'Upper');
    await fireEvent.press(screen.getByRole('button', { name: s.addUnit }));
    await waitFor(() => expect(screen.getByRole('button', { name: '12 Garden Road - Upper' })).toBeTruthy());
  });
});

describe('a returning tenant (ticket 15)', () => {
  const base = 'portfolios/p_uid-1';
  beforeEach(() => {
    fake.docs.set(`${base}/properties/pr1`, { address: '12 Garden Road' });
    fake.docs.set(`${base}/units/u1`, { propertyId: 'pr1', name: '', implicit: true });
    fake.docs.set(`${base}/tenants/t1`, { name: 'Bilal', phone: '1', cnic: '', alternateContact: '', notes: '' });
    fake.docs.set(`${base}/leases/l1`, {
      tenantId: 't1', unitIds: ['u1'], startDate: '2024-01-01', endDate: '2024-12-31', advanceAgreed: 0, deleted: false,
      rentPeriods: [{ effectiveFrom: '2024-01', amount: 20000 }],
    });
  });

  it('reuses the same tenant record and shows their earlier leases', async () => {
    await openForm();
    await fireEvent.press(screen.getByRole('button', { name: s.useExistingProperty }));
    await fireEvent.press(screen.getByRole('button', { name: '12 Garden Road' }));
    await fireEvent.press(screen.getByRole('button', { name: s.returningTenant }));
    await fireEvent.press(screen.getByRole('button', { name: 'Bilal' }));

    expect(screen.getByText(s.pastLeases)).toBeTruthy();
    expect(screen.getByText(s.pastLease('12 Garden Road', '2024-01-01', '2024-12-31'))).toBeTruthy();

    await type(s.rent, '35000');
    await type(s.startDate, '2026-03-01');
    await fireEvent.press(screen.getByRole('button', { name: s.save }));

    await waitFor(() => expect([...fake.docs.keys()].filter((k) => k.includes('/leases/'))).toHaveLength(2));
    expect([...fake.docs.keys()].filter((k) => k.includes('/tenants/'))).toHaveLength(1);
    const second = [...fake.docs.entries()].find(([k, v]) => k.includes('/leases/') && v.startDate === '2026-03-01')![1];
    expect(second.tenantId).toBe('t1');
  });
});
