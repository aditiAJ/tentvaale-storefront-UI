/** Bundle sections ("Entry Gate", "Seating") as the storefront shows them. */

/** A bundle's items under their section names, in order of first appearance, with items in no section last. */
export function groupBySection<T extends { sectionName?: string | null }>(
  items: T[],
): { name: string | null; items: T[] }[] {
  const groups = new Map<string | null, T[]>();
  for (const item of items) {
    const name = item.sectionName || null;
    const group = groups.get(name);
    if (group) group.push(item);
    else groups.set(name, [item]);
  }
  return [...groups]
    .map(([name, grouped]) => ({ name, items: grouped }))
    .sort((a, b) => Number(a.name === null) - Number(b.name === null));
}

interface PlanLine {
  bundleGroupId?: string;
  bundleName?: string;
  bundleSection?: string;
}

/**
 * A plan's items arranged for reading. Items that came from a bundle with sections are kept together under
 * "Bundle · Section" (the bundle's items in no section under "Bundle · Other items"). Everything else comes first
 * in one block with no heading, in its own order, so a plan with no sections looks as it always has.
 */
export function planBlocks<T extends PlanLine>(items: T[]): { key: string; heading: string | null; items: T[] }[] {
  const sectioned = new Set(items.filter((item) => item.bundleSection).map((item) => item.bundleGroupId));
  const plain: T[] = [];
  // One map per bundle on the plan, so a bundle's sections stay side by side even after items were moved about.
  const bundles = new Map<string | undefined, Map<string, { key: string; heading: string; items: T[] }>>();
  for (const item of items) {
    if (!item.bundleGroupId || !sectioned.has(item.bundleGroupId)) {
      plain.push(item);
      continue;
    }
    let blocks = bundles.get(item.bundleGroupId);
    if (!blocks) bundles.set(item.bundleGroupId, (blocks = new Map()));
    const section = item.bundleSection ?? "";
    let block = blocks.get(section);
    if (!block) {
      block = {
        key: `${item.bundleGroupId}:${section}`,
        heading: [item.bundleName, section || "Other items"].filter(Boolean).join(" · "),
        items: [],
      };
      blocks.set(section, block);
    }
    block.items.push(item);
  }
  return [
    ...(plain.length ? [{ key: "plain", heading: null, items: plain }] : []),
    // Within a bundle, the items in no section come last, as on the bundle page.
    ...[...bundles.values()].flatMap((blocks) =>
      [...blocks].sort((a, b) => Number(a[0] === "") - Number(b[0] === "")).map(([, block]) => block),
    ),
  ];
}
