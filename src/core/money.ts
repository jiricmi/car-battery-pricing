/**
 * Rounds half away from zero to `decimals` places, immune to binary float
 * error (e.g. 15 × 4.1 = 61.49999999999999 still counts as 61.5).
 *
 * Domain amounts have at most 4 meaningful decimals (2 dp kWh × 2 dp price),
 * so the scaled value is first snapped to 6 decimals to strip float noise.
 */
export function roundHalfAwayFromZero(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const scaled = Number((Math.abs(value) * factor).toFixed(6));
  const rounded = Math.round(scaled);
  if (rounded === 0) return 0; // never -0, which would display as "-0"
  return (Math.sign(value) * rounded) / factor;
}

/** Rounds to 2 decimals, half away from zero (kWh, Price per kWh). */
export function round2(value: number): number {
  return roundHalfAwayFromZero(value, 2);
}

/** Rounds to whole CZK, half away from zero (Month total, Payment, Outstanding). */
export function roundToCzk(amount: number): number {
  return roundHalfAwayFromZero(amount, 0);
}
