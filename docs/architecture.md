# Architecture

## Current imported composition

The baseline is one Pi package identity with four existing extension factories:

```text
root package manifest
├── Footer telemetry provider (`packages/footer`)
├── status and focus producer
├── Header Deck and telemetry producer
└── focused zero-row Vim command surface and external-editor consumer
```

The manifest lists exact entrypoints rather than flattening approximately 36,000 lines
into one file. Pi loads the package as one source; the modules continue to coordinate
through the event protocols that already isolate them.

Startup order is intentional:

1. Footer telemetry publishes session-cost snapshots for the deck row.
2. Status registers focus tools and publishes lifecycle/work snapshots.
3. Context Header consumes status and supplies the Header Deck renderer.
4. Pi Vim installs the focused editor component, renders that deck with its live mode,
   and routes composition through the external-editor adapter.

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
- `pi-vim:mode-change` — bounded editor mode events;
- `pi-mcp-adapter/status/v1` — optional MCP availability.
- `subagents:rpc:v1:*` (pi-subagents, external) — optional fleet feed: `ping`
  handshake, coalesced `status` reads, and the event names it advertises; no
  package, no rows.

These channels are compatibility boundaries. Consolidation may centralize their types
but must not silently change semantics or permit sensitive payloads. Selection is an
additive protocol-1 projection of explicit Session Work state; the focused change
lives in the room aim (`openspec/.focus`) and renders verbatim without selection;
suggestion is controlled vocabulary rather than generated prose. Active-run telemetry
contains only bounded child and subagent counts derived from Pi lifecycle events. It
never carries prompts, names, process identities, arguments, or child output. The deck
renders these as a fixed operational row above a bounded full-width selection canvas.
Its presentation keeps live runtime and the bold lifecycle anchor blue, uses regular
blue for explicit selection, and keeps ordinary activity neutral. Recovery activity and
its direction return to blue together; other ordinary direction remains green.
Incomplete progress stays neutral and right-aligned, while yellow/red remain reserved
for attention and blocked states.

The deck has no toggleable band (round 4, 2026-12-01): the engine cluster closes
line 1 beside the Human-owned subject (compacting right-to-left, and yielding
entirely before the subject would truncate), the machine tail closes line 2 after
the severity alert (yielding right-to-left so identity never drops), and the
OpenSpec Work tile and aim chip are retired. The live fleet — optional
`pi-subagents` children — renders as rows under the identity row from that
package's documented host contract: one row per running child by agent name with
the tool class in flight, counts, and tokens, and the `[needs you]` bracket for a
child awaiting the Human. Prompts, tool arguments, run ids, and child output never
enter the deck; the feed fails soft without the package.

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
