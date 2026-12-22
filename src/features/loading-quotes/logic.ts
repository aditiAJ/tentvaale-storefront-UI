/**
 * The loading quotes' rules, kept free of React and of the browser so they can be tested on their own (`npm test`):
 * what a valid quote is, which one to show next, what is kept in the browser, which collection wins, and the shared
 * rotator that turns one timer into one quote for every loader on the page.
 *
 * Nothing here imports from the rest of the app: Node's test runner reads this file directly.
 */

/** Shown when there are no active quotes, while they are still being fetched, and when nothing else is available. */
export const FALLBACK_QUOTE = "Every great celebration begins with a plan.";
/** The most characters one quote can have, as the back office enforces it. */
export const QUOTE_MAX_LENGTH = 200;
/** The most quotes a company can have, as the back office enforces it. */
export const QUOTE_MAX_COUNT = 100;
/** How long a quote stays before the next one, while a loader is on screen. */
export const ROTATE_EVERY_MS = 5000;
/**
 * When the last loader leaves, the timer waits this long before stopping. A page hands over to the next page's
 * loader within a frame or two; the wait lets the new loader carry on with the same quote and the same timer.
 */
export const HANDOFF_GRACE_MS = 300;
/** How long fetched quotes count as fresh before the next visit to the server. */
export const QUOTES_STALE_MS = 10 * 60 * 1000;
/** The browser's copy of the last good collection, used only when the server cannot be reached. */
export const CACHE_KEY = "tentvaale:loading-quotes:v1";
/** A saved copy older than this is not trusted. */
export const CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** What the server hands out for each active quote. */
export interface PublicQuote {
  id: number;
  text: string;
}

/**
 * The quotes in a server answer (or a saved copy), keeping only what is safe to show: text, at most the longest
 * allowed, tidied, each set of words once, at most the most allowed. Anything else in the list is dropped, so a
 * malformed entry never breaks the rest.
 */
export function sanitiseQuotes(value: unknown): PublicQuote[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const kept: PublicQuote[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const { id, text } = item as { id?: unknown; text?: unknown };
    if (typeof text !== "string") continue;
    const words = text.trim().replace(/\s+/g, " ");
    if (words === "" || words.length > QUOTE_MAX_LENGTH) continue;
    const key = words.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push({ id: typeof id === "number" && Number.isFinite(id) ? id : kept.length, text: words });
    if (kept.length >= QUOTE_MAX_COUNT) break;
  }
  return kept;
}

/**
 * The next quote: a random one that is not the one just shown, whenever there is another to choose.
 * One quote stays as it is; none gives the fallback. `random` returns a number in [0, 1).
 */
export function pickQuote(texts: readonly string[], previous: string | null, random: () => number): string {
  if (texts.length === 0) return FALLBACK_QUOTE;
  if (texts.length === 1) return texts[0];
  const others = previous === null ? texts : texts.filter((t) => t !== previous);
  const pool = others.length > 0 ? others : texts;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
}

// ---- the browser's saved copy ---------------------------------------------------------------------

/** The part of `localStorage` used here, so a test can stand in for it (and for a browser that refuses it). */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The browser's storage, or null where there is none (the server) or the browser refuses it (private modes). */
export function browserStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The saved collection when there is a good one: readable, current, the expected shape, and not empty. */
export function readCachedQuotes(storage: StorageLike | null, now: number = Date.now()): PublicQuote[] | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CACHE_KEY);
    if (raw === null) return null;
    const saved = JSON.parse(raw) as { v?: unknown; savedAt?: unknown; quotes?: unknown } | null;
    if (typeof saved !== "object" || saved === null || saved.v !== 1) return null;
    if (typeof saved.savedAt !== "number" || now - saved.savedAt > CACHE_MAX_AGE_MS || saved.savedAt > now + 60_000) return null;
    const quotes = sanitiseQuotes(saved.quotes);
    return quotes.length > 0 ? quotes : null;
  } catch {
    return null;
  }
}

/**
 * Keeps the active collection for a later visit when the server cannot be reached. An empty collection removes the
 * copy instead: the back office switched every quote off, and an old copy must not bring them back.
 */
export function writeCachedQuotes(storage: StorageLike | null, quotes: readonly PublicQuote[], now: number = Date.now()): void {
  if (!storage) return;
  try {
    if (quotes.length === 0) storage.removeItem(CACHE_KEY);
    else storage.setItem(CACHE_KEY, JSON.stringify({ v: 1, savedAt: now, quotes }));
  } catch {
    // A full or refusing storage only means no saved copy; the page is unaffected.
  }
}

// ---- which collection is in use -------------------------------------------------------------------

export type QuoteSource = "server" | "saved" | "fallback";

/**
 * The words to rotate through. The server's active quotes win; an empty answer from the server is an answer (the
 * fallback, and the saved copy is not consulted). Only when the server could not be reached is the saved copy used,
 * and with neither, or while nothing has come back yet, the fallback quote.
 */
export function chooseCollection(input: {
  fetched: readonly PublicQuote[] | undefined;
  failed: boolean;
  saved: readonly PublicQuote[] | null;
}): { texts: string[]; source: QuoteSource } {
  if (input.fetched) {
    return input.fetched.length > 0
      ? { texts: input.fetched.map((q) => q.text), source: "server" }
      : { texts: [FALLBACK_QUOTE], source: "fallback" };
  }
  if (input.failed && input.saved && input.saved.length > 0) {
    return { texts: input.saved.map((q) => q.text), source: "saved" };
  }
  return { texts: [FALLBACK_QUOTE], source: "fallback" };
}

// ---- the shared rotator ----------------------------------------------------------------------------

/** The timer functions the rotator uses, so a test can drive time itself. */
export interface Scheduler {
  setInterval(run: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const realScheduler: Scheduler = {
  setInterval: (run, ms) => setInterval(run, ms),
  clearInterval: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
  setTimeout: (run, ms) => setTimeout(run, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * One quote and one timer for the whole page, however many loaders are on screen.
 *
 * - A loader calls `acquire()` when it mounts and the function it returns when it unmounts. The timer runs only
 *   while at least one loader holds the rotator; it stops shortly after the last one lets go.
 * - A loader mounting while another is still there, or just after one left, shares the running timer and the quote
 *   being shown: a page handing over to the next page's loader causes no new quote and no new timer.
 * - The first quote of a visit to loading is chosen at random, not the one last shown (when there is a choice), and
 *   is ready before the loader renders, so a loader mounted by navigation never flashes the wrong quote first.
 * - Until `setCollection` is given the real quotes, the quote is the fallback; when the real ones arrive while a
 *   loader is showing the fallback, it moves to one of them at once.
 * - The server render and the first browser render both show the fallback (`getServerSnapshot`), so nothing differs
 *   between them; the random choice happens after mount.
 */
export function createQuoteRotator(options: { random?: () => number; scheduler?: Scheduler; intervalMs?: number; graceMs?: number } = {}) {
  const random = options.random ?? Math.random;
  const scheduler = options.scheduler ?? realScheduler;
  const intervalMs = options.intervalMs ?? ROTATE_EVERY_MS;
  const graceMs = options.graceMs ?? HANDOFF_GRACE_MS;

  let collection: string[] = [FALLBACK_QUOTE];
  let current = FALLBACK_QUOTE;
  /** Whether `current` was already chosen as the next visit's first quote (so acquiring does not choose again). */
  let openerReady = false;
  let holders = 0;
  let ticker: unknown = null;
  let stopper: unknown = null;
  const listeners = new Set<() => void>();

  function show(next: string) {
    if (next === current) return;
    current = next;
    listeners.forEach((listener) => listener());
  }

  function tick() {
    if (collection.length > 1) show(pickQuote(collection, current, random));
  }

  function stop() {
    stopper = null;
    if (holders > 0 || ticker === null) return;
    scheduler.clearInterval(ticker);
    ticker = null;
    // Choose the next visit's first quote now, so it is already there when a loader next renders.
    current = pickQuote(collection, current, random);
    openerReady = true;
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => current,
    getServerSnapshot: () => FALLBACK_QUOTE,

    /** A loader is on screen. Returns the function that says it has left; calling it twice does no harm. */
    acquire(): () => void {
      holders += 1;
      if (stopper !== null) {
        scheduler.clearTimeout(stopper);
        stopper = null;
      }
      if (ticker === null) {
        if (!openerReady) show(pickQuote(collection, current, random));
        openerReady = false;
        ticker = scheduler.setInterval(tick, intervalMs);
      }
      let released = false;
      return () => {
        if (released) return;
        released = true;
        holders -= 1;
        if (holders === 0 && ticker !== null && stopper === null) stopper = scheduler.setTimeout(stop, graceMs);
      };
    },

    /** The quotes to rotate through (an empty list means the fallback). The same list again changes nothing. */
    setCollection(texts: readonly string[]) {
      const next = texts.length > 0 ? [...texts] : [FALLBACK_QUOTE];
      if (next.length === collection.length && next.every((t, i) => t === collection[i])) return;
      collection = next;
      if (!collection.includes(current)) {
        show(pickQuote(collection, null, random));
        if (ticker === null) openerReady = true;
      }
    },

    /** For tests: how many loaders hold the rotator, and whether its timer is running. */
    inspect: () => ({ holders, running: ticker !== null, graceWaiting: stopper !== null, listeners: listeners.size }),
  };
}

export type QuoteRotator = ReturnType<typeof createQuoteRotator>;
