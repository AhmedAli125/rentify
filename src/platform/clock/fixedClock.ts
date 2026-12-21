import type { Clock } from './clock';
import { pakistanDate } from './pakistanDate';

// Test adapter: always the same day.
export function fixedClock(date: string): Clock {
  const fixed = pakistanDate(date);
  return { today: () => fixed };
}
