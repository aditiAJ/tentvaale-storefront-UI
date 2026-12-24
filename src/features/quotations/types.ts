import type { Money } from "@/lib/money";
import type { SetContent } from "./setContents";

/**
 * A quotation as its customer may see it (CustomerQuotationView on the backend).
 *
 * Amounts and lines are present only once the vendor has sent the quotation; while it is being
 * priced or revised they are absent and only the stage and the history show. The backend, not the
 * browser, works out every total: nothing here is calculated on.
 */
export type QuotationStage =
  | "IN_REVIEW"
  | "READY"
  | "CHANGES_REQUESTED"
  | "ACCEPTED"
  | "ORDERED"
  | "REJECTED"
  | "EXPIRED"
  | "CLOSED";

export interface QuotationLine {
  /** Left out for a one-time line the shop quoted by name and rate, which is not a catalogue product. */
  productId?: number | null;
  variantId?: number | null;
  productName: string;
  /** What `quantity` counts: pieces, running feet or square feet. Absent from a backend older than this field, read as pieces. */
  rateType?: "QTY" | "RFT" | "SQFT" | null;
  quantity: number;
  rentalDays: number;
  unitRatePerDay: Money;
  lineTotal: Money;
  /** Set when the line came from a bundle. */
  bundleName?: string;
  /** The bundle section the line came from ("Entry Gate"). */
  bundleSection?: string | null;
  paint?: import("@/features/paint/types").LinePaint | null;
  /** What the quotation document groups and pictures the line by; absent on a quotation written before they were kept. */
  categoryName?: string | null;
  imageUrl?: string | null;
  functionName?: string | null;
  /** yyyy-MM-dd */
  functionDate?: string | null;
  /** HH:mm */
  functionStartTime?: string | null;
  functionVenue?: string | null;
  /** What the line is for, as the vendor wrote it. */
  remark?: string | null;
  /**
   * Set on a Mini Bundle's one row: what its sets hold. Such a line has no product; `quantity` is the number of sets
   * and `unitRatePerDay` is one set for a day.
   */
  contents?: SetContent[] | null;
}

/** One discount line per bundle: its percentage off what its items add up to. */
/**
 * GST: CGST + SGST in the vendor's state, IGST elsewhere. It is charged on the items after discounts (`taxableAmount`) and, on a
 * quotation made under the current rule, also on the repaint, delivery, transportation and installation charges
 * (`taxableCharges`). The deposit is never taxed.
 */
export interface QuotationTax {
  rate: number | null;
  taxableAmount: Money;
  /** False on a quotation made before GST applied to those charges; they then came after the tax. */
  chargesTaxed?: boolean;
  taxableCharges?: Money;
  cgst: Money;
  sgst: Money;
  igst: Money;
  placeOfSupply?: string | null;
  intraState: boolean;
}

export interface DepositWaiver {
  waived: boolean;
  amount: Money;
}

export interface PolicyRef {
  kind: string;
  version: number;
}

export interface BundleDiscount {
  name: string;
  percent: number;
  itemsTotal: Money;
  amount: Money;
}

export interface QuotationVersion {
  versionNo: number;
  /** When it was sent, or for a revision when the order was changed. */
  sentAt: string;
  /** Made when the order was changed after it was placed, rather than sent as a quotation. */
  revised?: boolean;
  validUntil?: string;
  subtotalAmount: Money;
  deliveryCharge: Money;
  transportationCharge?: Money;
  installationCharge?: Money;
  discountAmount: Money;
  /** The percentage the discount was given as; absent when it was a flat amount. */
  discountPercent?: number;
  totalAmount: Money;
  securityDeposit: Money;
  lines: QuotationLine[];
  bundleDiscounts?: BundleDiscount[];
  tax?: QuotationTax;
  depositWaiver?: DepositWaiver;
}

/** The business as the quotation document prints it. */
export interface QuotationCompany {
  name: string;
  gstin: string | null;
  pan: string | null;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  primaryPhone: string | null;
  publicEmail: string | null;
  websiteUrl: string | null;
  bankName: string | null;
  bankAccount: string | null;
  bankIfsc: string | null;
  upiId: string | null;
  logoUrl: string | null;
  signatureUrl: string | null;
}

export interface CustomerQuotation {
  requestId: string;
  planId: string;
  quotationNumber: string;
  stage: QuotationStage;
  validUntil?: string;
  sentAt?: string;
  subtotalAmount?: Money;
  deliveryCharge?: Money;
  transportationCharge?: Money;
  installationCharge?: Money;
  discountAmount?: Money;
  /** The percentage the discount was given as; absent when it was a flat amount. */
  discountPercent?: number;
  totalAmount?: Money;
  securityDeposit?: Money;
  lines: QuotationLine[];
  /** Repaint charges together; GST is charged on them (not on a quotation made before that). */
  repaintAmount?: Money;
  /** What made the total a whole rupee, already inside it; may be negative. */
  roundOffAmount?: Money;
  changeRequestNote?: string;
  rejectionReason?: string;
  orderId?: string;
  orderNumber?: string;
  versions: QuotationVersion[];
  bundleDiscounts?: BundleDiscount[];
  tax?: QuotationTax;
  depositWaiver?: DepositWaiver;
  /** The policy versions this quotation was sent with. */
  policies?: PolicyRef[];
  eventDate?: string | null;
  venue?: string | null;
  company?: QuotationCompany | null;
}

/** What the customer reads for each stage, and how loudly. */
export const STAGE_COPY: Record<
  QuotationStage,
  { label: string; tone: "default" | "success" | "warning" | "destructive"; text: string }
> = {
  IN_REVIEW: {
    label: "Being prepared",
    tone: "warning",
    text: "Our team is pricing your plan and checking availability. You will see the quotation here as soon as it is sent. You have not been charged.",
  },
  READY: {
    label: "Ready for your decision",
    tone: "default",
    text: "Review the quotation below. You can accept it, ask for changes, or close it.",
  },
  CHANGES_REQUESTED: {
    label: "Revision requested",
    tone: "warning",
    text: "We have your request and are revising the quotation. The earlier version is kept below.",
  },
  ACCEPTED: {
    label: "Approved by our team",
    tone: "success",
    text: "Our team has approved this quotation. Place your order below to confirm it.",
  },
  ORDERED: { label: "Order confirmed", tone: "success", text: "This quotation became an order." },
  // Stored as REJECTED; "Close Quotation" is the name customers and staff use (MOM-15).
  REJECTED: { label: "Closed", tone: "destructive", text: "This quotation was closed." },
  EXPIRED: {
    label: "Expired",
    tone: "destructive",
    text: "This quotation passed its validity date. You can start over from your plan to ask for a new one.",
  },
  CLOSED: { label: "Closed", tone: "destructive", text: "This request was closed. Your plan is open again." },
};

/** What is shown for a stage this page does not know (a newer backend, or a damaged response): nothing to act on. */
const UNKNOWN_STAGE_COPY = {
  label: "Status unavailable",
  tone: "default",
  text: "We couldn't read where this quotation stands just now. Please refresh the page, or contact us if this keeps happening.",
} as const;

/**
 * The words for a stage. Never undefined: an unknown or missing stage gets neutral words instead of breaking the page,
 * and the page offers no action for it (every action checks for one known stage).
 */
export function stageCopy(stage: string | null | undefined): (typeof STAGE_COPY)[QuotationStage] {
  return stage && Object.hasOwn(STAGE_COPY, stage) ? STAGE_COPY[stage as QuotationStage] : UNKNOWN_STAGE_COPY;
}
