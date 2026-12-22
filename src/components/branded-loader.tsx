"use client";

import { useLoaderQuote } from "@/features/loading-quotes/store";
import { SiteLogoIcon, SiteWordmark } from "@/components/site-logo";
import { cn } from "@/lib/utils";

/**
 * The Tentvaale loading screen for a major page that has nothing to show yet: the mark and name, a spinner, one
 * quote from the shop's own list, and a plain "Loading…". It sits in the page where the content will be (it is not an
 * overlay, so the header, footer and anything else on the page stay usable) and holds a fixed minimum height, so the
 * content arriving does not shift what is around it.
 *
 * Every loader on screen shares one quote and one timer (see the rotator), so a page handing over to another does
 * not restart or double anything. Screen readers are told once that the page is loading; the quote is for the eyes
 * and is kept out of the live region so it is not read out every few seconds. With reduced motion the spinner and the
 * quote's fade stand still, and the "Loading…" words carry the meaning.
 *
 * Use it for a page's first load. Small waits (a button, an inline refresh, adding an item) keep their own indicators.
 */
export function BrandedLoader({
  variant = "page",
  label = "Loading…",
  className,
}: {
  /** "page" fills most of the screen's height; "section" is for a region inside a page. */
  variant?: "page" | "section";
  /** What screen readers and the small text say. */
  label?: string;
  className?: string;
}) {
  const quote = useLoaderQuote();
  return (
    <div
      data-branded-loader=""
      className={cn(
        "mx-auto flex w-full max-w-xl flex-col items-center justify-center gap-6 px-6 py-12 text-center",
        variant === "page" ? "min-h-[60vh]" : "min-h-[22rem]",
        className,
      )}
    >
      <div className="flex flex-col items-center gap-2">
        <SiteLogoIcon size="lg" />
        <SiteWordmark className="text-base sm:text-lg" />
      </div>

      <span
        aria-hidden="true"
        className="block size-9 animate-spin rounded-full border-[3px] border-primary/25 border-t-primary"
      />

      {/* A fixed height for up to five lines, so a longer quote never moves the page. */}
      <div className="flex min-h-[7.5rem] items-start justify-center">
        <p
          key={quote}
          aria-live="off"
          data-loader-quote=""
          className="loader-quote font-serif text-lg leading-relaxed text-foreground sm:text-xl"
        >
          {quote}
        </p>
      </div>

      <p role="status" className="text-sm text-foreground/75">
        {label}
      </p>
    </div>
  );
}
