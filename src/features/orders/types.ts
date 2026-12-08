import type { SetContent } from "@/features/quotations/setContents";
import type { Money } from "@/lib/money";

/**
 * A customer's order (CustomerOrderView on the backend): what was ordered, where it has got to,
 * what has gone out and come back, and what is happening with the security deposit.
 *
 * Dispatch and return are recorded for the whole order, not per function of the plan, so the
 * delivery history is order-level. Every amount is the backend's; nothing here is calculated on.
 */
export type OrderStatus = "CONFIRMED" | "DISPATCHED" | "INSTALLATION" | "RETURNED" | "COMPLETED" | "CANCELLED";

/** Whether the goods are held for payment: AWAITED until a payment is recorded, then CONFIRMED. */
export type PaymentStage = "NOT_REQUIRED" | "AWAITED" | "CONFIRMED";

export type DepositStatus = "HELD" | "REFUND_PENDING" | "REFUNDED" | "FORFEITED";

export interface OrderSummary {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  requestId: string;
  planId: string;
  planName: string;
  eventDate?: string;
  totalAmount: Money;
  itemCount: number;
  placedAt?: string;
  paymentStage?: PaymentStage;
}

export interface OrderLine {
  paint?: import("@/features/paint/types").LinePaint | null;
  /** Units of the line whose repaint charge is not due: already the colour, or never sent. */
  repaintNotDue?: number;
  /** Left out for a one-time line, which is not a catalogue product. */
  productId?: number | null;
  variantId?: number | null;
  productName: string;
  quantity: number;
  rentalDays: number;
  lineTotal: Money;
  /** What the line is for, as the vendor wrote it. */
  remark?: string | null;
  /** What the quantity counts (QTY pieces, SQFT square feet, RFT running feet); absent on an older order. */
  rateType?: "QTY" | "SQFT" | "RFT" | null;
  /** Set on a Mini Bundle's one row: what its sets hold. `quantity` is then the number of sets. */
  contents?: SetContent[] | null;
}

export interface OrderMovement {
  movementNumber: string;
  direction: "OUTWARD" | "INWARD";
  movedOn: string;
  items: { productId: number; variantId?: number | null; productName: string; quantity: number; rateType?: "QTY" | "SQFT" | "RFT" | null }[];
}

export interface OrderDeposit {
  status: DepositStatus;
  amountHeld: Money;
  amountRefunded: Money;
  amountForfeited: Money;
  reason?: string;
  heldAt: string;
  settledAt?: string;
}

export interface Order extends Omit<OrderSummary, "itemCount"> {
  quotationNumber: string;
  securityDeposit: Money;
  /** Total less any credit notes. Payments are not recorded yet. */
  balanceOwed: Money;
  dispatchedAt?: string;
  installationStartedAt?: string;
  returnedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  lines: OrderLine[];
  movements: OrderMovement[];
  /** Repaint charge credited back so far. */
  repaintCredited?: Money;
  /** Absent when the order has no security deposit. */
  deposit?: OrderDeposit;
}

/** What the customer reads for each status. */
export const STATUS_COPY: Record<
  OrderStatus,
  { label: string; tone: "default" | "success" | "warning" | "destructive"; text: string }
> = {
  CONFIRMED: {
    label: "Confirmed",
    tone: "default",
    text: "Your order is confirmed. We will prepare it and be in touch about delivery.",
  },
  DISPATCHED: { label: "Dispatched", tone: "warning", text: "Your items have been sent for your event." },
  INSTALLATION: { label: "Installation", tone: "warning", text: "Our team is installing your items at the venue." },
  RETURNED: {
    label: "Returned",
    tone: "default",
    text: "Your items are back with us. We are settling the security deposit.",
  },
  COMPLETED: { label: "Completed", tone: "success", text: "All done. Thank you for choosing Tentvaale." },
  CANCELLED: { label: "Cancelled", tone: "destructive", text: "This order was cancelled." },
};

/** What the customer reads for an order: its status, with the payment step shown while the order is still only confirmed. */
export function statusCopy(order: { status: OrderStatus; paymentStage?: PaymentStage }) {
  if (order.status === "CONFIRMED" && order.paymentStage === "AWAITED") {
    return {
      label: "Payment awaited",
      tone: "warning" as const,
      text: "Your order is placed. We prepare and dispatch it once your payment is received.",
    };
  }
  if (order.status === "CONFIRMED" && order.paymentStage === "CONFIRMED") {
    return {
      label: "Payment confirmed",
      tone: "success" as const,
      text: "We have your payment. We will prepare your order and be in touch about delivery.",
    };
  }
  return STATUS_COPY[order.status];
}

export const DEPOSIT_COPY: Record<DepositStatus, { label: string; text: string }> = {
  HELD: { label: "Held", text: "Held as security. It is returned after your items come back in good condition." },
  REFUND_PENDING: { label: "Refund on its way", text: "Your refund has been approved and is being paid out." },
  REFUNDED: { label: "Refunded", text: "Your deposit has been refunded." },
  FORFEITED: { label: "Retained", text: "The deposit, or part of it, was kept. See the reason below." },
};
