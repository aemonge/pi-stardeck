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
󰆧 󰓦 󱁉 󰒘 ⟩ <subject>                                󰚩 model › thinking ⟩ 󰆆 ctx › 󰎞 N ⟩ 󰉁 quota
┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
󰴻 <path> ⟩ <branch> › <git>        󰅙 N › 󰱱 N ⟩ /pi-status ⟩ 󰈸 cpu › 󰘚 mem › mcp ⟩ 󰜦 cost
┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
󰚩 scout  async        󰗚 reading                      turn 2 › 4 tools › 󰆆 22.3K
── ⠼ INSERT ─────────────────────────────────────────────────────────────── (Pi's editor rule closes it)
```

Attention rides the agent name in the deck's bracket shape:
`󰚩 reviewer  [󰱱 needs you]`. Under 80 columns the rows compact to one line:
`󰚩 scout › 󰚩 reviewer › +2`. No fleet → no rows, no rules added, deck
unchanged.

Human verdict 2026-12-01: the section sits **below** the identity row, so
identity stays anchored under the subject and the fleet grows toward the
prompt under its own dotted rule — Pi's solid editor rule closes the section. Row
fleet DTO (`data.fleet.entries`; the parent appears as `agent: "workflow"` and
never renders); tool class and counts are enriched from the snapshot by agent;
one row per agent — duplicate and fallback-named DTO entries never count;
a run with a fallback label and no named lanes renders nothing.

The `󰆆` tile rides foreground rows only: no async snapshot node carries
`tokens` (review finding 3), so the async row shows counts and nothing it
cannot know. A run `paused` for the Human (`contact_supervisor`) stays live
with the bracket; any other `paused` run is finalized (review finding 1).

Round 4 (Human verdict 2026-12-01): the hidden extra-info band is gone.
The engine cluster closes line 1, compacting right-to-left (quota, summaries,
context) so the Human-owned subject stays single, and yielding entirely when
the subject would otherwise lose a word. The machine tail closes line 2 after
the severity alert, yielding right-to-left so the identity never drops. The
OpenSpec Work tile and aim chip are retired with OpenSpec. The fleet section
opens under identity with a dotted rule and no label (Human verdict: two
children, two lines; one, one); Pi's solid editor rule closes it. `/stardeck-extra` and the `stardeckExtraInfo` setting are
retired — the deck registers no command.

## Files

- `packages/pi-stardeck/src/fleet.ts` *(new)* — `FleetRow`, the tool-name →
  class map, `parseFleetSnapshot` (`asyncSnapshot.runs[]`, and a run's live
  lanes from `children[]` with only the `(agent)` part of the lane name),
  `parseFleetProgress` (foreground `details.progress[]`),
  `fleetRowsFromStatusReply` (reply without `asyncSnapshot` → `[]`),
  `renderFleetRows`. Pure; never reads `id`, `goal`, `task`, `recentOutput*`,
  `currentToolArgs`, `startedAt`.
- `packages/pi-stardeck/src/deck.ts` — `fleet?: FleetRow[]` on
  `HeaderDeckState`; the rows under the identity row, no label; the engine
  cluster on line 1 and the machine tail on line 2 (round 4). Absent or
  empty fleet → no section.
- `packages/pi-stardeck/index.ts` — the feed: RPC `ping` (1 s timeout) and the
  `ready` event both yield the advertised event names; subscribe once; any
  fleet event schedules one coalesced `status` read (250 ms; a read in flight
  queues exactly one more); `tool_execution_update`/`_end` on `subagent` feed
  the foreground rows, replacing them only on a non-empty, changed parse and
  clearing them at `_end`; `session_start` resets; `session_shutdown` disposes.
  Rows are sticky: no `ping` reply, `success: false`, or a snapshot without
  live runs → zero rows; a status read that times out keeps the last rows and
  arms a 30 s lease; a failed or stale read is a `galactica-context-header`
  condition in `/pi-status` (the extra-info toggle stays the only command).
- `packages/pi-stardeck/test/fleet.test.ts` *(new)*, `test/deck.test.ts`.
- `baseline/source.sha256` via `--write` after the checks pass.

## Tests

1. Tool-name → class: `read`/`grep`/`bash`/`edit` families map; unknown and
   `mcp__*` map to no class.
2. `parseFleetSnapshot`: `running`/`queued` become rows; `complete`, `failed`,
   `stopped`, `partial` do not; `paused` does not unless `needs_attention`
   is set, in which case it becomes an attention row; `needs_attention` sets
   attention; `tokens` on a snapshot node is ignored (no node carries it);
   labels are bounded and stripped of ANSI/control characters; the row never
   carries `id`, `goal`, or timestamps.
3. `parseFleetProgress`: `running`/`pending` become rows; `task`,
   `recentOutput`, `recentOutputLines`, `currentToolArgs` never surface; the
   class comes from `currentTool` first, then the last `recentTools[].tool`.
4. `fleetRowsFromStatusReply`: `success: false` → `[]`; no `asyncSnapshot` →
   `[]`; malformed runs → `[]`.
5. `renderFleetRows`: empty → `[]`; wide: at most two rows, `+N` on the last,
   every line within width, attention bracket present; narrow (< 80): one line;
   the rendered text never contains a prompt fed into the input.
6. `renderHeaderDeck`: fleet rows sit between two dotted rules above the
   identity row; with no fleet the OFF deck keeps its current line count.
7. `fleetEventNames`: the advertised names come from a `ping` reply or the
   bare ping data `subagents:rpc:v1:ready` carries; failures and non-`subagent:`
   names yield nothing (review finding 2).
8. Guard: with an ANSI theme, no fleet line exceeds its width from 1 to 160.

## Verification

`check:baseline` → `test:stardeck` → formatter + lint on edited files →
`typecheck` → `check:composition` → `--write` baseline → `check:baseline` →
`check:openspec`. In this sandbox only the baseline manifest and
`test:stardeck` can run (see Investigate); the rest is the Human's host-side
list. Manual: a background subagent running → rows appear; a child hitting
`contact_supervisor` → bracket; pi-subagents absent → deck unchanged.

## Commit

One Step commit: `feat(deck): fleet rows from pi-subagents status`.
