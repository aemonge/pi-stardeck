# status

A small local [Pi](https://pi.dev) extension that gathers project status and publishes
bounded snapshots on the `galactica-status:header` channel for the pi-stardeck deck. It
never renders anything itself.

## Architecture

```text
Pi tool lifecycle + session metadata + OpenSpec CLI + aggregate JSON state
                                  │
                                  ▼
                        normalized immutable state
                                  │
                                  ▼
                      bounded header snapshots
```

It registers no widgets and no tools. The deck consumes `galactica-status:header` and
renders the subject from it — nothing else; the room aim, lifecycle, selection, and
suggestion fields are published for the record and for `/galactica-status`. The three
commands it registers are `/galactica-status`, `/galactica-status-refresh`, and
`/galactica-status-debug`.

## Installation

Composed by the root `@aemonge-dev/pi-stardeck` package; do not install separately.

## OpenSpec detection

The provider uses the installed OpenSpec CLI and reads only each listed change's bounded
`.openspec.yaml` schema marker to distinguish Ramona Ideas from Plans:

1. `openspec list --json` finds changes, aggregate progress, state, and the OpenSpec
   root. Portfolio totals count completed/total Plans and Tasks; changes marked
   `schema: ramona-idea` are excluded and generic OpenSpec changes count as Plans. The
   deck renders none of these totals.
2. An explicitly selected change is matched by exact ID. With no explicit selection,
   focused collection stops; repository recency never chooses a change.
3. `openspec show <change> --json` supplies the concise title.
4. `openspec instructions apply --change <change> --json` supplies task state and the
   schema-resolved task artifact path.
5. The task artifact is read once per refresh to recover labels such as `3.8` and kinds
   such as Story, Spike, Lab, or Hack.

The focused change no longer lives in session state: the provider reads the
room aim (`openspec/.focus`) on every refresh and publishes its fields; the deck
renders no chip for them.

## Room aim and terminal title

The focused change is the Human's room aim — `pios-gate <slug>` writes
`openspec/.focus`, the cockpit reads it on every refresh and renders its five
fields, in this order:

```text
{change} ⟩ {artifact_name} {artifact-idx} › {task} ⟩ {next-step}
```

Read as-is, printed as-is: no prefixes, no relabeling. A missing field drops
its segment; absence never becomes zero; an aim without a change slug is no
aim at all. The agent never writes the file — it is the Human's word, written
by their terminal verbs.

Session Work and the `openspec_focus` tool are retired instruments: old
sessions' versioned custom entries restore fail-soft and carry no writers.
The subject falls back to the native session name (named by `pi-title`)
and then to legacy `session-subject` entries from old sessions, read
defensively and fail-soft.

Global routing belongs to native Ramona policy rather than this status package. This
package does not inject parent routing prompts, block parent tools, create Session Work
for a global route, or promote a raw request into OpenSpec focus. It continues to own
branch-local Session Work restoration, commands, titles, and footer publication.

The header projection uses the rich lifecycle `understanding`, `working`, `waiting`,
`assuring`, `learning`, `answering`, `blocked`, `listening`, or `aborted`. It separately
publishes one explicit selection with OpenSpec Task → Session Work precedence,
or `null` when no work is selected. A controlled suggestion enum communicates only
Human-facing reporting cues such as `requesting-validation`,
`awaiting-continuation`, or `requesting-redirection`; it never carries generated
prose. Direct tool
categories and known Taskflow phases move the lifecycle
without exposing arguments or raw node prose. Complete projects as
`awaiting Human validation` rather than Human acceptance. During a Taskflow tool run, structured
streaming state temporarily replaces the normal focus with the running top-level phase
ID, such as `working ⟩ work-fragment`; promoted child IDs and generated output remain
hidden. Visible assistant text moves it to `answering`; settling with selected work
moves it to `waiting`; no selected work returns to `listening`. Direct tool starts
describe the bounded operation, while tool completion immediately moves to a bounded
transition: read-only inspection → `finalizing current request`, mutation →
`reviewing applied changes`, and verification → `reviewing check results`. Parallel
tools keep the newest remaining operation visible until all complete; any failed
operation transitions to bounded recovery. This prevents a completed command from
looking permanently active while Pi prepares its next action. A Ctrl-C assistant stop
reason moves it to `aborted` and remains visible until the next turn resets it to
`understanding`. Legacy work titles still preserve the existing explicit fallback states for compatible
consumers. The additive selection field contains only an exact OpenSpec Task or
Session Work; otherwise it is `null`, so the deck renders a stable dim `󰓾 —`. `Direct
response` is never presented as selection and Human prompt text is never copied into it.

The header protocol also carries a bounded `activeRuns` aggregate. Bash is active from
Pi's `tool_execution_start` through `tool_execution_end` and contributes only one child
run. Subagent progress is read structurally from `pi-subagent` result details: a call is
active only after `sawAgentStart`, before `sawAgentSettled`, and while its `exitCode`
remains `-1`. Placeholder headline totals are never used because they include queued
calls. The aggregate contains only child-run and subagent integers; prompts, agent names,
PIDs, arguments, and child output are discarded. The main Pi process is intentionally
absent. The deck renders none of these counts; live children render as fleet rows fed by
pi-subagents instead.

The generic outer request has no `change` or `task` arguments and therefore creates no
durable focus side effect here. Existing specialized Taskflow calls may still acquire
exact OpenSpec focus from non-placeholder `change` and `task` arguments. Legacy `none`
placeholders are ignored. Human slash commands remain Human-owned manual controls; the
agent tool may act only on explicit Human direction or an exact declared Task handoff,
never inferred material Plan selection or Human validation.

The extension emits a fallback title immediately at session start, then updates it after
asynchronous OpenSpec metadata resolves:

- focused metadata: `π  {change} › {task-id} {short task}`
- focused IDs only: `π  {change} › {task-id}`
- Session Work validation: `π  Validate › {intent}`
- active Session Work: `π  {intent}`
- no focus: `π  {session name || repository basename || cwd basename}`

Control characters and repeated whitespace are removed, titles are bounded, and an
unchanged refresh does not emit a duplicate title update. Without explicit focus, the
aggregate snapshot still carries Plan and Task totals without selecting a change.

While focused, it prioritizes the active action over duplicated metadata:

```text
[-] 1/2 ▶ 1.1 Create root-level `greeting.txt` with exact contents
```

The ratio replaces a redundant percentage, the focused task replaces the change title,
and regular output is published without a producer-side character cap. The deck wraps
or truncates the subject only when the terminal width is genuinely exhausted.

## Diagnostics sources

The first existing aggregate JSON file is used:

- `.pi/status/diagnostics.json`
- `.pi/diagnostics.json`
- `.galactica/diagnostics.json`
- `.taskflow/diagnostics.json`
- `status/diagnostics.json`

A configured `sourceFile` takes precedence. Accepted aggregate fields include `errors`,
`blockers`, `warnings`, `diagnostics`/`findings`, `tests`, `typecheck`, and `updatedAt`;
nested `summary` and `checks` objects are also accepted. Filenames and word counts are
never displayed.

An optional diagnostics command must be expressed without a shell:

```json
{
    "diagnostics": {
        "command": ["my-status-command", "--json"],
        "runAutomatically": false
    }
}
```

The equivalent `{ "executable": "...", "args": ["..."] }` form is accepted. It runs only
on `/galactica-status-refresh`, or at the conservative configured interval when
`runAutomatically` is true. Pi's argument-array process API enforces the timeout and
terminates timed-out children.

## Orchestration sources

The first existing JSON state file is used:

- `.pi/status/orchestration.json`
- `.pi/orchestration.json`
- `.taskflow/state.json`
- `.taskflow/run-state.json`
- `.galactica/orchestration.json`

A configured `orchestration.stateFile` takes precedence. Useful fields include `phase`,
`state`/`status`, `activeWorkers`, `workers`/`agents`, `currentTask`, `openspecTaskId`,
`startedAt`, `elapsedMs`, and `updatedAt`. While orchestration is running, known phase
or node vocabulary is classified into an allowlisted title activity—understanding,
inspection, synthesis, planning, skill proposal, mutation, implementation, change
review, regression, verification, result review, recovery, waiting reason, or abort—and
attached to the current OpenSpec, Session Work, or explicit empty focus. Task
text, paths, generated prose, and promoted child IDs never enter the lifecycle title;
unknown vocabulary produces no activity. The bounded top-level phase ID is the only
exact Taskflow identifier shown. Named Taskflow runs invoked by the assistant through
Pi's tool API publish controlled activity immediately, then consume structured
`tool_execution_update` state for the live phase and restore normal focus when tool
execution ends, so validation is driven by ordinary conversation rather than Human slash
commands. The legacy `openspecTaskId` field is parsed for compatibility but never
establishes active task focus. No arbitrary process inspection occurs.

## Configuration

The optional configuration file is `~/.pi/agent/galactica-status.json` (the actual Pi
configuration directory in this installation). This repository keeps the source at
`.pi/agent/galactica-status.json` and links the runtime path to it; the same applies to
`.pi/agent/fancy-footer.json`. Defaults work without the status-provider file.

```json
{
    "version": 1,
    "enabled": true,
    "openspec": {
        "enabled": true,
        "change": null
    },
    "diagnostics": {
        "enabled": true,
        "sourceFile": null,
        "command": null,
        "intervalSeconds": 300,
        "runAutomatically": false,
        "timeoutSeconds": 15
    },
    "orchestration": {
        "enabled": true,
        "stateFile": null
    }
}
```

Unknown or invalid fields are ignored and reported by the debug command; they do not
prevent Pi from starting.

## Commands

- `/galactica-status` — concise integration and normalized-state summary.
- `/galactica-status-refresh` — reload configuration and refresh all enabled sources;
  this is the only default trigger for an optional command.
- `/galactica-status-debug` — project root, detected paths, source metadata, refresh
  timestamps, bounded errors, and currently published snapshots. Raw source files and
  command output are not dumped.

## Refresh and failure behavior

Initialization is fire-and-forget, so prompt rendering never waits for filesystem or
subprocess work. The fallback title is emitted synchronously before initialization.
Results are cached. Only small, directly relevant directories are watched
non-recursively; events are debounced. Footer snapshots and terminal titles are emitted
only when changed. Watchers and timers are closed on shutdown/reload.

Missing optional state hides its slot. Malformed or transiently unreadable state
preserves the last good value and marks it stale. Errors remain bounded and visible only
through debug output. Expensive test suites are never started unless explicitly
configured.

## Widget protocol

This package implements the import-free `pi-fancy-footer` **protocol 1** shipped by
`pi-fancy-footer` **3.0.1**:

- channel `pi-fancy-footer:widget`: complete `upsert` and `remove` messages;
- channel `pi-fancy-footer:ready`: republish current snapshots after footer startup;
- supported content is sanitized plain text with icon/color, optional theme-native bold,
  and row/position/alignment/fill/minimum-width defaults.

Protocol 1 does not expose semantic-status, priority, tooltip, or width-callback fields.
The producer therefore orders text by semantic priority and publishes complete regular
content; the deck owns final width allocation and truncation. The channel name
predates the footer fork's removal and is slated for renaming.

## Adding another provider

1. Add a module that returns a normalized domain value without rendering UI.
2. Add the value to `StatusSnapshot` and the atomic refresh batch.
3. Convert it to one stable namespaced widget in `publisher.ts`.
4. Add only direct candidate paths to the non-recursive watcher set.
5. Test malformed input, stale preservation, unchanged suppression, and removal.

## Uninstall

Remove the root package (`pi uninstall @aemonge-dev/pi-stardeck`) and run `/reload`.
