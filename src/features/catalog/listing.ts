import type { ProductCard } from "./types";

/** Where a listing card leads: a Mini Bundle has its own page, apart from the products' slugs. */
export function listingHref(card: Pick<ProductCard, "kind" | "slug">): string {
  return card.kind === "MINI_BUNDLE" ? `/mini-bundles/${card.slug}` : `/catalog/${card.slug}`;
}

/** A key that stays unique in a mixed list: a Mini Bundle's id can equal a product's. */
export function listingKey(card: Pick<ProductCard, "kind" | "id">): string {
  return `${card.kind ?? "PRODUCT"}-${card.id}`;
}
