"use client";

import { RepaintLine } from "@/features/paint/Paint";
import { use, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Circle, Download, Loader2, XCircle } from "lucide-react";
import { BackButton } from "@/components/back-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRequireAccount } from "@/features/auth";
import {
  DEPOSIT_COPY,
  DOCUMENT_LABEL,
  statusCopy,
  useOrder,
  useOrderBilling,
  useOrderDocuments,
  type Order,
  type OrderDocument,
} from "@/features/orders";
import { canMakeInvoicePdf, type InvoiceBody } from "@/features/orders/buildInvoiceDoc";
import { downloadInvoicePdf } from "@/features/orders/downloadInvoicePdf";
import { formatMoney } from "@/lib/money";
import { measuredQuantity } from "@/features/catalog/format";
import { describeContents, setsLabel } from "@/features/quotations/setContents";
import { ApiError } from "@/services/api-client";

/**
 * One order, as its customer sees it. Everything on it is what the back office has recorded: the
 * status moves when staff dispatch, collect and complete it, and the deposit panel follows the
 * accounts team. Dispatch and return are recorded for the whole order, so the history is order-level.
 */
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const formatDay = (iso?: string) => (iso ? day.format(new Date(iso.length > 10 ? iso : `${iso}T00:00:00`)) : "");

export default function OrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = use(params);
  const account = useRequireAccount();
  const query = useOrder(orderId);
  const justPlaced = useSearchParams().get("placed") === "1";

  if (!account) return null;

  if (query.isPending) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 py-10 page-x">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-3 py-24 text-center page-x">
        <h1 className="font-serif text-2xl">{missing ? "Order not found" : "We couldn't load this order"}</h1>
        <p className="text-sm text-muted-foreground">
          {missing ? "It may belong to another account, or the link is wrong." : "Please try again."}
        </p>
        {missing ? (
          <Button nativeButton={false} render={<Link href="/orders">My orders</Link>} />
        ) : (
          <Button onClick={() => void query.refetch()}>Try again</Button>
        )}
      </div>
    );
  }

  return <OrderView order={query.data} justPlaced={justPlaced} />;
}

function OrderView({ order, justPlaced }: { order: Order; justPlaced: boolean }) {
  const copy = statusCopy(order);
  // The total the customer agreed includes the refundable deposit; the backend's balance already counts the part not yet received.
  const heldDeposit = order.securityDeposit?.amount ?? 0;
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 py-8 page-x">
      <BackButton fallback="/orders" className="-mb-4" />
      {justPlaced && (
        <div className="flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-5">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <p className="font-serif text-lg text-foreground">Order placed</p>
            <p className="text-sm text-muted-foreground">
              Thank you. Your order {order.orderNumber} is confirmed. You can follow it here.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <span className="text-xs tracking-[0.16em] text-muted-foreground uppercase">Order</span>
        <h1 className="font-serif text-3xl text-foreground md:text-4xl">{order.orderNumber}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Badge variant={copy.tone}>{copy.label}</Badge>
          <span>{order.planName}</span>
          {order.eventDate && <span>· Event {formatDay(order.eventDate)}</span>}
        </div>
        <p className="text-sm text-muted-foreground">{copy.text}</p>
        {order.status === "CANCELLED" && order.cancellationReason && (
          <p className="text-sm text-foreground">Reason: {order.cancellationReason}</p>
        )}
      </div>

      <div className="grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-8">
          <Timeline order={order} />
          <Items order={order} />
          {order.movements.length > 0 && <Deliveries order={order} />}
        </div>

        <aside className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-6 shadow-e2">
            <h2 className="font-serif text-xl text-foreground">Summary</h2>
            {heldDeposit > 0 && <Row label="Rental and charges" value={formatMoney(order.totalAmount)} />}
            {heldDeposit > 0 && <Row label="Security deposit (refundable)" value={formatMoney(order.securityDeposit)} />}
            <Row label="Order total" value={formatMoney({ ...order.totalAmount, amount: order.totalAmount.amount + heldDeposit })} strong />
            <Row label="Balance owed" value={formatMoney(order.balanceOwed)} />
            {(order.repaintCredited?.amount ?? 0) > 0 && (
              <p className="text-xs leading-5 text-primary">
                We have credited you {formatMoney(order.repaintCredited)} of repaint charges.
              </p>
            )}
            <p className="text-xs leading-5 text-muted-foreground">
              Balance is the total less any credit we have given you and the payments we have received and confirmed.
            </p>
            <div className="mt-2 flex flex-col gap-2 border-t border-border pt-4 text-sm">
              <Link className="text-primary hover:underline" href={`/quotations/${order.requestId}`}>
                View quotation {order.quotationNumber}
              </Link>
              <Link className="text-primary hover:underline" href={`/plans/${order.planId}`}>
                View plan
              </Link>
            </div>
          </div>
          <PaymentsPanel orderId={order.orderId} />
          {order.deposit && <DepositPanel deposit={order.deposit} />}
        </aside>
      </div>
    </div>
  );
}

/** Payments we have received and confirmed, the agreed instalments, and the documents we have issued. */
function PaymentsPanel({ orderId }: { orderId: string }) {
  const billing = useOrderBilling(orderId);
  const documents = useOrderDocuments(orderId);
  const payments = billing.data?.payments ?? [];
  const schedule = billing.data?.schedule ?? [];
  const docs = documents.data ?? [];
  // The order's one invoice is issued by us the moment the order is paid in full; until then there is nothing to download.
  const invoice = docs.find((d) => d.kind === "TAX_INVOICE");
  const others = docs.filter((d) => d.id !== invoice?.id);
  if (payments.length === 0 && schedule.length === 0 && docs.length === 0) return null;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-6 shadow-e2">
      <h2 className="font-serif text-xl text-foreground">Payments</h2>
      {documents.isError ? (
        <p role="alert" className="text-sm text-destructive">
          Your invoice could not be loaded just now. Please refresh the page.
        </p>
      ) : invoice ? (
        <InvoiceCard orderId={orderId} invoice={invoice} />
      ) : documents.isPending ? null : (
        <p className="rounded-xl border border-dashed border-border p-3 text-sm leading-5 text-muted-foreground">
          Your invoice will be available here once the order is paid in full, the rental and the refundable security deposit
          included.
        </p>
      )}
      {payments.map((p) => (
        <div key={p.id} className="flex items-baseline justify-between gap-3 text-sm">
          <span className="text-muted-foreground">
            {formatDay(p.paidOn)} · {p.purpose === "DEPOSIT" ? "Deposit" : "Payment"}
            {p.mode === "RAZORPAY" ? " (paid online)" : ""}
            {p.receiptNumber && docs.some((d) => d.number === p.receiptNumber) ? (
              <>
                {" · "}
                <Link className="text-primary hover:underline" href={`/orders/${orderId}/documents/${docs.find((d) => d.number === p.receiptNumber)?.id}`}>
                  Receipt {p.receiptNumber}
                </Link>
              </>
            ) : null}
          </span>
          <span className="text-foreground tabular-nums">{formatMoney(p.amount)}</span>
        </div>
      ))}
      {payments.length > 0 && (billing.data?.balance.amount ?? 0) > 0 && (
        <p className="border-t border-border pt-3 text-xs leading-5 text-muted-foreground">
          The balance of {formatMoney(billing.data?.balance)} is arranged with us. We record each payment you make and send you a
          receipt.
        </p>
      )}
      {schedule.length > 0 && (
        <div className="flex flex-col gap-1 border-t border-border pt-3 text-sm">
          <span className="text-xs tracking-[0.12em] text-muted-foreground uppercase">Agreed instalments</span>
          {schedule.map((line) => (
            <div key={line.id} className="flex items-baseline justify-between gap-3">
              <span className="text-muted-foreground">
                {line.label} · due {formatDay(line.dueOn)}
              </span>
              <span className="text-foreground tabular-nums">
                {formatMoney(line.amount)} {line.paid ? "· paid" : ""}
              </span>
            </div>
          ))}
        </div>
      )}
      {others.length > 0 && (
        <div className="flex flex-col gap-1 border-t border-border pt-3 text-sm">
          <span className="text-xs tracking-[0.12em] text-muted-foreground uppercase">Invoices and receipts</span>
          {others.map((d) => (
            <Link key={d.id} className="text-primary hover:underline" href={`/orders/${orderId}/documents/${d.id}`}>
              {DOCUMENT_LABEL[d.kind]} {d.number}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/** The order's invoice: what it is for, its amount, and the PDF. Nothing else of ours is shown until it exists. */
function InvoiceCard({ orderId, invoice }: { orderId: string; invoice: OrderDocument }) {
  const [making, setMaking] = useState(false);
  const [failed, setFailed] = useState(false);
  const body = invoice.body as unknown as InvoiceBody;
  const canPdf = canMakeInvoicePdf({ body });
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-xs tracking-[0.12em] text-muted-foreground uppercase">Tax invoice</span>
          <span className="font-medium text-foreground tabular-nums">{invoice.number}</span>
          <span className="text-xs text-muted-foreground">Issued {formatDay(invoice.issuedOn)}</span>
        </div>
        <span className="font-serif text-xl text-primary tabular-nums">{formatMoney(invoice.total)}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {canPdf ? (
          <Button
            size="sm"
            disabled={making}
            onClick={async () => {
              setMaking(true);
              setFailed(false);
              try {
                await downloadInvoicePdf({ number: invoice.number, issuedOn: invoice.issuedOn, orderNumber: invoice.orderNumber, body });
              } catch {
                setFailed(true);
              } finally {
                setMaking(false);
              }
            }}
          >
            {making ? <Loader2 className="animate-spin" /> : <Download />} Download invoice (PDF)
          </Button>
        ) : null}
        <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/orders/${orderId}/documents/${invoice.id}`}>View</Link>} />
      </div>
      {failed ? (
        <p role="alert" className="text-xs text-destructive">
          The invoice PDF could not be made. Please try again.
        </p>
      ) : null}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={strong ? "font-serif text-2xl text-primary tabular-nums" : "text-foreground tabular-nums"}>{value}</span>
    </div>
  );
}

/** Placed, dispatched, installation, returned, completed, from the order's own dates. A cancelled order stops where it was. */
function Timeline({ order }: { order: Order }) {
  const cancelled = order.status === "CANCELLED";
  const paying = order.paymentStage === "AWAITED" || order.paymentStage === "CONFIRMED";
  const paid = order.paymentStage === "CONFIRMED";
  const steps: { label: string; at?: string; done?: boolean; note: string }[] = [
    { label: "Order placed", at: order.placedAt, note: "Your quotation was accepted." },
    ...(paying
      ? [{ label: paid ? "Payment confirmed" : "Payment awaited", done: paid, note: "We have received your payment." }]
      : []),
    { label: "Dispatched", at: order.dispatchedAt, note: "Your items were sent for your event." },
    { label: "Installation", at: order.installationStartedAt, note: "Our team installed your items at the venue." },
    { label: "Returned", at: order.returnedAt, note: "Your items came back to us." },
    { label: "Completed", at: order.completedAt, note: "Everything is settled." },
  ];
  const visible = cancelled ? steps.filter((step) => step.at).concat([{ label: "Cancelled", at: order.cancelledAt, note: order.cancellationReason ?? "" }]) : steps;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-serif text-xl text-foreground">Progress</h2>
      <ol className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
        {visible.map((step) => {
          const done = step.done ?? Boolean(step.at);
          const isCancel = step.label === "Cancelled";
          return (
            <li key={step.label} className="flex items-start gap-3">
              {isCancel ? (
                <XCircle className="mt-0.5 size-5 shrink-0 text-destructive" aria-label="Cancelled" />
              ) : done ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" aria-label="Done" />
              ) : (
                <Circle className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-label="Not yet" />
              )}
              <div>
                <p className={done || isCancel ? "text-sm font-medium text-foreground" : "text-sm text-muted-foreground"}>
                  {step.label}
                  {step.at && <span className="ml-2 font-normal text-muted-foreground">{formatDay(step.at)}</span>}
                </p>
                {(done || isCancel) && step.note && <p className="text-xs text-muted-foreground">{step.note}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Items({ order }: { order: Order }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-serif text-xl text-foreground">Items</h2>
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {order.lines.map((line, index) => (
          <div
            key={`${line.productId}-${line.variantId ?? 0}-${index}`}
            className="flex flex-wrap items-baseline justify-between gap-3 border-b border-border px-5 py-4 text-sm last:border-b-0"
          >
            <span className="text-foreground">
              {line.productName}
              {line.contents ? <span className="block text-xs text-muted-foreground">Includes {describeContents(line.contents)}</span> : null}
              {line.remark ? <span className="block text-xs italic text-muted-foreground">{line.remark}</span> : null}
              {/* Once units are found already painted or are never sent, what happened replaces the promise. */}
              {line.paint ? <RepaintLine paint={line.paint} message={!line.repaintNotDue} /> : null}
              {line.paint && line.repaintNotDue ? (
                <span className="block text-xs text-primary">
                  Repaint charge waived for {line.repaintNotDue} of {line.quantity} unit{line.quantity === 1 ? "" : "s"}
                </span>
              ) : null}
            </span>
            <span className="text-muted-foreground">
              {line.contents ? setsLabel(line.quantity) : measuredQuantity(line.quantity, line.rateType)} × {line.rentalDays} day{line.rentalDays === 1 ? "" : "s"}
            </span>
            <span className="text-foreground tabular-nums">{formatMoney(line.lineTotal)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Every dispatch and return, newest first. */
function Deliveries({ order }: { order: Order }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-serif text-xl text-foreground">Deliveries</h2>
      <ul className="flex flex-col gap-2">
        {order.movements.map((movement) => (
          <li key={movement.movementNumber} className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
            <p className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-foreground">
                {movement.direction === "OUTWARD" ? "Sent out" : "Collected back"}
              </span>
              <span className="text-xs text-muted-foreground">
                {formatDay(movement.movedOn)} · {movement.movementNumber}
              </span>
            </p>
            <ul className="mt-1 text-xs text-muted-foreground">
              {movement.items.map((item, index) => (
                <li key={index}>
                  {item.productName} × {measuredQuantity(item.quantity, item.rateType)}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DepositPanel({ deposit }: { deposit: NonNullable<Order["deposit"]> }) {
  const copy = DEPOSIT_COPY[deposit.status];
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-serif text-xl text-foreground">Security deposit</h2>
        <Badge variant={deposit.status === "FORFEITED" ? "destructive" : deposit.status === "REFUNDED" ? "success" : "default"}>
          {copy.label}
        </Badge>
      </div>
      <Row label="Held" value={formatMoney(deposit.amountHeld)} />
      {deposit.amountRefunded.amount > 0 && <Row label="Refunded" value={formatMoney(deposit.amountRefunded)} />}
      {deposit.amountForfeited.amount > 0 && <Row label="Retained" value={formatMoney(deposit.amountForfeited)} />}
      <p className="text-xs leading-5 text-muted-foreground">{copy.text}</p>
      {deposit.reason && <p className="text-xs text-foreground">Note: {deposit.reason}</p>}
      {deposit.settledAt && <p className="text-xs text-muted-foreground">Settled {formatDay(deposit.settledAt)}</p>}
    </div>
  );
}
