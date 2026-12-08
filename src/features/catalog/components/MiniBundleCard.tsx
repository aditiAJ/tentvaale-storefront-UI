"use client";

import Link from "next/link";
import { HoverImageGallery } from "@/components/hover-image-gallery";
import { formatMoney } from "@/lib/money";
import { listingHref } from "../listing";
import type { ProductCard } from "../types";

/**
 * A Mini Bundle in the product listing. It looks like a product card, but leads to its own page and has no quick add or
 * wishlist: both work on a product id, and a Mini Bundle's id is not one.
 */
export function MiniBundleCard({ card }: { card: ProductCard }) {
  const href = listingHref(card);
  const count = card.includedCount ?? 0;
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-e1 transition-[box-shadow,border-color] duration-[260ms] ease-out-quint hover:glow hover:border-[var(--glow)]">
      <div className="relative overflow-hidden bg-muted/60">
        <Link href={href} className="block">
          <HoverImageGallery
            images={card.imageUrls?.length ? card.imageUrls : card.imageUrl ? [{ url: card.imageUrl }] : []}
            alt={card.name}
            sizes="(min-width: 1800px) 16vw, (min-width: 1536px) 20vw, (min-width: 1280px) 25vw, (min-width: 640px) 33vw, 50vw"
            imgClassName="aspect-[4/3] w-full rounded-none bg-transparent"
          />
        </Link>
        <span className="pointer-events-none absolute top-2 left-2 rounded-sm bg-background/90 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-primary uppercase">
          Set of {count} item{count === 1 ? "" : "s"}
        </span>
      </div>

      <div className="flex flex-col px-3 pt-2.5 pb-3">
        <Link
          href={href}
          className="line-clamp-2 text-sm leading-5 font-medium text-foreground transition-colors duration-200 ease-out-quint group-hover:text-primary"
          title={card.name}
        >
          {card.name}
        </Link>
        <div className="mt-2 flex items-center justify-between gap-2">
          <Link href={href} className="min-w-0 truncate leading-none">
            {card.fromPrice && <span className="text-[11px] text-muted-foreground">from </span>}
            <span className="font-serif text-base text-primary">{formatMoney(card.dailyRate)}</span>
            <span className="text-[11px] text-muted-foreground"> /set</span>
          </Link>
          <Link
            href={href}
            className="press inline-flex h-8 shrink-0 items-center rounded-md border border-primary px-2.5 text-[11px] font-semibold tracking-wide text-primary uppercase transition-colors duration-200 ease-out-quint hover:bg-primary hover:text-primary-foreground focus-visible:bg-primary focus-visible:text-primary-foreground"
            aria-label={`View ${card.name}`}
          >
            View
          </Link>
        </div>
      </div>
    </article>
  );
}
