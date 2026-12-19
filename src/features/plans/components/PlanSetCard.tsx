"use client";

import { AlertTriangle, MoreHorizontal, MoveRight, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NumberStepper } from "@/components/number-stepper";
import { ProductThumb } from "@/components/product-thumb";
import { RepaintLine } from "@/features/paint/Paint";
import { formatRupees } from "@/mock-data/seed";
import { lineQuantity, type BoardItem, type BoardProduct } from "../board";
import { setPrice } from "../sets";
import type { PlanBundle } from "../types";

/** "for 1 day", "for 3 days": what a plan price covers. */
export const daysLabel = (days: number) => `for ${days} ${days === 1 ? "day" : "days"}`;

/** A function the sets can be put on; id null is the whole event. */
export interface SetFunction {
  id: string | null;
  name: string;
}

/**
 * The names and quantities of what a group of sets holds, and what the sets come to for all their days. A set that cannot be
 * sold as it stands has no price: pricing what is left of it would offer it without the missing item.
 */
export function readSet(group: PlanBundle, lines: BoardItem[], productById: Map<string, BoardProduct>) {
  const contents = lines.map((line) => {
    const product = productById.get(line.productId);
    const unit = line.dimensions ? ` ${product?.rateType === "SqFt" ? "sq ft" : "ft"} ×` : " ×";
    return { id: line.id, text: `${lineQuantity(line)}${unit} ${product?.name ?? "Item"}`, rate: group.unavailableReason ? 0 : (product?.basePrice ?? 0), quantity: lineQuantity(line), days: line.days, paint: group.unavailableReason ? null : line.paint };
  });
  // A set's lines are always rented for the same days.
  // Repaint is charged on top of the set's price, never discounted.
  const repaint = contents.reduce((sum, line) => sum + (line.paint?.amount ?? 0), 0);
  return { contents, price: setPrice(contents, group.discountPercent), repaint, days: lines[0]?.days ?? 1 };
}

/**
 * A Mini Bundle on a plan: one entry, however many products it is made of. It shows what is inside by name and
 * quantity, without a price for each, and everything done to it is done to the whole group.
 */
export function PlanSetCard({
  group,
  lines,
  productById,
  functions,
  editable,
  onSets,
  onFunctions,
  onRemove,
}: {
  group: PlanBundle;
  /** Its lines on the plan. */
  lines: BoardItem[];
  productById: Map<string, BoardProduct>;
  /** The plan's functions, then the whole event. */
  functions: SetFunction[];
  editable: boolean;
  onSets: (sets: number) => void;
  onFunctions: (subEventIds: string[]) => Promise<unknown>;
  onRemove: () => Promise<unknown>;
}) {
  const { contents, price, repaint, days } = readSet(group, lines, productById);
  const sets = group.sets ?? 1;
  const serving = lines[0]?.subEventIds ?? [];
  const real = functions.filter((f): f is { id: string; name: string } => f.id !== null);
  const alsoUse = serving.length > 0 ? real.filter((f) => !serving.includes(f.id)) : [];
  const stopUsing = serving.length > 1 ? real.filter((f) => serving.includes(f.id)) : [];
  const moveTo = functions.filter((f) => (f.id === null ? serving.length > 0 : !(serving.length === 1 && serving[0] === f.id)));

  async function change(ids: string[], done: string) {
    if (await onFunctions(ids)) toast.success(done);
  }

  return (
    <li className="flex flex-col gap-3 p-3" data-testid="plan-set">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 md:grid-cols-[minmax(0,1fr)_130px_120px_36px] md:gap-4">
        <span className="flex min-w-0 items-center gap-3">
          <ProductThumb imageUrl={group.imageUrl} alt={group.name} className="size-12 shrink-0" />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-sm font-medium text-foreground">{group.name}</span>
            <span className="truncate text-xs text-muted-foreground">
              Set of {lines.length} item{lines.length === 1 ? "" : "s"}
              {group.discountPercent > 0 ? ` · ${group.discountPercent}% off` : ""}
            </span>
          </span>
        </span>
        <span className="order-3 flex items-center gap-2 text-xs text-muted-foreground md:order-none">
          <NumberStepper
            size="sm"
            aria-label={`${group.name} sets`}
            value={sets}
            // Never below what is there: lowering it is the customer's choice, not the control's.
            max={group.maxSets !== undefined ? Math.max(group.maxSets, sets) : undefined}
            onChange={(value) => {
              if (value !== sets) onSets(value);
            }}
          />
          {sets === 1 ? "set" : "sets"}
        </span>
        <span className="order-4 flex flex-col text-right md:order-none">
          {group.unavailableReason ? (
            <span className="text-sm text-muted-foreground">Not priced</span>
          ) : (
            <>
              {price.saving > 0 && <span className="text-xs text-muted-foreground line-through">{formatRupees(price.total)}</span>}
              <span className="font-serif text-lg text-primary">{formatRupees(price.discounted)}</span>
              <span className="text-[11px] text-muted-foreground">{daysLabel(days)}</span>
              {repaint > 0 ? <span className="text-[11px] text-muted-foreground">+ {formatRupees(repaint)} repaint</span> : null}
            </>
          )}
        </span>
        <span className="justify-self-end">
          {editable && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    aria-label={`More actions for ${group.name}`}
                  >
                    <MoreHorizontal className="size-4" />
                  </button>
                }
              />
              <DropdownMenuContent align="end" className="w-52">
                {(alsoUse.length > 0 || stopUsing.length > 0) && (
                  <>
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>Used in</DropdownMenuLabel>
                      {alsoUse.map((f) => (
                        <DropdownMenuItem key={`add-${f.id}`} onClick={() => change([...serving, f.id], `${group.name} also used in ${f.name}`)}>
                          <Plus className="size-4" /> Also use in {f.name}
                        </DropdownMenuItem>
                      ))}
                      {stopUsing.map((f) => (
                        <DropdownMenuItem
                          key={`stop-${f.id}`}
                          onClick={() => change(serving.filter((id) => id !== f.id), `${group.name} no longer used in ${f.name}`)}
                        >
                          <X className="size-4" /> Stop using in {f.name}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                  </>
                )}
                {moveTo.length > 0 && (
                  <>
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>Move whole set to</DropdownMenuLabel>
                      {moveTo.map((f) => (
                        <DropdownMenuItem key={f.id ?? "general"} onClick={() => change(f.id ? [f.id] : [], `Moved ${group.name} to ${f.name}`)}>
                          <MoveRight className="size-4" /> {f.name}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem
                  variant="destructive"
                  onClick={async () => {
                    if (await onRemove()) toast.success(`Removed ${group.name}`);
                  }}
                >
                  <Trash2 className="size-4" /> Remove whole set
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </span>
      </div>

      <ul className="ml-15 flex flex-col gap-0.5 border-l border-border pl-3 text-xs text-muted-foreground" aria-label={`In ${group.name}`}>
        {contents.map((line) => (
          <li key={line.id}>
            {line.text}
            {line.paint ? <RepaintLine paint={line.paint} message={false} /> : null}
          </li>
        ))}
      </ul>

      {group.unavailableReason && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-foreground">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
          {group.unavailableReason}. You can reduce or remove it.
        </p>
      )}
    </li>
  );
}
