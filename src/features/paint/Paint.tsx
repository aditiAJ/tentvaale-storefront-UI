"use client";

import { cn } from "@/lib/utils";
import { formatRupees } from "@/mock-data/seed";
import type { LinePaint, PaintOptions } from "./types";

/** The words a customer is told wherever a repaint charge appears. */
export function repaintMessage(rate: number): string {
  return `Repaint charge may apply: ${formatRupees(rate)} per unit, only for units we need to repaint. Confirmed on your quotation.`;
}

export function ColourDot({ hex, className }: { hex?: string | null; className?: string }) {
  // No swatch chosen for this colour: nothing is drawn, its name says it.
  return hex ? (
    <span className={cn("inline-block size-3.5 shrink-0 rounded-full ring-1 ring-foreground/25 ring-inset", className)} style={{ backgroundColor: hex }} aria-hidden />
  ) : null;
}

/** The colours a paintable product can be had in. Nothing is chosen for the customer: they must pick. */
export function ColourPicker({
  paint,
  value,
  onChange,
  missing,
  compact,
}: {
  paint: PaintOptions;
  value: number | undefined;
  onChange: (colourId: number) => void;
  /** Set once the customer tried to go on without choosing. */
  missing?: boolean;
  compact?: boolean;
}) {
  const chosen = paint.colours.find((c) => c.colourId === value);
  const shown = paint.colours.find((c) => c.colourId === paint.displayColourId);
  const rate = chosen?.repaintRate ?? Math.min(...paint.colours.map((c) => c.repaintRate));
  return (
    <div className="flex flex-col gap-1.5">
      <span className={cn("text-sm text-muted-foreground", compact && "text-xs")}>
        Colour{chosen ? <span className="text-foreground">: {chosen.name}</span> : null}
      </span>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
        {paint.colours.map((c) => {
          const on = c.colourId === value;
          return (
            <button
              key={c.colourId}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(c.colourId)}
              className={cn(
                "press flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm transition-colors duration-200",
                compact && "px-2 py-1 text-xs",
                on ? "border-primary bg-primary/10 text-primary" : "border-border text-foreground/80 hover:border-primary/50",
              )}
            >
              <ColourDot hex={c.hex} />
              {c.name}
            </button>
          );
        })}
      </div>
      {missing && !chosen ? (
        <p className="text-xs text-destructive" role="alert">
          Choose a colour first.
        </p>
      ) : null}
      <p className="text-xs leading-5 text-muted-foreground">
        {repaintMessage(rate)}
        {!compact && shown ? ` The photos show ${shown.name}.` : ""}
      </p>
    </div>
  );
}

/** Under a line on a plan, quotation or order: its colour, its repaint charge as its own figure, and the waiver. */
export function RepaintLine({
  paint,
  className,
  message = true,
  amount = true,
}: {
  paint: LinePaint;
  className?: string;
  message?: boolean;
  /** Off where the line's price column already shows the charge. */
  amount?: boolean;
}) {
  // Once the vendor has planned the colours, the charge is for the units they repaint, not every unit.
  const planned = paint.sources != null;
  const repainted = paint.rate > 0 ? Math.round(Number(paint.amount) / Number(paint.rate)) : 0;
  return (
    <span className={cn("block text-xs text-muted-foreground", className)}>
      <span className="flex flex-wrap items-center gap-x-1.5">
        <ColourDot hex={paint.hex} className="size-3" />
        <span className="text-foreground">{paint.colour}</span>
        {amount ? <span>· Repaint charge {formatRupees(paint.amount)}</span> : null}
        {planned ? <span>· {repainted} to repaint</span> : null}
      </span>
      {message ? (
        <span className="block leading-5">
          {planned ? "Charged only for the units we repaint into your colour." : repaintMessage(paint.rate)}
        </span>
      ) : null}
    </span>
  );
}
