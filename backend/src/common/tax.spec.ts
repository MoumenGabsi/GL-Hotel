import { splitTax, toBasisPoints } from './tax.js';

describe('splitTax', () => {
  it.each([
    [107_000, 7, 100_000, 7_000],
    [270_000, 7, 252_336, 17_664], // 252336.448...
    [100_000, 7.5, 93_023, 6_977],
    [90_000, 0, 90_000, 0],
    [1, 7, 1, 0],
  ])('of %i at %d %%', (total, percent, subtotal, tax) => {
    expect(splitTax(total, toBasisPoints(percent))).toEqual({
      subtotalMillimes: subtotal,
      taxMillimes: tax,
    });
  });

  it('always adds up to the total', () => {
    for (let total = 1; total < 5000; total += 7) {
      const { subtotalMillimes, taxMillimes } = splitTax(total, 700);
      expect(subtotalMillimes + taxMillimes).toBe(total);
      expect(Number.isInteger(subtotalMillimes)).toBe(true);
    }
  });
});
