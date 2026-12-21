import type { Month } from './types';

/** The month a calendar date falls in: '2026-03-14' is '2026-03'. */
export const monthOf = (date: string): Month => date.slice(0, 7);
