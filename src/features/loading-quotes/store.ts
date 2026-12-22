"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createQuoteRotator } from "./logic";

/** The one rotator for the whole Storefront: every loader on screen shares its quote and its single timer. */
export const quoteRotator = createQuoteRotator();

/**
 * The quote a loader shows. Mounting a loader holds the shared timer; unmounting lets go of it. The server render and
 * the first browser render both return the fallback quote, so there is nothing to mismatch; the random choice is
 * made after mount.
 */
export function useLoaderQuote(): string {
  useEffect(() => quoteRotator.acquire(), []);
  return useSyncExternalStore(quoteRotator.subscribe, quoteRotator.getSnapshot, quoteRotator.getServerSnapshot);
}
