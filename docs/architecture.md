# Architecture

## Current composition

The package is one Pi identity with one entrypoint, `src/index.ts`, which composes
the imported modules in dependency-safe order:

```text
src/index.ts
├── pi-status store and /pi-status (src/pi-status.ts)
├── the working line — Pi's own indicator moved from the editor's top border
│   to its bottom-left (src/working-line.ts; wraps the live editor factory at
│   session_start and again at resources_discover, after the whole fan-out),
│   kept as `Working (sub-agents)` while the deck has a live child
│   (src/sub-agents-line.ts: the deck's fleet-live signal → Pi's working
│   message, and the line itself once the parent has settled)
├── Footer telemetry provider (`packages/footer`)
├── status and focus producer (`packages/status`)
├── Header Deck and telemetry producer (`packages/pi-stardeck`)
└── health (`/stardeck-health`, src/health.ts)
```

The vendored `packages/pi-vim-top-border` is preserved for provenance and is not
loaded; the live editor is the published `pi-vim-editor` package, whose factory
the working line wraps. The modules continue to coordinate through the event
protocols that already isolate them.

Startup order is intentional:

1. The pi-status store and the working-line hooks register first, so the wrap is
   in place before any deck pixel.
2. Footer telemetry publishes session-cost snapshots for the deck's clusters.
3. Status publishes lifecycle and subject snapshots (and still reads the room aim).
4. Context Header consumes status and supplies the Header Deck renderer.

Taskflow remains a separate optional Pi package. Its bounded runtime events are consumed
when present; it is not a dependency of this package.

## Stable protocol seams

The composed modules currently coordinate through:

- `pi-stardeck:footer-telemetry/v1` — session-cost snapshots from
  `packages/footer` (plus an optional quota seam);
- `pi-fancy-footer:widget` — complete protocol-1 widget snapshots (live wire
  between the deck and the Vim prompt rail; the name predates the footer
  fork's removal and is slated for renaming);
- `galactica-status:header` — bounded lifecycle, selection, suggestion, and active-run
  snapshots;
- `galactica-status:prompt-row` — prompt-rail telemetry;
- `pi-vim:mode-change` — bounded editor mode events, emitted by the Vim editor; the
  deck stopped consuming them when the activity row retired;
- `pi-mcp-adapter/status/v1` — optional MCP availability.
- `subagents:rpc:v1:*` (pi-subagents, external) — optional fleet feed: `ping`
  handshake, coalesced `status` reads, and the event names it advertises, plus
  `task:subagent:lifecycle` (a re-read nudge); no package, no rows.

These channels are compatibility boundaries. Consolidation may centralize their types
but must not silently change semantics or permit sensitive payloads. Selection is an
additive protocol-1 projection of explicit Session Work state; the focused change
lives in the room aim (`openspec/.focus`); the provider publishes its fields and the
deck renders no chip for them. Suggestion is controlled vocabulary rather than generated
prose. Active-run telemetry contains only bounded child and subagent counts derived from
Pi lifecycle events — never prompts, names, process identities, arguments, or child
output — and the deck renders none of it: live children render as fleet rows fed by
pi-subagents instead. Amber and red still escalate attention: quota windows past
80% used, blocked, resource warnings, and the warning band.

The deck is one framed block (round 12, 2026-12-02): a solid rule in the thinking
color closes it on top and Pi's own editor border closes it below. The subject
line leads — identity chips, the Human-owned subject, and the engine cluster
(compacting right-to-left, and yielding entirely before the subject would
truncate); the optional bands follow, each closed by its own dotted rule and
absent when empty — the live fleet and the warning band (`🔔`: one line per
`/pi-status` condition, errors first, then the aggregated notices — blocked,
companion notices, diagnostics, after the exact-text waiver); the identity row
closes (path and Git, the severity alert, the machine tail yielding right-to-left
so identity never drops). The OpenSpec Work tile and aim chip are retired. The
fleet — optional `pi-subagents` children — renders one row per running child: a
left cluster of agent name, `async`, `[needs you]`, and the tool class in flight
behind dim `⟩`, with counts, tokens, elapsed, model, and effort right-aligned:
whatever that package reports, painted, never timed (no timer; elapsed
advances on Pi's repaint cadence). Telemetry tiles read by meaning, each through
its own theme key: context `success`, quota `warning` (red from 80% used), CPU and
memory `muted`, MCP `success`/`error` by state, cost `borderAccent`, the model
`accent`. Prompts, tool arguments, run ids, and child output never enter the deck;
the fleet feed fails soft without the package. The working line rides the
editor's bottom border beside the Vim mode label, and reads `Working
(sub-agents)` while any child is live — Pi's own indicator while the parent
streams, the deck's own (the same pi-tui `Loader`, no clock of the deck's) once
the parent has settled; Pi's own always wins while present.

## Target module shape

The consolidation Plan should evolve toward bounded ownership such as:

```text
src/
├── index.ts              # composition root only
├── editor/               # modes, motions, operators, clipboard
├── external-editor/      # Pi action adapter, not private bridge logic
├── header/               # lifecycle and focus rendering
├── footer/               # responsive renderer and provider state
├── deck-surface/         # Header Deck renderer and live mode context
├── status/               # normalized project/runtime state
├── adapters/             # optional OpenSpec, Taskflow, Devbox, MCP
├── config/               # namespace, presets, legacy compatibility
└── compatibility/        # feature-detected Pi API boundaries
```

This is a direction, not permission to move files. Each confirmed Task should preserve a
runnable boundary and keep the imported trees available for comparison until their role
is deliberately retired.

## External editor boundary

The consolidated package selects Pi Vim's explicit `external-editor-only` surface. The
focused `ModalEditor` remains the input and hidden-draft authority, but in regular Pi
mode its render path returns only the Header Deck: no prompt text, editor frame, cursor,
or autocomplete rows. Pi's fullscreen layout reserves a core three-row editor slot, so
fullscreen may retain blank space and is not the target workflow.

The existing `PromptExternalEditor` adapter remains the single handoff used by direct
Ctrl-E and automatic Insert-producing commands. It resolves the already configured
external editor and owns the private temporary prompt file; this package does not alter
Neovim configuration or duplicate the private Neovim bridge. A centralized
`setMode('insert')` interception keeps the external-only surface's command state in
Normal, queues one request, and flushes it after the current command finishes mutating
cursor and draft text. While the handoff is active, the live deck rail resolves visually
to Insert without recursively changing command state.

Before launch, the adapter assigns the temporary file a known modification-time
sentinel. A successful exit whose file metadata moved away from that sentinel proves an
explicit write, including a same-content write. The returned saved bytes then submit
exactly once through the editor's ordinary Enter path. An unwritten exit, failed launch,
inactive controller, or duplicate request returns to Normal feedback without sending.
If a user writes, keeps editing, then exits without saving again, the last written bytes
are the honest submission boundary. Normal, Visual, and EX dispatch continue through the
focused custom editor, while previously unsupported Vim commands remain unsupported.
Restoring the enclosing Neovim terminal's `startinsert` mode remains Neovim configuration
and is intentionally outside this package.
