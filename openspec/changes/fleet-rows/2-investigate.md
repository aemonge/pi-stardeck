# Investigate

> Spec: fleet-rows · aim at the Brainstorm's Questions (Q1–Q5)

Method note: everything below was read from the installed package
(`~/.pi/agent/npm/node_modules/pi-subagents`, v0.90.0) — its `docs/extension-api.md`
and its compiled `bundle/` — plus Pi's `/usr/lib/pi/docs/extensions.md` and this
repository's own `AGENTS.md`. No network was used.

## Q1 — surface

`packages/pi-stardeck/src/deck.ts` `renderHeaderDeck` assembles
`[...titleRows, dottedRule, identityLine]` (+ extra band when ON). A fleet
section slots in as `[...titleRows, dottedRule, ...fleetRows, dottedRule,
identityLine]` — the identity row's rule becomes the section's bottom border.
`HeaderDeckState` is built once per render in `index.ts` `deckState()`.

## Q2 — what pi-subagents hands a host

- **In-process RPC**: listen `subagents:rpc:v1:reply:<requestId>`, emit
  `subagents:rpc:v1:request { version: 1, requestId, method, params }`. Reply is
  `{ version: 1, requestId, success: true, data }` or `{ success: false, error }`.
- **`ping`** → `data.events` names (`jobsChanged` → `subagent:jobs-changed`,
  `asyncStarted`, `asyncComplete`, `childStatus`, `processTerminal`) and the
  `ready` event name. `subagents:rpc:v1:ready` is emitted with the ping data.
- **`status`** with no target → `data.asyncSnapshot.runs[]`:
  `{ id, kind, label, state, startedAt, updatedAt, endedAt?, activity? }` with
  `activity = { state?, currentTool?, lastActivityAt?, currentToolStartedAt?,
  turnCount?, toolCount? }`. `label` is up to three agent names joined by `, `
  (then `, +N more`). Live states: `queued`, `running`; everything else is
  terminal. Attention: `activity.state === "needs_attention"`. `data.fleet`
  exists but keys are opaque — not joinable to runs; tokens ride workflow step
  rows, not every plain run, so tokens render only when present.
- **Foreground** children: `tool_execution_update` on the `subagent` tool;
  `partialResult.details.progress[]` = `{ index, agent, status, task,
  recentTools?: [{ tool, args }], toolCount, tokens, durationMs }` with
  `recentOutput`/`recentOutputLines`/`currentToolArgs` on some shapes. The
  parser must read `agent`, `status`, `recentTools[].tool`, `toolCount`,
  `tokens` and nothing else.
- **Refresh law** (docs): subscribe to the events first, read `status` once on
  start, coalesce bursts (~250 ms), keep a refresh that lands mid-read for
  after it. Events are not replayed after a restart.

## Q3–Q5 — settled in the Brainstorm

Live only; no clock; widget and FleetView are the Human's settings
(`asyncWidget: false`, `fleetView: false`, `inlineToolDisplay: "summary"`).

## Repository facts that shape the work

- `baseline/source.sha256` must be rewritten (`node scripts/check-baseline.mjs
  --write`) after the change; `baseline/imported-source.sha256` never changes.
- `check:openspec` already fails on `simplify-deck-band` (its `post-delivery`
  artifact is `ready`), independent of this change.
- The sandbox has no `node_modules`; `npm ci --offline` refuses on
  `undici-types@7.18.2` (`ENOTCACHED`). The stardeck package's own test
  script is `node --test --experimental-strip-types`, and its only runtime
  dependency is `@earendil-works/pi-tui`, which exists at 0.84.2 (pinned
  0.84.4) under another installed Pi package — a gitignored symlink makes the
  suite runnable with no install and no network. Formatter, linters, and
  `tsc` cannot run here.
