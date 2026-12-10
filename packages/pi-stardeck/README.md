# pi-stardeck

A dependency-free Pi extension that coordinates the prompt information architecture
through Pi's supported widget and event APIs.

```text
────────────────────────────────────────────────────────────────────────
󰆧 󰓦 󱁉 󰒘 ⟩ Stabilize runtime and focus in the cockpit              󰚩 Opus › high ⟩ 󰆆 38% › 󰎞 2 ⟩ 󰃰 42%
┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
󰚩 scout ⟩ async ⟩ 󰗚 reading                    turn 2 › 4 tools › 󰆆 22.3K › 0:41 › opus › high
┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
🔔 WARN  galactica-status · openspec refresh failed; previous status is retained
🔔 graphify active · report available · update recommended
┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
󰴻 ~/projects/example ⟩ main › +0 ~1 ?1                           1 ⟩ 󰈸 3% › 󰘚 268M › 3/3 ⟩ 󰜦 $5.16
────────────────────────────────────────────────────────────────────────
```

The deck is a framed block — a solid rule above, Pi's own editor rule below — and
nothing sits behind a toggle:

1. **Subject line** — identity and companion chips lead, then the Human-owned subject; the
   engine cluster closes the right end: model › thinking ⟩ context › compactions ⟩ quota.
2. **Fleet band** — only while `pi-subagents` has live children: one row per running
   child, closed by its own dotted rule.
3. **Warning band** — only while there is something to say: one bell line per `/pi-status`
   condition (errors first), then the aggregated notices as one row, closed by its own
   dotted rule.
4. **Identity line** — the project path and Git segment; the severity alert
   and the machine tail close the right end: CPU › memory › MCP › cost, after the coding
   window's flame when the footer reports quota windows.

Two laws keep the frame honest. The engine cluster compacts right-to-left (quota, then
compactions, then context — model › thinking last) and renders only when the subject is
*identical* with and without it: the subject never wraps, loses a word, or gets cut for
chrome. The machine tail yields right-to-left so the identity row never drops. Below
about 24 cells of subject room the cluster yields entirely. The deck registers no
command of its own. Telemetry tiles read by meaning, each through its own theme key —
context `success`, quota windows `warning` (red from 80% used), CPU and memory `muted`,
MCP `success` or `error` by state, cost `borderAccent`, the model `accent` — so every
hue stays yours to retune in the theme.

## Fleet rows

With [pi-subagents](https://www.npmjs.com/package/pi-subagents) installed, each running
child renders as one row — a left cluster of agent name, `async`, the tool class in flight
(`reading`, `grepping`, `bash`, `editing`) and `[needs you]` when a child asks for the
Human, joined by dim `⟩`, with turn and tool counts, tokens, elapsed time, model and effort
trailing at the row's right end — whatever that package reports; the deck paints it and
never times it. Rows come from that package's documented host contract: its fleet
records name the rows, its status snapshot enriches them, and its events trigger coalesced
reads. Prompts, tool arguments, run ids, and child output never reach the deck, and an
anonymous lane never renders. Rows on screen carry a lease — 30 seconds after the last
read the deck re-reads, and a read that fails or goes unanswered clears them — so a
finished child never lingers. Without the package the deck is unchanged. To make the
deck the only fleet surface, set in Pi settings:

```json
{ "subagents": { "asyncWidget": false, "fleetView": false, "inlineToolDisplay": "summary" } }
```

## Identity

The extension refreshes bounded local Git branch and status data at session start, after
successful mutating tools, and when the agent settles; concurrent refreshes coalesce
without polling. The path is shown in full relative to home (`/home/aemonge/projects/example`
→ `~/projects/example`) and truncates ANSI-safely only when the terminal cannot preserve
both ends of the row. Git branch and state follow a blue minor `›`. Outside a repository,
one dim `›  (no Git)` state fills the slot and yields first on narrow terminals.
Slash-prefixed branches collapse the prefix to its initial and cap at 30 cells with
`...`. When `DEVBOX_PROJECT_ROOT` is present the path begins with the boxed Devbox
marker `[󰆧]`, never the variable's value. Companion extensions surface as leading
chips on line 1; MCP availability rides the machine tail as `healthy/total`, fed only
by the live `pi-mcp-adapter/status/v1` feed — availability telemetry, not a tool-call
counter. Neovim LSP inventory is neither collected nor shown: it does not establish an
agent-usable capability.

## Bounded vocabulary

Every slot is bounded, sanitized display vocabulary: ANSI escapes and control characters
are stripped, whitespace is normalized, and lengths are capped in code points — the
fleet agent and effort labels in display cells (40). No message content, thinking,
reasoning, prompts, tool arguments, or child-agent output enters the widget. The
`galactica-status:header` protocol publishes selection (exact OpenSpec Task,
then Session Work, otherwise `null`) and a controlled suggestion enum — never generated
prose; the deck renders the subject from it and nothing else. The room aim
(`openspec/.focus`) is read by the status provider on every refresh and published as-is;
the deck renders no chip for it. Terminal display-cell measurement and final truncation
remain Unicode- and Nerd-Font-aware, and no row ever exceeds the terminal width.

## Resources

Every three seconds on Linux, the extension discovers only Pi descendants through bounded
`/proc/<pid>/task/<pid>/children` reads, then reads their `stat` and `status` records
without shelling out or retaining process names, arguments, or paths. Memory sums private
anonymous resident pages (`RssAnon`) instead of counting shared file-backed pages once
per process; individual status-read failures fall back to that process's RSS, and an
unavailable `/proc` falls back honestly to current-process CPU and RSS. CPU is normalized
against Pi's available logical CPU capacity and capped at 100%. Sampling, smoothing,
publication, timers, and widgets are session-scoped and cleaned up on shutdown. Session
cost is Pi's native estimate in USD without trailing zeros; quota is the most constrained
provider-reported percentage, with an empty seam for providers (`packages/footer`).
When quota windows are reported, the tail paints icon-native tiles — `󰜦 $5.21 ⟩ 󰃰 12% ⟩
󰈸 62% › 󰅐 1:45` — and 80% used turns a tile's accent into a warning.

## Theme

Colors come from Pi's theme through the deck's widget protocol (historically the Fancy
Footer protocol, `pi-fancy-footer:widget`): accent for the subject, model, and path;
success for Git and the activity class; warning and error reserved for attention;
dim for missing facts. With the Gruvbox palette this is blue `#076678`, green `#79740e`,
aqua `#427b58`, yellow `#b57614`, and red `#9d0006`; only missing Git is deliberately
dim. The working spinner is Pi's own, embedded in the editor border by the Vim editor;
while `pi-subagents` has a live child it reads `Working (sub-agents)` — through
Pi's `setWorkingMessage` while the parent streams, and as the deck's own line,
the same `Loader`, once the parent has settled and children keep running.

## Test

```sh
npm install
npm run check
```

## Remove

Delete `./packages/pi-stardeck` from `.pi/agent/settings.json`, remove this
directory, and run `/reload`.
