"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { quoteIssues, type BoardPlan } from "@/features/plans/board";

/**
 * "Submit for Quotation", always clickable. A plan that is ready goes to the review page; one that is not shows what is
 * missing, each with a way to put it right. `onFix` opens a function's form on the spot (the plan page); without it the
 * link goes to the plan page, which opens the form from `?fix=`.
 */
export function SubmitQuoteButton({
  plan,
  planId,
  onFix,
  children = "Submit for Quotation",
  ...button
}: {
  plan: BoardPlan;
  planId: string;
  onFix?: (fix: string) => void;
  children?: ReactNode;
} & Pick<ComponentProps<typeof Button>, "className" | "size">) {
  const [open, setOpen] = useState(false);
  const issues = quoteIssues(plan);

  if (issues.length === 0) {
    return <Button {...button} nativeButton={false} render={<Link href={`/plans/${planId}/submit`}>{children}</Link>} />;
  }

  return (
    <>
      <Button {...button} onClick={() => setOpen(true)}>
        {children}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Almost there</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Before we can prepare your quotation:</p>
          <ul className="space-y-2">
            {issues.map((issue) => (
              <li key={issue.key} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                <span className="min-w-0 text-sm text-foreground">{issue.text}</span>
                {issue.fix === undefined ? null : onFix ? (
                  <Button
                    size="sm"
                    className="shrink-0"
                    onClick={() => {
                      setOpen(false);
                      onFix(issue.fix!);
                    }}
                  >
                    Add details
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    className="shrink-0"
                    nativeButton={false}
                    render={<Link href={`/plans/${planId}?fix=${encodeURIComponent(issue.fix)}`}>Add details</Link>}
                  />
                )}
              </li>
            ))}
          </ul>
          {!onFix && issues.every((issue) => issue.fix === undefined) ? (
            <Button variant="outline" nativeButton={false} render={<Link href={`/plans/${planId}`}>Go to the plan</Link>} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
