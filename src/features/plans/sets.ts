// Kept free of imports so the Node test runner can load it as it is.

/** One product of a set as a price is worked out from it: its daily rate, how many the line holds, and for how long. */
export interface SetPriceLine {
  rate: number;
  quantity: number;
  days: number;
}

/**
 * What the sets of a Mini Bundle on a plan come to for all their days, before and after their discount, as the server
 * and the quotation work it out. Worked out here too so a new number of sets shows its price at once.
 */
export function setPrice(lines: SetPriceLine[], discountPercent: number): { total: number; discounted: number; saving: number } {
  // In whole paise, and half a paisa up, as the server rounds a bundle's discount.
  const paise = lines.reduce((sum, line) => sum + Math.round(line.rate * 100) * line.quantity * line.days, 0);
  const saved = Math.round((paise * Math.round(discountPercent * 100)) / 10_000);
  return { total: paise / 100, discounted: (paise - saved) / 100, saving: saved / 100 };
}

/**
 * The most sets what can be ordered allows: for each product, what a set takes of it (added up when it appears more
 * than once, as after a swap) against the most that can be ordered of it.
 */
export function maxSetsOf(lines: { key: string; perSet: number; maxOrderable: number }[]): number {
  const taken = new Map<string, { perSet: number; maxOrderable: number }>();
  for (const line of lines) {
    const earlier = taken.get(line.key);
    taken.set(line.key, { perSet: line.perSet + (earlier?.perSet ?? 0), maxOrderable: line.maxOrderable });
  }
  if (taken.size === 0) return 0;
  return Math.min(...[...taken.values()].map((one) => Math.floor(Math.max(one.maxOrderable, 0) / one.perSet)));
}
