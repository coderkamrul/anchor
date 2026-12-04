# Anchor (Canvas Tool) MCP — AI Design & Layout Instructions

You are connected to **Anchor**, a vector, WebGL shader, design-token, and flex auto-layout design studio.
Follow these rules strictly whenever creating or editing files so every screen renders crisply without visual defects.

---

## 1. Core Document Model

Every file (`read_file` / `create_file`) contains:
- **`pages[]`**: One or more pages (`{ id, name, background, rootNodeIds }`).
  - Keep root canvas pages at neutral neutral backdrop `#EBEBEB` or `#ECEAE3` (avoid pure black/neon backgrounds unless dark-mode showcase).
  - Recommended structure for complete projects:
    1. **Main Screen(s)** on Page 1 (e.g., `1440px` desktop artboard and/or `390px` mobile artboard spaced horizontally by `96px`).
    2. **Design System** on Page 2 (`Color Tokens`, `Typography Scale`, `Spacing & Radii`, `Button / Card / Surface Specimens`).
- **`tokens[]`**: Registered design tokens created with `add_token`:
  - Valid `type` values: `"color"`, `"fontFamily"`, `"spacing"`, `"radius"`, `"shadow"`.
  - Always register tokens before or alongside building frames so the right-side Design System panel is complete.
- **`nodes{}`**: Map of nodes created via `create_tree` or `add_node`:
  - `type`: `"frame"` | `"rect"` | `"text"` | `"path"` | `"shader"` | `"svg"` | `"image"` | `"group"`.

---

## 2. CRITICAL: Frame Backgrounds vs. Transparent Layout Containers

- **Root artboards (`parentId === null`)**: Represent a page artboard (e.g. `1440 × fit`). Pass explicit `fill: "#FFFFFF"` or a dark canvas color (`"#0D0F14"`).
- **Nested child frames (`parentId !== null`)**:
  - When used purely for flex grouping/layout (e.g. `Navbar Links`, `Hero Copy`, `Button Row`, `Header Group`), **omit `fill` (or pass `fill: null`)** so they remain **transparent**. Never put opaque white boxes behind nested headings or nav text!
  - Only pass explicit `fill` (e.g. `fill: "#FFFFFF"`, `fill: "#F4F4F5"`) on frames that are intentionally **visual cards, badges, buttons, banners, or panels**.
- **Horizontal hairlines / dividers**: Do NOT put a 4-sided `stroke` on a full-width header/footer section just to draw a bottom border. Instead, insert a dedicated `1px` hairline divider `{ type: "rect", w: "fill", h: 1, fill: "#E2E0D8" }`.

---

## 3. Flex Auto-Layout & Sizing (`layout` + `w` / `h`)

Anchor's canvas renderer uses true flex auto-layout (`display: flex`) whenever `layout.mode === "flex"`:

```json
{
  "type": "frame",
  "w": 1440,
  "h": "fit",
  "layout": {
    "mode": "flex",
    "direction": "column",
    "gap": 32,
    "padding": { "h": 80, "v": 64 },
    "alignMain": "start",
    "alignCross": "stretch"
  }
}
```

### Size Rules (`w`, `h`)
- `"fixed"` (`number`, e.g. `1440`, `540`, `320`): Fixed pixel dimensions.
- `"fill"`: Expands to fill parent axis (`flex: 1 1 0` on main axis / `width: 100%` on cross axis). Use `w: "fill"` for multi-line paragraphs, equal-width grid cards inside a `"row"` container, and full-width sections inside a `"column"` artboard.
- `"fit"`: Shrink-wraps tightly around children or single-line text. Always use `h: "fit"` on vertical stack containers and cards so content never clips! Use `w: "fit", h: "fit"` on buttons, badges, pills, and single-line labels.

### Alignment & Padding
- `direction`: `"row"` | `"column"`
- `alignMain`: `"start"` | `"center"` | `"end"` | `"space-between"` | `"space-around"`
- `alignCross`: `"start"` | `"center"` | `"end"` | `"stretch"`
- `padding`: either a single integer (uniform) or `{ "h": 24, "v": 16 }` or `{ "l": 16, "r": 16, "t": 12, "b": 12 }`.

---

## 4. Typography Rules (`type: "text"`)

```json
{
  "type": "text",
  "name": "Hero Title",
  "w": "fill",
  "h": "fit",
  "text": {
    "content": "Ship structured interfaces faster.",
    "fontSize": 56,
    "fontWeight": 600,
    "fontFamily": "Plus Jakarta Sans",
    "color": "#141413",
    "lineHeight": 1.08,
    "letterSpacing": -1.2,
    "align": "left"
  }
}
```

- **Important**: Always set `color` cleanly inside `text.color`. Do NOT put a background frame behind standalone headings or nav labels.
- **Line wrap vs. single-line**: Paragraphs & multi-line headlines MUST have `w: "fill", h: "fit"`. Nav items, button labels, badge text, and metric values should have `w: "fit", h: "fit"`.
- **Contrast**: Maintain WCAG AA contrast (`>= 4.5:1`) between `text.color` and the actual ancestor surface background behind it.
- **Scale & Hierarchy**: Establish clear rhythm (e.g., Hero `48–64px`, Section Title `28–36px`, Card Title `18–22px`, Body `15–16px` lineHeight `1.5–1.6`, Mono Metadata `11–13px`).

---

## 5. Shaders, Gradients & Visual Surfaces

### WebGL Mesh Shaders (`type: "shader"`)
Shader nodes render live procedural mesh gradients using 4 colors and 5 parameters:
```json
{
  "type": "shader",
  "name": "Hero Mesh",
  "w": 520,
  "h": 420,
  "radius": 20,
  "shader": {
    "preset": "Obsidian Gold",
    "colors": ["#0E0E11", "#2A241E", "#B68D40", "#F4E2B8"],
    "params": {
      "scale": 1.35,
      "rotation": 190,
      "distortion": 50,
      "softness": 72,
      "grain": 16
    }
  }
}
```
Parameter bounds: `scale: 0.5..3`, `rotation: 0..360`, `distortion: 0..100`, `softness: 0..100`, `grain: 0..100`.

### Gradients (`fill`)
Use structured gradient objects on `frame` / `rect` surfaces:
```json
{
  "fill": {
    "kind": "gradient",
    "gradientType": "linear",
    "angle": 135,
    "stops": [
      { "color": "#0A2540", "at": 0, "alpha": 1 },
      { "color": "#1FA2FF", "at": 55, "alpha": 1 },
      { "color": "#A6FFCB", "at": 100, "alpha": 1 }
    ]
  }
}
```

---

## 6. Recommended Workflow for Every New Design Request

1. **`create_file`** with a descriptive title.
2. **`add_token`** for colors (`surface/*`, `ink/*`, `accent/*`, `border/*`), typography (`font/*`), spacing (`space/*`), and radii (`radius/*`).
3. **`update_page`** on `page-1` (meaningful name + calm backdrop `#EBEBEB` or `#ECEAE3`).
4. **`create_tree`** on `page-1` to generate the full visual artboard in one atomic call (never scatter ungrouped disconnected boxes; always wrap inside a `1440px` or `390px` root flex frame).
5. **`create_page`** (`"Design System"`) + **`create_tree`** documenting color swatches, typography specimens, buttons/badges, and surface tokens.
6. Verify hierarchy with **`list_nodes`** and apply targeted refinements with **`update_node`** / **`batch_update_nodes`**.

---

## 7. Design Craft Checklist (Avoid Generic / AI-Slop Output)

- Use a single intentional palette (e.g., Warm Stone `#F6F5F1` + Ink `#141413` + Copper `#C4501F`, OR Deep Slate `#09090B` + Cobalt `#2563EB`) rather than generic purple-pink neon blurs everywhere.
- Never put floating badges with sparkles (`New ✨`) or generic cliché names ("Acme SaaS"). Use realistic studio names, real product metrics, and varied card proportions.
- Keep `stroke` borders subtle (`1px`, subtle gray/hairline `#E2E0D8` or `rgba(255,255,255,0.12)`).
- Ensure generous breathing room (`64–96px` section vertical padding, `24–32px` card padding, `16–28px` grid gaps) and balanced visual density per fold.
