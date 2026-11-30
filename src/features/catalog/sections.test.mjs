import assert from "node:assert/strict";
import { test } from "node:test";
import { groupBySection, planBlocks } from "./sections.ts";

test("bundle items group under their section, with items in none last", () => {
  const groups = groupBySection([
    { id: 1 },
    { id: 2, sectionName: "Entry Gate" },
    { id: 3, sectionName: "Photo Booth" },
    { id: 4, sectionName: "Entry Gate" },
  ]);
  assert.deepEqual(
    groups.map((g) => [g.name, g.items.map((i) => i.id)]),
    [
      ["Entry Gate", [2, 4]],
      ["Photo Booth", [3]],
      [null, [1]],
    ],
  );
});

test("a plan with no sections stays one block with no heading, in its own order", () => {
  const items = [{ id: 1 }, { id: 2, bundleGroupId: "g", bundleName: "Old Set" }, { id: 3 }];
  assert.deepEqual(planBlocks(items), [{ key: "plain", heading: null, items }]);
  assert.deepEqual(planBlocks([]), []);
});

test("a sectioned bundle is kept together under bundle and section, apart from other items", () => {
  const line = (id, group, section) => ({ id, bundleGroupId: group, bundleName: `Set ${group}`, bundleSection: section });
  const blocks = planBlocks([
    line(1, "a", undefined),
    line(2, "a", "Gate"),
    line(3, "b", "Gate"),
    { id: 4 },
    line(5, "a", "Seating"),
    line(6, "a", "Gate"),
  ]);
  assert.deepEqual(
    blocks.map((b) => [b.heading, b.items.map((i) => i.id)]),
    [
      [null, [4]],
      ["Set a · Gate", [2, 6]],
      ["Set a · Seating", [5]],
      ["Set a · Other items", [1]],
      ["Set b · Gate", [3]],
    ],
  );
});
