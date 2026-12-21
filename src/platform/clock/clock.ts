import type { PakistanDate } from './pakistanDate';

export interface Clock {
  today(): PakistanDate;
}
