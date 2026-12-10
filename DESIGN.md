# BeenThere design system

This file is the source of truth for how BeenThere looks and behaves. Tokens live in
`src/app/globals.css` (`@theme`); shared components live in `src/components/ui`,
`src/components/layout`, `src/components/place` and `src/components/post`. Change a decision
here first, then in the tokens, then in components. Pages should not invent new values.

## 1. Philosophy

**Real places. Real people. Real experiences.**

BeenThere should feel like a contemporary lifestyle publication that happens to be a social
discovery app: photography first, quiet type, generous space, and honest data. It is not a
directory, a corporate site or a dashboard.

- **The product is the homepage.** Search and real content are above the fold, not marketing.
- **Photographs carry the colour.** The interface is neutral so community photos stand out.
  No overlays, gradients, filters or type on top of photos.
- **Typography and spacing do the structuring.** Prefer whitespace and hairline dividers over
  boxes and cards. Containers appear only when something is grouped or floats.
- **Honesty is a design rule.** Every number is real activity (trending, helpful, spend). Nothing
  is decorative: no fake counters, no fake engagement, no buttons that do nothing.
- **Varied rhythm.** Sections alternate between an editorial feature, horizontal rows, masonry,
  lists and boards, so the page never repeats the same block.

### Visual formula and references

| Reference | What we took | Accessed? |
| --- | --- | --- |
| Here & Away (Duo Studio case study) | Premium editorial pacing, restrained type, photography as the hero | **No.** duo-studio.co did not resolve from this environment; direction is from the brief's description only |
| Unsplash | Creator attribution under each photo (small avatar and name), bookmark as a quiet icon action, category row under the header, masonry of natural proportions | Yes (unsplash.com home page, text content only; no CSS or layout could be inspected) |
| Airbnb | Place profile structure: large photo plus four, "view all photos", facts and actions beside the title, map and details in a side column | **No.** airbnb.com did not resolve here; based on general product knowledge |
| Corner | Social discovery: people's saved places and lists as the unit of discovery | **No.** corner.inc did not resolve here |
| Are.na, Pinterest | Boards (collections) with a cover arrangement, name and count | Are.na: **no**. Pinterest: fetched but returned no usable content |
| The Modern House | Editorial whitespace, calm sans-serif type | **No.** did not resolve here |
| Mapstr | Map with a list sheet and a selected-place preview | **No.** did not resolve here |
| mobbin, refero, land-book, godly, minimal.gallery, awwwards | Not fetched (galleries need a logged-in, rendered browser) | **No** |

Nothing was cloned. Where a reference could not be opened, the decision is described from the
brief and general knowledge, not from inspecting the site.

## 2. Colour

| Token | Value | Use |
| --- | --- | --- |
| `canvas` | `#FFFFFF` | Page background (plain white, by request; the brief's `#FAF9F6` was replaced) |
| `surface` | `#FFFFFF` | Inputs, sheets, dialogs, raised controls. Same value as canvas, so raised things are separated by `line` borders or `shadow-float`, never by fill alone |
| `sunken` | `#F1F0EB` | Photo placeholders, skeletons, hover wash, quiet panels |
| `ink` | `#191919` | Text, primary buttons, active states |
| `ink-soft` | `#3B3B38` | Long-form body copy (reviews, descriptions) |
| `ink-muted` | `#6B6B67` | Secondary text, metadata |
| `line` | `#E5E5E0` | Dividers, chip and card outlines |
| `line-strong` | `#8F8F8A` | Form control borders |
| `accent` | `#315C45` | Sparingly: Contribute, saved/helpful "on" state, focus ring, link hover |
| `accent-deep` / `accent-wash` | `#244634` / `#E7EEE9` | Accent hover; saved button fill, success notice |
| `danger` | `#A3292B` | Errors and destructive actions |
| `warning` | `#8A5A0B` | Needs-attention notices |
| `night` | `#111110` | Fullscreen photo viewer |

**Contrast adjustments.** The brief's secondary text colour `#73736F` measures about 4.7:1 on
white and less on the warm `sunken` panels, which is borderline for 13px metadata, so
`ink-muted` is darkened to `#6B6B67` (about 5.3:1 on white, 4.7:1 on `sunken`). The brief's border `#E5E5E0` is kept for dividers, but form controls use
`line-strong` `#8F8F8A` (3.2:1 against white) to meet WCAG 1.4.11. The accent `#315C45` is
about 7.6:1 on canvas, and white on accent is about 7.8:1.

Rules: accent never fills large areas. No gradients, no coloured card borders, no glass effects.

## 3. Typography

One family: **Geist** (variable, self-hosted via `@fontsource-variable/geist`, OFL). No serif,
no italics for emphasis, no second display face.

| Class | Size | Weight / tracking | Use |
| --- | --- | --- | --- |
| `display-xl` | clamp(36px, 5.2vw, 60px) / 1.02 | 600 / -0.04em | Home intro, collection titles, auth |
| `display-lg` | clamp(28px, 3.6vw, 40px) / 1.08 | 600 / -0.032em | Page titles, place name |
| `display-md` | clamp(20px, 2.2vw, 26px) / 1.18 | 600 / -0.024em | Section headings |
| `display-sm` | 17px / 1.3 | 600 / -0.012em | Sub-sections, dialog titles |
| card title | 15px | 600 / -0.01em | Place and feed card names |
| body | 16px / 1.55 | 400 | Default |
| `text-sm` | 14px / 1.45 | 400–500 | Controls, lists |
| `meta` | 13px / 1.4 | 400, `ink-muted` | Category · area, dates, counts |
| `text-2xs` | 12px | 500 | Rare labels (photo counter) |

Inputs are 16px on phones to prevent iOS zoom, 14px from md up. Numbers that line up use
`tabular`. Headings use `text-wrap: balance`, paragraphs `pretty`.

## 4. Spacing, grids and containers

Scale (px): **4, 8, 12, 16, 24, 32, 48, 64, 96** (Tailwind steps 1, 2, 3, 4, 6, 8, 12, 16, 24).
Section rhythm on the homepage is 80px (`mb-20`); inside a section, 24px between heading and
content; cards in a grid use 20px column and 32px row gaps (12px columns on phones).

- `.wrap`: max 1440px, gutters 20 / 32 / 48px (mobile / md / xl).
- `.wrap-narrow`: max 720px for reading pages (docs, contribute, errors).
- Grids: place cards 2 → 3 → 4 columns (5 for "Recently discovered" at lg); feed masonry
  1 → 2 → 3 columns; photo masonry 2 → 3 → 4 columns.
- Place profile: main column plus a 352px facts column (sticky from lg).

## 5. Breakpoints

375 (`xs`), 640 (`sm`), 768 (`md`), 1024 (`lg`), 1280 (`xl`), 1536 (`2xl`). Mobile-first. The
desktop header and split map view start at `lg`; below it the bottom navigation is shown.

## 6. Shape and elevation

- Radii: controls **8px** (`rounded-control`), photos **10px** (`rounded-photo`), sheets,
  dialogs and grouped containers **14px** (`rounded-panel`). Small thumbnails use 6–8px.
  Avatars are circles. Pills are not used for chips; chips are controls and use 8px.
- Shadows: none at rest. `shadow-float` only for things above content (suggestions, map
  preview card, floating map buttons, "View all photos"); `shadow-sheet` for bottom sheets.

## 7. Components

**Buttons** (`ui/button.tsx`). Heights 36 / 44 / 48. `primary` solid ink (one per view),
`secondary` outlined on surface, `quiet` text with a sunken hover, `accent` only for
contributing, `danger` for destructive confirmation. Hover changes the fill (not just opacity);
press scales to 0.97; disabled lowers contrast and shows `not-allowed`. Pending buttons show a
spinner and `aria-busy`.

**Forms** (`ui/field.tsx`). Label above, hint below the label, error below the control in
`danger` with `role="alert"` and `aria-describedby`. Controls are 44px high, `line-strong`
border, ink border on focus plus a 2px accent focus ring. "Optional" is written out, never `*`.
Ratings are five star radios with a word ("Good", "Great"). Choice groups use squared chips.

**Chips and tabs** (`ui/misc.tsx`). `Chip` for filters and cities (selected = ink fill).
`Tabs` for underlined section switches (feed filters, profile, sort). `DiscoverNav` is a
segmented row for For you / Feed / Map / By budget.

**Navigation.** Desktop header: brand mark and wordmark, Discover, Search, Saved, then
Contribute (accent) and the profile avatar or "Sign in". Sticky, solid canvas, hairline below,
active item underlined in ink. Phones: bottom bar with Discover, Search, Contribute, Saved,
Profile; Contribute is a small accent tile; labels always visible; respects the safe area.

**Location card** (`place/place-cards.tsx`). Photo (aspect set by the section: 4:5, 3:4, 1:1 or
4:3), then name with the rating on the same line, then "Category · Area", then one line of
activity (photos and reviews, or typical spend, or distance). Hover zooms the photo 3% inside
its frame and underlines the name; no layout shift. `PlaceRow` is the compact list version;
`PlaceFeature` is the editorial lead with text beside the image.

**Feed card** (`post/post-card.tsx`). Photo at its own proportion (clamped 3:4 to 3:2) with a
"1/3" counter when there are more, then place, category and area, rating and spend, caption
(four lines), contributor with avatar and visit date, then Helpful, Save and Share as quiet
icon-and-label actions. `PostCard` is the full experience on place pages.

**Collections** (`place/sections.tsx`). Boards: a three-photo cover (one large, two small), the
name, "N places · owner", and privacy for your own.

**Sheets and dialogs.** Native `<dialog>`: bottom sheet on phones, right drawer from md, with a
dimmed backdrop, close button, Escape, and focus returned to the opener.

## 8. Images

- Every photo reserves its box with `aspect-ratio` and the photo's dominant colour, then fades
  in over 240ms. Lazy by default; the first visible photos are `priority`.
- `srcset` from our own 480 / 960 / 1600 WebP renditions with accurate `sizes`.
- Supported proportions: 3:4, 4:3, 16:9 and 1:1 (plus 4:5 for cards). Masonry uses each photo's
  real proportion, clamped to 0.75–1.78.
- No photo: `NoPhoto` (sunken panel, camera icon, "Waiting for photos"). Never a stock image.
- Development previews use Unsplash-licensed stock photos stamped **DEV SAMPLE** on fictional
  places named "(dev seed)". See `scripts/dev-photos.md`. They are never real visits.

## 9. Iconography

One family (`components/icons.tsx`): 24px grid, 1.6px round stroke, `currentColor`, always
`aria-hidden` with a text label or `aria-label` on the control. Used for navigation and actions
only; never decoration, never emoji.

## 10. Motion

150–300ms, ease-out (`--ease-out-soft`), sheets on `--ease-sheet`. Used for: press feedback,
save and helpful "pop", photo hover zoom, image fade-in, suggestion and validation reveal (4px
rise), sheet and drawer entrance, map bottom sheet height, upload progress. No scroll-triggered
fade-ins, no cursor effects, no looping animation except the skeleton shimmer and spinners.
`prefers-reduced-motion` turns all of it into instant changes.

Optimistic updates: Save, Helpful and Follow change immediately and roll back with an inline
error if the server refuses.

## 11. States

- **Loading:** skeletons shaped like the content that is coming (photo cards or masonry), never
  a full-page spinner. Buttons show a spinner while pending.
- **Empty:** a dashed panel with a plain sentence and one action, e.g. "Be the first to share
  your experience.", "Save for later.", "Be the first to discover this place."
- **Error:** inline next to the cause (`role="alert"`); page errors offer "Try again". The 404
  is "Nobody's been here yet" with a search box.
- **Success:** a calm notice (`accent-wash`), or the new state itself (Saved, Uploaded).

## 12. Accessibility (WCAG 2.2 AA)

Contrast as in section 2. Visible focus on everything (2px accent ring). Touch targets at least
44px on phones (some secondary text links are 36px on desktop only). Skip link. Landmarks and
one `h1` per page. The search field is an ARIA combobox with listbox options. Photo viewer is a
modal dialog with labelled controls, arrow keys and swipe. Map has a list equivalent. Icons are
hidden from assistive tech; controls carry text. Forms announce errors and link them with
`aria-describedby`. Axe runs in the E2E suite on the home page.

## 13. Responsive behaviour

Phones get one-handed layouts: bottom navigation, full-width primary actions, horizontal
snap-scrolling rows (with scroll padding so the first card aligns to the gutter), swipeable
place gallery with a counter, filter bottom sheet, full-height map with a list sheet. From md:
grids replace rows, filters become a side drawer. From lg: header navigation, split map view,
sticky facts column on place pages. Content stops growing at 1440px.

## 14. Copy

Short, concrete, human. Sentence case. No buzzwords, no exclamation marks, few em dashes.
Examples: "See somewhere new.", "Discover places through the eyes of real people.",
"Found a place worth sharing?", "Add your photos.", "Save for later.",
"Be the first to discover this place.", "Contribute to this place."

## 15. Things we do not do

Purple-blue gradients, gradient text, emoji headings, Inter by default, coloured card borders,
glassmorphism, low-contrast dark UI, three-feature rows, badges above headlines, icon spam,
untouched component-library styling, fade-in-on-scroll, cursor effects, hover that only fades,
off-scale spacing, AI buzzwords, serif italic accents, grain, over-rounded cards, heavy shadows,
oversized heroes, repeated identical sections, decorative stats, pills everywhere, dashboard
containers, fake engagement, buttons that do nothing, animation that gets in the way.
