import type { Money } from "@/lib/money";
import type { QuotationTax } from "@/features/quotations/types";

/** The GST lines to show, in order: taxable amount, then CGST + SGST or IGST. Empty until a rate was applied. */
export function taxLines(tax?: QuotationTax): { label: string; value: Money }[] {
  if (!tax || tax.rate == null) return [];
  // Everything GST was charged on: the items after discounts and, on a newer quotation, the taxed charges too.
  const taxable = { ...tax.taxableAmount, amount: tax.taxableAmount.amount + (tax.taxableCharges?.amount ?? 0) };
  const lines = [{ label: "Taxable amount", value: taxable }];
  if (tax.intraState) {
    lines.push({ label: `CGST (${tax.rate / 2}%)`, value: tax.cgst }, { label: `SGST (${tax.rate / 2}%)`, value: tax.sgst });
  } else {
    lines.push({ label: `IGST (${tax.rate}%)`, value: tax.igst });
  }
  return lines;
}

export const POLICY_LABEL: Record<string, string> = {
  CANCELLATION: "Cancellation policy",
  DAMAGE: "Damage policy",
  DELIVERY: "Delivery policy",
  TERMS: "Terms and conditions",
};
