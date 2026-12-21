import { describeExpectedPayDay } from './expectedPayDayWords';

describe('describeExpectedPayDay', () => {
  it.each([
    [1, 'Usually pays around the 1st'],
    [2, 'Usually pays around the 2nd'],
    [3, 'Usually pays around the 3rd'],
    [5, 'Usually pays around the 5th'],
    [11, 'Usually pays around the 11th'],
    [12, 'Usually pays around the 12th'],
    [13, 'Usually pays around the 13th'],
    [15, 'Usually pays around the 15th'],
  ])('learned day %s', (day, words) => {
    expect(describeExpectedPayDay(day, false, 'en')).toBe(words);
  });

  it('says so when the landlord set it', () => {
    expect(describeExpectedPayDay(10, true, 'en')).toBe('Expected on the 10th (set by you)');
  });
});
