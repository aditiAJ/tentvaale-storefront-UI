"use client";

import { cn } from "@/lib/utils";
import { formatRupees } from "@/mock-data/seed";
import type { LinePaint, PaintChoice, PaintOptions } from "./types";

/** The words a customer is told wherever a repaint charge appears. */
export function repaintMessage(rate: number): string {
  return `Repaint charge may apply: ${formatRupees(rate)} per unit plus GST, only for units we need to repaint. Confirmed on your quotation.`;
}

/** Units of a colour that must be repainted for this many, and what that costs. */
export function repaintFor(choice: PaintChoice, quantity: number) {
  const ready = Math.min(choice.units, quantity);
  const toPaint = quantity - ready;
  return { ready, toPaint, charge: toPaint * choice.repaintRate };
}

/**
 * What a set as it stands would be charged for repaint: units of each product and colour beyond what is that colour
 * now. Charged once, not per day, and not discounted. The plan and the quotation work it out again on the server.
 */
export function setRepaint(rows: { productId: number; paint?: PaintOptions | null; colourId?: number | null; quantity: number }[]) {
  const asked = new Map<string, { choice: PaintChoice; quantity: number }>();
  for (const row of rows) {
    const choice = row.paint?.colours.find((c) => c.colourId === row.colourId);
    if (!choice) continue;
    const key = `${row.productId}:${choice.colourId}`;
    asked.set(key, { choice, quantity: (asked.get(key)?.quantity ?? 0) + row.quantity });
  }
  let units = 0;
  let charge = 0;
  for (const { choice, quantity } of asked.values()) {
    const need = repaintFor(choice, quantity);
    units += need.toPaint;
    charge += need.charge;
  }
  return { units, charge };
}

/** The picture of the colour chosen for an item, when the colour has one; else nothing, and the product's shows. */
export function colourImage(paint: PaintOptions | null | undefined, colourId: number | null | undefined): string | undefined {
  const choice = paint?.colours.find((c) => c.colourId === colourId);
  return choice?.imageUrl || choice?.thumbnailUrl || undefined;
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
  quantity,
  missing,
  compact,
  fixed,
}: {
  paint: PaintOptions;
  value: number | undefined;
  onChange?: (colourId: number) => void;
  /** The colour is not the customer's to change, as on an item of a bundle: only that colour is shown. */
  fixed?: boolean;
  /** How many are wanted: says how many are that colour already and what repainting the rest costs. */
  quantity: number;
  /** Set once the customer tried to go on without choosing. */
  missing?: boolean;
  compact?: boolean;
}) {
  const chosen = paint.colours.find((c) => c.colourId === value);
  const shown = paint.colours.find((c) => c.colourId === paint.displayColourId);
  const rate = Math.min(...paint.colours.map((c) => c.repaintRate));
  const need = chosen ? repaintFor(chosen, quantity) : null;
  return (
    <div className="flex flex-col gap-1.5">
      {fixed ? null : (
        <span className={cn("text-sm text-muted-foreground", compact && "text-xs")}>
          Colour{chosen ? <span className="text-foreground">: {chosen.name}</span> : null}
        </span>
      )}
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
        {(fixed ? paint.colours.filter((c) => c.colourId === value) : paint.colours).map((c) => {
          const on = c.colourId === value;
          return (
            <button
              key={c.colourId}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange?.(c.colourId)}
              disabled={fixed}
              className={cn(
                "press flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm transition-colors duration-200",
                compact && "px-2 py-1 text-xs",
                fixed && "cursor-default",
                on ? "border-primary bg-primary/10 text-primary" : "border-border text-foreground/80 hover:border-primary/50",
              )}
            >
              {c.thumbnailUrl || c.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- a tiny swatch from our own storage
                <img src={(c.thumbnailUrl || c.imageUrl) as string} alt="" className="size-5 shrink-0 rounded-full object-cover ring-1 ring-foreground/25" />
              ) : (
                <ColourDot hex={c.hex} />
              )}
              {c.name}
              {fixed ? null : <span className="text-xs text-muted-foreground tabular-nums">{c.units}</span>}
            </button>
          );
        })}
      </div>
      {missing && !chosen ? (
        <p className="text-xs text-destructive" role="alert">
          Choose a colour first.
        </p>
      ) : null}
      {chosen && need ? (
        <div className={cn("rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm", compact && "text-xs")} aria-live="polite">
          {need.toPaint === 0 ? (
            <p className="text-foreground">
              {need.ready} available in {chosen.name}. No repaint charge.
            </p>
          ) : (
            <>
              <p className="text-foreground">
                {need.ready} available in {chosen.name}, {need.toPaint} need{need.toPaint === 1 ? "s" : ""} repainting.
              </p>
              <p className="text-muted-foreground tabular-nums">
                {need.toPaint} × {formatRupees(chosen.repaintRate)} = <strong className="font-medium text-primary">{formatRupees(need.charge)} extra</strong>, plus GST
              </p>
            </>
          )}
        </div>
      ) : null}
      <p className="text-xs leading-5 text-muted-foreground">
        {chosen ? "Confirmed for your dates on the quotation." : repaintMessage(rate)}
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
  const planned = paint.sources != null || paint.ready != null;
  const repainted = paint.rate > 0 ? Math.round(Number(paint.amount) / Number(paint.rate)) : 0;
  return (
    <span className={cn("block text-xs text-muted-foreground", className)}>
      <span className="flex flex-wrap items-center gap-x-1.5">
        <ColourDot hex={paint.hex} className="size-3" />
        <span className="text-foreground">{paint.colour}</span>
        {amount && paint.amount > 0 ? <span>· Repaint charge {formatRupees(paint.amount)}</span> : null}
        {planned ? (
          <span>
            · {paint.ready != null ? `${paint.ready} available, ` : ""}
            {repainted === 0 ? "no repaint needed" : `${repainted} to repaint`}
          </span>
        ) : null}
      </span>
      {message ? (
        <span className="block leading-5">
          {planned ? "Charged only for the units we repaint into your colour." : repaintMessage(paint.rate)}
        </span>
      ) : null}
    </span>
  );
}
