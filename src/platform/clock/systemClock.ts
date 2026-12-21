import type { Clock } from './clock';
import { pakistanDate } from './pakistanDate';

// Asia/Karachi is UTC+5 with no daylight saving, so the offset is a constant. Using it
// directly (rather than Intl or the device zone) means the device timezone cannot matter.
const KARACHI_OFFSET_MS = 5 * 60 * 60 * 1000;

const pad = (n: number, width: number) => String(n).padStart(width, '0');

// The only place in the codebase allowed to read the ambient time (see eslint.config.js).
export function systemClock(nowMs: () => number = Date.now): Clock {
  return {
    today() {
      const karachi = new Date(nowMs() + KARACHI_OFFSET_MS);
      return pakistanDate(
        `${pad(karachi.getUTCFullYear(), 4)}-${pad(karachi.getUTCMonth() + 1, 2)}-${pad(karachi.getUTCDate(), 2)}`,
      );
    },
  };
}
