// A calendar date in Asia/Karachi, as 'YYYY-MM-DD'. Not an instant: it has no time or zone.
export type PakistanDate = string & { readonly __brand: 'PakistanDate' };

const FORMAT = /^(\d{4})-(\d{2})-(\d{2})$/;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function pakistanDate(value: string): PakistanDate {
  const match = FORMAT.exec(value);
  if (match) {
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month)) {
      return value as PakistanDate;
    }
  }
  throw new Error(`Not a calendar date (YYYY-MM-DD): ${value}`);
}
