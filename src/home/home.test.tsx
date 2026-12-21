/* eslint-disable @typescript-eslint/no-require-imports -- test double for native modules */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { __fake } from '../test/fakeFirebase';
const fake = __fake();
jest.mock('@react-native-firebase/auth', () => require('../test/fakeFirebase').__fake().auth);
jest.mock('@react-native-firebase/firestore', () => require('../test/fakeFirebase').__fake().firestore);

import { AppRoot } from '../AppRoot';
import { fixedClock } from '../platform/clock';
import { paymentStrings as p } from '../payments/strings';
import { rentalStrings as r } from '../rentals/strings';
import { homeStrings as s } from './strings';

const base = 'portfolios/p_uid-1';
const clock = fixedClock('2026-02-10');

beforeEach(() => {
  fake.reset();
  fake.restoreSession({ uid: 'uid-1', email: 'a@example.com' });
  fake.docs.set(base, { createdBy: 'uid-1', memberUids: ['uid-1'], members: {} });
});

function house(n: number, tenant: string | null, lease: Record<string, unknown> = {}) {
  fake.docs.set(`${base}/properties/pr${n}`, { address: `House ${n}` });
  fake.docs.set(`${base}/units/u${n}`, { propertyId: `pr${n}`, name: '', implicit: true });
  if (!tenant) return;
  fake.docs.set(`${base}/tenants/t${n}`, { name: tenant, phone: '1', cnic: '', alternateContact: '', notes: '' });
  fake.docs.set(`${base}/leases/l${n}`, {
    tenantId: `t${n}`, unitIds: [`u${n}`], startDate: '2026-01-01', endDate: null, advanceAgreed: 0, deleted: false,
    rentPeriods: [{ effectiveFrom: '2026-01', amount: 30000 }], ...lease,
  });
}
const charge = (n: number, month: string, extra = {}) =>
  fake.docs.set(`${base}/charges/l${n}_${month}`, { leaseId: `l${n}`, month, kind: 'rent', proposedAmount: 30000, deleted: false, ...extra });
const payment = (n: number, id: string, month: string, amount: number) =>
  fake.docs.set(`${base}/payments/${id}`, {
    leaseId: `l${n}`, target: 'charge', chargeId: `l${n}_${month}`, amount, method: 'cash', dateReceived: `${month}-03`, note: '', recordedBy: 'uid-1', deleted: false,
  });

describe('the home screen', () => {
  it('opens on the sorted list: overdue, expected today, expiring, vacant, then the rest, with the month total above', async () => {
    house(1, 'Rest', { expectedPayDayOverride: 12 });
    house(2, 'Today', { expectedPayDayOverride: 10 });
    house(3, 'Late');
    house(4, 'Expiring', { endDate: '2026-03-01', expectedPayDayOverride: 12 });
    house(5, null);
    for (const n of [1, 2, 3, 4]) { charge(n, '2026-01'); charge(n, '2026-02'); }
    for (const n of [1, 2, 4]) payment(n, `jan${n}`, '2026-01', 30000);
    payment(3, 'jan3', '2026-01', 10000);
    payment(1, 'feb1', '2026-02', 30000);

    await render(<AppRoot clock={clock} />);
    await waitFor(() => screen.getByText(s.collectedOfExpected('Rs 30,000', 'Rs 120,000')));

    const cards = screen.getAllByTestId('home-card');
    expect(cards.map((c) => within(c).queryByText(/^(Late|Today|Expiring|Rest)$/)?.props.children ?? 'vacant')).toEqual(['Late', 'Today', 'Expiring', 'vacant', 'Rest']);
    expect(within(cards[0]).getByText(s.state('arrears'))).toBeTruthy();
    expect(within(cards[0]).getByText(s.remaining('Rs 50,000'))).toBeTruthy();
    expect(within(cards[0]).getByText('House 3')).toBeTruthy();
    expect(within(cards[1]).getByText(s.expectedToday)).toBeTruthy();
    expect(within(cards[2]).getByText(s.expiresOn('2026-03-01'))).toBeTruthy();
    expect(within(cards[3]).getByText(s.vacant)).toBeTruthy();
    expect(within(cards[3]).getByText('House 5')).toBeTruthy();
    expect(within(cards[4]).getByText(s.state('settled'))).toBeTruthy();
  });

  it('record payment is one tap from a card and opens the form for that lease', async () => {
    house(1, 'Bilal');
    charge(1, '2026-02');
    await render(<AppRoot clock={clock} />);
    await waitFor(() => screen.getByText('Bilal'));

    await fireEvent.press(screen.getByRole('button', { name: p.record }));

    expect(screen.getByLabelText(p.amount)).toBeTruthy();
    expect(screen.getByText(p.title)).toBeTruthy();
  });

  it('a vacant unit has no record-payment button', async () => {
    house(1, null);
    await render(<AppRoot clock={clock} />);
    await waitFor(() => screen.getByText(s.vacant));
    expect(screen.queryByRole('button', { name: p.record })).toBeNull();
  });

  it('a vacant place can be removed: deleted outright when it never had a lease, archived when it did', async () => {
    house(1, null);
    house(2, 'Bilal', { endDate: '2026-01-31' }); // ended: vacant now, but it has history
    await render(<AppRoot clock={clock} />);
    await waitFor(() => screen.getAllByText(s.vacant));

    const remove = screen.getAllByRole('button', { name: s.removePlace });
    expect(remove).toHaveLength(2);
    await fireEvent.press(remove[0]);

    await waitFor(() => expect(fake.docs.has(`${base}/properties/pr1`)).toBe(false));
    expect(fake.docs.has(`${base}/units/u1`)).toBe(false);
    await fireEvent.press(screen.getByRole('button', { name: s.removePlace }));
    await waitFor(() => expect(fake.docs.get(`${base}/properties/pr2`)).toMatchObject({ archived: true }));
    expect([...fake.docs.values()].filter((d) => d.type === 'propertyRemoved')).toHaveLength(2);
    await waitFor(() => expect(screen.queryAllByText(s.vacant)).toHaveLength(0));
  });

  it('renders an empty portfolio, and shows the offline note while the data is from the cache', async () => {
    await render(<AppRoot clock={clock} />);
    await waitFor(() => screen.getByText(s.empty));
    expect(screen.getByText(s.collectedOfExpected('Rs 0', 'Rs 0'))).toBeTruthy();
    expect(screen.getByText(r.offline)).toBeTruthy();
    expect(screen.queryAllByTestId('home-card')).toHaveLength(0);
    expect(screen.getByRole('button', { name: r.addRental })).toBeTruthy();
  });

  it('reaches the full rentals list from the home screen', async () => {
    house(1, 'Bilal');
    await render(<AppRoot clock={clock} />);
    await waitFor(() => screen.getByRole('button', { name: s.rentals }));
    await fireEvent.press(screen.getByRole('button', { name: s.rentals }));
    await waitFor(() => screen.getByText(r.title));
  });
});
