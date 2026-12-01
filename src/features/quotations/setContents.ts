/**
 * What a Mini Bundle's one row holds, as the customer reads it: names and quantities, never a part's price. The backend
 * sends such a set as a single line; this only words it.
 */
export interface SetContent {
  name: string;
  /** For all the sets on the line, counted as `rateType` says. */
  quantity: number;
  rateType?: "QTY" | "RFT" | "SQFT" | null;
}

const contentText = ({ name, quantity, rateType }: SetContent) =>
  rateType === "SQFT" ? `${quantity} sq ft ${name}` : rateType === "RFT" ? `${quantity} running ft ${name}` : `${quantity} × ${name}`;

/** "8 × Golden Pillar, 2 × Stage" */
export const describeContents = (contents: SetContent[]) => contents.map(contentText).join(", ");

export const setsLabel = (sets: number) => `${sets} ${sets === 1 ? "set" : "sets"}`;
