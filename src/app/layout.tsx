import type { Metadata } from "next";
import localFont from "next/font/local";
import { Providers } from "@/components/providers";
import { SiteChrome } from "@/layouts/site-chrome";
import "./globals.css";

// The fonts are files inside the project (src/app/fonts, latin subset, SIL Open Font License) and not downloaded from
// Google while the app compiles: with next/font/google, a failed download made `next dev` / `next build` stop with
// "Can't resolve '@vercel/turbopack-next/internal/font/google/font'". The CSS variable names are unchanged, so nothing
// that uses them has to change.
const geistSans = localFont({
  variable: "--font-geist-sans",
  src: [{ path: "./fonts/geist-latin.woff2", weight: "100 900", style: "normal" }],
});

const geistMono = localFont({
  variable: "--font-geist-mono",
  src: [{ path: "./fonts/geist-mono-latin.woff2", weight: "100 900", style: "normal" }],
  adjustFontFallback: false,
});

// Tentvaale brand type system (src/styles/tentvaale-tokens.css) — Playfair Display
// for headlines/money, Manrope for UI/labels/buttons, Inter for body copy.
const playfairDisplay = localFont({
  variable: "--font-playfair",
  src: [{ path: "./fonts/playfair-display-latin.woff2", weight: "400 500", style: "normal" }],
  adjustFontFallback: "Times New Roman",
});

const manrope = localFont({
  variable: "--font-manrope",
  src: [{ path: "./fonts/manrope-latin.woff2", weight: "500 700", style: "normal" }],
});

const interBrand = localFont({
  variable: "--font-inter-brand",
  src: [{ path: "./fonts/inter-latin.woff2", weight: "400 500", style: "normal" }],
});

export const metadata: Metadata = {
  title: {
    default: "Tentvaale | Best Luxury Event Decor Rentals",
    template: "%s | Tentvaale",
  },
  description:
    "Tentvaale is best-known name in luxury event decor — rent furniture, antique props and styled collections across every category, for events large and small. Plan your experience, build your inventory, and get a quotation online.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      // globals.css sets scroll-behavior: smooth for in-page anchors. This
      // attribute tells Next 16 to suspend it during route changes, otherwise
      // the jump to the top of a new page plays as a visible upward scroll.
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${playfairDisplay.variable} ${manrope.variable} ${interBrand.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>
          <SiteChrome>{children}</SiteChrome>
        </Providers>
      </body>
    </html>
  );
}
