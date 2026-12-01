import assert from "node:assert/strict";
import { test } from "node:test";
import { miniBundlePrice } from "./mini-bundle-price.ts";

test("the listed set, less its discount", () => {
  assert.deepEqual(miniBundlePrice(1400, [], 10), { total: 1400, discounted: 1260 });
});

test("swaps add or take away before the discount", () => {
  assert.deepEqual(miniBundlePrice(1400, [600], 10), { total: 2000, discounted: 1800 });
  assert.deepEqual(miniBundlePrice(1400, [600, -100], 10), { total: 1900, discounted: 1710 });
});

test("paise do not drift and a half paisa rounds up", () => {
  assert.equal(miniBundlePrice(0.1, [0.2], 0).total, 0.3);
  assert.equal(miniBundlePrice(0.05, [], 10).discounted, 0.05);
});
