/** 7 % is 700 basis points: a whole number, like the millimes. */
export const toBasisPoints = (percent: number): number =>
  Math.round(percent * 100);

/**
 * Splits a price that already includes the tax. The tax is what is left of the total,
 * so both parts always add up to exactly what the client agreed to pay.
 */
export function splitTax(totalMillimes: number, taxBasisPoints: number) {
  const subtotalMillimes = Math.round(
    (totalMillimes * 10_000) / (10_000 + taxBasisPoints),
  );
  return { subtotalMillimes, taxMillimes: totalMillimes - subtotalMillimes };
}
