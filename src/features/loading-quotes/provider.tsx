"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { getLoadingQuotes, loadingQuoteKeys } from "./api";
import { QUOTES_STALE_MS, browserStorage, chooseCollection, readCachedQuotes, writeCachedQuotes } from "./logic";
import { quoteRotator } from "./store";

/**
 * Fetches the shop's active loading quotes once, in the background, and hands them to the shared rotator.
 *
 * It renders its children untouched and never waits for the fetch: a page loads the same with or without quotes, and
 * the loader shows the fallback quote until the real ones arrive. The server's list is kept in the browser for the
 * day it cannot be reached; an empty list from the server removes that copy, so quotes switched off in the back
 * office do not come back from an old one.
 */
export function LoadingQuotesProvider({ children }: { children: React.ReactNode }) {
  const { data, isError } = useQuery({
    queryKey: loadingQuoteKeys.all,
    queryFn: ({ signal }) => getLoadingQuotes(signal),
    staleTime: QUOTES_STALE_MS,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    const storage = browserStorage();
    if (data) {
      writeCachedQuotes(storage, data);
      quoteRotator.setCollection(chooseCollection({ fetched: data, failed: false, saved: null }).texts);
    } else if (isError) {
      quoteRotator.setCollection(chooseCollection({ fetched: undefined, failed: true, saved: readCachedQuotes(storage) }).texts);
    }
  }, [data, isError]);

  return <>{children}</>;
}
