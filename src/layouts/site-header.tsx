"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, Menu, Heart, User, X, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { EASE, DUR, SPRING } from "@/components/motion";
import { ThemeToggle } from "@/components/theme-toggle";
import { SiteWordmark } from "@/components/site-logo";
import { GuideButton } from "@/features/help/GuideButton";
import { cn } from "@/lib/utils";
import { useMockStore } from "@/mock-data/store";
import { useSession } from "@/features/auth/session";
import { useGuardedHref } from "@/features/auth/hooks/useGuardedHref";
import { NotificationBell } from "@/features/notifications/NotificationBell";
import { useCategories } from "@/features/catalog/hooks";


// Flowstep screens 1 (desktop) / 2 (mobile). Desktop: full nav rail +
// inline search + auth in one row. Mobile: hamburger + wordmark + icons, with
// a separate fixed bottom tab bar (site-mobile-nav.tsx) for primary nav.
// Labels kept short on purpose: the desktop nav row (logo + links + search +
// auth) was overflowing between 1280-1360px with the fuller wording.
const NAV_LINKS = [
  { href: "/collections", label: "Collections" },
  { href: "/bundles", label: "Bundles" },
  { href: "/catalog", label: "Product Catalog" },
  { href: "/plans", label: "Plan Event" },
  { href: "/orders", label: "Orders" },
  { href: "/about", label: "About" },
];

/** True once the page has scrolled past the header's own height. */
function useScrolled(threshold = 8) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > threshold);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);

  return scrolled;
}

/**
 * Count chip on the wishlist icon. Pops when the number changes so adding an
 * item is acknowledged in the chrome, not just by the toast — the spring is
 * keyed on the count itself so a re-render alone doesn't retrigger it.
 */
function CountBadge({ count }: { count: number }) {
  const reduce = useReducedMotion();

  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.span
          key={count}
          initial={{ scale: reduce ? 1 : 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: reduce ? 1 : 0.4, opacity: 0 }}
          transition={reduce ? { duration: 0.01 } : SPRING.snappy}
          className="pointer-events-none absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-4 font-semibold text-primary-foreground tabular-nums shadow-e1"
        >
          {count > 99 ? "99+" : count}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

// Flowstep screen 5 — Wishlist and Account stay visible in both states (the
// mock store keeps a wishlist for anonymous visitors too); only the Log In /
// Sign Up pair drops away once an account is active.
function AuthActions({ onNavigate }: { onNavigate?: () => void }) {
  const { currentAccount, wishlist } = useMockStore();
  const { status } = useSession();

  return (
    <div className="flex shrink-0 items-center gap-1">
      <Link
        href="/wishlist"
        onClick={onNavigate}
        className="press relative flex size-10 items-center justify-center rounded-sm text-foreground transition-colors duration-200 ease-out-quint hover:bg-secondary hover:text-primary"
        aria-label={`Wishlist${wishlist.length ? ` (${wishlist.length} items)` : ""}`}
      >
        <Heart className="size-5" />
        <CountBadge count={wishlist.length} />
      </Link>
      <NotificationBell onNavigate={onNavigate} />
      <Link
        href="/account"
        onClick={onNavigate}
        className="press flex size-10 items-center justify-center rounded-sm text-foreground transition-colors duration-200 ease-out-quint hover:bg-secondary hover:text-primary"
        aria-label="Account"
      >
        <User className="size-5" />
      </Link>
      <GuideButton />
      <ThemeToggle />
      {!currentAccount && status !== "loading" && <SignInLinks onNavigate={onNavigate} className="ml-1" />}
    </div>
  );
}

/** Log In / Sign Up, for a visitor who is not signed in. */
function SignInLinks({ onNavigate, className }: { onNavigate?: () => void; className?: string }) {
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <Link
        href="/login"
        onClick={onNavigate}
        className="press flex-1 rounded-sm border border-border px-3.5 py-2 text-center text-sm text-foreground transition-colors duration-200 ease-out-quint hover:border-primary hover:text-primary"
      >
        Log In
      </Link>
      <Link
        href="/signup"
        onClick={onNavigate}
        className="press flex-1 whitespace-nowrap rounded-sm bg-primary px-3.5 py-2 text-center text-sm font-medium text-primary-foreground shadow-[0_1px_2px_0_rgba(34,29,23,0.18)] transition-shadow duration-200 ease-out-quint hover:shadow-[0_4px_14px_-4px_color-mix(in_oklab,var(--primary)_70%,transparent)]"
      >
        Sign Up
      </Link>
    </div>
  );
}

/**
 * The bottom of the mobile menu: what is not already on the phone's top bar (wishlist, notifications, help) or
 * bottom tab bar (account), so nothing shows twice.
 */
function MobileMenuFooter({ onNavigate }: { onNavigate: () => void }) {
  const { currentAccount } = useMockStore();
  const { status } = useSession();

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      <div className="flex items-center justify-between rounded-lg px-3">
        <span className="text-sm text-foreground">Theme</span>
        <ThemeToggle />
      </div>
      {!currentAccount && status !== "loading" && <SignInLinks onNavigate={onNavigate} />}
    </div>
  );
}

/**
 * Desktop nav item. The active underline is a shared layout element
 * (layoutId), so moving between sections slides one rule across rather than
 * cross-fading five separate ones.
 */
function NavItem({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative block px-1 py-1.5 text-sm transition-colors duration-200 ease-out-quint",
        active ? "text-primary" : "text-foreground hover:text-primary"
      )}
    >
      {label}
      {active && (
        <motion.span
          layoutId="nav-underline"
          transition={SPRING.snappy}
          className="absolute -bottom-0.5 left-0 h-0.5 w-full rounded-full bg-primary"
        />
      )}
    </Link>
  );
}

/**
 * Category mega-menu hung off the Product Catalog nav item.
 *
 * Hover opens it, but with a close delay rather than an open delay: dropping
 * instantly on mouseleave makes the diagonal trip from the trigger down to a
 * column impossible. Focus and Enter/Space open it too, and Escape closes and
 * returns focus, so it is not a mouse-only control. The trigger stays a real
 * link, so a tap on touch (where there is no hover) still goes to /catalog.
 */
function CatalogMenu({ active }: { active: boolean }) {
  // The shop's own category tree. Until it arrives (or if it cannot) the menu just lists no groups.
  const categories = useCategories({ includeMiniBundles: true }).data ?? [];
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wrapRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  function show() {
    clearTimeout(closeTimer.current);
    setOpen(true);
  }

  function hide() {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 160);
  }

  return (
    <div
      ref={wrapRef}
      className="relative"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        setOpen(false);
        wrapRef.current?.querySelector<HTMLAnchorElement>("a")?.focus();
      }}
    >
      <div className="flex items-center gap-1">
        <NavItem href="/catalog" label="Product Catalog" active={active} />
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="true"
          aria-label="Browse categories"
          onClick={() => setOpen((v) => !v)}
          className="p-0.5 text-foreground/70 transition-colors duration-200 ease-out-quint hover:text-primary"
        >
          <ChevronDown className={cn("size-3.5 transition-transform duration-200 ease-out-quint", open && "rotate-180")} />
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: DUR.fast, ease: EASE.out }}
            className="absolute top-full left-0 z-50 pt-3"
          >
            <div className="grid w-[46rem] grid-cols-3 gap-x-6 gap-y-5 rounded-lg border border-border bg-card p-5 shadow-e3">
              {categories.map((category) => (
                <div key={category.id} className="flex flex-col gap-1.5">
                  <Link
                    href={`/catalog?category=${category.slug}`}
                    onClick={() => setOpen(false)}
                    className="text-sm font-medium text-foreground transition-colors duration-200 ease-out-quint hover:text-primary"
                  >
                    {category.name}
                  </Link>
                  {category.subCategories.slice(0, 4).map((sub) => (
                    <Link
                      key={sub.id}
                      href={`/catalog?category=${category.slug}&subcategory=${sub.slug}`}
                      onClick={() => setOpen(false)}
                      className="text-xs text-muted-foreground transition-colors duration-200 ease-out-quint hover:text-foreground"
                    >
                      {sub.name}
                    </Link>
                  ))}
                </div>
              ))}
              <Link
                href="/catalog"
                onClick={() => setOpen(false)}
                className="col-span-3 border-t border-border pt-3 text-xs font-medium text-primary transition-colors duration-200 ease-out-quint hover:text-foreground"
              >
                Browse the full catalogue &rarr;
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function SiteHeader() {
  const guarded = useGuardedHref();
  const pathname = usePathname();
  const scrolled = useScrolled();
  const reduce = useReducedMotion();

  // The menu remembers which page it was opened on and counts as open only there, so a route change closes it
  // (otherwise it stays open behind the new page) without an effect that sets state.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const mobileMenuOpen = openedOn === pathname;
  const setMobileMenuOpen = (next: boolean | ((open: boolean) => boolean)) =>
    setOpenedOn((previous) => {
      const open = typeof next === "function" ? next(previous === pathname) : next;
      return open ? pathname : null;
    });

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header
      className={cn(
        // Solid background at all times — no translucent/blurred layer. Once
        // content scrolls beneath, only a hairline border separates it.
        "sticky top-0 z-50 w-full border-b bg-background transition-[border-color] duration-300 ease-out-quint",
        scrolled ? "border-border" : "border-transparent"
      )}
    >
      {/* Desktop */}
      <nav className="hidden w-full xl:block">
        <div className="mx-auto flex w-full max-w-7xl items-center gap-5 py-3 page-x">
          <Link href="/" className="press flex shrink-0 items-center" aria-label="Tentvaale home">
            <SiteWordmark className="text-lg" />
          </Link>
          <ul className="flex shrink-0 items-center gap-4">
            {NAV_LINKS.map((c) => (
              <li key={c.label}>
                {c.href === "/catalog" ? (
                  <CatalogMenu active={isActive(c.href)} />
                ) : (
                  <NavItem href={guarded(c.href)} label={c.label} active={isActive(c.href)} />
                )}
              </li>
            ))}
          </ul>
          <form action="/search" className="flex flex-1 justify-center px-4">
            <div className="group relative w-full max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground transition-colors duration-200 ease-out-quint group-focus-within:text-primary" />
              <input
                type="text"
                name="q"
                placeholder="Search products, collections, bundles..."
                className="h-10 w-full rounded-full border border-border bg-muted pr-4 pl-10 text-sm text-foreground outline-none transition-[border-color,box-shadow,background-color] duration-200 ease-out-quint placeholder:text-muted-foreground hover:border-primary/40 focus:border-primary focus:bg-background focus:shadow-[0_0_0_3px_var(--ring)]"
              />
            </div>
          </form>
          <AuthActions />
        </div>
      </nav>

      {/* Mobile */}
      <div className="flex h-14 items-center justify-between page-x xl:hidden">
        <button
          className="press -ml-2 flex size-10 items-center justify-center rounded-sm text-foreground transition-colors hover:bg-secondary"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileMenuOpen}
        >
          {/* Cross-fade + quarter-turn between the two glyphs rather than a hard swap. */}
          <AnimatePresence initial={false} mode="wait">
            <motion.span
              key={mobileMenuOpen ? "close" : "open"}
              initial={{ opacity: 0, rotate: reduce ? 0 : -90, scale: reduce ? 1 : 0.7 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: reduce ? 0 : 90, scale: reduce ? 1 : 0.7 }}
              transition={{ duration: reduce ? 0.01 : DUR.fast, ease: EASE.out }}
              className="flex"
            >
              {mobileMenuOpen ? <X className="size-6" /> : <Menu className="size-6" />}
            </motion.span>
          </AnimatePresence>
        </button>
        <Link href="/" className="flex items-center" aria-label="Tentvaale home">
          <SiteWordmark className="text-sm" />
        </Link>
        {/* Account is on the bottom tab bar and the theme in the menu, so each shows once on a phone. */}
        <div className="-mr-2 flex items-center gap-0.5">
          <MobileWishlistLink />
          <NotificationBell />
          <GuideButton />
        </div>
      </div>

      <AnimatePresence initial={false}>
        {mobileMenuOpen && (
          <motion.div
            key="mobile-menu"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{
              height: { duration: reduce ? 0.01 : DUR.base, ease: EASE.inOut },
              opacity: { duration: reduce ? 0.01 : DUR.fast, ease: EASE.out },
            }}
            className="overflow-hidden border-b border-border bg-background xl:hidden"
          >
            <div className="space-y-4 py-4 page-x">
              <form action="/search" className="relative w-full">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  name="q"
                  placeholder="Search products, collections, bundles..."
                  className="h-11 w-full rounded-full border border-border bg-card pr-4 pl-10 text-sm outline-none transition-colors focus:border-primary"
                />
              </form>
              {/* Links cascade in behind the panel opening, 40ms apart. */}
              <motion.ul
                className="grid grid-cols-2 gap-1"
                initial="hidden"
                animate="visible"
                variants={{ visible: { transition: { staggerChildren: reduce ? 0 : 0.04, delayChildren: reduce ? 0 : 0.06 } } }}
              >
                {NAV_LINKS.map((c) => (
                  <motion.li
                    key={c.label}
                    variants={{
                      hidden: { opacity: 0, y: reduce ? 0 : 8 },
                      visible: { opacity: 1, y: 0, transition: { duration: reduce ? 0.01 : DUR.base, ease: EASE.out } },
                    }}
                  >
                    <Link
                      href={guarded(c.href)}
                      className={cn(
                        "block rounded-lg px-3 py-2.5 text-sm transition-colors duration-200 ease-out-quint",
                        isActive(c.href) ? "bg-primary/10 font-medium text-primary" : "text-foreground hover:bg-secondary"
                      )}
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {c.label}
                    </Link>
                  </motion.li>
                ))}
              </motion.ul>
              <MobileMenuFooter onNavigate={() => setMobileMenuOpen(false)} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

/** Wishlist icon in the mobile bar, with the same count chip as desktop. */
function MobileWishlistLink() {
  const { wishlist } = useMockStore();

  return (
    <Link
      href="/wishlist"
      className="press relative flex size-10 items-center justify-center rounded-sm text-foreground transition-colors hover:bg-secondary"
      aria-label={`Wishlist${wishlist.length ? ` (${wishlist.length} items)` : ""}`}
    >
      <Heart className="size-5" />
      <CountBadge count={wishlist.length} />
    </Link>
  );
}
