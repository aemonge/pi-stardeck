# Plan

> Spec: fleet-rows · `openspec/learnings/` does not exist (nothing consulted)

## Estimate

One focused session · ~250–350 line delta with tests · confidence high for the
renderer and parsers (pure, fully tested), medium for the feed (event/RPC
wiring cannot be exercised without a live pi-subagents; it is kept small and
fails soft).

## The committed frame

Wide (≥ 80 columns), two running, two more behind the cap:

```
󰆧 󰓦 󰁉 󰒘 ⟩ <subject>
┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
󰚩 scout  async        󰈢 grepping                           turn 2 › 4 tools › 󰆆 3.1K
󰚩 reviewer             󰏫 editing                            turn 3 › 7 tools › +2
┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
󰴻 <path> ⟩ <branch>
```

Attention rides the agent name in the deck's bracket shape:
`󰚩 reviewer  [󰱱 needs you]`. Under 80 columns the rows compact to one line:
`󰚩 scout › 󰚩 reviewer › +2`. No fleet → no rows, no rules added, deck
unchanged.

## Files

- `packages/pi-stardeck/src/fleet.ts` *(new)* — `FleetRow`, the tool-name →
  class map, `parseFleetSnapshot` (`asyncSnapshot.runs[]`), `parseFleetProgress`
  (foreground `details.progress[]`), `fleetRowsFromStatusReply` (reply without
  `asyncSnapshot` → `[]`), `renderFleetRows`. Pure; never reads `id`, `goal`,
  `task`, `recentOutput*`, `currentToolArgs`, `startedAt`.
- `packages/pi-stardeck/src/deck.ts` — `fleet?: FleetRow[]` on
  `HeaderDeckState`; the section between the subject rule and the identity
  row. Absent or empty → output byte-identical to today.
- `packages/pi-stardeck/index.ts` — the feed: RPC `ping` (1 s timeout) and the
  `ready` event both yield the advertised event names; subscribe once; any
  fleet event schedules one coalesced `status` read (250 ms; a read in flight
  queues exactly one more); `tool_execution_update`/`_end` on `subagent` feed
  the foreground rows; `session_start` resets; `session_shutdown` disposes.
  No `ping` reply, `success: false`, or missing `asyncSnapshot` → zero rows.
- `packages/pi-stardeck/test/fleet.test.ts` *(new)*, `test/deck.test.ts`.
- `baseline/source.sha256` via `--write` after the checks pass.

## Tests

1. Tool-name → class: `read`/`grep`/`bash`/`edit` families map; unknown and
   `mcp__*` map to no class.
2. `parseFleetSnapshot`: `running`/`queued` become rows; `complete`, `failed`,
   `stopped`, `partial`, `paused` do not; `needs_attention` sets attention;
   labels are bounded and stripped of ANSI/control characters; the row never
   carries `id`, `goal`, or timestamps.
3. `parseFleetProgress`: `running`/`pending` become rows; `task`,
   `recentOutput`, `recentOutputLines`, `currentToolArgs` never surface; the
   class comes from the last `recentTools[].tool`.
4. `fleetRowsFromStatusReply`: `success: false` → `[]`; no `asyncSnapshot` →
   `[]`; malformed runs → `[]`.
5. `renderFleetRows`: empty → `[]`; wide: at most two rows, `+N` on the last,
   every line within width, attention bracket present; narrow (< 80): one line;
   the rendered text never contains a prompt fed into the input.
6. `renderHeaderDeck`: fleet rows sit between two dotted rules above the
   identity row; with no fleet the OFF deck keeps its current line count.

## Verification

`check:baseline` → `test:stardeck` → formatter + lint on edited files →
`typecheck` → `check:composition` → `--write` baseline → `check:baseline` →
`check:openspec`. In this sandbox only the baseline manifest and
`test:stardeck` can run (see Investigate); the rest is the Human's host-side
list. Manual: a background subagent running → rows appear; a child hitting
`contact_supervisor` → bracket; pi-subagents absent → deck unchanged.

## Commit

One Step commit: `feat(deck): fleet rows from pi-subagents status`.
