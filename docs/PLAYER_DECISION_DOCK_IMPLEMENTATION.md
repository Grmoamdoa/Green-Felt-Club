# Player Decision Dock Implementation Contract

Last verified: 2026-08-04

## Authority and scope

The approved visual authority is `concepts/exploration/12-player-decision-dock-revised.png`. Only the lower player decision dock is authoritative for this implementation. The concept's Green Felt Club branding block is explicitly excluded from gameplay, per owner direction; the existing live-table header and table composition remain in place.

Machine-readable measurements and verification evidence live in `reference/player-decision-dock-contract.json`. The concept remains documentation-only and is never loaded by the production UI.

## Methods considered

### 1. Manual visual recreation

This is fast but depends on subjective recognition. Small errors in column proportions, gaps, field height, and alignment are difficult to detect consistently. It was rejected as the primary method.

### 2. Whole-screen screenshot difference

This detects broad visual drift, but a raw pixel threshold is unreliable when live values, enabled states, font rasterization, browser rendering, and accessibility corrections legitimately differ. It remains useful as a final human-visible overlay check, not as the source of truth.

### 3. Measured normalized layout contract

The selected method extracts pixel boxes from the approved 852×1846 concept, translates them to the 390px target viewport, encodes the resulting dimensions as CSS contract tokens, and verifies the same production component in a deterministic browser fixture. This removes visual guessing from layout decisions.

## Evolved method

The final workflow combines the strongest parts of the other methods:

1. Preserve the concept PNG and record its canvas dimensions and measured dock boxes.
2. Convert horizontal positions, column weights, gaps, and heights to 390px CSS geometry.
3. Encode those values as named CSS custom properties rather than scattered approximations.
4. Render the exact exported `PlayerDecisionDock` production component in a temporary deterministic browser fixture—never a hand-built visual duplicate.
5. Assert DOM rectangles against the measured contract with a ±2px tolerance and require zero horizontal overflow.
6. Capture a screenshot for overlay review and compare dominant surface colors against the concept.
7. Exercise direct numeric entry and both stepper directions, then verify the live submit label.
8. Remove the temporary fixture route so no test-only UI ships.
9. Keep source-level regression tests bound to the concept dimensions, contract tokens, editable input, and absence of removed controls.

## Measured 390px contract

| Element | Target | Verified |
| --- | ---: | ---: |
| Dock horizontal position / width | 10px / 370px | 10px / 370px |
| Action button height | 74px | 74px |
| Fold width | 106.2px | 106.0px |
| Check width | 114.9px | 114.7px |
| Call width | 109.4px | 109.2px |
| Action gaps | 9.2px / 10.1px | 9px / 9px |
| Section gap | 12.4px | 12px |
| Amount column width | 177.6px | 176.7px |
| Wager column gap | 10.1px | 10px |
| Raise width | 162.0px | 161.3px |
| Amount stepper height | 49.0px | 49px |
| Raise button height | 69.1px | 69px |

Maximum non-exempt geometry error: 1.1px. Horizontal overflow: 0px.

## Final audit evidence

- The 390×844 browser fixture rendered the exported production `PlayerDecisionDock` from `app/join/[code]/JoinClient.tsx`, not a duplicate. It measured the dock at x=10px, width=370px, height=213px; Fold/Check/Call at 106.03/114.73/109.24px × 74px; the amount stepper at 176.74px × 49px; the exact-target control at 161.26px × 69px; All In at 176.74px × 44px; and document horizontal overflow at 0px.
- At 360×844 and 320×844, the wager row intentionally reflows to one column. The dock measures 340px/300px wide and 275px high respectively; everyday actions remain 68px high, the stepper 49px, the exact-target control 58px, All In 44px, and horizontal overflow remains 0px at both widths.
- Accessibility inspection exposed one `Player actions` region, named Fold/Check/Call buttons, a labeled numeric spinbutton (`Raise to` or `Bet to`), named ± controls, and native disabled semantics. Legal-state fixtures confirmed enabled/disabled states are derived from the server-provided `legalActions` set.
- Direct entry accepted `125`, updated the live label to `Raise to 125`, allowed the field to be cleared while replacement typing, disabled submission while empty, then restored `125`; `+` produced `145` and `−` returned to `125`.
- Poll-lifecycle reconciliation now preserves blank/invalid temporary typing while the wager context is unchanged, but clamps once when `minTarget`, `maxTarget`, wager-action availability, or Bet-vs-Raise kind changes. This uses guarded previous-context state and pure logic in `app/player-dock-logic.ts`, with no synchronization effect loop.
- The temporary verification route was removed after these checks. No test-only page or Concept PNG is loaded by production gameplay, and the concept's Green Felt Club branding block remains explicitly excluded.

## Intentional hard constraints

- The raster's All In control scales to roughly 29 CSS pixels at 390px width. The implementation uses 44px because accessibility is a hard product requirement.
- The concept shows a single static action state. Production enabled/disabled states follow server-authoritative poker legality while preserving spatial positions.
- Call, wager target, and remaining-stack copy are live values.
- The wager amount is a real numeric input. Browser verification typed `125`, observed `Raise to 125`, incremented to `145`, and decremented back to `125`.
