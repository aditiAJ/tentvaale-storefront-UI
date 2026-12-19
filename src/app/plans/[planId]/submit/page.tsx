"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, ChevronDown, ChevronRight, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/services/api-client";
import { cn } from "@/lib/utils";
import { useRequireAccount, useSession } from "@/features/auth";
import { StateSelect, initialState } from "@/components/ui/state-select";
import { isStateName, matchState } from "@/lib/indian-states";
import { RepaintLine } from "@/features/paint/Paint";
import { lineAmount, lineQuantity, planGroupLabel, quoteBlocker, type BoardItem } from "@/features/plans/board";
import { useBoard } from "@/features/plans/hooks";
import { readSet } from "@/features/plans/components/PlanSetCard";
import { planKeys } from "@/features/plans/api";
import { submitPlanForQuotation, type QuotationRequest } from "@/features/plans/quotation-request";
import { formatEventDate, formatRupees } from "@/mock-data/seed";

// Flowstep screen 23 (desktop). One plan becomes one quotation request: the vendor prices the whole
// plan, function by function, and sends the quotation back.
export default function SubmitForQuotationPage({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = use(params);
  const account = useRequireAccount();
  const queryClient = useQueryClient();
  const { board: plan, query } = useBoard(planId);

  const [expanded, setExpanded] = useState<Set<string | null>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState<QuotationRequest | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The state decides the GST on the quotation, so it is asked for here when the account has none (a Google sign-in
  // never gives one) or an old one nobody can read; it is never assumed.
  const { account: realAccount, updateProfile } = useSession();
  const [chosenState, setChosenState] = useState<string | null>(null);
  const [savingState, setSavingState] = useState(false);
  const [stateProblem, setStateProblem] = useState<string | null>(null);

  const productById = useMemo(() => new Map((plan?.products ?? []).map((p) => [p.id, p])), [plan]);

  if (!account) return null;
  if (query.isPending) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 py-10 page-x">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  if (!plan) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4 py-24 text-center page-x">
        <h1 className="font-serif text-2xl text-foreground">Plan not found</h1>
        <Button variant="outline" nativeButton={false} render={<Link href="/plans">All plans</Link>} />
      </div>
    );
  }

  // Nothing of a set that cannot be sold as it stands is counted.
  const unpriced = new Set(plan.bundles.filter((b) => b.unavailableReason).map((b) => b.groupId));
  const lineTotal = (item: BoardItem) =>
    item.setGroupId && unpriced.has(item.setGroupId) ? 0 : lineAmount(item, productById.get(item.productId)?.basePrice ?? 0) + (item.paint?.amount ?? 0);
  const rentalOf = (item: BoardItem) => lineTotal(item) - (item.paint?.amount ?? 0);
  const groupLabel = planGroupLabel(plan);
  const groups: { key: string | null; label: string; items: BoardItem[] }[] = [
    ...plan.subEvents.map((se) => ({ key: se.id as string | null, label: se.name, items: plan.items.filter((it) => it.subEventId === se.id) })),
    { key: null, label: groupLabel, items: plan.items.filter((it) => it.subEventId === null) },
  ].filter((g) => g.items.length > 0);
  // A Mini Bundle is listed once, with what is in it by name and quantity and one price for all its days.
  const sets = new Map(
    plan.bundles
      .filter((b) => b.kind === "MINI")
      .map((group) => [group.groupId, { group, ...readSet(group, plan.items.filter((it) => it.setGroupId === group.groupId), productById) }]),
  );
  /** What these lines come to, less the discount of the sets among them. */
  const totalOf = (items: BoardItem[]) =>
    items.reduce((sum, it) => sum + lineTotal(it), 0) -
    [...new Set(items.flatMap((it) => it.setGroupId ?? []))].reduce((sum, id) => sum + (sets.get(id)?.price.saving ?? 0), 0);
  const total = totalOf(plan.items);
  // Said beside the total too: the functions start closed, so the lines' own charges are out of sight.
  const repaint = plan.items.reduce((sum, it) => sum + (it.setGroupId && unpriced.has(it.setGroupId) ? 0 : (it.paint?.amount ?? 0)), 0);
  const unavailable = plan.products.filter((p) => !p.available);
  const blocker = quoteBlocker(plan);
  const firstDate = plan.eventStartDate ?? plan.subEvents.find((se) => se.eventDate)?.eventDate;
  // The vendor cannot quote an event it cannot place: a plan made from just a name (the quick
  // "create a plan" popup) must be given a venue and dates before it can be sent.
  const missingDetails = [
    !plan.venue?.trim() && !plan.venueId ? "the venue" : null,
    !plan.eventStartDate ? "the event dates" : null,
  ].filter((m): m is string => m !== null);

  const hasState = Boolean(matchState(realAccount?.state));
  const stateValue = chosenState ?? initialState(realAccount?.state);

  async function saveState() {
    if (!realAccount) return;
    setSavingState(true);
    setStateProblem(null);
    try {
      // Name and phone are sent as they are: a profile update that left the phone out would clear it.
      await updateProfile({ fullName: realAccount.fullName, phone: realAccount.phone, state: stateValue });
      setChosenState(null);
      toast.success("State saved");
    } catch (error) {
      setStateProblem(error instanceof ApiError ? error.message : "We couldn't save your state just now. Please try again.");
    } finally {
      setSavingState(false);
    }
  }

  function toggleExpanded(key: string | null) {
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function handleSubmit() {
    setSubmitting(true);
    setProblem(null);
    try {
      const request = await submitPlanForQuotation(planId);
      setSent(request);
      // The plan is locked now; everything that shows it or the plan list must hear.
      await queryClient.invalidateQueries({ queryKey: planKeys.all });
      toast.success("Quotation requested");
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : "We couldn't send your plan just now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-5 py-20 text-center page-x">
        <span className="flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary">
          <CheckCircle2 className="size-9" />
        </span>
        <h1 className="font-serif text-3xl text-foreground">Quotation requested</h1>
        <p className="text-sm leading-6 text-muted-foreground">
          Our team will review pricing and availability for every item in <span className="text-foreground">{plan.name}</span> and come back to you with a quotation. You have not been charged.
        </p>
        <p className="rounded-lg border border-border bg-card px-5 py-3 text-sm">
          Your reference: <span className="font-medium text-primary">{sent.quotationNumber}</span>
        </p>
        <div className="flex gap-3">
          <Button variant="outline" nativeButton={false} render={<Link href={`/plans/${planId}`}>View my plan</Link>} />
          <Button nativeButton={false} render={<Link href={`/quotations/${sent.id}`}>View quotation</Link>} />
          <Button nativeButton={false} render={<Link href="/plans">All plans</Link>} />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 py-8 md:py-10 page-x">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link href="/">Home</Link>
        <ChevronRight className="size-4" />
        <Link href="/plans">My Plans</Link>
        <ChevronRight className="size-4" />
        <Link href={`/plans/${planId}`}>{plan.name}</Link>
        <ChevronRight className="size-4" />
        <span className="text-foreground">Submit for Quotation</span>
      </div>

      <div className="flex flex-col gap-2">
        <h1 className="font-serif text-3xl text-foreground md:text-4xl">Review before you submit</h1>
        <p className="text-sm text-muted-foreground">
          {plan.name} <span className="px-2">•</span> {firstDate ? formatEventDate(firstDate) : "No date set"}
        </p>
      </div>

      {!plan.editable ? (
        <section role="status" className="flex items-start gap-4 rounded-lg border-l-4 border-primary bg-card p-6 text-sm leading-6 text-foreground">
          <Info className="size-5 shrink-0 text-primary" />
          This plan has already been sent for a quotation.
        </section>
      ) : (
        <section className="flex items-start gap-4 rounded-lg border-l-4 border-primary bg-card p-6">
          <Info className="size-5 shrink-0 text-primary" />
          <p className="text-sm leading-6 text-foreground">
            Submitting creates a formal quotation request. Our team will review pricing and availability for each item, and you&apos;ll be
            contacted when the quotation is ready. You will not be charged now, and the plan can&apos;t be changed once it is sent.
          </p>
        </section>
      )}

      {missingDetails.length > 0 && plan.editable && (
        <section role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/5 p-4 text-sm text-foreground">
          <span>Add {missingDetails.join(" and ")} to your plan before submitting, so our team knows where and when to deliver.</span>
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/plans/${planId}`}>Add details</Link>} />
        </section>
      )}

      {!hasState && realAccount && plan.editable && (
        <section aria-labelledby="state-step" className="flex flex-col gap-3 rounded-lg border border-primary/40 bg-primary/5 p-4 text-sm text-foreground">
          <div>
            <h2 id="state-step" className="font-medium">Choose your state</h2>
            <p className="mt-1 text-muted-foreground">It decides the GST on your quotation. You only need to do this once.</p>
          </div>
          <div className="flex max-w-md flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex-1">
              <StateSelect id="submit-state" value={stateValue} onChange={setChosenState} />
            </div>
            <Button className="h-11" onClick={saveState} disabled={savingState || !isStateName(stateValue)}>
              {savingState ? "Saving…" : "Save state"}
            </Button>
          </div>
          {stateProblem && <p role="alert" className="text-destructive">{stateProblem}</p>}
        </section>
      )}

      {unavailable.length > 0 && (
        <section role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-foreground">
          {unavailable.map((p) => p.name).join(", ")} {unavailable.length === 1 ? "is" : "are"} no longer available. Remove {unavailable.length === 1 ? "it" : "them"} from the plan before submitting.
        </section>
      )}

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl text-foreground">Plan summary</h2>
          <span className="text-sm text-muted-foreground">
            {plan.items.length} item{plan.items.length === 1 ? "" : "s"}
          </span>
        </div>
        {groups.map((g) => (
          <div key={g.key ?? "general"} className="rounded-lg border border-border bg-card p-6">
            <button className="flex w-full items-center justify-between" onClick={() => toggleExpanded(g.key)} aria-expanded={expanded.has(g.key)}>
              <div className="text-left">
                <h3 className="font-serif text-xl text-foreground">{g.label}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {g.items.length} item{g.items.length === 1 ? "" : "s"}
                </p>
              </div>
              <div className="flex items-center gap-6">
                <span className="text-lg text-primary">{formatRupees(totalOf(g.items))}</span>
                <ChevronDown className={cn("size-5 text-muted-foreground transition-transform", expanded.has(g.key) && "rotate-180")} />
              </div>
            </button>
            {expanded.has(g.key) && (
              <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4">
                {g.items.map((it) => {
                  if (it.setGroupId) {
                    const set = g.items.find((other) => other.setGroupId === it.setGroupId)?.id === it.id ? sets.get(it.setGroupId) : undefined;
                    return set ? (
                      <div key={it.id} className="flex justify-between gap-3 text-sm text-muted-foreground">
                        <span>
                          {set.group.name} <span className="text-xs">× {set.group.sets} {set.group.sets === 1 ? "set" : "sets"}</span>
                          <span className="block text-xs">{set.contents.map((line) => line.text).join(", ")}</span>
                          {set.contents.map((line) => (line.paint ? <RepaintLine key={line.id} paint={line.paint} /> : null))}
                        </span>
                        <span className="text-right">
                          {set.group.unavailableReason ? "Not priced" : formatRupees(set.price.discounted)}
                          {set.repaint > 0 ? <span className="block text-xs">+ {formatRupees(set.repaint)} repaint</span> : null}
                        </span>
                      </div>
                    ) : null;
                  }
                  const product = productById.get(it.productId);
                  return (
                    <div key={it.id} className="flex justify-between text-sm text-muted-foreground">
                      <span>
                        {product?.name} <span className="text-xs">× {lineQuantity(it)}</span>
                        {it.bundleSection ? <span className="block text-xs text-primary">{it.bundleSection}</span> : null}
                        {it.paint ? <RepaintLine paint={it.paint} /> : null}
                      </span>
                      <span>{formatRupees(rentalOf(it))}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </section>

      <div className="flex flex-col gap-2 border-t border-border pt-6 sm:flex-row sm:items-end sm:justify-between">
        <p className="text-sm text-muted-foreground">An estimate at today&apos;s rates for all rental days; final pricing is confirmed in your quotation.</p>
        <p className="font-serif text-2xl text-primary sm:text-3xl">Estimated Total: {formatRupees(total)}</p>
      </div>

      {repaint > 0 && (
        <p className="-mt-3 text-sm text-muted-foreground sm:text-right">
          Includes {formatRupees(repaint)} in repaint charges, waived for units already in your chosen colour on the event day.
        </p>
      )}

      {blocker && (
        <p role="alert" className="rounded-lg border border-primary/40 bg-primary/5 p-4 text-sm text-foreground">
          {blocker} <Link href={`/plans/${planId}`} className="text-primary underline">Back to the plan</Link>
        </p>
      )}

      {problem && (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {problem}
        </p>
      )}

      <div className="flex justify-end gap-3">
        <Button variant="outline" className="rounded-lg border-primary text-primary" nativeButton={false} render={<Link href={`/plans/${planId}`}>Back</Link>} />
        <Button className="rounded-lg bg-primary text-primary-foreground" onClick={handleSubmit} disabled={submitting || !plan.editable || blocker !== null || unavailable.length > 0 || missingDetails.length > 0 || !hasState}>
          {submitting ? "Sending…" : "Confirm & Submit"}
        </Button>
      </div>
    </div>
  );
}
