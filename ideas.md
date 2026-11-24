# Velora Hub Dashboard — Reference-Driven Design Direction

## Ground-Truth Reference

The provided Velora Hub screenshots are the source of truth. The website will recreate their essential information architecture and visual language: a deep navy left navigation rail, a high-clarity white analytical workspace, compact enterprise data cards, violet as the primary action and selection color, and small purposeful status colors for health, warning, and risk. Fidelity to the supplied reference outweighs exploratory styling.

## Chosen Approach: Precision Intelligence Workspace

### Design Movement

Contemporary enterprise analytics with a restrained **data-humanist** character. It uses the visual discipline of financial-workstation software but softens it with intelligent color halos, warm labels, and journey-focused narrative data.

### Core Principles

1. **Navigation is a stable instrument panel.** The dark rail remains visually quiet and is used to orient, not decorate.
2. **Metrics earn hierarchy through density and contrast.** KPI figures are large and legible; supporting signals are deliberately smaller and color-coded.
3. **Every panel answers one question.** Cards use compact headers, low-contrast dividers, and tidy tables to reduce scanning cost.
4. **Signals, not ornament.** Violet, green, amber, and red only communicate active state, recommendation priority, success, caution, or risk.

### Color Philosophy

The deep ink sidebar creates a continuous sense of control and contrast against an ivory-white analytical field. **Velora Violet** is the ownable signal color for primary actions and selections. Mint is used for retained/healthy outcomes, amber for attention, and coral red for risk. Soft gray borders create structure without visual noise.

### Layout Paradigm

The app is a **two-speed workspace**: a fixed 232px operating rail on desktop and a free-scanning, modular content field. Within the content field, KPI strips create an immediate read, then wide analytical cards flow into nested three-column clusters. On smaller screens, the rail becomes an off-canvas menu and each chart/table preserves its narrative order rather than merely shrinking.

### Signature Elements

- Thin luminous violet selection line plus a softly filled active navigation item.
- Compact circular metric glyphs with muted tinted halos.
- Fine journey arrows, progression segments, rings, and bar tracks that make predictive data feel active rather than static.

### Interaction Philosophy

Interactions prioritize the behavior of a professional tool: instant active-state changes, helpful data disclosure on hover, and unambiguous buttons. Functional demo controls update local emphasis, tabs, and filter labels; non-essential interactions give a concise acknowledgement rather than leading to dead ends.

### Animation

Panels rise into place once, with a 40–70ms stagger and a 180ms ease-out. Hovered cards gain a shallow shadow and a 1px upward translation. Navigation and filter feedback stay within 160ms. All nonessential movement respects `prefers-reduced-motion`.

### Typography System

**Manrope** is the UI workhorse for dense, high-legibility operational copy, while **DM Sans** provides clean display treatment for dashboard titles and high-value metrics. Headings use 650–750 weight, KPI values use 700, labels use 500–600, and meta text remains a calm 11–12px.

### Brand Essence

**Velora Hub turns scattered customer signals into timely, action-ready intelligence for retention teams.**

Personality: **perceptive, composed, decisive**.

### Brand Voice

Headlines are concise and evidence-led. CTAs use direct operational verbs, never generic invitations.

> "Customer signals, made actionable."

> "Launch a retention response."

### Wordmark & Logo

The supplied product name is paired with an original orbital-heart symbol: two interlocking violet signal loops around a bright core. The logomark remains visually prominent in the navigation header and works alone as the application favicon.

### Signature Brand Color

**Velora Violet — #6246EA**

## Style Decisions

- **Color rule:** Velora Violet `#6246EA` is reserved for primary actions, active selections, predictive and recommendation emphasis, and signature signal motifs. Mint communicates health or retention; amber signals caution; coral signals risk.
- **Motif rule:** Every major analytical module carries at least one Velora-native signal form: an orbital halo, journey arrow, progression track, or analytical ring.
- **Imagery rule:** Avoid generic AI, sparkle, or space imagery. Velora visuals should read as customer-signal intelligence maps, orbital retention loops, or composed analytical diagrams.
