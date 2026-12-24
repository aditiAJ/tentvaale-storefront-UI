import type { CustomerQuotation, QuotationStage } from "@/features/quotations/types";
import { apiFetch } from "@/services/api-client";
import type { DocFunction, QuotationDoc } from "./QuotationDocument";
import { describeContents } from "../setContents";
import { repaintMessage } from "@/features/paint/Paint";
import { formatRupees } from "@/mock-data/seed";
import { loadImageData, loadMarkData, loadQrCodes } from "./pdfAssets";

const amount = (money: { amount: number | string } | null | undefined) => Number(money?.amount ?? 0);

const RATE_FROM_WIRE = { QTY: "Qty", RFT: "RFt", SQFT: "SqFt" } as const;

/** "Round Table (Red)" is the product "Round Table" in the variant "Red". */
function splitName(name: string): [string, string | null] {
  const match = /^(.*) \((.+)\)$/.exec(name);
  return match ? [match[1], match[2]] : [name, null];
}

function statusOf(stage: QuotationStage): { status: string; note: string } {
  switch (stage) {
    case "ACCEPTED":
    case "ORDERED":
      return { status: "CONFIRMED", note: "Accepted" };
    case "REJECTED":
    case "CLOSED":
      return { status: "CLOSED", note: "Not going ahead" };
    case "EXPIRED":
      return { status: "EXPIRED", note: "Validity has passed" };
    default:
      return { status: "ESTIMATE", note: "Pending Confirmation" };
  }
}

/**
 * Everything the quotation document prints, from the quotation the customer was sent: the lines grouped by function
 * and category, the totals as the backend worked them out (nothing is calculated here), and the logo,
 * pictures and QR codes loaded as data. Anything that cannot be loaded is simply left out.
 */
export async function buildQuotationDoc(
  q: CustomerQuotation,
  customer: { name: string; email: string | null; phone?: string | null },
): Promise<QuotationDoc> {
  const groups = new Map<string, DocFunction>();
  for (const line of q.lines) {
    const key = line.functionName ? `${line.functionName}|${line.functionDate ?? ""}` : "";
    let group = groups.get(key);
    if (!group) {
      // A quotation with no functions is one event: it takes the quotation's own date and venue.
      group = line.functionName
        ? { name: line.functionName, date: line.functionDate ?? null, startTime: line.functionStartTime ?? null, venue: line.functionVenue ?? null, lines: [] }
        : { name: "Your Event", date: q.eventDate ?? null, startTime: null, venue: q.venue ?? null, lines: [] };
      groups.set(key, group);
    }
    const [name, variant] = splitName(line.productName);
    group.lines.push({
      name,
      variant,
      remark: line.remark ?? null,
      paint: line.paint
        ? `Colour: ${line.paint.colour} (${formatRupees(line.paint.amount)} on this line). ${line.paint.sources != null ? "Charged only for the units we repaint into your colour." : repaintMessage(line.paint.rate)}`
        : null,
      contents: line.contents ? describeContents(line.contents) : null,
      section: line.bundleSection ?? null,
      quantity: line.quantity,
      rateType: line.rateType ? RATE_FROM_WIRE[line.rateType] : null,
      days: line.rentalDays,
      rate: amount(line.unitRatePerDay),
      amount: amount(line.lineTotal),
      category: line.categoryName ?? "Items",
      image: line.imageUrl ?? null,
    });
  }

  const company = q.company;
  const urls = [...new Set(q.lines.map((l) => l.imageUrl).filter((u): u is string => Boolean(u)))];
  const [logo, pictures] = await Promise.all([
    loadMarkData(company?.logoUrl),
    Promise.all(urls.map(async (url) => [url, await loadImageData(url)] as const)),
  ]);
  const images: Record<string, string> = {};
  for (const [url, data] of pictures) if (data) images[url] = data;

  // The policies in force now (the latest version of each), so an edit in Settings shows on the very next download.
  // A policy that cannot be read is left out.
  const policyTexts = (
    await Promise.all(
      (q.policies ?? []).map(async (ref) => {
        try {
          const found = await apiFetch<{ title: string; version: number; body: string }>(`storefront/policies/${ref.kind}`);
          return found.body.trim() ? { title: found.title, version: found.version, body: found.body } : null;
        } catch {
          return null;
        }
      }),
    )
  ).filter((p): p is { title: string; version: number; body: string } => p !== null);

  const name = company?.name ?? "Tentvaale";
  const qr = await loadQrCodes({ name, upiId: company?.upiId ?? null, phone: company?.primaryPhone ?? null });
  const tax = q.tax && q.tax.rate != null ? q.tax : null;
  const waived = q.depositWaiver?.waived ?? false;
  const { status, note } = statusOf(q.stage);

  return {
    number: q.quotationNumber,
    issuedOn: q.sentAt?.slice(0, 10) ?? null,
    validUntil: q.validUntil ?? null,
    status,
    statusNote: note,
    customerName: customer.name,
    // The contact on the document: the email, or the mobile number for an account that has none.
    customerEmail: customer.email ?? customer.phone ?? null,
    eventDate: q.eventDate ?? null,
    venue: q.venue ?? null,
    functions: [...groups.values()],
    subtotal: q.subtotalAmount ? amount(q.subtotalAmount) : null,
    bundleDiscounts: (q.bundleDiscounts ?? []).map((d) => ({ label: `${d.name} (${d.percent}% off)`, amount: amount(d.amount) })),
    discount: amount(q.discountAmount),
    discountLabel: q.discountPercent != null ? `Discount (${q.discountPercent}%)` : "Discount",
    repaint: q.repaintAmount ? amount(q.repaintAmount) : 0,
    roundOff: q.roundOffAmount ? amount(q.roundOffAmount) : 0,
    // Everything GST was charged on: the items after discounts and, on a quotation made under the current rule, the charges.
    taxable: tax ? amount(tax.taxableAmount) + amount(tax.taxableCharges) : null,
    chargesTaxed: Boolean(tax?.chargesTaxed),
    taxes: !tax
      ? []
      : tax.intraState
        ? [
            { label: `CGST (${(tax.rate ?? 0) / 2}%)`, amount: amount(tax.cgst) },
            { label: `SGST (${(tax.rate ?? 0) / 2}%)`, amount: amount(tax.sgst) },
          ]
        : [{ label: `IGST (${tax.rate ?? 0}%)`, amount: amount(tax.igst) }],
    delivery: amount(q.deliveryCharge),
    transportation: amount(q.transportationCharge),
    installation: amount(q.installationCharge),
    total: amount(q.totalAmount),
    deposit: {
      label: waived ? "Security deposit (waived)" : "Refundable security deposit (not taxed)",
      amount: waived ? amount(q.depositWaiver?.amount) : amount(q.securityDeposit),
    },
    policies: policyTexts.map((p) => p.title),
    policyTexts,
    company: {
      name,
      address: [company?.addressLine, company?.city, company?.state, company?.postalCode].filter(Boolean).join(", ") || null,
      gstin: company?.gstin ?? null,
      pan: company?.pan ?? null,
      phone: company?.primaryPhone ?? null,
      email: company?.publicEmail ?? null,
      website: company?.websiteUrl ?? null,
      bankName: company?.bankName ?? null,
      bankAccount: company?.bankAccount ?? null,
      bankIfsc: company?.bankIfsc ?? null,
      upiId: company?.upiId ?? null,
      logo,
    },
    images,
    picturesMissing: urls.length - Object.keys(images).length,
    qr,
  };
}
