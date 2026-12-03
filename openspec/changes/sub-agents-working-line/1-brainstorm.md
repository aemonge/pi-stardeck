# Brainstorm

> Spec: sub-agents-working-line · consult `openspec/learnings/` before drafting
> (no `openspec/learnings/` directory exists yet — nothing consulted)

## Pain

Pi's working line (`── ⠦ Working ────…── INSERT ─`, moved to the bottom border
by `src/working-line.ts`) speaks only for the parent: Pi core shows its indicator
at `turn_start` and clears it at `agent_end`. So while children run, the line is
either silent about them (a foreground `subagent` call — `Working`, true but
blind) or absent (async children after the parent settled — nothing at all,
only the fleet band says they are live).

Not a pi-subagents defect: that package never touches Pi's indicator (zero
references to `setWorkingMessage`/`setWorkingVisible` in v0.90.0) and keeps
active work visible through its own async widget and FleetView, which this
deck turns off on purpose (simplify-deck-band: the deck is the only fleet
surface). Pi core exposes no way to show its indicator while the main session
is idle (`setWorkingVisible(true)` acts only while `isStreaming`;
`showWorkingStatusIndicator` is private).

## Human verdict (2026-12-03)

> "identical to working but with (sub-agents)"

One truth — the deck's live fleet rows — drives both states:

| State | Line |
|---|---|
| parent streaming, no live child | Pi's own `⠦ Working`, untouched |
| parent streaming, live child | `⠦ Working (sub-agents)` through Pi's public `ctx.ui.setWorkingMessage` |
| parent settled, live child | the same line, synthesized by the working-line wrapper |

## Facts that bound it

- Pi 1.7.0's live message is `Working` — **no elapsed** (`defaultWorkingMessage
  = "Working"`; pi-tui's `Loader` appends nothing; the README's `(1m 18s)` was
  an illustration). Identical therefore means no clock of ours: the only
  animation is the `Loader` interval Pi's own indicator uses.
- Pi hands the editor any object with `renderInBorder(width)` and optional
  `renderSpinnerInBorder(width)` (`CustomEditor.setWorkingStatusIndicator`);
  Pi's own is a two-method subclass of pi-tui's public `Loader`. While embedded,
  Pi colors spinner and message both with `editor.borderColor`.
- Accepted edge: Pi's own `Working (<key> to interrupt)` hint, when it kicks in
  during a long parent turn, wins until the parent settles (Pi core is the API
  authority).

## Out of scope

The stale lifecycle label during a foreground child (`directToolHeaderActivity
('subagent')` is `undefined`); a count in the message; any settings toggle.
