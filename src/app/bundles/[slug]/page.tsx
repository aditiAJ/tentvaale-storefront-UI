"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { motion, useReducedMotion } from "framer-motion";
import { CalendarDays, Check, ChevronRight, Play } from "lucide-react";
import { Reveal, Stagger, StaggerItem, SPRING } from "@/components/motion";
import { BackButton } from "@/components/back-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductThumb } from "@/components/product-thumb";
import { HoverImageGallery } from "@/components/hover-image-gallery";
import { cn } from "@/lib/utils";
import { ApiError } from "@/services/api-client";
import { formatMoney } from "@/lib/money";
import { useMockStore } from "@/mock-data/store";
import { useBundle, useBundles } from "@/features/catalog/hooks";
import { quantityLabel, type BundleDetail } from "@/features/catalog/types";
import { groupBySection } from "@/features/catalog/sections";
import { usePlanActions } from "@/features/plans/hooks";
import { addBundle as apiAddBundle } from "@/features/plans/api";
import { ColourPicker, setRepaint } from "@/features/paint/Paint";
import { PlanTargetFields, usePlanTarget } from "@/features/plans/target";
import { CreatePlanDialog } from "@/features/plans/components/CreatePlanDialog";
import { formatEventDate, formatEventDateRange } from "@/mock-data/seed";
import type { Money } from "@/lib/money";

/** One line of the bundle as the shopper has set it up: each item, or the alternative swapped in. */
interface BundleLine {
  productId: number;
  variantId?: number | null;
  name: string;
  imageUrl?: string;
  dailyRate: Money;
  quantity: number;
  rateType?: "QTY" | "SQFT" | "RFT";
}

// Flowstep screens 11 (desktop) / 12 (mobile).
// Each included item can be swapped for one of the alternatives the vendor allows for it (and only
// those). Anything else is edited in the plan afterwards, where a bundle is just its items.

function BundleSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl py-6 md:py-8 page-x">
      <Skeleton className="mb-6 h-4 w-56" />
      <Skeleton className="h-72 w-full rounded-2xl md:h-[420px]" />
      <div className="mt-7 flex flex-col gap-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-9 w-1/2" />
        <Skeleton className="h-6 w-1/3" />
      </div>
    </div>
  );
}

/** The bundle's photos, with its video (if any) as the last tile; it plays only when pressed. */
function BundleGallery({ bundle }: { bundle: BundleDetail }) {
  const [active, setActive] = useState(0);
  const images = (bundle.media ?? []).filter((m) => m.type === "IMAGE");
  const video = (bundle.media ?? []).find((m) => m.type === "VIDEO");
  const showVideo = video !== undefined && (active >= images.length);
  // From a tablet up, as tall as the screen less the header and a margin; never shorter than it used to be.
  const frame = "h-72 w-full overflow-hidden rounded-2xl shadow-e2 ring-1 ring-foreground/5 md:h-[calc(100dvh-8rem)] md:min-h-105";
  // A photo covers its box from edge to edge, keeping its proportions; what does not fit the box's shape is trimmed.
  const fill = "[&_img]:object-cover [&_img]:p-0";
  const tile = (selected: boolean) =>
    cn(
      "shrink-0 overflow-hidden rounded-md ring-1 transition-colors duration-200 ease-out-quint",
      selected ? "ring-2 ring-primary" : "ring-border hover:ring-primary/50",
    );

  return (
    <>
      {showVideo ? (
        <video key={video.url} src={video.url} controls playsInline preload="metadata" aria-label={`${bundle.name} video`} className={cn(frame, "bg-black object-contain")} />
      ) : images.length > 1 ? (
        <HoverImageGallery
          images={images}
          alt={bundle.name}
          index={active}
          onIndexChange={setActive}
          eager
          sizes="(min-width: 1280px) 1280px, 100vw"
          className={cn(frame, "bg-muted")}
          imgClassName={cn("size-full bg-muted", fill)}
        />
      ) : (
        <div className={cn(frame, "bg-muted")}>
          <ProductThumb imageUrl={images[0]?.url ?? bundle.imageUrl} alt={bundle.name} className={cn("size-full rounded-none bg-transparent", fill)} />
        </div>
      )}
      {images.length + (video ? 1 : 0) > 1 && (
        <div className="mt-3 flex gap-2.5 overflow-x-auto p-0.5">
          {images.map((image, i) => (
            <button key={`${i}-${image.url}`} type="button" onClick={() => setActive(i)} aria-label={`View photo ${i + 1} of ${images.length}`} aria-current={i === active} className={tile(i === active)}>
              <ProductThumb imageUrl={image.url} alt="" className={cn("size-16 rounded-none bg-muted md:size-20", fill)} />
            </button>
          ))}
          {video && (
            <button type="button" onClick={() => setActive(images.length)} aria-label="Play video" aria-current={showVideo} className={cn(tile(showVideo), "flex size-16 items-center justify-center bg-black text-white md:size-20")}>
              <Play className="size-6" fill="currentColor" />
            </button>
          )}
        </div>
      )}
    </>
  );
}

export default function BundlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const query = useBundle(slug);
  const others = useBundles();
  const bundle = query.data;

  if (query.isPending) return <BundleSkeleton />;

  if (!bundle) {
    const missing = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-4 py-24 text-center page-x">
        <h1 className="font-serif text-2xl">{missing ? "Bundle not found" : "We couldn't load this bundle"}</h1>
        <div className="flex gap-2">
          {!missing && (
            <Button variant="outline" onClick={() => query.refetch()}>
              Try again
            </Button>
          )}
          <Button variant="outline" nativeButton={false} render={<Link href="/bundles">All bundles</Link>} />
        </div>
      </div>
    );
  }

  // Keyed by slug so moving between bundles starts with its own swaps and dates.
  return <BundleView key={bundle.slug} bundle={bundle} others={(others.data ?? []).filter((b) => b.slug !== bundle.slug).slice(0, 3)} />;
}

function BundleView({ bundle, others }: { bundle: BundleDetail; others: { id: number; slug: string; name: string; imageUrl?: string }[] }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const { currentAccount } = useMockStore();
  const target = usePlanTarget();
  const actions = usePlanActions(target.planId);

  // item index -> index into that item's swap options (undefined = the bundle's own pick).
  const [swaps, setSwaps] = useState<Record<number, number | undefined>>({});
  // item index -> the colour chosen for a repaint item (undefined = the bundle's own colour).
  const [colours, setColours] = useState<Record<number, number | undefined>>({});

  /** The lines as they stand: each item, or the alternative the shopper swapped it for. */
  const lines: (BundleLine & { slug: string; swappable: boolean; swapped: boolean })[] = useMemo(
    () =>
      bundle.items.map((item, i) => {
        const option = swaps[i] === undefined ? undefined : item.swapOptions[swaps[i]!];
        return {
          productId: option?.productId ?? item.productId,
          variantId: option ? option.variantId : item.variantId,
          name: option?.name ?? item.name,
          slug: option?.slug ?? item.slug,
          imageUrl: option ? option.imageUrl : item.imageUrl,
          dailyRate: option?.dailyRate ?? item.dailyRate,
          quantity: item.quantity,
          rateType: option ? option.rateType : item.rateType,
          swappable: item.swapOptions.length > 0,
          swapped: !!option,
        };
      }),
    [bundle.items, swaps],
  );
  // A display estimate for one day; the quotation is what prices the plan.
  const subtotal = lines.reduce((sum, l) => sum + l.dailyRate.amount * l.quantity, 0);
  const subtotalMoney = { ...bundle.fromPricePerEvent, amount: subtotal };
  const percent = bundle.discountPercent ?? 0;
  // The same percentage applies to what the shopper has set up (swaps change the sum, not the percentage).
  const discountedMoney = { ...bundle.fromPricePerEvent, amount: Math.round(subtotal * (100 - percent)) / 100 };
  // Repaint items of the set in the colour shown: the units that are not that colour yet are charged on top.
  const repaint = setRepaint(
    lines.map((line, i) => ({
      productId: line.productId,
      paint: line.swapped ? null : bundle.items[i].paint,
      colourId: colours[i] ?? bundle.items[i].colourId,
      quantity: line.quantity,
    })),
  );
  const shownMoney = percent > 0 ? discountedMoney : subtotalMoney;
  const totalMoney = { ...shownMoney, amount: shownMoney.amount + repaint.charge };
  const repaintText = repaint.charge > 0 ? `+ ${formatMoney({ ...shownMoney, amount: repaint.charge })} repaint (${repaint.units} unit${repaint.units === 1 ? "" : "s"})` : null;
  // What the "create a plan" popup was opened for: to keep customizing, or to send for a quotation.
  const [createFor, setCreateFor] = useState<"customize" | "send" | null>(null);

  /**
   * The rental window comes from the plan, never from a free calendar: a bundle placed on a function
   * is charged for that function's date (the backend works the days out), and one placed on the whole
   * event for the event's own dates.
   */
  const chosenFunction = target.subEventId ? target.subEvents.find((s) => s.id === target.subEventId) : undefined;
  const rentalStart = target.subEventId ? undefined : target.plan?.eventDate;
  const rentalEnd = target.subEventId ? undefined : target.plan?.eventEndDate;
  const rentalNote = !target.plan
    ? null
    : chosenFunction
      ? chosenFunction.scheduledOn
        ? { ok: true, text: `Rented for ${chosenFunction.name}: ${formatEventDate(chosenFunction.scheduledOn)}.` }
        : { ok: false, text: `${chosenFunction.name} has no date yet. Add one on your plan so the right days are priced.` }
      : target.plan.eventDate
        ? { ok: true, text: `Rented for your event: ${formatEventDateRange(target.plan.eventDate, target.plan.eventEndDate)}.` }
        : { ok: false, text: "Your plan has no event dates yet. Add them on the plan page so the right days are priced." };
  const chosenColours = bundle.items.flatMap((item, i) =>
    colours[i] !== undefined && swaps[i] === undefined ? [{ itemId: item.itemId, productId: item.productId, variantId: item.variantId, colourId: colours[i]! }] : [],
  );
  const chosenSwaps = bundle.items.flatMap((item, i) => {
    const option = swaps[i] === undefined ? undefined : item.swapOptions[swaps[i]!];
    return option ? [{ productId: item.productId, variantId: item.variantId, toProductId: option.productId, toVariantId: option.variantId, itemId: item.itemId }] : [];
  });
  // Each line keeps its place in the bundle (what a swap is chosen by) while it is shown under its section.
  const groups = groupBySection(lines.map((line, i) => ({ line, i, sectionName: bundle.items[i].sectionName })));
  const sectioned = groups.some((group) => group.name !== null);

  /**
   * Puts the bundle into the shopper's plan (their swaps included), then either shows them the plan
   * or the page where the plan is reviewed and sent. A bundle is never sent without being in a plan
   * first, so what goes to the vendor is what they can see and change.
   */
  async function handleAdd(then: "customize" | "send") {
    if (!currentAccount) {
      router.push("/signup");
      return;
    }
    if (!target.planId) {
      setCreateFor(then);
      return;
    }
    const saved = await actions.addBundle({
      bundleSlug: bundle.slug,
      subEventId: target.subEventId,
      rentalStart,
      rentalEnd,
      swaps: chosenSwaps,
      colours: chosenColours,
    });
    if (!saved) return;
    if (then === "send") {
      toast.success(`${bundle.name} added to ${saved.name}. Check it, then send it for a quotation.`);
      router.push(`/plans/${target.planId}/submit`);
    } else {
      toast.success(`${bundle.name} added: ${lines.length} items in your plan.`);
      router.push(`/plans/${target.planId}`);
    }
  }

  const guests = bundle.guestMin && bundle.guestMax ? `${bundle.guestMin}–${bundle.guestMax}` : bundle.guestMax ? `Up to ${bundle.guestMax}` : bundle.guestMin ? `${bundle.guestMin}+` : "Any";

  return (
    <div className="mx-auto w-full max-w-7xl py-6 pb-40 md:py-8 md:pb-8 page-x">
      <BackButton fallback="/bundles" className="mb-3" />
      <nav className="mb-6 flex items-center gap-1.5 text-xs text-muted-foreground" aria-label="Breadcrumb">
        <Link href="/" className="transition-colors hover:text-primary">
          Home
        </Link>
        <ChevronRight className="size-3 opacity-60" />
        <Link href="/bundles" className="transition-colors hover:text-primary">
          Bundles
        </Link>
        <ChevronRight className="size-3 opacity-60" />
        <span className="truncate text-foreground">{bundle.name}</span>
      </nav>

      <Reveal immediate direction="up" distance={16}>
        <BundleGallery bundle={bundle} />
      </Reveal>

      <Reveal immediate delay={0.08} className="mt-7 flex flex-col gap-2.5">
        {bundle.occasions.length > 0 && (
          <span className="text-xs font-medium tracking-[0.14em] text-primary uppercase">{bundle.occasions.map((o) => o.name).join(" · ")}</span>
        )}
        <h1 className="font-serif text-3xl leading-tight text-foreground md:text-4xl">{bundle.name}</h1>
        {bundle.tagline && <p className="text-lg text-foreground/85">{bundle.tagline}</p>}
        <p className="flex flex-wrap items-baseline gap-2 font-serif text-2xl text-primary">
          {percent > 0 ? (
            <>
              <span className="text-lg text-muted-foreground line-through tabular-nums">{formatMoney(subtotalMoney)}</span>
              <span className="tabular-nums">{formatMoney(discountedMoney)}</span>
            </>
          ) : (
            <>From {formatMoney(subtotalMoney)}</>
          )}
          <span className="font-sans text-sm text-muted-foreground">for one day{percent > 0 ? ` · ${percent}% off` : ""}</span>
        </p>
        {bundle.description && <p className="max-w-3xl text-base leading-7 text-muted-foreground">{bundle.description}</p>}

        <dl className="mt-3 grid max-w-2xl grid-cols-3 gap-3">
          {[
            { label: "Guests", value: guests },
            { label: "Setup time", value: bundle.setupHours ? `${bundle.setupHours} hr` : "—" },
            { label: "Pieces", value: String(lines.length) },
          ].map((f) => (
            <div key={f.label} className="rounded-xl border border-border bg-card px-4 py-3 shadow-e1">
              <dt className="text-[11px] tracking-[0.1em] text-muted-foreground uppercase">{f.label}</dt>
              <dd className="mt-0.5 text-sm font-medium text-foreground">{f.value}</dd>
            </div>
          ))}
        </dl>

        {bundle.highlights.length > 0 && (
          <ul className="mt-3 grid max-w-3xl gap-2 sm:grid-cols-2">
            {bundle.highlights.map((h) => (
              <li key={h} className="flex items-start gap-2.5 text-sm leading-6 text-foreground/85">
                <Check className="mt-1 size-4 shrink-0 text-primary" />
                {h}
              </li>
            ))}
          </ul>
        )}
      </Reveal>

      <section className="mt-10 grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_19rem] lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-10">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="font-serif text-2xl text-foreground">Included Items</h2>
            <p className="text-sm text-muted-foreground">Each item is priced individually in your quotation.</p>
          </div>
          {lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing in this bundle is available right now.</p>
          ) : (
            groups.map((group) => (
              <div key={group.name ?? ""} className="flex flex-col gap-3">
                {sectioned && (
                  <div className="mt-2 flex items-baseline justify-between gap-3 border-b border-border pb-2">
                    <h3 className="font-serif text-xl text-foreground">{group.name ?? "Other items"}</h3>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {group.items.length} item{group.items.length === 1 ? "" : "s"} ·{" "}
                      {formatMoney({ ...bundle.fromPricePerEvent, amount: group.items.reduce((sum, { line }) => sum + line.dailyRate.amount * line.quantity, 0) })} a day
                    </span>
                  </div>
                )}
                <Stagger gap={0.05} className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
                  {group.items.map(({ line, i }) => (
                    <StaggerItem key={bundle.items[i].itemId ?? i} distance={12} className="h-full">
                      <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-e1 transition-colors duration-200 ease-out-quint hover:border-primary/40">
                        <Link href={`/catalog/${line.slug}`} className="block bg-muted/60" tabIndex={-1} aria-hidden>
                          <ProductThumb imageUrl={line.imageUrl} alt={line.name} className="aspect-[4/3] w-full rounded-none bg-transparent" />
                        </Link>
                        <div className="flex flex-1 flex-col gap-1.5 px-3 pt-2.5 pb-3">
                          <h3 className="line-clamp-2 text-sm leading-5 font-medium text-foreground">
                            <Link href={`/catalog/${line.slug}`} className="transition-colors group-hover:text-primary" title={line.name}>
                              {line.name}
                            </Link>
                          </h3>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {quantityLabel(line.quantity, line.rateType)} × {formatMoney(line.dailyRate)}
                          </p>
                          <p className="mt-auto leading-none tabular-nums">
                            <span className="font-serif text-base text-primary">{formatMoney({ ...line.dailyRate, amount: line.dailyRate.amount * line.quantity })}</span>
                            <span className="text-[11px] text-muted-foreground"> a day</span>
                          </p>
                          {!line.swapped && bundle.items[i].paint ? (
                            <ColourPicker
                              paint={bundle.items[i].paint!}
                              value={colours[i] ?? bundle.items[i].colourId ?? undefined}
                              onChange={(colourId) => setColours((c) => ({ ...c, [i]: colourId }))}
                              quantity={line.quantity}
                              compact
                            />
                          ) : null}
                          {line.swappable && (
                            <div className="pt-1.5">
                              <Label className="sr-only">Choose variant for {bundle.items[i].name}</Label>
                              <Select
                                value={swaps[i] === undefined ? "__own" : String(swaps[i])}
                                onValueChange={(v) => setSwaps((s) => ({ ...s, [i]: v === "__own" ? undefined : Number(v) }))}
                              >
                                <SelectTrigger className="h-8 w-full text-xs">
                                  <SelectValue>{line.swapped ? "Swapped" : "Choose variant…"}</SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="__own">{bundle.items[i].name} (included)</SelectItem>
                                  {bundle.items[i].swapOptions.map((o, j) => (
                                    <SelectItem key={`${o.productId}-${o.variantId ?? 0}`} value={String(j)}>
                                      {o.name} · {formatMoney(o.dailyRate)}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          )}
                        </div>
                      </article>
                    </StaggerItem>
                  ))}
                </Stagger>
              </div>
            ))
          )}
        </div>

        <Card className="sticky top-24 hidden gap-6 border-border bg-card p-6 shadow-e2 has-data-[slot=card-footer]:pb-6 md:flex md:flex-col">
          <CardHeader className="gap-2 p-0">
            <CardTitle className="font-serif text-2xl text-foreground">Plan this bundle</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6 p-0">
            <Button size="lg" onClick={() => handleAdd("customize")} disabled={lines.length === 0 || actions.saving}>
              Customize
            </Button>
            <Button size="lg" variant="outline" onClick={() => handleAdd("send")} disabled={lines.length === 0 || actions.saving}>
              {actions.saving ? "Adding…" : "Send for quotation"}
            </Button>
            <div className="flex flex-col gap-3 border-t border-border pt-5">
              <h3 className="text-sm font-medium text-foreground">Which plan, and when</h3>
              {currentAccount && <PlanTargetFields target={target} className="flex flex-col gap-3" onCreatePlan={() => setCreateFor("customize")} />}
              {rentalNote && (
                <p className={`flex items-start gap-2 text-xs leading-5 ${rentalNote.ok ? "text-muted-foreground" : "text-amber-600 dark:text-amber-400"}`}>
                  <CalendarDays className="mt-0.5 size-3.5 shrink-0" />
                  {rentalNote.text}
                </p>
              )}
            </div>
          </CardContent>
          <CardFooter className="justify-between rounded-none border-t border-border bg-transparent p-0 pt-5">
            <span className="text-sm text-muted-foreground">Bundle, one day{percent > 0 ? ` (${percent}% off)` : ""}</span>
            <span className="flex flex-col items-end">
              <span className="font-serif text-xl text-primary">{formatMoney(totalMoney)}</span>
              {repaintText ? <span className="text-xs text-muted-foreground">{repaintText}</span> : null}
            </span>
          </CardFooter>
        </Card>
      </section>

      {others.length > 0 && (
        <section className="mt-14 flex flex-col gap-5">
          <h2 className="font-serif text-2xl text-foreground">You might also like</h2>
          <Stagger gap={0.06} className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-2 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0">
            {others.map((b) => (
              <StaggerItem key={b.id} className="flex w-44 shrink-0 flex-col md:w-auto">
                <Card interactive className="group h-full gap-4 border-border bg-card p-4 has-data-[slot=card-footer]:pb-4">
                  <div className="overflow-hidden rounded-xl bg-muted/60">
                    <ProductThumb
                      imageUrl={b.imageUrl}
                      alt={b.name}
                      className="h-32 rounded-none bg-transparent transition-transform duration-600 ease-out-quint group-hover:scale-[1.06] md:h-48"
                    />
                  </div>
                  <CardHeader className="gap-2 p-0">
                    <CardTitle className="font-serif text-xl text-foreground transition-colors duration-200 ease-out-quint group-hover:text-primary">{b.name}</CardTitle>
                  </CardHeader>
                  <CardFooter className="mt-auto rounded-none border-0 bg-transparent p-0">
                    <Button variant="outline" className="w-full" nativeButton={false} render={<Link href={`/bundles/${b.slug}`}>View Bundle</Link>} />
                  </CardFooter>
                </Card>
              </StaggerItem>
            ))}
          </Stagger>
        </section>
      )}

      {/* Mobile sticky add bar: slides up once, clears the tab bar. */}
      <motion.div
        initial={{ y: reduce ? 0 : 72 }}
        animate={{ y: 0 }}
        transition={reduce ? { duration: 0.01 } : SPRING.soft}
        className="fixed inset-x-0 bottom-16 z-30 flex items-center justify-between gap-4 border-t border-border bg-background/95 p-3.5 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.4)] supports-backdrop-filter:bg-background/85 supports-backdrop-filter:backdrop-blur-xl md:hidden"
      >
        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] text-muted-foreground">Bundle, one day{percent > 0 ? ` (${percent}% off)` : ""}</span>
          <span className="font-serif text-lg text-primary">{formatMoney(totalMoney)}</span>
          {repaintText ? <span className="text-[11px] text-muted-foreground">{repaintText}</span> : null}
        </div>
        <Button size="lg" variant="outline" onClick={() => handleAdd("send")} disabled={lines.length === 0 || actions.saving}>
          Send
        </Button>
        <Button size="lg" className="flex-1" onClick={() => handleAdd("customize")} disabled={lines.length === 0 || actions.saving}>
          Customize
        </Button>
      </motion.div>

      <CreatePlanDialog
        open={createFor !== null}
        onOpenChange={(open) => !open && setCreateFor(null)}
        initialName={`${bundle.name} Event`}
        nameOnly
        title={`Create a plan for ${bundle.name}`}
        submitLabel={createFor === "send" ? "Create plan & review" : "Create plan & add bundle"}
        onCreated={async (newPlan) => {
          const then = createFor ?? "customize";
          // A new plan has no functions yet, so the bundle goes on the whole event (the event's own dates).
          await apiAddBundle(newPlan.id, {
            bundleSlug: bundle.slug,
            subEventId: null,
            rentalStart: newPlan.eventDate,
            rentalEnd: newPlan.eventEndDate,
            swaps: chosenSwaps,
            colours: chosenColours,
          });
          toast.success(`Created "${newPlan.name}" and added ${bundle.name}.`);
          router.push(then === "send" ? `/plans/${newPlan.id}/submit` : `/plans/${newPlan.id}`);
        }}
      />
    </div>
  );
}
