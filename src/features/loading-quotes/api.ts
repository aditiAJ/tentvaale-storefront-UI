import { apiFetch } from "@/services/api-client";
import { sanitiseQuotes, type PublicQuote } from "./logic";

/**
 * The active loading quotes of the shop, as the back office manages them. Public. A reply that is not a list is
 * treated as a failure (so the saved copy is used), while a list with some unusable entries just loses those.
 */
export async function getLoadingQuotes(signal?: AbortSignal): Promise<PublicQuote[]> {
  const raw = await apiFetch<unknown>("/storefront/loading-quotes", { signal });
  if (!Array.isArray(raw)) throw new Error("Unexpected loading quotes reply");
  return sanitiseQuotes(raw);
}

export const loadingQuoteKeys = { all: ["loading-quotes"] as const };
