/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { PortfolioProvider } from '../portfolio/usePortfolio';
import { fixedClock, pakistanDate } from '../platform/clock';
import { AddChargeScreen } from './AddChargeScreen';
import { LateFeeOffer } from './LateFeeOffer';
import { chargeStrings as s } from './strings';

const base = 'portfolios/p1';
const ctx = { portfolioId: 'p1', uid: 'uid-1' };
const manual = () => [...fake.docs.entries()].filter(([k]) => /charges\/l1_(repair|late-fee|other)-/.test(k));

beforeEach(() => {
  fake.reset();
  fake.docs.set(`${base}/leases/l1`, {
    tenantId: 't1', unitIds: ['u1'], startDate: '2026-01-01', endDate: null, advanceAgreed: 0, deleted: false,
    rentPeriods: [{ effectiveFrom: '2026-01', amount: 30000 }],
  });
});

const clock = fixedClock('2026-02-20');
const ui = (children: React.ReactNode) => render(<PortfolioProvider portfolioId="p1" clock={clock}>{children}</PortfolioProvider>);
const type = (label: string, value: string) => fireEvent.changeText(screen.getByLabelText(label), value);

describe('adding a charge', () => {
  it('lists repair, late fee and other, but not rent', async () => {
    await ui(<AddChargeScreen ctx={ctx} leaseId="l1" today={pakistanDate('2026-02-20')} onDone={() => {}} />);
    for (const k of ['repair', 'late-fee', 'other'] as const) expect(screen.getByRole('button', { name: s.kindName(k) })).toBeTruthy();
    expect(screen.queryByRole('button', { name: s.kindName('rent') })).toBeNull();
  });

  it('saves a typed repair offline, then returns', async () => {
    const onDone = jest.fn();
    await ui(<AddChargeScreen ctx={ctx} leaseId="l1" today={pakistanDate('2026-02-20')} onDone={onDone} />);
    await fireEvent.press(screen.getByRole('button', { name: s.kindName('repair') }));
    await type(s.amount, '4,500');
    await type(s.note, 'broken tap');
    await fireEvent.press(screen.getByRole('button', { name: s.save }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(manual()[0][1]).toMatchObject({ leaseId: 'l1', kind: 'repair', amount: 4500, note: 'broken tap', month: '2026-02' });
  });

  it('refuses a blank amount and writes nothing', async () => {
    await ui(<AddChargeScreen ctx={ctx} leaseId="l1" today={pakistanDate('2026-02-20')} onDone={() => {}} />);
    await fireEvent.press(screen.getByRole('button', { name: s.save }));
    expect(screen.getByText(s.error('amount-invalid'))).toBeTruthy();
    expect(manual()).toHaveLength(0);
  });

  it('opens on late fee when the landlord accepted the offer', async () => {
    const onDone = jest.fn();
    await ui(<AddChargeScreen ctx={ctx} leaseId="l1" today={pakistanDate('2026-02-20')} initialKind="late-fee" onDone={onDone} />);
    await type(s.amount, '500');
    await fireEvent.press(screen.getByRole('button', { name: s.save }));
    await waitFor(() => expect(manual()[0][1]).toMatchObject({ kind: 'late-fee', amount: 500 }));
  });
});

describe('late fee offer', () => {
  it('is shown for a lease in arrears; ignoring adds nothing, accepting only opens the form', async () => {
    const onAccept = jest.fn();
    await ui(<LateFeeOffer leaseId="l1" today={pakistanDate('2026-02-20')} onAccept={onAccept} />);
    await waitFor(() => screen.getByText(s.lateOffer));
    await fireEvent.press(screen.getByRole('button', { name: s.lateOfferIgnore }));
    expect(screen.queryByText(s.lateOffer)).toBeNull();
    expect(manual()).toHaveLength(0);
  });

  it('accepting hands over to the form without writing a charge', async () => {
    const onAccept = jest.fn();
    await ui(<LateFeeOffer leaseId="l1" today={pakistanDate('2026-02-20')} onAccept={onAccept} />);
    await waitFor(() => screen.getByText(s.lateOffer));
    await fireEvent.press(screen.getByRole('button', { name: s.lateOfferAccept }));
    expect(onAccept).toHaveBeenCalled();
    expect(manual()).toHaveLength(0);
  });

  it('is absent when the lease is not late (rent still inside its window)', async () => {
    fake.docs.set(`${base}/leases/l1`, { ...fake.docs.get(`${base}/leases/l1`), startDate: '2026-02-01', rentPeriods: [{ effectiveFrom: '2026-02', amount: 30000 }] });
    await ui(<LateFeeOffer leaseId="l1" today={pakistanDate('2026-02-10')} onAccept={() => {}} />);
    await waitFor(() => expect(fake.docs.has(`${base}/charges/l1_2026-02`)).toBe(true));
    expect(screen.queryByText(s.lateOffer)).toBeNull();
  });
});
