# Bundled fonts

Latin-subset woff2 files, loaded in `../layout.tsx` with `next/font/local` so the app never has to download fonts from
Google while it compiles. All five families are licensed under the SIL Open Font License 1.1.

| File | Family | Weights |
|---|---|---|
| geist-latin.woff2 | Geist | 100-900 (variable) |
| geist-mono-latin.woff2 | Geist Mono | 100-900 (variable) |
| playfair-display-latin.woff2 | Playfair Display | 400-500 |
| manrope-latin.woff2 | Manrope | 500-700 |
| inter-latin.woff2 | Inter | 400-500 |

Taken from Google Fonts (`fonts.googleapis.com/css2`, the `latin` block) on 2026-12-22. To add a weight, widen the weight
range in `layout.tsx` and download a file that covers it.
