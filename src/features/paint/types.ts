/** Paintable products (ADR-019): a product that can be repainted a colour of its own palette, for a charge per unit. */

export interface PaintChoice {
  colourId: number;
  name: string;
  /** Absent when no swatch was chosen: the colour shows by name. */
  hex?: string | null;
  repaintRate: number;
}

export interface PaintOptions {
  /** The colour the product's photos show. */
  displayColourId?: number | null;
  colours: PaintChoice[];
}

/** A line's colour and repaint charge, as the server worked it out: charge = rate × quantity, not per day. */
export interface LinePaint {
  colourId: number;
  colour: string;
  hex?: string | null;
  rate: number;
  amount: number;
  /** The colour plan the vendor made, "colourId:units,..."; absent until they plan it (every unit charged). */
  sources?: string | null;
}
