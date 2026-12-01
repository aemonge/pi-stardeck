# Brainstorm

> Spec: fleet-rows · consult `openspec/learnings/` before drafting
> (no `openspec/learnings/` directory exists yet — nothing consulted)

## Pain

The Human now runs pi-subagents daily, and the fleet is invisible where the
eye already goes. pi-subagents owns three stock surfaces — the transcript rows
for its `subagent` tool (live child activity, elapsed clock, previews,
expand-on-key), the persistent FleetView panel, and an under-editor widget —
none of which speaks the deck's glyph vocabulary, and none of which lives in
the Header Deck. The deck already parses and bounds an `activeRuns
{ children, subagents }` counter (`gauge.ts`) and names a `subagent`
`RunSpan` kind (`status/src/types.ts`); nothing has drawn either since the
runs tiles retired (`4d9ae36`), and nothing in the repo talks to pi-subagents.

## Questions

1. Which surface is the pain — the transcript rows, or the deck band? The
   Human's sketch placed the rows **inside the deck**, between the subject
   rule and the identity row, "with more of our icons".
2. What may a row show? The repository boundary (`AGENTS.md`: no raw prompts,
   generated prose, tool arguments, or child output in status surfaces) and
   pi-subagents' own host projection agree: `asyncSnapshot.runs[].activity`
   carries `currentTool` as a **name only**, plus `turnCount`, `toolCount`,
   `activityState`, timestamps, and tokens on some rows. Foreground
   `details.progress[]` rows carry `agent`, `status`, `recentTools`, counts —
   and also `task` and `recentOutput`, which the deck must ignore.
3. Live only or log? Finished runs belong to the transcript, which
   pi-subagents already owns; the deck stays a glance, not a ledger.
4. Clock? The Human retired clocks in `simplify-deck-band` (`87d1dad`) and
   said "don't eat the time": no elapsed, no ticking.
5. What happens to pi-subagents' own widget and FleetView? Off, through the
   Human's own pi-subagents settings — this package never touches Pi config.

## Alternatives weighed

- **A. Zero code** — tune pi-subagents (`inlineToolDisplay: "summary"`,
  `asyncWidgetCollapsed`, `fleetViewPlacement`). Useful tonight; still their
  chrome, no fleet in the deck.
- **B. Deck-rendered transcript rows** via `pi.registerToolRenderer` —
  replaces pi-subagents' renderer wholesale; takes something away from it.
- **C. Fleet chip on line 1** — the smallest change, but a count is not a row.
- **D. Fleet rows inside the deck** — the Human's sketch. Chosen.

> Direction: D. Rows live between the subject rule and the identity row, wear
> the deck's glyphs (`󰚩` agent lead, class icons, `›` trail, `󰱱` attention),
> show running and needs-attention runs only, never a clock, never a prompt,
> an argument, or output. Under 80 columns the rows compact to one line.
> pi-subagents' widget and FleetView go off in the Human's settings.
