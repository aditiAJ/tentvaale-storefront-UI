"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** An area item (per sq ft) as the two sides typed, kept as text so a half-typed "12." stays as typed. */
export interface Sides {
  length: string;
  width: string;
}

export const NO_SIDES: Sides = { length: "", width: "" };

/** Whole square feet from the two sides; undefined until both are given. Worked in hundredths, as the server does. */
export function areaOf({ length, width }: Sides): number | undefined {
  const area = Math.round((Math.round(Number(length) * 100) * Math.round(Number(width) * 100)) / 10000);
  return area >= 1 ? area : undefined;
}

/** What to send with an item: the sides, only while they still make its area. */
export function sidesFields(sides: Sides, area: number): { lengthFt?: number; widthFt?: number } {
  return areaOf(sides) === area ? { lengthFt: Number(sides.length), widthFt: Number(sides.width) } : {};
}

const SIDE = /^\d{0,5}(\.\d{0,2})?$/;

/** Length × width in feet. */
export function AreaSides({ value, onChange, small }: { value: Sides; onChange: (next: Sides) => void; small?: boolean }) {
  const box = (key: keyof Sides, label: string) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-muted-foreground">
      <span className={cn(small && "sr-only")}>{label} (ft)</span>
      <Input
        inputMode="decimal"
        value={value[key]}
        placeholder={small ? label : "0"}
        onChange={(event) => {
          if (SIDE.test(event.target.value)) onChange({ ...value, [key]: event.target.value });
        }}
        className={cn("tabular-nums text-foreground", small && "h-8 w-16 px-2 text-xs")}
      />
    </label>
  );
  return (
    <div className="flex items-end gap-2">
      {box("length", "Length")}
      <span className="pb-1.5 text-muted-foreground">×</span>
      {box("width", "Width")}
    </div>
  );
}

/** The sides of an item already on a plan: saved when the customer leaves the two boxes. */
export function SavedSides({
  saved,
  max,
  onSave,
}: {
  saved?: { length: number; width: number };
  max?: number;
  onSave: (area: number, sides: { lengthFt: number; widthFt: number }) => void;
}) {
  const [sides, setSides] = useState<Sides>(saved ? { length: String(saved.length), width: String(saved.width) } : NO_SIDES);
  const area = areaOf(sides);
  const tooBig = max !== undefined && area !== undefined && area > max;

  const save = () => {
    if (area === undefined || tooBig) return;
    const next = { lengthFt: Number(sides.length), widthFt: Number(sides.width) };
    if (next.lengthFt !== saved?.length || next.widthFt !== saved?.width) onSave(area, next);
  };

  return (
    <div
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) save();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") save();
      }}
    >
      <AreaSides small value={sides} onChange={setSides} />
      {tooBig ? <p className="mt-1 text-[11px] text-destructive">Most is {max} sq ft</p> : null}
    </div>
  );
}
