# Design System — "Field Notes"

BeenThere should feel like a well-edited travel journal kept by a city: warm paper,
confident serif headlines, honest photographs, and very little chrome. Photography
does the decorating; the interface stays quiet.

## Colour

One accent, borrowed from the red laterite earth of Ghanaian roads. Everything else
is warm neutral.

| Token | Value | Use |
|---|---|---|
| `paper` | `#F6F2EB` | Page background |
| `paper-sunk` | `#EDE7DC` | Image placeholders, sunken areas, skeletons |
| `paper-raised` | `#FFFDF9` | Sheets, inputs, popovers |
| `ink` | `#1D1B18` | Primary text (contrast 16.6:1 on paper) |
| `ink-soft` | `#4A453E` | Secondary text (9.1:1) |
| `ink-muted` | `#6B645B` | Metadata (5.3:1) — minimum for small text |
| `line` | `#DDD5C8` | Hairlines and dividers (1px only) |
| `laterite` | `#B0431B` | The accent: primary actions, links on hover, rating mark (5.1:1 on paper; white text on it 5.6:1) |
| `laterite-deep` | `#8E3413` | Pressed/hover state of accent |
| `laterite-wash` | `#F4E3D8` | Selected chips, subtle highlights |
| `moss` | `#3D6A47` | Success messages only |
| `danger` | `#A3292B` | Errors and destructive actions only |

No gradients except a single bottom-up ink scrim on photographs where text overlays
them (functional, for legibility).

## Typography

* **Newsreader** (variable serif, self-hosted via Fontsource) — place names,
  headlines, editorial numbers. Optical sizing on; weight 450–600; slight negative
  tracking at large sizes; italic for the wordmark and pull quotes.
* **Hanken Grotesk** (variable sans, self-hosted) — UI, body, metadata.

Scale (px): 12 · 13 · 15 (body) · 17 · 20 · 24 · 30 · 38 · 48 · 60. Line length is
capped at ~68ch for reading text. Metadata uses sentence case, never tracked
uppercase labels.

## Space, shape, depth

* 4 px base unit; section rhythm 48/64/96 px on desktop, 32/40 on mobile.
* Radii: 2 px (inputs, buttons), 4 px (photos), full only for filter chips and avatars.
* No card borders by default; grouping is done with space and hairlines.
* One shadow token, used only for floating layers (sheets, menus, map popups).

## Motion

150–220 ms, `cubic-bezier(.2,.7,.2,1)`. Photos fade in from their dominant colour;
pressed states scale to 0.98; the lightbox slides. Everything collapses to no motion
under `prefers-reduced-motion`.

## Layout

* **Mobile (primary):** single column, full-bleed photographs, sticky bottom
  navigation — Discover · Search · Contribute · Saved · Profile — with 44 px+ targets
  and safe-area padding.
* **Tablet:** two-column photo grids, bottom navigation retained.
* **Desktop (≥ 1024 px):** top bar with wordmark, inline search and the same five
  destinations; editorial asymmetric grids (a lead photograph beside a stacked list),
  location pages with a sticky facts column. Max content width 1240 px.

## Components (in `src/components/ui`)

`Button` (primary = laterite fill; secondary = ink outline; quiet = text),
`Field`/`Input`/`Textarea`/`Select` (label always visible, error text below),
`Chip`, `Photo` (srcset + dominant-colour placeholder + lazy), `Rating` (numeric
first: "4.6" + five small marks), `Avatar`, `Sheet`, `Skeleton`, `EmptyState`
(typographic, with a single next action), `Notice`. Place presentations:
`PlaceTile` (photo-led), `PlaceRow` (compact list), `PlaceLead` (editorial feature).

## Iconography

A small hand-drawn-feeling set of inline SVGs (1.6 px stroke) used only for
navigation and primary actions. No decorative icons beside headings, no emoji.

## Voice

Plain, warm, specific. "Been there? Add what you saw." not "Unlock amazing
experiences". Numbers are always real or absent; empty states say exactly what is
missing and how to help.

## Things we deliberately avoid

Purple/blue gradients, gradient text, glassmorphism, stacks of rounded cards,
three-column feature grids, badges on everything, heavy shadows, dashboard
layouts on consumer pages, untouched component-library styling.
