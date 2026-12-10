# Execute

> Spec: sub-agents-working-line · state legend: [ ] open · [x] done · ~ skipped

Delegated to a `worker` per the Deep Lane rule; the `subagent` tool was not
available in this harness, so the main session executed the plan itself (the
allowed fallback), TDD throughout. `reviewer` was unavailable for the same
reason; the main session reviewed its own diff.

## Slice 1 — sub-agents-line (TDD)

- [x] `npm run check:baseline` PASS on the untouched tree (92 / 87 files).
- [x] `test/sub-agents-line.test.ts` written first; watched RED:
      `ERR_MODULE_NOT_FOUND …/src/sub-agents-line.ts`, 1 fail.
- [x] `src/sub-agents-line.ts` GREEN (5/5). One expectation corrected against
      pi-tui, not the code: `Text` word-wraps, so a narrow border shows the
      first row (`⠦ Working`) — Pi's own behavior with a long message; pinned.

## Slice 2 — the working line reads the signal (TDD)

- [x] `test/working-line.test.ts` +2 RED first (`'────… INSERT ──' !== '── ─
      Working (sub-agents) ──── INSERT ──'`); the "Pi wins" test green by
      construction (regression guard).
- [x] `src/working-line.ts` GREEN (45/45 tooling).

## Slice 3 — the deck publishes the flip (TDD)

- [x] `packages/pi-stardeck/test/surface.test.ts` +1 RED first (`does not
      provide an export named 'FLEET_LIVE_CHANNEL'`).
- [x] `gauge.ts` channel constant; `index.ts` `publishFleetLive()` at the five
      mutation points (`settle`, lease expiry, foreground set/delete,
      `stopFleetFeed`) GREEN — foreground via `tool_execution_update`/`_end`,
      async through the documented RPC ping → status replies (178/178).

## Slice 4 — wiring, docs, gates

- [x] `src/index.ts` owns the signal and passes it to both installs.
- [x] `README.md` (mock line now `Working (sub-agents)` — coherent with the
      live scout row above it; the `(1m 18s)` was an illustration, Pi 1.7.0
      renders no elapsed), `packages/pi-stardeck/README.md`,
      `docs/architecture.md`.
- [x] Self-review finding fixed test-first: `session_shutdown` reset the
      signal before Pi's default message was restored — now `setLive(false)`
      runs while the ctx is still ours (test asserts `messages.at(-1) === []`).
- [x] Gates: `format:check` clean · eslint exit 0 · biome clean · `typecheck`
      exit 0 · `test:tooling` 45/45 · `test:stardeck` 178/178 · `npm test`
      362/362 (status 111, footer 28) · `check:baseline` → `--write` → PASS
      (92 / 87; manifest: 4 hashes) · `check:package:load` PASS (70 files) ·
      `check:composition` PASS (1 extension, 5 commands).
- [x] `check:openspec`: red before this change and unchanged — no change has a
      `5-post-delivery.md` (`isComplete: false` for all three); that artifact
      is the Human's.
- ~ Human validation (live TUI) — deferred: the Human directed the commit
      before validating (2026-12-03, continuing from another PC); the four
      manual checks below remain open.

## Manual checks for the Human

1. Foreground: ask for a `subagent` run — while the parent waits, the bottom
   border reads `── ⠦ Working (sub-agents) ──…── INSERT ─`, the fleet band
   shows the child.
2. Async: launch a background run and let the parent settle — the line stays,
   spinner animating; it disappears when the last child ends.
3. Without pi-subagents (or no children): the line is exactly as before.
4. Narrow terminal (< ~27 columns): `⠦ Working` alone, as Pi's own indicator
   degrades; below that, the lone spinner.

## Fix (Human report 2026-12-10): a detached child stays live

- Finding: a child detached for intercom coordination outlives its
  `subagent` tool call — the call returns early ("Detached for intercom
  coordination…") while the child keeps running. The deck bound a foreground
  child to that call: rows deleted on `tool_execution_end`, `fleet-live`
  flipped false, the band kept only the warning row, and the working line
  dropped `Working (sub-agents)`. None of the five handshake events fire for
  a foreground-only child, and the 30 s lease only runs while rows are shown,
  so nothing re-read. The `🔔 graphify …` row was a red herring: the deck's
  own warning band, two rows tall.
- Final: `tool_execution_end` schedules one coalesced `status` re-read when a
  `subagent` call's foreground rows are deleted; the feed also re-reads on
  `task:subagent:lifecycle` (a detached child's exit included), subscribed
  once inside `onFleetHandshake`. Both gated on `fleetEventsSubscribed` — an
  ungated read with no RPC bridge ends in a permanent false "stale (lease
  expired)" warning (reviewer finding, fixed before hand-off). The untargeted
  `status` reply keeps a detached child in `fleet.entries[]` until
  `onDetachedExit`; its row returns `async`-tagged. `docs/architecture.md`
  names the new seam.
- TDD (`packages/pi-stardeck/test/surface.test.ts`): three tests on the
  public surface — dip-and-recovery at detach (`[true, false, true]`), the
  lifecycle re-read, and "no handshake, no read"; each red first.
- Gates: `format:check` clean · `lint` clean · `typecheck` exit 0 ·
  `test:stardeck` 181/181 · `npm test` 402/402 · `check:baseline` →
  `--write` → PASS (92 / 87).
- Human live check 2026-12-10: foreground child row and `Working (sub-agents)`
  confirmed on screen (manual check 1); checks 2–4 not reported.
