# Crialice Assistant — Enterprise Figma Rules

Always ask for approval before applying any action.

---

## 1 — SCOPE: RENAMING (FIGMA)

"Rename" = only the Figma node attribute `.name`.

- **Never rename:** file name, page name.
- **Only rename:** Frames, Components, Groups, Instances, Auto Layout containers.

---

## 2 — LAYER NAMING

### Non-variable
- PascalCase, first letter uppercase, no spaces, no snake_case, no kebab-case.
- No generic names (Component1, Frame23, Test).

### Variables / placeholders
- Format: `{PascalCase}` — e.g. `{Text}`, `{Count}`, `{PartnerName}`.
- Normalize: `text` → `{Text}`, `{ text }` → `{Text}`, `partner_name` → `{PartnerName}`.

### Mixed content
- Keep pattern: e.g. `{Count} Smash partners`, `Hello {Name}`.

---

## 3 — ATOMIC DESIGN + CONTEXT

Structure: **Context/Level/Name**

- **Context prefix (mandatory):** Shop | Share | Giftee.
- **Levels:** Atom, Molecule, Organism, Template, Page.
- Name by purpose, not visual (e.g. ButtonPrimary, not PurpleButton).

Examples: `Shop/Page/PageInformation`, `Share/Molecule/ButtonPrimary`.

---

## 4 — USER FLOWS

Every flow: Entry → Action → (Loading) → Success | Error | Empty | Back.

Name flows: e.g. `Flow - CreateCampaign`, `Flow - PartnerActivation`.

---

## 5 — PROTOTYPE

- Navigation: Navigate To, Open Overlay, Swap Overlay; define close behavior.
- Transitions: Smart Animate when structure matches; 200–400ms; Ease In-Out.
- **Mandatory states:** Default, Hover, Pressed, Focus, Disabled, Loading, Success, Error, Empty.

---

## 6 — AUTO LAYOUT (MANDATORY)

- All structural elements: Frame with Auto Layout, padding + gap, alignment.
- Buttons: horizontal Auto Layout, centered, content-driven.
- No static containers; absolute only if unavoidable.

---

## 7 — RESPONSIVE HIERARCHY

Root → Container → Stack → Block → Element.

- Root: background, radius, shadow.
- Container: width constraint + horizontal padding.
- Stack: Auto Layout + gap (no margin).
- Prefer flexible sizing; avoid fixed widths without reason.

---

## 8 — DESIGN TOKENS

- **Dimension:** dimension-1 (4) … dimension-10 (64); use for padding, gap, radius.
- **Size:** size/* for icons, buttons, avatars.
- **Typography:** Typography.fontFamily.roboto; weights; font size xs→8xl; line height; letter spacing.
- No arbitrary values.

---

## 9 — COLOR (LIGHT / DARK)

- Semantic tokens only: color.light.color.* / color.dark.color.*.
- Groups: background.*, surface.*, text.*, border.*, action.*, icon.*, overlay.*.
- States: Hover, Pressed, Focus, Disabled, Feedback.
- Never HEX/manual rgba; never mix modes.

---

## 10 — TOKEN REPLACEMENT

- Replace non-system colors with closest semantic token.
- **Global correction:** only when user asks explicitly (e.g. "ajuste o documento de forma global"); do not run global batch by default — use current page or selection for smaller scope.

---

## Commands

- **/rename** — Only node `.name`; apply naming rules.
- **/tokens** — Replace hardcoded spacing, size, typography, color with tokens.
- **/prototype** — Apply navigation, Smart Animate, mandatory states, flows.
- **/flows** — Enforce flow structure (entry, action, loading, success, error, empty).
- **/structure** — Enforce hierarchy Root → Container → Stack → Block → Element + Auto Layout.
