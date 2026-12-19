"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { motion, useReducedMotion } from "framer-motion";
import { Check, ChevronRight, Heart, Play } from "lucide-react";
import { Reveal, SPRING } from "@/components/motion";
import { BackButton } from "@/components/back-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NumberStepper } from "@/components/number-stepper";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductThumb } from "@/components/product-thumb";
import { HoverImageGallery } from "@/components/hover-image-gallery";
import { RentalTerms } from "@/components/rental-terms";
import { ApiError } from "@/services/api-client";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import { useRecentlyViewed } from "@/lib/recently-viewed";
import { useMockStore } from "@/mock-data/store";
import { useProduct } from "@/features/catalog/hooks";
import { AreaSides, NO_SIDES, areaOf, sidesFields } from "@/features/catalog/components/AreaSides";
import { quantityLabel, rateUnitLabel, stockLabel } from "@/features/catalog/format";
import { ProductRail } from "@/features/catalog/components/ProductRail";
import { planProductId, registerDetail } from "@/features/catalog/plan-bridge";
import { usePlanActions } from "@/features/plans/hooks";
import { addItem as apiAddItem } from "@/features/plans/api";
import { ColourPicker } from "@/features/paint/Paint";
import { PlanTargetFields, usePlanTarget } from "@/features/plans/target";
import { CreatePlanDialog } from "@/features/plans/components/CreatePlanDialog";
import type { ProductCard, ProductDetail } from "@/features/catalog/types";

// Flowstep screens 9 (desktop) / 10 (mobile), fileId 8bd03b8a-4561-4b58-bb2d-ca011d84d53e.
// The "Added to Plan" confirmation (screens 52/54) is a dialog here rather than an immediate
// redirect, so the shopper can keep browsing complementary products from the same page.

/** What the "recently viewed" rail remembers of this product. */
function cardOf(p: ProductDetail): ProductCard {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    imageUrl: p.media.find((m) => m.type === "IMAGE")?.url,
    dailyRate: p.dailyRate,
    rateType: p.rateType,
    categorySlug: p.categorySlug,
    subCategorySlug: p.subCategorySlug,
  };
}

function sizeOf(p: ProductDetail): string | undefined {
  const d = p.dimensions;
  if (!d) return undefined;
  const parts = [d.length, d.width, d.height].filter((n): n is number => typeof n === "number");
  return parts.length > 0 ? `${parts.join(" × ")}${d.unit ? ` ${d.unit.toLowerCase()}` : ""}` : undefined;
}

function ProductSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl py-6 md:py-8 page-x">
      <Skeleton className="mb-6 h-4 w-64" />
      <div className="grid gap-6 md:grid-cols-[55%_45%] md:gap-8">
        <Skeleton className="h-[320px] rounded-2xl md:h-[560px]" />
        <div className="flex flex-col gap-4 rounded-2xl bg-card p-6 ring-1 ring-foreground/8">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </div>
    </div>
  );
}

export default function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const router = useRouter();
  const reduce = useReducedMotion();
  const { currentAccount, wishlist, toggleWishlist } = useMockStore();
  const query = useProduct(slug);
  const product = query.data;

  const recentlyViewed = useRecentlyViewed(useMemo(() => (product ? cardOf(product) : undefined), [product])).slice(0, 4);
  const target = usePlanTarget();
  const actions = usePlanActions(target.planId);

  const [quantity, setQuantity] = useState(1);
  const [length, setLength] = useState(10);
  const [sides, setSides] = useState(NO_SIDES);
  const [variantId, setVariantId] = useState<number | undefined>(undefined);
  // A paintable product: nothing is chosen until the customer picks.
  const [colourId, setColourId] = useState<number | undefined>(undefined);
  const [colourMissing, setColourMissing] = useState(false);
  const [addedTo, setAddedTo] = useState<{ planId: string; planName: string; quantity: number } | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [showCreatePlan, setShowCreatePlan] = useState(false);

  if (query.isPending) return <ProductSkeleton />;

  if (!product) {
    const missing = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-4 py-24 text-center page-x">
        <h1 className="font-serif text-2xl">{missing ? "Product not found" : "We couldn't load this product"}</h1>
        <p className="text-sm text-muted-foreground">{missing ? "It may have been removed, or the link is out of date." : "Check your connection and try again."}</p>
        <div className="flex gap-2">
          {!missing && (
            <Button variant="outline" onClick={() => query.refetch()}>
              Try again
            </Button>
          )}
          <Button variant="outline" nativeButton={false} render={<Link href="/catalog">Back to catalog</Link>} />
        </div>
      </div>
    );
  }

  const images = product.media.filter((m) => m.type === "IMAGE");
  // The video is the last item of the gallery: its tile sits after the photos and plays only when pressed.
  const video = product.media.find((m) => m.type === "VIDEO");
  // A product with variants is bought as one of them; stock and price belong to the variant.
  // The plain "Standard" is the default until an option is chosen (and again when it is un-chosen), so it is not listed as one.
  const standard = product.variants.find((v) => v.standard);
  const options = product.variants.filter((v) => !v.standard);
  const variant = options.find((v) => v.id === variantId) ?? standard ?? options[0];
  // A variant with its own picture shows only that picture (Gold shows the gold one, not Standard's or Silver's); one without
  // keeps the product's photos.
  const gallery = variant?.imageUrl
    ? [{ type: "IMAGE", url: variant.imageUrl, altText: `${product.name}, ${variant.name}` }]
    : images;
  const showVideo = video !== undefined && activeImage >= gallery.length;
  const rate = variant?.dailyRate ?? product.dailyRate;
  const stock = variant?.maxOrderable ?? product.maxOrderable;
  const needsDimensions = product.rateType !== "QTY";
  // The most that can be ordered, in what the product is sold in (units, sq ft or running ft). One booking of an
  // area-priced item may also be capped lower by its own coverage limit.
  const ceiling = product.maxCoverageSqft && needsDimensions ? Math.min(stock, product.maxCoverageSqft) : stock;
  // A number typed, or left over from another option, never stays above what can be ordered.
  const amount = needsDimensions ? Math.min(length, Math.max(ceiling, 1)) : Math.min(quantity, Math.max(stock, 1));
  // An area item can be asked for as length × width, which the quotation then shows.
  const byArea = product.rateType === "SQFT";
  const tooBig = byArea && ceiling > 0 && (areaOf(sides) ?? 0) > ceiling;
  const sizeFields = byArea ? sidesFields(sides, amount) : {};
  const sizeText = sizeFields.lengthFt ? `${sizeFields.lengthFt} × ${sizeFields.widthFt} ft = ` : "";
  const wishlisted = wishlist.includes(planProductId(product.id));
  const size = sizeOf(product);
  const rows: [string, string][] = [
    ...(size ? [["Size", size] as [string, string]] : []),
    ...product.facets.map((f): [string, string] => [f.label, f.values.join(", ")]),
    ...(product.occasions.length > 0 ? [["Suits", product.occasions.map((o) => o.name).join(", ")] as [string, string]] : []),
  ];

  async function handleAdd() {
    if (!currentAccount) {
      router.push("/signup");
      return;
    }
    // A paintable product needs its colour before anything else happens.
    if (product?.paint && colourId === undefined) {
      setColourMissing(true);
      toast.error("Choose a colour first");
      return;
    }
    if (!target.planId) {
      setShowCreatePlan(true);
      return;
    }
    if (!product) return;
    const saved = await actions.addItem({
      subEventId: target.subEventId,
      productId: product.id,
      variantId: variant?.id ?? null,
      colourId: product.paint ? colourId : undefined,
      quantity: amount,
      ...sizeFields,
    });
    if (saved) setAddedTo({ planId: target.planId, planName: saved.name, quantity: amount });
  }

  return (
    <div className="mx-auto w-full max-w-6xl py-6 md:py-8 page-x">
      <BackButton fallback={`/catalog?category=${encodeURIComponent(product.categorySlug)}`} className="mb-3" />
      <nav className="mb-4 flex items-center gap-1.5 text-xs text-muted-foreground md:mb-6" aria-label="Breadcrumb">
        <Link href="/" className="transition-colors hover:text-primary">
          Home
        </Link>
        <ChevronRight className="size-3 opacity-60" />
        <Link href={`/catalog?category=${encodeURIComponent(product.categorySlug)}`} className="transition-colors hover:text-primary">
          {product.categoryName}
        </Link>
        <ChevronRight className="size-3 opacity-60" />
        <span className="truncate text-foreground">{product.name}</span>
      </nav>

      <section className="grid gap-6 md:grid-cols-[55%_45%] md:gap-8">
        {/* Image column sticks while the long configuration panel scrolls: the thing being bought stays on screen. */}
        <Reveal immediate direction="up" distance={16} className="md:sticky md:top-24 md:self-start">
          {showVideo ? (
            <video
              key={video.url}
              src={video.url}
              controls
              playsInline
              preload="metadata"
              aria-label={`${product.name} video`}
              className="h-[320px] w-full rounded-2xl bg-black object-contain shadow-e2 ring-1 ring-foreground/5 md:h-[560px]"
            />
          ) : (
            <HoverImageGallery
              images={gallery}
              alt={gallery[activeImage]?.altText || product.name}
              index={activeImage}
              onIndexChange={setActiveImage}
              eager
              sizes="(min-width: 768px) 55vw, 100vw"
              className="h-[320px] rounded-2xl bg-muted shadow-e2 ring-1 ring-foreground/5 md:h-[560px]"
              imgClassName="size-full rounded-2xl bg-muted p-6"
            />
          )}
          {gallery.length + (video ? 1 : 0) > 1 && (
            <div className="mt-3 flex gap-2.5">
              {gallery.map((image, i) => (
                <button
                  key={image.url}
                  onClick={() => setActiveImage(i)}
                  aria-label={`View ${i + 1} of ${gallery.length}`}
                  aria-current={i === activeImage}
                  className={cn(
                    "overflow-hidden rounded-md ring-1 transition-colors duration-200 ease-out-quint",
                    i === activeImage ? "ring-2 ring-primary" : "ring-border hover:ring-primary/50",
                  )}
                >
                  <ProductThumb imageUrl={image.url} imageVariants={image.variants} alt="" className="size-16 rounded-none bg-muted md:size-20" />
                </button>
              ))}
              {video && (
                <button
                  onClick={() => setActiveImage(gallery.length)}
                  aria-label="Play video"
                  aria-current={showVideo}
                  className={cn(
                    "flex size-16 items-center justify-center rounded-md bg-black text-white ring-1 transition-colors duration-200 ease-out-quint md:size-20",
                    showVideo ? "ring-2 ring-primary" : "ring-border hover:ring-primary/50",
                  )}
                >
                  <Play className="size-6" fill="currentColor" />
                </button>
              )}
            </div>
          )}
        </Reveal>

        <Reveal immediate direction="up" distance={16} delay={0.08} className="flex flex-col gap-6 rounded-2xl bg-card p-5 shadow-e1 ring-1 ring-foreground/8 md:p-6">
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4">
              <h1 className="font-serif text-2xl leading-tight text-foreground md:text-3xl">{product.name}</h1>
              {currentAccount && (
                <button
                  onClick={() => {
                    if (!wishlisted) registerDetail(product);
                    toggleWishlist(planProductId(product.id));
                    toast.success(wishlisted ? "Removed from wishlist" : "Saved to wishlist");
                  }}
                  aria-label={wishlisted ? "Remove from wishlist" : "Add to wishlist"}
                  aria-pressed={wishlisted}
                  className="press flex shrink-0 items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-foreground/75 transition-colors duration-200 ease-out-quint hover:border-primary hover:text-primary"
                >
                  <Heart className={cn("size-4", wishlisted && "fill-primary text-primary")} />
                  <span className="hidden sm:inline">{wishlisted ? "Saved" : "Save"}</span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {[product.categoryName, product.subCategoryName].map((tag, i) => (
                <span key={`${tag}-${i}`}className="rounded-sm bg-primary/10 px-3 py-1 text-xs text-primary ring-1 ring-primary/30 ring-inset">
                  {tag}
                </span>
              ))}
            </div>
            <div className="flex items-end justify-between border-b border-primary/20 pb-5">
              <div>
                <p className="font-serif text-3xl text-foreground">
                  {formatMoney(rate)}
                  <span className="text-base font-normal text-muted-foreground"> / {product.rateType === "QTY" ? "day" : rateUnitLabel(product.rateType)}</span>
                </p>
                <p className="mt-1.5 text-sm text-primary">{rateUnitLabel(product.rateType).replace(/^\w/, (c) => c.toUpperCase())}</p>
              </div>
            </div>
          </div>

          {product.description && <p className="text-sm leading-6 whitespace-pre-line text-muted-foreground">{product.description}</p>}

          {rows.length > 0 && (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 rounded-xl border border-border bg-muted/30 p-4 text-sm">
              {/* Labels can repeat (the dimensions' "Size" and a "Size" filter), so the key adds the position. */}
              {rows.map(([label, value], i) => (
                <div key={`${label}-${i}`} className="min-w-0">
                  <dt className="text-[11px] tracking-[0.1em] text-muted-foreground uppercase">{label}</dt>
                  <dd className="mt-0.5 text-foreground">{value}</dd>
                </div>
              ))}
            </dl>
          )}

          {options.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-border pt-4">
              <Label className="text-sm text-muted-foreground">Option</Label>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Option">
                {options.map((v) => {
                  const on = v.id === variant?.id;
                  return (
                    <button
                      key={v.id}
                      role="radio"
                      aria-checked={on}
                      disabled={v.maxOrderable === 0}
                      onClick={() => {
                        // Pressing the chosen option again goes back to the default (Standard), where there is one.
                        setVariantId(on && standard ? undefined : v.id);
                        // The picture changes with the option, so start on it.
                        setActiveImage(0);
                      }}
                      className={cn(
                        "press rounded-md border px-3.5 py-2 text-left text-sm transition-colors duration-200 ease-out-quint disabled:cursor-not-allowed disabled:opacity-40",
                        on ? "border-primary bg-primary/10 text-primary" : "border-border text-foreground/80 hover:border-primary/50",
                      )}
                    >
                      <span className="block font-medium">{v.name}</span>
                      <span className="block text-xs text-muted-foreground">{formatMoney(v.dailyRate)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {product.paint ? (
            <div className="border-t border-border pt-4">
              <ColourPicker paint={product.paint} value={colourId} onChange={setColourId} quantity={amount} missing={colourMissing} />
            </div>
          ) : null}

          {needsDimensions ? (
            <div className="flex flex-col gap-2 border-t border-border pt-4">
              {byArea ? (
                <>
                  <p className="text-sm text-foreground">Size you need, or just the total area</p>
                  <AreaSides
                    value={sides}
                    onChange={(next) => {
                      setSides(next);
                      const area = areaOf(next);
                      if (area) setLength(area);
                    }}
                  />
                </>
              ) : null}
              <div className="flex items-center justify-between">
                <span className="text-sm text-foreground">{quantityLabel(product.rateType)}</span>
                <NumberStepper
                  value={amount}
                  onChange={(value) => {
                    setLength(value);
                    if (areaOf(sides) !== value) setSides(NO_SIDES);
                  }}
                  max={Math.max(ceiling, 1)}
                  aria-label={quantityLabel(product.rateType)}
                />
              </div>
              {tooBig ? <p className="text-xs text-destructive">That size is {areaOf(sides)} sq ft, more than you can order.</p> : null}
              {ceiling > 0 && <p className="text-xs text-muted-foreground">Most you can order: {stockLabel(ceiling, product.rateType)}.</p>}
            </div>
          ) : (
            <div className="flex items-center justify-between border-t border-border pt-4">
              <span className="font-serif text-xl text-foreground">Quantity</span>
              <NumberStepper value={amount} onChange={setQuantity} max={Math.max(stock, 1)} aria-label="Quantity" />
            </div>
          )}

          {stock > 0 ? (
            <div className="flex items-start gap-2.5 rounded-xl bg-[color-mix(in_oklab,var(--success)_10%,transparent)] px-4 py-3 text-sm text-[var(--success)] ring-1 ring-[color-mix(in_oklab,var(--success)_28%,transparent)] ring-inset">
              <Check className="mt-0.5 size-4 shrink-0" />
              <span>
                <strong className="font-medium tabular-nums">{stockLabel(stock, product.rateType)}</strong> in our inventory
                <span className="block text-xs opacity-80">Maximum you can order. Availability for your dates is confirmed on the quote.</span>
              </span>
            </div>
          ) : (
            <div className="rounded-xl bg-muted/40 px-4 py-3 text-sm text-muted-foreground ring-1 ring-border ring-inset">
              Not in stock right now. You can still ask for it in a plan and we&apos;ll confirm on the quote.
            </div>
          )}

          {currentAccount ? (
            <>
              <PlanTargetFields target={target} className="grid grid-cols-2 gap-3" onCreatePlan={() => setShowCreatePlan(true)} />
              <Button size="lg" className="w-full" onClick={handleAdd} disabled={actions.saving || tooBig}>
                {target.planId ? "Add to Plan" : "Create Plan & Add"}
              </Button>
            </>
          ) : (
            <Button size="lg" className="w-full" nativeButton={false} render={<Link href="/signup">Sign up to add to a plan</Link>} />
          )}
          <RentalTerms />
        </Reveal>
      </section>

      {/* Similar first: someone comparing chairs wants the other chairs before they want a matching carpet. */}
      <ProductRail
        title="Similar Products"
        products={product.similar.slice(0, 4)}
        action={{ href: `/catalog?category=${product.categorySlug}&subcategory=${product.subCategorySlug}`, label: `View all ${product.subCategoryName.toLowerCase()}` }}
      />
      <ProductRail title="Complements This" products={product.complements.slice(0, 4)} />
      <ProductRail title="Recently Viewed" products={recentlyViewed} />

      {/* Mobile sticky add bar: slides up once, above the fixed tab bar. */}
      {currentAccount && (
        <motion.div
          initial={{ y: reduce ? 0 : 64 }}
          animate={{ y: 0 }}
          transition={reduce ? { duration: 0.01 } : SPRING.soft}
          className="fixed inset-x-0 bottom-16 z-30 flex items-center gap-2 border-t border-border bg-background/95 p-3 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.4)] supports-backdrop-filter:bg-background/85 supports-backdrop-filter:backdrop-blur-xl md:hidden"
        >
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
            {target.plan ? <>Adding to <span className="text-foreground">{target.plan.name}</span></> : "Create a plan to add this"}
          </span>
          <Button size="lg" onClick={handleAdd} disabled={actions.saving}>
            {target.planId ? "Add to Plan" : "Create Plan & Add"}
          </Button>
        </motion.div>
      )}

      {product && (
        <CreatePlanDialog
          open={showCreatePlan}
          onOpenChange={setShowCreatePlan}
          initialName={product.occasions[0] ? `My ${product.occasions[0].name}` : `${product.name} Celebration`}
          initialEventType={product.occasions[0]?.name ?? "Wedding"}
          title="Create Plan & Add Item"
          submitLabel="Create Plan & Add"
          onCreated={async (newPlan) => {
            await apiAddItem(newPlan.id, {
              productId: product.id,
              variantId: variant?.id ?? null,
              colourId: product.paint ? colourId : undefined,
              quantity: amount,
              ...sizeFields,
            });
            setAddedTo({ planId: newPlan.id, planName: newPlan.name, quantity: amount });
            toast.success(`Created "${newPlan.name}" and added ${product.name}!`);
          }}
        />
      )}

      <Dialog open={!!addedTo} onOpenChange={(open) => !open && setAddedTo(null)}>
        <DialogContent className="text-center sm:max-w-md">
          <DialogHeader className="items-center gap-3">
            {/* The tick springs in a beat after the dialog lands, so the confirmation reads as a result. */}
            <motion.div
              initial={{ scale: reduce ? 1 : 0.3, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={reduce ? { duration: 0.01 } : { ...SPRING.snappy, delay: 0.1 }}
              className="flex size-14 items-center justify-center rounded-sm bg-primary/12 text-primary ring-1 ring-primary/40"
            >
              <Check className="size-7" />
            </motion.div>
            <DialogTitle className="font-serif text-3xl text-foreground">Added to Plan</DialogTitle>
            <p className="text-sm text-muted-foreground">
              {product.name}
              {variant ? ` (${variant.name})` : ""} has been added to your plan.
            </p>
          </DialogHeader>
          {addedTo && (
            <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-4 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">{quantityLabel(product.rateType)}</span>
                <span className="text-foreground">{sizeText}{addedTo.quantity}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Destination plan</span>
                <span className="text-right text-primary">{addedTo.planName}</span>
              </div>
            </div>
          )}
          <div className="flex flex-col gap-2.5">
            <Button size="lg" className="w-full" onClick={() => router.push(`/plans/${addedTo?.planId}`)}>
              View My Plans
            </Button>
            <Button size="lg" variant="outline" className="w-full" onClick={() => setAddedTo(null)}>
              Continue Browsing
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
