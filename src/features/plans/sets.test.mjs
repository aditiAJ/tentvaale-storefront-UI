import assert from "node:assert/strict";
import { test } from "node:test";
import { maxSetsOf, setPrice } from "./sets.ts";

test("the sets on a plan for their days, less their discount", () => {
  // Two sets: 8 pillars at 100 and 2 stages at 1000.
  const lines = (days) => [
    { rate: 100, quantity: 8, days },
    { rate: 1000, quantity: 2, days },
  ];
  assert.deepEqual(setPrice(lines(1), 10), { total: 2800, discounted: 2520, saving: 280 });
  assert.deepEqual(setPrice(lines(2), 10), { total: 5600, discounted: 5040, saving: 560 });
});

test("the scarcest item decides the number of sets", () => {
  assert.equal(
    maxSetsOf([
      { key: "pillar", perSet: 4, maxOrderable: 11 },
      { key: "stage", perSet: 1, maxOrderable: 5 },
    ]),
    2,
  );
});

test("a product that appears twice in a set is counted together", () => {
  assert.equal(
    maxSetsOf([
      { key: "pillar", perSet: 4, maxOrderable: 12 },
      { key: "pillar", perSet: 2, maxOrderable: 12 },
    ]),
    2,
  );
});

test("none in stock, or nothing in the set, is no sets", () => {
  assert.equal(maxSetsOf([{ key: "pillar", perSet: 4, maxOrderable: 0 }]), 0);
  assert.equal(maxSetsOf([]), 0);
});
