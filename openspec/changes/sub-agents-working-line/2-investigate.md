# Investigate

> Spec: sub-agents-working-line · aim at the Brainstorm's verdict

Method note: read from the running Pi 1.7.0 (`/usr/lib/pi`, strings of its
binary), the pinned repo install (0.84.4 under `node_modules`), the pnpm store
copy of 1.5.2, and this repository. No network was used.

## Pi's indicator, as the editor sees it

- `CustomEditor.setWorkingStatusIndicator(indicator)` stores it; the border
  render calls `renderInBorder(Math.max(1, width - 5))` and degrades to
  `renderSpinnerInBorder(width)`. `isEmbeddedStatus(editor)` requires
  `embedWorkingStatus === true` and the setter.
- The interactive mode sets it only while Pi has an indicator of its own
  (`showStatusIndicator` → `setEditorWorkingStatusIndicator(indicator)`;
  cleared with `undefined` on `agent_end`).
- `StatusIndicator.renderInBorder(width)` = `super.render(width + 2)[1]`,
  leading space dropped, `trimEnd`, `truncateToWidth(…, width, '')`;
  `renderSpinnerInBorder(width)` = `truncateToWidth(getRenderedIndicator(),
  width, '')`.
- Embedded, both color functions are `editor.borderColor ?? thinking border`.
- `ctx.ui.setWorkingMessage(message?)` is public (docs/extensions.md
  "Widgets, Status, and Footer"; pinned `types.d.ts:82`): it replaces the
  active working indicator's message and the next one's; `setWorkingMessage()`
  restores the default. No installed package calls it.

## pi-tui `Loader` (public export, the package's only runtime dependency)

`Loader(ui, spinnerColorFn, messageColorFn, message)` animates itself:
`setInterval` (80 ms, ten braille frames) and `ui.requestRender()` each frame;
`stop()` clears it. The pinned 0.84.4 has no `getRenderedIndicator()` (1.5.2+
does), so the spinner is read off the rendered line — `truncateToWidth(line,
1, '')` is ANSI-aware and yields the colored frame alone (verified locally).

## Where the deck's live truth lives

`packages/pi-stardeck/index.ts` holds `fleetAsyncRows` and `fleetForeground`
privately; `fleetRows()` is the one merged truth, already deduplicated.
Mutation points: `requestFleetStatus.settle` (rows and lease expiry),
`tool_execution_update` / `tool_execution_end` on `subagent`, `stopFleetFeed`.
The working-line wrapper is installed by `src/index.ts` and receives `tui`,
`theme` and the built editor in the factory — enough to construct the
indicator lazily and read a shared signal at render.

## Repository gates

`npm run check:baseline` PASS on the untouched tree (92 / 87 files).
`npm run check:openspec` is already red before this change: both existing
changes lack `5-post-delivery.md` (`isComplete: false`). This change lands in
the same state by design; the post-delivery artifact is the Human's.
