import type { Money } from "@/lib/money";

/**
 * The customer-facing catalogue, as the backend serves it (com.tentvaale.masterdata.api.CatalogViews).
 *
 * Vendor-blind by construction on the server: there is no supplier field here, and stock is one
 * aggregate "max you can order" number (owned plus supplier stock), not a live availability count.
 * Prices are already resolved for the caller: an event planner signed in gets retail less their discount
 * (20% unless staff set another); everyone else gets the standard rate.
 *
 * Ids are numbers on the wire, but pages route by `slug`; ids are used only when something has to
 * refer back to a product (a plan item, say).
 */

/** The backend's rate types. QTY is per unit, SQFT per square foot, RFT per running foot. */
export type CatalogRateType = "QTY" | "SQFT" | "RFT";

/**
 * @deprecated The storefront mock's spelling ("Qty" | "SqFt" | "RFt"). Still imported by the
 * not-yet-rewritten plans types; removed with them. New code uses {@link CatalogRateType}.
 */
export type RateType = "Qty" | "SqFt" | "RFt";

export interface SubCategoryNode {
  id: number;
  name: string;
  slug: string;
  /** Products a shopper can see in it. */
  productCount: number;
}

export interface CategoryNode {
  id: number;
  name: string;
  slug: string;
  imageUrl?: string;
  /** Products a shopper can see in it, all its sub-categories together. */
  productCount: number;
  subCategories: SubCategoryNode[];
}

export interface Occasion {
  id: number;
  name: string;
  slug: string;
}

/** One WebP size tier (300/600/1200/2000) of a product image — see CatalogViews.MediaVariant. */
export interface MediaVariant {
  size: number;
  url: string;
}

/** One photo in a card's hover gallery, with its own size tiers — see CatalogViews.GalleryImage. */
export interface GalleryImageData {
  url: string;
  variants?: MediaVariant[];
}

/** A product card: what listings and the "similar" and "complements" rails show. */
export interface ProductCard {
  id: number;
  slug: string;
  name: string;
  imageUrl?: string;
  /** Size tiers for imageUrl, for a real srcset. Empty on media that predates variant generation —
   * callers fall back to plain imageUrl in that case, same as the backend does for cardImage(). */
  imageVariants?: MediaVariant[];
  /** Every photo on the product, in order, each with its own size tiers — for the card's own hover
   * gallery. Empty or one-item when the product has 0 or 1 photos, in which case no arrows show. */
  imageUrls?: GalleryImageData[];
  dailyRate: Money;
  rateType: CatalogRateType;
  categorySlug: string;
  subCategorySlug: string;
  /**
   * What the card stands for; absent means a product. A Mini Bundle's `id` is its own and can equal a product's, so
   * anything keyed on a card must use the kind as well. For one, `dailyRate` is the price of a set for a day.
   */
  kind?: "PRODUCT" | "MINI_BUNDLE";
  /** How many items one set of a Mini Bundle holds. */
  includedCount?: number;
}

/** An alternative for one item of a Mini Bundle. */
export interface MiniBundleSwap {
  productId: number;
  variantId?: number;
  name: string;
  slug: string;
  imageUrl?: string;
  rateType: CatalogRateType;
  /** What choosing it adds to a set's price for a day, before the discount; negative when cheaper. */
  setDifference: Money;
  /** The most of it a customer can ask for. */
  maxOrderable: number;
}

/** One item in a set. It has no price of its own. */
export interface MiniBundleItem {
  productId: number;
  variantId?: number;
  name: string;
  slug: string;
  imageUrl?: string;
  /** Per set, counted as the rate type says. */
  quantity: number;
  rateType: CatalogRateType;
  swapOptions: MiniBundleSwap[];
  /** The most of it a customer can ask for; it limits the number of sets. */
  maxOrderable: number;
  /** A repaint product's colour in the set, and the colours the customer may choose instead. */
  colourId?: number | null;
  paint?: import("@/features/paint/types").PaintOptions | null;
}

/** Some of a set's items sold together at a discount of their own. */
export interface MiniBundleCombination {
  id: number;
  name: string;
  /** Positions in the set's item list. */
  items: number[];
  /** For one day before the discount, before any swap. */
  price: Money;
  discountPercent: number;
  discountedPrice: Money;
  /** Its own pictures; empty when the set's are to be shown. */
  media?: Media[];
}

export interface MiniBundleDetail {
  id: number;
  slug: string;
  name: string;
  tagline?: string;
  description?: string;
  categoryName: string;
  categorySlug: string;
  subCategoryName: string;
  subCategorySlug: string;
  media: Media[];
  highlights: string[];
  occasions: Occasion[];
  items: MiniBundleItem[];
  /** One set for one day before the discount. */
  pricePerSet: Money;
  discountPercent: number;
  /** The same after the discount. */
  discountedPrice: Money;
  combinations?: MiniBundleCombination[];
}

export interface Dimensions {
  length?: number;
  width?: number;
  height?: number;
  unit?: string;
}

export interface Media {
  /** "IMAGE" or "VIDEO". */
  type: string;
  url: string;
  altText?: string;
  /** Size tiers for url, for a real srcset. Empty for a plain linked URL, a VIDEO, or media that
   * predates variant generation. */
  variants?: MediaVariant[];
}

export interface Facet {
  code: string;
  label: string;
  /** "GLOBAL" or "CATEGORY". */
  scope: string;
  values: string[];
}

export interface Variant {
  id: number;
  name: string;
  dailyRate: Money;
  /** Most of this variant a customer can ask for. A ceiling, not a date-based availability. */
  maxOrderable: number;
  /** This variant's own picture; when it has one, the product page shows it in place of the product's photos. */
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  /** The product's own plain version: the default shown until an option is chosen, never an option in the list. */
  standard?: boolean;
}

export interface ProductDetail {
  /** The colours it can be had in, for a paintable product only. */
  paint?: import("@/features/paint/types").PaintOptions | null;
  id: number;
  slug: string;
  name: string;
  description?: string;
  categoryName: string;
  categorySlug: string;
  subCategoryName: string;
  subCategorySlug: string;
  rateType: CatalogRateType;
  dailyRate: Money;
  dimensions?: Dimensions;
  /** Set for area-priced items: the most square feet one booking can cover. */
  maxCoverageSqft?: number;
  media: Media[];
  facets: Facet[];
  variants: Variant[];
  maxOrderable: number;
  occasions: Occasion[];
  complements: ProductCard[];
  similar: ProductCard[];
}

export interface CollectionCard {
  id: number;
  slug: string;
  name: string;
  description?: string;
  palette?: string;
  imageUrl?: string;
  occasions: Occasion[];
  productCount: number;
}

export interface CollectionDetail {
  id: number;
  slug: string;
  name: string;
  description?: string;
  palette?: string;
  imageUrl?: string;
  occasions: Occasion[];
  /** In the order the admin set. */
  products: ProductCard[];
  /** The bundle this collection was made from, while that bundle is on sale; absent otherwise. */
  bundleSlug?: string;
}

export interface BundleCard {
  id: number;
  slug: string;
  name: string;
  tagline?: string;
  imageUrl?: string;
  guestMin?: number;
  guestMax?: number;
  /** The sum of the items' daily rates for one day. Whether it scales with days is quotation's call. */
  fromPricePerEvent: Money;
  /** Percent off the one-day sum, set by the vendor (0 when none). */
  discountPercent?: number;
  /** The one-day sum after the discount. */
  discountedPrice?: Money;
  occasions: Occasion[];
}

export interface BundleItemOption {
  productId: number;
  /** The alternative's own picture: its variant's when it has one. */
  imageUrl?: string;
  variantId?: number;
  name: string;
  slug: string;
  rateType?: "QTY" | "SQFT" | "RFT";
  dailyRate: Money;
}

export interface BundleItem {
  productId: number;
  variantId?: number;
  name: string;
  slug: string;
  imageUrl?: string;
  quantity: number;
  /** What `quantity` counts: pieces, square feet or running feet. */
  rateType?: "QTY" | "SQFT" | "RFT";
  dailyRate: Money;
  /** The only alternatives the customer may swap this item for. */
  swapOptions: BundleItemOption[];
  /** Which line of the bundle this is: the same product may be listed more than once. */
  itemId?: number;
  /** The part of the event it is for ("Entry Gate"); absent for an item on its own. */
  sectionName?: string | null;
  /** A repaint product's colour in the set, and the colours the customer may choose instead. */
  colourId?: number | null;
  paint?: import("@/features/paint/types").PaintOptions | null;
}

/** A quantity with what it counts: "4 pcs", "120 sq ft", "30 rft". */
export function quantityLabel(quantity: number, rateType?: BundleItem["rateType"]): string {
  if (rateType === "SQFT") return `${quantity} sq ft`;
  if (rateType === "RFT") return `${quantity} rft`;
  return `${quantity} ${quantity === 1 ? "pc" : "pcs"}`;
}

export interface BundleDetail {
  id: number;
  slug: string;
  name: string;
  tagline?: string;
  description?: string;
  imageUrl?: string;
  guestMin?: number;
  guestMax?: number;
  setupHours?: number;
  highlights: string[];
  occasions: Occasion[];
  items: BundleItem[];
  fromPricePerEvent: Money;
  discountPercent?: number;
  discountedPrice?: Money;
  /** The gallery in the admin's order: up to 5 images and 1 video. */
  media?: Media[];
}

export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  total: number;
}

/** RELEVANCE puts name matches first and is only meaningful with a search term. */
export type ProductSort = "NAME" | "PRICE_ASC" | "PRICE_DESC" | "NEWEST" | "RELEVANCE";

/** A band of the price filter, as the backend reads it: "0-499.99", "10000-" (an end may be open). */
export type PriceRange = string;

/**
 * Every field is optional. `categories` and `subcategories` are slugs, any one of which may match.
 * `facets` maps a facet code to the values accepted, e.g. colour: ["Red"]. `q` is free text: every
 * word must appear in the product's name, description, category, facets or occasions.
 */
export interface ProductQuery {
  categories?: string[];
  subcategories?: string[];
  occasion?: string;
  q?: string;
  facets?: Record<string, string[]>;
  priceMin?: number;
  priceMax?: number;
  priceRanges?: PriceRange[];
  sort?: ProductSort;
  page?: number;
  size?: number;
  /** Ask for Mini Bundles among the products. Only screens that can show their cards may ask. */
  includeMiniBundles?: boolean;
}

/** One value of a filter and how many products in scope carry it. */
export interface FacetFilterValue {
  value: string;
  count: number;
}

/** A facet a shopper can filter by, holding only the values that occur in the products in scope. */
export interface FacetFilter {
  code: string;
  label: string;
  /** "GLOBAL" or "CATEGORY". */
  scope: string;
  values: FacetFilterValue[];
}

export interface ProductFilters {
  facets: FacetFilter[];
  /** Products in scope (before any facet or price is applied). */
  productCount: number;
}
