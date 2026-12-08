import type { CatalogRateType } from "@/features/catalog/types";
import type { Product, RateType } from "@/mock-data/types";
import { itemKey } from "./keys";
import type { Plan, PlanBundle, PlanItem, PlanStatus } from "./types";

/**
 * The plan in the shape the plan board screens work with: one flat list of lines, each tagged with
 * the function it belongs to (or null for the whole plan), products keyed by "42" / "42-v7", and the
 * customer's sharing calls by that key.
 *
 * It is a reading of the backend's plan, rebuilt on every change; nothing is stored in it. For an
 * area or length product the quantity is the number of square or running feet, which the screens call
 * its `dimensions.length`.
 */
export type BoardRateType = RateType;

export interface BoardProduct extends Product {
  /** False when the product was taken off sale after it was added. */
  available: boolean;
  /** The product this line is an option of, for links and for calls back to the backend. */
  productId: number;
  variantId: number | null;
}

export interface BoardSubEvent {
  id: string;
  name: string;
  /** "" when no date has been given yet. */
  eventDate: string;
  venue?: string;
  subVenue?: string;
  venueId?: string;
  setupDate?: string;
  teardownDate?: string;
  guestCount?: number;
  /** "HH:mm" */
  startTime?: string;
  endTime?: string;
}

export interface BoardItem {
  id: string;
  /** The first function it serves; null = the item belongs to the plan as a whole. */
  subEventId: string | null;
  /** Every function it serves (one line, however many). Empty = the plan as a whole. */
  subEventIds: string[];
  /** "42" or "42-v7"; see itemKey. */
  productId: string;
  quantity: number;
  dimensions?: { length: number };
  /** The length and width in feet an area item was asked for in. */
  sides?: { length: number; width: number };
  rentalStart?: string;
  rentalEnd?: string;
  /** The days it is charged for, as the backend works them out (one when no dates are known yet). */
  days: number;
  /** Set when the line is part of a Mini Bundle's sets: the group in `bundles` it is changed with. */
  setGroupId?: string;
  /** Set for items added from a bundle; the section only where the bundle used one. */
  bundleGroupId?: string;
  bundleName?: string;
  bundleSection?: string;
  /** A paintable line's colour and repaint charge: its own figure, on top of the rental. */
  paint?: import("@/features/paint/types").LinePaint | null;
}

export type BoardDecision = "Shared" | "Dedicated";

export interface BoardPlan {
  id: string;
  name: string;
  status: PlanStatus;
  /** Only a draft can be changed, and not by someone who was invited to look. */
  editable: boolean;
  /** What the signed-in account may do on the plan. */
  role: "OWNER" | "EDITOR" | "VIEWER";
  venue?: string;
  subVenue?: string;
  venueId?: string;
  eventStartDate?: string;
  eventEndDate?: string;
  guestCount?: number;
  generalLabel?: string;
  /** The customer's picture of the event, when they added one. */
  coverImageUrl?: string;
  subEvents: BoardSubEvent[];
  items: BoardItem[];
  itemSharing: Record<string, BoardDecision>;
  products: BoardProduct[];
  /** Bundles on the plan, each priced from its items as they are now. */
  bundles: PlanBundle[];
}

const RATE: Record<CatalogRateType, BoardRateType> = { QTY: "Qty", SQFT: "SqFt", RFT: "RFt" };

/** "19:00:00" -> "19:00" */
const hhmm = (time?: string) => (time ? time.slice(0, 5) : undefined);

/** Whether a line serves a function (null = the plan as a whole). One line can serve several. */
export const serves = (item: BoardItem, subEventId: string | null) =>
  subEventId === null ? item.subEventIds.length === 0 : item.subEventIds.includes(subEventId);

function boardItem(item: PlanItem, setGroups: Set<string>): BoardItem {
  const perUnit = !item.product || item.product.rateType === "QTY";
  const subEventIds = item.subEventIds ?? [];
  return {
    id: item.id,
    subEventId: subEventIds[0] ?? null,
    subEventIds,
    productId: itemKey(item.productId, item.variantId),
    quantity: perUnit ? item.quantity : 1,
    dimensions: perUnit ? undefined : { length: item.quantity },
    sides: item.lengthFt && item.widthFt ? { length: item.lengthFt, width: item.widthFt } : undefined,
    rentalStart: item.rentalStart,
    rentalEnd: item.rentalEnd,
    days: item.rentalDays,
    setGroupId: item.bundleGroupId && setGroups.has(item.bundleGroupId) ? item.bundleGroupId : undefined,
    bundleGroupId: item.bundleGroupId,
    bundleName: item.bundleName,
    bundleSection: item.bundleSection,
    paint: item.paint,
  };
}

export function toBoard(plan: Plan): BoardPlan {
  // An item on several functions arrives under each of them: it is one line, kept once.
  const unique = new Map<string, PlanItem>();
  for (const it of [...plan.subEvents.flatMap((se) => se.items), ...plan.generalItems]) unique.set(it.id, it);
  const setGroups = new Set((plan.bundles ?? []).filter((b) => b.kind === "MINI").map((b) => b.groupId));
  const items: BoardItem[] = [...unique.values()].map((item) => boardItem(item, setGroups));

  const products = new Map<string, BoardProduct>();
  for (const item of [...plan.subEvents.flatMap((se) => se.items), ...plan.generalItems]) {
    const key = itemKey(item.productId, item.variantId);
    if (products.has(key)) continue;
    const info = item.product;
    products.set(key, {
      id: key,
      slug: info?.slug,
      name: item.productName,
      category: info?.categoryName ?? "",
      subcategory: info?.subCategoryName,
      rateType: info ? RATE[info.rateType] : "Qty",
      basePrice: info?.dailyRate?.amount ?? 0,
      imageUrl: info?.imageUrl,
      available: info?.available ?? false,
      productId: item.productId,
      variantId: item.variantId ?? null,
    });
  }

  return {
    id: plan.id,
    name: plan.name,
    status: plan.status,
    editable: plan.status === "DRAFT" && plan.myRole !== "VIEWER",
    role: plan.myRole ?? "OWNER",
    venue: plan.venue,
    subVenue: plan.subVenue,
    venueId: plan.venueDetail?.id,
    eventStartDate: plan.eventDate,
    eventEndDate: plan.eventEndDate,
    guestCount: plan.guestCount,
    generalLabel: plan.generalLabel,
    coverImageUrl: plan.coverImageUrl,
    subEvents: plan.subEvents.map((se) => ({
      id: se.id,
      name: se.name,
      eventDate: se.scheduledOn ?? "",
      venue: se.venue,
      subVenue: se.subVenue,
      venueId: se.venueDetail?.id,
      setupDate: se.setupOn,
      teardownDate: se.teardownOn,
      guestCount: se.guestCount,
      startTime: hhmm(se.startTime),
      endTime: hhmm(se.endTime),
    })),
    items,
    itemSharing: Object.fromEntries(
      plan.sharing.map((s): [string, BoardDecision] => [itemKey(s.productId, s.variantId), s.decision === "SHARED" ? "Shared" : "Dedicated"]),
    ),
    products: [...products.values()],
    bundles: plan.bundles ?? [],
  };
}

/** How much of its product a line holds, in what the product is sold in. */
export function lineQuantity(item: BoardItem): number {
  return item.dimensions?.length ?? item.quantity;
}

/**
 * What a line comes to at today's daily rate for all the days it is charged for: a display estimate, worked out the way
 * the quotation works out a line. The quotation is what prices the plan.
 */
export function lineAmount(item: BoardItem, dailyRate: number): number {
  return dailyRate * lineQuantity(item) * item.days;
}

export function planGroupLabel(plan: Pick<BoardPlan, "generalLabel">): string {
  return plan.generalLabel?.trim() || "Main function";
}

/** A function is ready for a quotation once it has its date, start time and venue. */
export function functionComplete(se: BoardSubEvent): boolean {
  return Boolean(se.eventDate && se.startTime && (se.venue?.trim() || se.venueId));
}

/**
 * Why the plan cannot be sent for a quotation yet, or null when it can. Every item belongs to a function, and
 * every function has its date, time and venue.
 */
export function quoteBlocker(plan: Pick<BoardPlan, "subEvents" | "items" | "generalLabel" | "bundles">): string | null {
  if (plan.items.length === 0) return "Add items first.";
  // The backend refuses it too: a set is quoted exactly as it is held.
  const held = plan.bundles.find((b) => b.unavailableReason);
  if (held) return `"${held.name}" can't be sent as it stands: ${held.unavailableReason}. Remove it from your plan to send the rest.`;
  if (plan.subEvents.length === 0 || plan.items.some((it) => it.subEventIds.length === 0)) {
    return `Set the date, time and venue of ${planGroupLabel(plan)} first.`;
  }
  const incomplete = plan.subEvents.filter((se) => !functionComplete(se));
  if (incomplete.length > 0) return `Add the date, time and venue of ${incomplete.map((se) => se.name).join(", ")} first.`;
  return null;
}

/** One thing that stops a plan being sent. `fix` is the function whose details form puts it right. */
export interface QuoteIssue {
  key: string;
  text: string;
  /** "general" for the main function, else a function's id; absent when there is no form for it. */
  fix?: string;
}

/** Everything {@link quoteBlocker} objects to, one line each; empty exactly when it returns null. */
export function quoteIssues(plan: Pick<BoardPlan, "subEvents" | "items" | "generalLabel" | "bundles">): QuoteIssue[] {
  if (plan.items.length === 0) return [{ key: "items", text: "Add items to your plan first." }];
  const issues: QuoteIssue[] = plan.bundles
    .filter((b) => b.unavailableReason)
    .map((b) => ({
      key: `set-${b.groupId}`,
      text: `"${b.name}" can't be sent as it stands: ${b.unavailableReason}. Remove it from your plan to send the rest.`,
    }));
  if (plan.subEvents.length === 0 || plan.items.some((it) => it.subEventIds.length === 0)) {
    issues.push({ key: "general", text: `${planGroupLabel(plan)} needs a date, time and venue`, fix: "general" });
  }
  for (const se of plan.subEvents.filter((s) => !functionComplete(s))) {
    const missing = [!se.eventDate && "a date", !se.startTime && "a time", !(se.venue?.trim() || se.venueId) && "a venue"];
    issues.push({ key: se.id, text: `${se.name} needs ${missing.filter(Boolean).join(", ")}`, fix: se.id });
  }
  return issues;
}

/**
 * What a customer is told about a plan. The backend marks a plan QUOTED as soon as it raises a draft
 * quotation for the vendor to review, which is before the vendor has priced or sent anything, so both
 * of those read "Quotation requested" until the quotation journey (a later phase) shows more.
 */
export const PLAN_STATUS_LABEL: Record<PlanStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED_FOR_QUOTATION: "Quotation requested",
  QUOTED: "Quotation requested",
  ORDERED: "Ordered",
};
