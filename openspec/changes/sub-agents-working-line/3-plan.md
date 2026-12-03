# Plan

> Spec: sub-agents-working-line · `openspec/learnings/` does not exist (nothing consulted)

## Estimate

One focused session · ~150–200 line delta with tests · confidence high: every
piece is pure or already harness-tested (the deck's fake `pi`, the working-line
fake editor); the only untestable stretch is Pi's own `setWorkingMessage`, kept
to one guarded call.

## The committed frame

```
── ⠦ Working (sub-agents) ──────────────────────────────────────── INSERT ─
```

Same glyph, same colors (the editor's border color, as Pi 1.7.0 paints its
embedded indicator), same degrade to the lone spinner, same scroll-border
exception — the message is the only difference.

## Decisions

- **One truth.** `fleetRows().length > 0` in the deck. Published on a flip
  only, on a new channel `pi-stardeck:fleet-live/v1` as `{ protocol: 1, live }`
  — a boolean; rows, names and counts never leave the deck.
- **Two consumers, one signal object.** `src/index.ts` owns
  `{ live: boolean }`; `installSubAgentsLine` writes it (and swaps Pi's message
  through `ctx.ui.setWorkingMessage`, guarded); the working-line wrapper reads
  it at render and supplies the indicator when Pi's is absent.
- **Pi's indicator class, our message.** `SubAgentsIndicator extends Loader`
  (pi-tui) with Pi's two border methods; created lazily on first use, `stop()`
  ped when the signal drops. No timer of the deck's: the `Loader` interval is
  Pi's own mechanism.
- **Pi wins.** `editor.workingStatusIndicator ?? subAgentsIndicator()` — Pi's
  object, interrupt hint included, is never replaced while present.

## Steps (TDD — RED first, each)

1. `test/sub-agents-line.test.ts` (new) → `src/sub-agents-line.ts` (new):
   `FLEET_LIVE_CHANNEL`, `SUB_AGENTS_MESSAGE`, `FleetLiveSignal`,
   `SubAgentsIndicator` (`renderInBorder`, `renderSpinnerInBorder`, `stop`),
   `installSubAgentsLine(pi, signal)`.
2. `test/working-line.test.ts` (+2) → `src/working-line.ts`: `patchWorkingLine
   (editor, signal?, tui?)` splices the sub-agents indicator when Pi has none;
   Pi's wins when present; the indicator stops when the signal drops.
   `installWorkingLine(ctx, signal?)` passes the factory's `tui`.
3. `packages/pi-stardeck/test/surface.test.ts` (+1) →
   `packages/pi-stardeck/src/gauge.ts` (`FLEET_LIVE_CHANNEL`) and
   `packages/pi-stardeck/index.ts` (`publishFleetLive()` at every mutation
   point: `settle`, lease expiry, foreground set/delete, `stopFleetFeed`).
4. `src/index.ts`: own the signal; pass it to both installs.
5. Docs: `README.md`, `packages/pi-stardeck/README.md`, `docs/architecture.md`.
6. Baseline manifest: `node scripts/check-baseline.mjs --write`, re-check.

## Contracts

- Channel message: `{ protocol: 1, live: boolean }`; anything else is ignored.
- `setWorkingMessage(SUB_AGENTS_MESSAGE)` on `live: true`; `setWorkingMessage()`
  (default) on `live: false`; only when `ctx.ui.setWorkingMessage` is a function.
- No prompts, names, counts, tool arguments or child output on the channel.

## Verification

```sh
npm run test:tooling        # root tests, working line + sub-agents line
npm run test:stardeck       # deck surface (fleet-live signal)
npm run lint
npm run typecheck
npm run format:check
npm run check:baseline      # then `node scripts/check-baseline.mjs --write`, again
npm run check:composition
npm run check:openspec      # red before this change (no post-delivery artifacts)
```

Static checks do not prove the live TUI. Manual: a foreground `subagent` call
shows `Working (sub-agents)` while the parent streams; an async run keeps the
line after the parent settles and drops it when the last child ends; with
pi-subagents absent nothing changes.

No commit until Human validation.
