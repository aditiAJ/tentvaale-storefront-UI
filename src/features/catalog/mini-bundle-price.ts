/**
 * What a set comes to for a day with the shopper's swaps, as the server will work it out: the listed price plus each
 * chosen alternative's difference, less the discount, to the paisa and half-up. For display; a quotation prices the
 * order.
 *
 * Worked in whole paise so that sums such as 0.1 + 0.2 cannot drift.
 */
export function miniBundlePrice(
  pricePerSet: number,
  differences: number[],
  discountPercent: number,
): { total: number; discounted: number } {
  const paise = [pricePerSet, ...differences].reduce((sum, amount) => sum + Math.round(amount * 100), 0);
  // The percentage has at most two decimals, so the product below is a whole number.
  const kept = 10_000 - Math.round(discountPercent * 100);
  return { total: paise / 100, discounted: Math.round((paise * kept) / 10_000) / 100 };
}
