import { render, screen } from '@testing-library/react-native';

import { money } from '../domain/money';
import { fixedClock } from '../platform/clock';
import { ScaffoldScreen } from './ScaffoldScreen';

describe('ScaffoldScreen', () => {
  it("shows the Clock's date and a formatted rent figure", async () => {
    await render(<ScaffoldScreen clock={fixedClock('2026-03-05')} rent={money(25000)} />);

    expect(screen.getByText('5 Mar 2026')).toBeTruthy();
    expect(screen.getByText('Rs 25,000')).toBeTruthy();
  });
});
