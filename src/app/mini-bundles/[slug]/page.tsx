"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarDays, Check, ChevronRight, Plus } from "lucide-react";
import { Reveal } from "@/components/motion";
import { NumberStepper } from "@/components/number-stepper";
import { useMockStore } from "@/mock-data/store";
import { formatEventDate, formatEventDateRange } from "@/mock-data/seed";
import { usePlanActions } from "@/features/plans/hooks";
import { addMiniBundle as apiAddMiniBundle } from "@/features/plans/api";
import { ColourPicker, setRepaint } from "@/features/paint/Paint";
import { PlanTargetFields, usePlanTarget } from "@/features/plans/target";
import { CreatePlanDialog } from "@/features/plans/components/CreatePlanDialog";
import { maxSetsOf } from "@/features/plans/sets";
import { BackButton } from "@/components/back-button";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductThumb } from "@/components/product-thumb";
import { HoverImageGallery } from "@/components/hover-image-gallery";
import { ApiError } from "@/services/api-client";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import { useMiniBundle } from "@/features/catalog/hooks";
import { miniBundlePrice } from "@/features/catalog/mini-bundle-price";
import { quantityLabel, type MiniBundleDetail } from "@/features/catalog/types";

export default function MiniBundlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const query = useMiniBundle(slug);

  if (query.isPending) {
    return (
      <div className="mx-auto w-full max-w-6xl py-6 md:py-8 page-x">
        <Skeleton className="mb-6 h-4 w-56" />
        <div className="grid gap-6 md:grid-cols-[55fr_45fr] md:gap-8">
          <Skeleton className="h-[320px] rounded-2xl md:h-[520px]" />
          <div className="flex flex-col gap-3">
            <Skeleton className="h-9 w-2/3" />
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!query.data) {
    const missing = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-4 py-24 text-center page-x">
        <h1 className="font-serif text-2xl">{missing ? "This set isn't available" : "We couldn't load this set"}</h1>
        <div className="flex gap-2">
          {!missing && (
            <Button variant="outline" onClick={() => query.refetch()}>
              Try again
            </Button>
          )}
          <Button variant="outline" nativeButton={false} render={<Link href="/catalog">Browse catalog</Link>} />
        </div>
      </div>
    );
  }

  // Keyed by slug so another set starts with its own pictures and choices.
  return <MiniBundleView key={query.data.slug} set={query.data} />;
}

function MiniBundleView({ set }: { set: MiniBundleDetail }) {
  const [activeImage, setActiveImage] = useState(0);
  // Item index -> index into that item's alternatives; absent means the included one.
  const [swaps, setSwaps] = useState<Record<number, number | undefined>>({});
  // Item index -> the colour chosen for a repaint item; absent means the set's own colour.
  const [colours, setColours] = useState<Record<number, number | undefined>>({});

  // Which combination is picked; null is the full set, as is one that has gone since the page loaded.
  const [combinationId, setCombinationId] = useState<number | null>(null);
  const combinations = set.combinations ?? [];
  const combination = combinations.find((c) => c.id === combinationId);
  const included = (i: number) => !combination || combination.items.includes(i);
  const listPrice = (combination?.price ?? set.pricePerSet).amount;
  const discountPercent = combination?.discountPercent ?? set.discountPercent;

  // A choice can disappear when the page is refreshed with newer data: it then falls back to the included item.
  const chosen = set.items.map((item, i) =>
    swaps[i] === undefined || !included(i) ? undefined : item.swapOptions[swaps[i]!],
  );
  const price = miniBundlePrice(
    listPrice,
    chosen.flatMap((option) => (option ? [option.setDifference.amount] : [])),
    discountPercent,
  );
  const money = (amount: number) => formatMoney({ ...set.pricePerSet, amount });

  const router = useRouter();
  const { currentAccount } = useMockStore();
  const target = usePlanTarget();
  const actions = usePlanActions(target.planId);
  const [count, setCount] = useState(1);
  const [creating, setCreating] = useState(false);

  // The most sets the stock allows with the choices made; what is already on the plan is checked when adding.
  const maxSets = maxSetsOf(
    set.items.flatMap((item, i) => {
      if (!included(i)) return [];
      const used = chosen[i] ?? item;
      return [{ key: `${used.productId}:${used.variantId ?? ""}`, perSet: item.quantity, maxOrderable: used.maxOrderable }];
    }),
  );
  const asked = Math.min(count, Math.max(maxSets, 1));
  // Repaint items in the colour shown, over all the sets asked for: the units not that colour yet are charged on top.
  const repaint = setRepaint(
    set.items.map((item, i) => ({
      productId: item.productId,
      paint: included(i) && !chosen[i] ? item.paint : null,
      colourId: colours[i] ?? item.colourId,
      quantity: item.quantity * asked,
    })),
  );
  const chosenColours = set.items.flatMap((item, i) =>
    included(i) && !chosen[i] && colours[i] !== undefined
      ? [{ productId: item.productId, variantId: item.variantId, colourId: colours[i]! }]
      : [],
  );
  const chosenSwaps = set.items.flatMap((item, i) => {
    const option = chosen[i];
    return option ? [{ productId: item.productId, variantId: item.variantId, toProductId: option.productId, toVariantId: option.variantId }] : [];
  });

  // As for a bundle: on a function it is rented for that function's day, on the whole event for the event's dates.
  const chosenFunction = target.subEventId ? target.subEvents.find((s) => s.id === target.subEventId) : undefined;
  const rentalStart = target.subEventId ? undefined : target.plan?.eventDate;
  const rentalEnd = target.subEventId ? undefined : target.plan?.eventEndDate;
  const rentalNote = !target.plan
    ? null
    : chosenFunction
      ? chosenFunction.scheduledOn
        ? `Rented for ${chosenFunction.name}: ${formatEventDate(chosenFunction.scheduledOn)}.`
        : `${chosenFunction.name} has no date yet. Add one on your plan so the right days are priced.`
      : target.plan.eventDate
        ? `Rented for your event: ${formatEventDateRange(target.plan.eventDate, target.plan.eventEndDate)}.`
        : "Your plan has no event dates yet. Add them on the plan page so the right days are priced.";
  const setsText = (n: number) =>
    `${n} ${n === 1 ? "set" : "sets"} of ${set.name}${combination ? ` (${combination.name})` : ""}`;

  async function addToPlan() {
    if (!currentAccount) {
      router.push("/signup");
      return;
    }
    if (!target.planId) {
      setCreating(true);
      return;
    }
    const saved = await actions.addMiniBundle({
      slug: set.slug,
      sets: asked,
      subEventId: target.subEventId,
      rentalStart,
      rentalEnd,
      swaps: chosenSwaps,
      combinationId: combination?.id,
      colours: chosenColours,
    });
    if (!saved) return;
    toast.success(`Added ${setsText(asked)} to ${saved.name}.`, {
      action: { label: "View plan", onClick: () => router.push(`/plans/${saved.id}`) },
    });
  }

  /** What an alternative does to the price of the set as listed, after the discount: "+₹540.00". */
  const effect = (difference: number) => {
    const change =
      miniBundlePrice(listPrice, [difference], discountPercent).discounted -
      miniBundlePrice(listPrice, [], discountPercent).discounted;
    if (Math.abs(change) < 0.005) return "same price";
    return `${change > 0 ? "+" : "−"}${money(Math.abs(change))}`;
  };

  // Only photos that were uploaded: the combination's own, else the mini bundle's. Product photos are not added.
  const gallery = (combination?.media?.length ? combination.media : set.media).map((m) => ({ url: m.url, altText: m.altText }));

  return (
    <div className="mx-auto w-full max-w-6xl py-6 pb-24 md:py-8 page-x">
      <BackButton fallback={`/catalog?category=${encodeURIComponent(set.categorySlug)}`} className="mb-3" />
      <nav className="mb-4 flex items-center gap-1.5 text-xs text-muted-foreground md:mb-6" aria-label="Breadcrumb">
        <Link href="/" className="transition-colors hover:text-primary">
          Home
        </Link>
        <ChevronRight className="size-3 opacity-60" />
        <Link href={`/catalog?category=${encodeURIComponent(set.categorySlug)}`} className="transition-colors hover:text-primary">
          {set.categoryName}
        </Link>
        <ChevronRight className="size-3 opacity-60" />
        <span className="truncate text-foreground">{set.name}</span>
      </nav>

      <section className="grid gap-6 md:grid-cols-[55fr_45fr] md:gap-8">
        <Reveal immediate direction="up" distance={16} className="min-w-0 md:sticky md:top-24 md:self-start">
          <HoverImageGallery
            // Another combination starts its pictures afresh.
            key={combination?.id ?? "full"}
            images={gallery}
            alt={gallery[activeImage]?.altText || set.name}
            index={activeImage}
            onIndexChange={setActiveImage}
            eager
            sizes="(min-width: 768px) 55vw, 100vw"
            className="h-[320px] rounded-2xl bg-muted shadow-e2 ring-1 ring-foreground/5 md:h-[520px]"
            imgClassName="size-full rounded-2xl bg-muted p-6"
          />
          {gallery.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-2.5">
              {gallery.map((image, i) => (
                <button
                  key={`${image.url}-${i}`}
                  onClick={() => setActiveImage(i)}
                  aria-label={`View ${i + 1} of ${gallery.length}`}
                  aria-current={i === activeImage}
                  className={cn(
                    "overflow-hidden rounded-md ring-1 transition-colors duration-200 ease-out-quint",
                    i === activeImage ? "ring-2 ring-primary" : "ring-border hover:ring-primary/50",
                  )}
                >
                  <ProductThumb imageUrl={image.url} alt="" className="size-16 rounded-none bg-muted md:size-20" />
                </button>
              ))}
            </div>
          )}
        </Reveal>

        <Reveal immediate delay={0.08} className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-2">
            {set.occasions.length > 0 && (
              <span className="text-xs font-medium tracking-[0.14em] text-primary uppercase">
                {set.occasions.map((o) => o.name).join(" · ")}
              </span>
            )}
            <h1 className="font-serif text-3xl leading-tight text-foreground md:text-4xl">{set.name}</h1>
            {set.tagline && <p className="text-lg text-foreground/85">{set.tagline}</p>}
            <p className="flex flex-wrap items-baseline gap-2 font-serif text-2xl text-primary" aria-live="polite">
              {discountPercent > 0 && (
                <span className="text-lg text-muted-foreground line-through tabular-nums">{money(price.total)}</span>
              )}
              <span className="tabular-nums">{money(price.discounted)}</span>
              <span className="font-sans text-sm text-muted-foreground">
                per set per day{discountPercent > 0 ? ` · ${discountPercent}% off` : ""}
              </span>
            </p>
          </div>

          {set.description && <p className="text-base leading-7 whitespace-pre-line text-muted-foreground">{set.description}</p>}

          {set.highlights.length > 0 && (
            <ul className="grid gap-2">
              {set.highlights.map((highlight, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm leading-6 text-foreground/85">
                  <Check className="mt-1 size-4 shrink-0 text-primary" />
                  {highlight}
                </li>
              ))}
            </ul>
          )}

          {combinations.length > 0 && (
            <div className="mt-2 flex flex-col gap-3">
              <h2 className="self-start border-b-2 border-primary pb-1 text-sm font-semibold text-foreground">
                Combinations available
              </h2>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {[undefined, ...combinations].map((option) => {
                  const positions = option?.items ?? set.items.map((_, i) => i);
                  const picked = option?.id === combination?.id;
                  const off = option?.discountPercent ?? set.discountPercent;
                  return (
                    <button
                      key={option?.id ?? "full"}
                      type="button"
                      onClick={() => {
                        setCombinationId(option?.id ?? null);
                        setActiveImage(0);
                      }}
                      aria-pressed={picked}
                      className={cn(
                        "flex flex-col gap-1.5 rounded-xl border bg-card p-2.5 text-left shadow-e1 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                        picked ? "border-primary ring-1 ring-primary" : "border-border hover:border-primary/50",
                      )}
                    >
                      <span className="flex -space-x-2">
                        {positions.slice(0, 4).map((i) => (
                          <ProductThumb
                            key={i}
                            imageUrl={set.items[i].imageUrl}
                            alt=""
                            className="size-8 shrink-0 rounded-full bg-muted ring-2 ring-card"
                          />
                        ))}
                      </span>
                      <span className="line-clamp-2 font-serif text-base leading-5 text-foreground">
                        {option?.name ?? "Full set"}
                      </span>
                      <span className="text-[11px] tracking-[0.12em] text-muted-foreground uppercase">
                        {positions.length} {positions.length === 1 ? "product" : "products"}
                      </span>
                      <span className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-primary/20 pt-2">
                        <span className="font-serif text-lg text-primary tabular-nums">
                          {money((option?.discountedPrice ?? set.discountedPrice).amount)}
                        </span>
                        {off > 0 && (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                            {off}% off
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <h2 className="mt-2 font-serif text-xl text-foreground">In each set</h2>
          <ul className="-mt-2 flex flex-col divide-y divide-primary/15 overflow-hidden rounded-xl border border-primary/25 bg-card shadow-e1">
            {set.items.map((item, i) => {
              if (!included(i)) return null;
              const option = chosen[i];
              const name = option?.name ?? item.name;
              return (
                <li key={`${item.productId}-${item.variantId ?? 0}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
                  <ProductThumb
                    key={`${option?.productId ?? item.productId}-${option?.variantId ?? 0}`}
                    imageUrl={option ? option.imageUrl : item.imageUrl}
                    alt={name}
                    className="size-11 shrink-0 rounded-md border border-primary/25"
                  />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <h3 className="truncate font-serif text-base leading-5 text-foreground">{name}</h3>
                    <span className="text-[11px] tracking-[0.14em] text-primary uppercase tabular-nums">
                      {quantityLabel(item.quantity, option?.rateType ?? item.rateType)}
                    </span>
                  </div>
                  {!option && item.paint ? (
                    <div className="w-full">
                      <ColourPicker
                        paint={item.paint}
                        value={colours[i] ?? item.colourId ?? undefined}
                        onChange={(colourId) => setColours((c) => ({ ...c, [i]: colourId }))}
                        quantity={item.quantity * asked}
                        compact
                      />
                    </div>
                  ) : null}
                  {item.swapOptions.length > 0 && (
                    <div className="w-full sm:w-44">
                      <Label className="sr-only">Choose variant for {item.name}</Label>
                      <Select
                        value={option ? String(swaps[i]) : "__own"}
                        onValueChange={(v) => setSwaps((s) => ({ ...s, [i]: v === "__own" ? undefined : Number(v) }))}
                      >
                        <SelectTrigger className="h-8 w-full border-primary/25 text-xs" aria-label={`Choose variant for ${item.name}`}>
                          <SelectValue>{option ? "Swapped" : "Choose variant…"}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__own">{item.name} (included)</SelectItem>
                          {item.swapOptions.map((swap, j) => (
                            <SelectItem key={`${swap.productId}-${swap.variantId ?? 0}`} value={String(j)}>
                              {swap.name} · {effect(swap.setDifference.amount)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-foreground">Choose any individual product</h2>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {set.items.map((item) => (
                <li key={`${item.productId}-${item.variantId ?? 0}`}>
                  <Link
                    href={`/catalog/${item.slug}`}
                    className="flex h-full flex-col items-center gap-1.5 rounded-lg border border-border bg-card p-2 text-center transition-colors hover:border-primary/60"
                  >
                    <ProductThumb imageUrl={item.imageUrl} alt="" className="size-14 rounded-md bg-muted" />
                    <span className="line-clamp-2 text-xs leading-4 text-foreground">{item.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-e2">
            {currentAccount && <PlanTargetFields target={target} className="flex flex-col gap-3" onCreatePlan={() => setCreating(true)} />}
            {rentalNote && (
              <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
                <CalendarDays className="mt-0.5 size-3.5 shrink-0" />
                {rentalNote}
              </p>
            )}
            {maxSets > 0 ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <Label>Number of sets</Label>
                  <NumberStepper value={asked} onChange={setCount} max={maxSets} aria-label="Number of sets" />
                </div>
                <p className="-mt-2 text-right text-xs text-muted-foreground">
                  Most you can order: {maxSets} {maxSets === 1 ? "set" : "sets"}
                </p>
                <div className="flex items-center justify-between rounded-lg bg-primary/5 px-3 py-2 text-sm">
                  <span className="text-muted-foreground">Estimated, one day</span>
                  <span className="flex flex-col items-end">
                    <span className="font-serif text-lg text-primary">{money(Math.round(price.discounted * asked * 100) / 100 + repaint.charge)}</span>
                    {repaint.charge > 0 ? (
                      <span className="text-xs text-muted-foreground">
                        includes {money(repaint.charge)} repaint ({repaint.units} unit{repaint.units === 1 ? "" : "s"})
                      </span>
                    ) : null}
                  </span>
                </div>
              </>
            ) : (
              <p role="status" className="text-sm leading-6 text-muted-foreground">
                There is not enough stock for a set with these choices.
              </p>
            )}
            <Button size="lg" className="gap-1.5" onClick={addToPlan} disabled={maxSets === 0 || actions.saving}>
              <Plus className="size-4" /> {actions.saving ? "Adding…" : "Add to plan"}
            </Button>
          </div>

          <CreatePlanDialog
            open={creating}
            onOpenChange={setCreating}
            initialName={`${set.name} Event`}
            nameOnly
            title={`Create a plan for ${set.name}`}
            submitLabel="Create plan & add"
            onCreated={async (newPlan) => {
              await apiAddMiniBundle(newPlan.id, {
                slug: set.slug,
                sets: asked,
                subEventId: null,
                rentalStart: newPlan.eventDate,
                rentalEnd: newPlan.eventEndDate,
                swaps: chosenSwaps,
                combinationId: combination?.id,
                colours: chosenColours,
              });
              toast.success(`Created "${newPlan.name}" and added ${setsText(asked)}.`);
              router.push(`/plans/${newPlan.id}`);
            }}
          />
        </Reveal>
      </section>
    </div>
  );
}
