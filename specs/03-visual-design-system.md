# Green Felt Club Visual Design System

## Authority

The six images in `concepts/approved/` define the visual direction. This document defines how that direction becomes a responsive, accessible interface. Generated-image imperfections, raster textures, and illustrative content are not production requirements.

## No-image-asset rule

The front-facing UI must not use image assets to create the Green Felt Club design.

Allowed:

- Semantic HTML and CSS
- CSS gradients, borders, shadows, masks, and pseudo-elements
- Live text and tabular numeric typography
- Code-generated QR codes
- Unicode suit glyphs when rendering is sufficiently consistent
- Small inline code-native SVG/icon components when necessary for accessible controls
- The application favicon/app icon as separate branding work, if later approved

Not allowed:

- Concept PNGs used as backgrounds or overlays
- Cropped pieces of concepts used as buttons, plaques, rails, textures, or borders
- Raster felt textures
- Rasterized headings, amounts, or labels
- Image sprites for suits, arrows, dealer markers, locks, settings, or controls
- Flattened screen regions that contain dynamic data

The implementation should remain recognizable if all optional icons are replaced by text labels.

## Design character

Green Felt Club combines classic card-room cues with contemporary mobile ergonomics:

- Bottle-green felt field
- Warm ivory text and primary controls
- Antique-gold rails, borders, active outlines, and dividers
- Burgundy destructive or folding actions
- Formal serif display character
- Stable oval table composition
- Flat, code-native surfaces with restrained depth

The goal is classic, not ornamental. Decoration must never compete with stack values, pot, or legal actions.

## Preliminary design tokens

Final values require contrast testing on real devices.

```css
:root {
  --felt-950: #031f17;
  --felt-900: #063326;
  --felt-800: #084531;
  --ivory-100: #f7ead0;
  --ivory-200: #ead8b4;
  --gold-400: #d8a84e;
  --gold-500: #bd8730;
  --burgundy-700: #7b171b;
  --burgundy-800: #5d1115;
  --muted-300: #a8b2a4;
  --ink: #0a1511;

  --border-thin: 1px;
  --border-standard: 2px;
  --shadow-raised: 0 5px 0 rgb(0 0 0 / 28%);
  --radius-small: 8px;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 24px;
}
```

Use subtle CSS gradients to imply felt only if they do not create banding or reduce contrast. A solid felt color is an acceptable and preferred fallback.

## Typography

- Display: a licensed serif or robust system serif stack.
- Controls/body: either the same highly legible serif at appropriate size or a restrained system sans serif.
- Numbers: enable `font-variant-numeric: tabular-nums`.
- Stack and pot values must be visually stable as digits change.
- Do not use ultra-condensed or distressed faces in gameplay.
- Production typography remains live text at every size.

Suggested initial stacks for prototyping:

```css
--font-display: Georgia, "Times New Roman", serif;
--font-ui: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
```

## Responsive composition

### Phone-only baseline

- Portrait-first, designed for approximately 320-430 CSS-pixel widths.
- Use the visible browser viewport via `100dvh`.
- Apply `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`.
- Gameplay should fit without scrolling.
- Setup, history, and settings panels may scroll internally when necessary.

### Gameplay layout proportions

Use proportions as a starting point, not fixed pixels:

- Recent-action and hand header: 12-15%
- Oval table and player plaques: 52-58%
- Local status: 10-12%
- Betting controls and safe area: 18-24%

On short screens, compress ornament, gaps, and opponent plaques before shrinking action targets or primary values.

## Core components

### Framed panel

- Dark felt surface
- One primary gold border plus optional inset hairline
- CSS clipped or chamfered corners only where they do not create layout fragility
- Shadow must remain inside safe framing and never be clipped

### Player plaque

Required live content:

- Display name
- Current stack
- Optional seat number
- State label/icon when folded, all-in, disconnected, sitting out, host, dealer, or acting

Variants:

- Default opponent
- Local player
- Acting player
- Host marker
- Folded/muted
- Disconnected
- Empty/selectable seat
- Selected seat

Names and stacks do not disappear to make room for recent actions.

### Oval table rail

- CSS border/outline forming the spatial table model
- Seat positions placed relative to the rail
- Viewer is always at six o'clock
- Dealer marker attaches to a seat, not a global host area
- Pot is centered and readable above decoration

### Recent-action header

- Entire row is a button
- Small “Recent Action” label
- Most recent committed event as primary text
- Down chevron at right; rotates when open
- Visible focus state
- Truncates gracefully for long names while retaining the amount/action

### Action buttons

- Fixed lower dock during the acting state
- Fold: burgundy
- Check/Call: stable adjacent controls with the exact Call amount; server legality determines the enabled action
- Bet/Raise: gold/ivory emphasis according to legal choices
- Bet/Raise composer: directly editable numeric input, optional bounded ± fine adjustment, and one dominant exact-target submit control
- All In: separated from everyday choices while remaining at least 44 CSS pixels tall and clearly available when legal
- Exact action and amount included in text
- Disabled state remains readable and explains why when necessary
- Large enough for one-handed use without accidental neighboring taps

### Status panel

Used for Waiting for Host, Starting Game, Waiting for Player, Paused, All In, Folded, Reconnecting, and settlement states. Copy is live and conditional; no status is baked into imagery.

### Pull-down panel

- Overlays rather than reflows the table
- Has accessible title and close control
- Focus is managed when opened/closed
- May scroll internally
- Background remains recognizable but inert and dimmed

## Motion and feedback

- Keep state transitions under roughly 250 ms.
- Use a restrained highlight for a newly committed action.
- Buttons visibly depress without shifting surrounding layout.
- Do not animate chip objects; amounts update as text.
- Respect `prefers-reduced-motion`.
- Use haptic feedback only as optional progressive enhancement.

## Production QA checklist

- No concept raster is loaded by the UI.
- No CSS rule references a raster felt or border texture.
- All visible data can be selected/read as text where appropriate.
- QR is generated from current table URL.
- Borders and shadows remain visible at all supported viewport sizes.
- Bottom controls clear home indicators and browser chrome.
- Contrast passes WCAG AA for normal text and essential controls.
- Focus indicators are visible against felt, ivory, gold, and burgundy surfaces.
- Layout remains usable with 200% text zoom where applicable.
