# Execute

> Spec: fleet-rows · state legend: [ ] open · [x] done · ~ skipped

## Slice 1 — fleet.ts: types, parsers, renderer (TDD)

- [x] `npm run check:baseline` passes on the untouched tree (repo gate
      before any source mutation) — current source integrity PASS (90
      files), original import record PASS (87 files).
- [x] `test/fleet.test.ts` written first; watched RED:
      `ERR_MODULE_NOT_FOUND …/src/fleet.ts`, 1 fail.
- [x] `src/fleet.ts` GREEN for every fleet test (16/16); full stardeck
      suite 137 → 155, 0 fail.

## Slice 2 — deck: the section between the rules (TDD)

- [x] `test/deck.test.ts` gained the section test and the no-fleet lockstep
      test; watched RED: `actual: 1, expected: 2` dotted rules.
- [x] `src/deck.ts` GREEN; full stardeck suite 155/155.

## Slice 3 — feed wiring in index.ts

- [x] `ping`/`ready` → advertised event names → coalesced `status`;
      foreground `tool_execution_update`/`_end`; session reset and disposal.
- [x] Exercised through the real package entry with a fake Pi event bus and a
      fake pi-subagents answering `ping`/`status`: no rows before the
      snapshot; `ping` then exactly one coalesced `status`; the deck renders
      `󰚩 scout  async … 󰈢 grepping … turn 2 › 4 tools` between two dotted
      rules; a `subagent` `tool_execution_update` adds a foreground row with
      no prompt text and `_end` clears it; with no pi-subagents the ping
      times out quietly — zero status reads, one rule, deck unchanged.
- ~ `check:composition` needs `tsx` (`ENOTCACHED`); the package entry
      imports clean under `node --experimental-strip-types` instead.

## Slice 4 — gates and record

- [x] Formatter: `prettier 3.9.6 --check` on the five touched files — clean.
- [x] Types: `tsc 5.9.3 --noEmit -p packages/pi-stardeck/tsconfig.json` —
      exit 0 (strict, NodeNext, `test/**` included).
- ~ `eslint`, `biome`, root `tsc`, `check:composition` — host-side (see
      ledger).
- [x] `node scripts/check-baseline.mjs --write` (92 files), then
      `check:baseline` PASS for both manifests.
- [x] One Step commit containing only declared source, tests, the current
      baseline manifest, and this change's artifacts.

## Ledger

- Setup: baseline manifest PASS (90 files); stardeck suite 137/137 on the
  untouched tree, run via `node --test --experimental-strip-types` with a
  gitignored `node_modules/` of symlinks into another installed Pi package
  (`@earendil-works/pi-tui`, `pi-coding-agent`, `pi-ai` 0.84.2 — pinned
  0.84.4; `@types/node` 24.13.3; `typescript` 5.9.3 and `prettier` 3.9.6 —
  both exactly the pinned versions).
- Ruling: the executing skill's `.superpowers/sdd` ledger is not gitignored
  here and the house record is the OpenSpec change — this file is the
  ledger. Cost if wrong: none to the product; a reviewer expecting an SDD
  ledger looks in the wrong place.
- Ruling: feed wiring stays in `index.ts` in the file's closure pattern; the
  pure parts are unit-tested and the wiring was exercised end-to-end with a
  fake bus (Slice 3) rather than unit-tested. Cost if wrong: a feed bug
  surfaces only live.
- Ruling: `npm ci --offline` refused (`ENOTCACHED undici-types@7.18.2`);
  no network install was run. Cost if wrong: `eslint`/`biome` findings reach
  the host-side gate.
- Ruling: the first deck test failed on a look-alike glyph — the expected
  literal was U+F0D3B while `deck.ts` draws U+F07B. The test was fixed to
  name the code point (`\u{F07B}`); the code was right. Cost if wrong: none.
- Ruling: the first smoke run rendered the warning widget, not the deck
  (the harness kept the last `setWidget` component). Harness fixed; the
  feed was right. Cost if wrong: none.
- Note: root `tsc --noEmit` against the symlinked `pi-coding-agent` 0.84.2
  fails on untouched `src/pi-status.ts:270` (`session_compact_failed` is a
  0.84.4 event) — a version artifact of the sandbox, not this change.
- Pre-existing: `check:openspec` fails on `simplify-deck-band`
  (`post-delivery` still `ready`) before this change; this change adds a
  second incomplete change until its own `post-delivery` artifact exists.
- Deferred (minor): `galacticaContextHeader` cyclomatic complexity 51 → 76;
  extracting the feed into a factory would make it unit-testable.
- Deferred (minor): workflow children render as one row per top-level run,
  not one per lane.
- Not committed: `fleet-preview.sh` (repo root) is the throwaway preview
  spike; delete it or move it into this change as a showcase.

## Review fix pass (whole-branch reviewer on 93e2670..7bee5a1)

Re-graded by what a live session gets. Critical: none.

- Final: fixed Important 1 — a run `paused` for the Human never showed the
  bracket — `a run paused for the Human stays live with the attention flag`
  RED→GREEN, suite 159/159.
- Final: fixed Important 2 — the `ready` handshake could never fire (bare
  ping data, no reply wrapper) — `the handshake yields the advertised names …`
  RED→GREEN, suite 159/159; smoke: unanswered ping + bare `ready` still
  starts the feed.
- Final: fixed Important 3 — dead token read on async snapshot rows —
  `needs_attention marks the row; async snapshot rows carry no token tile`
  RED→GREEN, suite 159/159; plan frame corrected.
- Final: fixed Minor 4 (`fleetStops` grew one closure per status read), 5
  (`editor-deck` surface never started the feed), 8 (foreground class now
  reads `currentTool` before `recentTools`, test RED→GREEN), 9 (comment no
  longer cites the untracked preview) — all inside code the pass touched;
  smoke: `editor-deck` fed and rendering the fleet.
- Final: minor (deferred): 6 — `+N` can be dropped at a ~30-column compact
  width or with a double-cell CJK label near 80; the Human's terminals are
  wider and Latin-only today.
- Final: minor (deferred): 7 — row order lists async runs first, so a
  blocked-on foreground child can land in `+N`; kept because that is the
  Human's approved sketch. One-line swap (`index.ts` `fleetRows`) if wanted.
- Final: minor (deferred): 10 — the ANSI-theme width guard now exists (widths
  1–160); a double-cell CJK label is still untested.
- Final: minor (deferred): 11 — `FLEET_COMPACT_WIDTH` exported but unused
  outside; `color()` and the two regexes duplicate `deck.ts` (house pattern:
  each deck module carries its own).
- Ruling: the reviewer's process note — commit the fake-bus harness with
  fixtures copied from the bundle — is declined for this Step; the two
  smokes live in the session record, not the repo. Cost if wrong: the next
  feed change re-derives the harness.
- Reviewer declined to judge (left open, none blocks validation): extension
  load order in the Human's Pi; whether `async: true` launches through the
  tool path carry `details.progress` (a brief non-`async` duplicate row if
  so — the deck ignores `details.background`); CJK ambiguous-width glyphs
  (pre-existing, shared with `deck.ts`); pi-tui 0.84.4 vs 0.84.2 (no width
  or truncation change listed in the changelog).

## Validation fix pass (Human live test, 2026-12-01)

The Human ran three background lanes plus one foreground child and watched
the deck open and close. Evidence: the one visible row had no `async` tag
(foreground path), the three lanes never had a row, and the async path
showed nothing while pi-subagents reported `4/4 running`.

- Final: fixed 1 — workflow launches emit no `progress[]` (`results: []`);
  lanes now render from `asyncSnapshot.runs[].children[]`, agent taken from
  the `(agent)` suffix so goal text never reaches the deck — `workflow lanes
  become rows from the snapshot children` RED→GREEN (first GREEN bounded the
  name before extracting the agent; extract-then-bound), suite 160/160.
- Final: fixed 2 — rows are sticky: only a snapshot (even empty) or a failed
  reply replaces them; a timed-out read keeps the last rows and arms a 30 s
  lease; a failed or stale read surfaces as a `galactica-context-header`
  condition through `/pi-status` and the line-1 rider — smoke: rows survive
  a hung read with zero re-renders; a failed reply clears them.
- Final: fixed 3 — foreground rows replace only on a non-empty, changed
  parse and clear only at `tool_execution_end`; the deck re-renders only
  when rows change — smoke: empty and identical updates ignored.
- Final: fixed 4 — `1 tool` singular — RED→GREEN.
- Ruling: no `/stardeck-fleet` diagnostic command — `gauge.test.ts` and
  `surface.test.ts` lockstep the Human's law that the extra-info toggle is
  the only deck command; the status store is the house channel. Cost if
  wrong: one fewer shortcut.
- Ruling: `›` stays dim inside fleet rows (the look the Human approved in
  the preview) although the deck's `minorSeparator` paints it accent
  (reviewer child, graded Important). Cost if wrong: one visual
  inconsistency to revisit.
- Final: minor (deferred): `active_long_running` lanes look like ordinary
  running rows (oracle child); a distinct glyph needs a law of its own.
- Final: minor (deferred): `renderHeaderDeck` guards `width <= 0` but not
  `NaN`, and `truncateToWidth(NaN)` never truncates (scout child;
  pre-existing at `deck.ts:649`).
- Final: minor (deferred): a label cut at 40 code points can sever a ZWJ
  emoji sequence (scout child).
- Final: minor (deferred): pin the paused/attention law with a fixture
  copied from the bundle (oracle child).
- Human-owned: `"subagents": { "asyncWidget": false, "fleetView": false,
  "inlineToolDisplay": "summary" }` in Pi settings silences pi-subagents' own
  widget and FleetView beside the deck; this package never writes it.

## Validation round 2 (Human, 2026-12-01): empty-looking rows, layout below identity

- Finding: every lane rendered as `subagent  async` with no class or counts.
  Evidence from the run directory: live workflow lanes are separate
  top-level runs whose `label` falls back (the job carries no agent list),
  the parent workflow is a container with empty `children[]`, and the agent
  name lives in `steps[0].agent` — visible to a host only through
  `children[].name` when steps are loaded, or through the fleet DTO.
- Final: fixed — rows take names and tokens from `data.fleet.entries`
  (resolved agents; the `workflow` parent is skipped), class and counts are
  enriched from the snapshot by agent, and a run with a fallback label and
  no named lanes renders nothing — `rows take their names from the fleet
  DTO …` and `without the fleet capability …` RED→GREEN; two older tests
  restated to the new law (the `subagent` fallback was the defect); suite
  162/162.
- Final: fixed — the fleet section sits below the identity row between its
  own two dotted rules (Human verdict: "super mega ideally") — deck test
  restated, smoke expectations updated.
- Final: fixed — a fleet entry that duplicates a live foreground child
  yields to the foreground row (the DTO lists foreground children too).
- Final: fixed (reviewer child, Minor) — a lease firing after its read
  already settled no longer flips `fleetStatusInFlight` under a newer read
  (`done` guard in `finish`).
- Ruling: the reviewer child's "`startFleetFeed` from the factory" finding
  is a misread — the call lives inside `session_start` and its listener is
  tracked in `fleetStops`; no change. Cost if wrong: none.
- Final: minor (deferred): no test asserts zero timers and listeners after
  `session_shutdown` (reviewer child).
- Not ours: Pi core's `⠼ Working (33s)` line; pi-subagents' own widget and
  FleetView until the Human sets the three settings keys.

## Validation round 3 (Human, 2026-12-01): phantom `+1`, closing rule

- Finding: `+1` with two lanes live — the fleet DTO lists more candidates
  than the lanes (a control's child, or an entry named by a mode); and the
  section closed with its own dotted rule where the Human wants Pi's solid
  editor rule to close it ("should be").
- Final: fixed — fleet entries collapse to one row per agent and skip the
  same fallback names the snapshot law skips — `one row per agent …`
  RED→GREEN, suite 163/163.
- Final: fixed — the section opens with one dotted rule and the editor rule
  closes it — deck test restated, smoke updated.
- Note: class and counts still depend on the snapshot having loaded a
  lane's steps; names and tokens are guaranteed by the DTO.

## Round 4 (Human verdict 2026-12-01): no hidden band; clusters ride lines 1–2; fleet labelled

- Finding (Human): the extra-info band was hidden telemetry; with OpenSpec
  gone from the Human's workflow the identity row's right end was a
  permanent `(unfocus openspec)` placeholder; the fleet section wanted a
  label, "not the literal SUB-AGENTS".
- Final: built — `/stardeck-extra`, the `stardeckExtraInfo` setting, the
  band, the OpenSpec Work tile and the aim chip are retired. The engine
  cluster closes line 1, compacting right-to-left (quota, summaries,
  context) so the subject stays single, and yielding entirely when the
  subject would otherwise lose a word (`bandWrap` caps at two lines and
  drops the tail silently, so the law compares collapsed text). The machine
  tail closes line 2 after the severity alert and yields right-to-left so
  the identity never drops. The fleet section opens under identity with a
  dotted rule and the dim label `󰚩 fleet`; Pi's editor rule closes it.
  Evidence: suite 161/161 — new-law tests RED first; about 25 old-law tests
  restated or retired by name, several of them the Human's own earlier
  amendments ("the engine cluster leaves line 1", "the extra-info toggle is
  the only deck command") reversed by this verdict; prettier 3.9.6 and tsc
  5.9.3 clean; calm smoke OK on the new frame.
- Ruling: the cluster compacts before the subject wraps and yields before
  the subject truncates — "never truncates for chrome" extended to it.
  Cost if wrong: a ~120-char subject loses the model tile at 79–99 columns.
- Ruling: `⠼ Working` (Pi's standalone working loader) parked —
  `setWorkingVisible(false)` and `embedWorkingStatus` are Pi 1.7.0 extension
  APIs absent from the pinned 0.84.x types, and hiding the row outright
  would leave no working indicator (the deck retired its own). Cost if
  wrong: one more row until the embed step.
- Ruling: quota-tile tests that stood on the long-branch `fixture()` now use
  a short subject — they are about tiles, not the branch; the cluster law is
  pinned separately in `preserves width and essential deck structure…`.
- Final: fixed (scout lane, round 3) — attention survives same-name lanes
  (OR across rows) — RED→GREEN, suite 161/161.
- Final: fixed (reviewer lane, round 3) — stale test title and plan text.
- Not ours: Pi core's `⠼ Working` row; pi-subagents' own widget and
  FleetView until the Human sets the three settings keys.

## Round 5 (Human, 2026-12-01): working spinner embedded; docs and tape; probe expectation

- Final: built — `ModalEditor` passes `{ embedWorkingStatus: true }` to
  `CustomEditor` (Pi 1.7.0), so Pi draws its working spinner inside the
  editor border instead of on a standalone row. The pinned 0.84.x types
  predate the option, so the base is widened through a typed cast with a
  SAFETY comment; older Pi ignores the extra argument. Provenance recorded in
  `packages/pi-vim-top-border/LOCAL-CHANGES.md`. Evidence: `tsc` clean on
  the vim package against the pinned types; the package's own tests need
  `tsx` and did not run here.
- Final: fixed — `test/local-load-probe.test.ts` still expected
  `stardeck-extra` among the local package's commands (foreground scout);
  removed. Needs `tsx` to run — unverified here.
- Final: built — README "The cockpit" and the module list describe the
  round-4 frame, the fleet section, and the recommended pi-subagents
  settings; `docs/architecture.md` records the frame and the external
  `subagents:rpc:v1:*` seam; `demo/pi-stardeck.tape` waits on the new
  frame's strings (`/demo-room/`) instead of the retired activity row and
  aim chip. The GIF is re-recorded by the Human (`vhs` is not available
  here).
- Reviewer lane (round 3): layout verdict OK; stale strings corrected.
- Pre-existing, not ours: 18 `as unknown as` casts in the imported pi-vim
  fork (pi-lens advisories; the repo's own lint gate could not run here).

## Round 6 (Human, 2026-12-01): rows that outlived their runs; identity law for the cluster

- Finding (Human): two rows stayed on screen — `scout 74.0K` and an anonymous
  `subagent` — while pi-subagents reported no active runs and no fleet.
  Cause: the lease armed only on a *timed-out* read, so a run that ended
  without a final event left its last snapshot on screen indefinitely; and
  `childRow` still fell back to `subagent` for a lane without a name.
- Final: fixed — rows on screen carry a lease: 30 s after the last successful
  read the feed re-reads; a re-read that fails or times out clears the rows
  (`stale` condition in `/pi-status`). Anonymous lanes never render (snapshot
  children and foreground rows alike) — `anonymous lanes never render …`
  RED→GREEN; suite 163/163; lease smoke: silent pi-subagents → re-read →
  cleared.
- Finding (scout lane): two holes in the cluster yield law — a lone 40-char
  word at width 50 was cut by the row fit while the cluster stayed, and a
  short subject wrapped at 34–35 when it fit on one line alone.
- Final: fixed — the cluster renders only when the subject is identical with
  and without it (same lines, same text, line 1 uncut) — `the cluster renders
  only when the subject is identical …` RED→GREEN; the wrap and
  responsive-collapse tests restated to the law (the model rides line 1 only
  when the subject is unaffected — with the 118-char fixture subject, only at
  160); suite 163/163.
- Ruling: the identity law replaces "stays single / never truncates" — one
  sentence, monotonic in width, and the subject never pays for chrome in any
  way. Cost if wrong: the model tile is rarer on narrow terminals.
- Deferred (minor, reviewer lane, 14 items — all deletions, pre-existing dead
  code exposed by the Work-tile and aim-chip retirement): `OPEN_SPEC_ICON`,
  `deckWorkSegments`, `formatDeckWorkLabel`, `DECK_TITLE_TARGET_MAX`,
  `parseTitleWork` readers, `HeaderDeckModeRail`, unread
  `contextTokens`/`contextWindow`/`lsp`/`mode` fields and the `vimMode`
  subscription that feeds them, `ContextHeaderModeRail`, exports with no
  external reader, `semanticColor`, `trailingBare`, publisher fields parsed
  but never read, `approvalRequired` always false, `parseTitleActivity`.
  Proposed as its own cleanup Step.

## Round 7 (Human, 2026-12-01): no label

- Finding (Human): "I don't need a label at all — two sub-agents, two lines;
  one, one line."
- Final: built — the fleet section is a dotted rule and then the rows;
  `renderFleetLabel` deleted; README, architecture and plan no longer
  promise a nameplate — `the fleet section is a dotted rule then the rows —
  no label, no closing rule` RED→GREEN, suite 163/163; prettier and tsc
  clean; calm smoke OK.

## Round 8 (audit lanes, 2026-12-01): lease hygiene and the fit check's lead

- Finding (scout lane): `finish()` untracked the status timeout without
  clearing it, so a phantom `timeout` settled one second after every
  successful read and armed a lease — one RPC every ~31 s forever, even with
  no rows on screen; `settle` lacked a once-only guard; `session_start` never
  stopped a previous feed, so a session that starts without a shutdown stacks
  `ready` listeners.
- Final: fixed — `finish` clears the timeout, `settle` settles once, and
  `session_start` stops any previous feed before starting a new one. Lease
  smoke and calm smoke green; suite 164/164.
- Finding (reviewer lane, P1): the identity law's fit check budgeted the band
  line against `subjectRoom`, but the row fit also pays the 10-cell chip
  lead, so a lone 20–29-character word at width 50 was still cut beside the
  cluster.
- Final: fixed — the fit check is `visibleWidth(line 1) <= subjectRoom −
  lead.width` — `the fit check pays the chip lead …` RED→GREEN; suite 164/164.
- Final: minor (deferred, reviewer lane P2): `fitWithoutDanglingSeparator`
  strips a trailing `›` only in the cluster-less render — a pre-existing
  asymmetry of the dangling-separator strip.
- Verdicts: two leases impossible (single slot); a lease firing mid-read
  folds into the queued read; no cleared-but-live row.

## Round 9 (Human, 2026-12-01): rows that look alive

- Finding (Human): live lanes looked frozen — name and tokens only — because
  a workflow's child jobs carry no agents list: in the snapshot they are
  anonymous `single` runs with real counts, which the parser skips on
  purpose, so the fleet row never received their turn/tool counts.
- Final: fixed — the fleet entry and the anonymous run share the child's
  `startedAt`; that is the join (never ids or keys), and the row gains the
  run's class and counts — `an anonymous run lends its counts to the fleet
  row that started with it` RED→GREEN; suite 165/165; lease and calm smokes
  green. Rows still leave on the completion event (observed live by the
  Human) or by the lease.
- Audit lanes (round 8 validation): docs drift list (package READMEs and
  architecture still describe the four-row frame, activity band, focus chip,
  `activeRuns`, telemetry row) and a dead-code pre-flight — safe outright:
  `HeaderDeckModeRail`, `DECK_TITLE_TARGET_MAX`, `semanticColor`,
  `trailingBare`, `ContextHeaderModeRail`, five exports with no reader;
  delete-with-tests: `OPEN_SPEC_ICON`/`deckWorkSegments`/`formatDeckWorkLabel`
  (~10 assertions), unread fields + `vimMode` subscription (12 fixture lines),
  `parseTitleActivity` and friends (~15); keep `parseTitleWork` (contract
  parity) and the publisher fields (~45 assertions for no visible gain);
  `approvalRequired` is a wire flag — delete the deck reader only. Both
  proposed as their own Steps.

## Lean Step (Human: "docs, lean, both!", 2026-12-01)

Pre-flighted by the reviewer lane (round 8 validation); every "never read" claim
re-verified against the code before deletion.

- Deleted with no reader: `HeaderDeckModeRail`, `ContextHeaderModeRail` and the
  `modeRail?` renderer parameter, `minorSeparator`'s never-passed `semanticColor`,
  `identityCluster`'s always-false `trailingBare`, the unread `contextTokens` /
  `contextWindow` / `lsp` / `mode` fields of `HeaderDeckState` and the `vimMode`
  subscription that fed only `mode` (with `parseVimMode`, `VIM_MODE_CHANNEL`,
  `VimMode`), `DECK_TITLE_TARGET_MAX`, the Work-tile trio (`OPEN_SPEC_ICON`,
  `deckWorkSegments`, `formatDeckWorkLabel`, `DeckWorkSegment`), and in the
  status provider the activity machinery the wire never carries
  (`TITLE_ACTIVITY_CLASSES`, `TITLE_TARGET_MAX`, `TitleActivityState`,
  `parseTitleActivity`, `shortenTitleTarget`) — `activity` is `null` on the wire
  and the builder no longer takes it.
- Un-exported with no external reader: `formatDeckPercent`, `formatDeckCpu`,
  `formatDeckBytes`, `collectDeckNotices`, `machineCornerSegments`.
- Deck reader only: `approvalRequired` stays a `galactica-status:header` wire flag;
  the deck no longer narrates it (the blocked signal still does).
- Kept by ruling (pre-flight): `parseTitleWork` (contract parity), the publisher
  fields parsed-but-unread (~45 assertions for no visible gain),
  `lspCapability`/`stopLspStatus` (feed `publishCapabilityHealth`), the
  `contextWindow` local (feeds the context percent), `src/title.ts` and
  `src/deck-surface.ts` (adjacent, no live importer — out of this Step's scope).
- Tests: stardeck 164/164 (approval-notice test restated; Vim-mode assertions,
  the Work-tile render-law test, and the deleted fixture fields retired); status
  111/111 (two activity tests retired, three restated to `activity: null`);
  prettier and tsc clean on both packages; lease and calm smokes green.
- docs/architecture.md: `pi-vim:mode-change` noted as emitted but no longer
  consumed by the deck.

## Release gate Step (Human: `just publish 0.18.0`, 2026-12-01)

- First full `npm run check` on the host toolchain. Fixed along the way: two
  eslint leftovers from the lean Step (`DeckTitleWorkState` import,
  `SPAN_ID_MAX`); `scripts/check-package.mjs` still expected the retired tape
  waits (`/hello-script/`, `/waiting/`) — now requires `source
  demo/setup-demo.sh` and `/demo-room/`; `demo/setup-demo.sh` ships in the
  package (`files` + `REQUIRED_FILES`); the tooling fixture tape updated to
  match.
- Result: baseline, packed artifact, README/VHS, extracted load, prettier,
  biome, eslint, typecheck (root + workspaces), tooling 24/24, status
  111/111, stardeck 164/164, footer 28/28, vim 37/37, composition PASS
  (1 extension, 5 commands, 0 tools). `check:openspec` fails only on
  pending post-delivery artifacts (`simplify-deck-band` pre-existing,
  `fleet-rows` new) — the Human's gate verb.

## Round 10 (Human, 2026-12-02): temperature colors, fleet above the deck, the working line

- Finding (scouts + settings): the live editor is upstream `pi-vim-editor`
  0.10.1, not the repo's fork; the root package composes only `src/index.ts`,
  so round 5's fork embed never reached the Human's screen. Upstream embeds
  Pi's indicator in the TOP border on its own (`index.ts:95` fallback
  constructor) and draws the mode label by overriding the instance's
  `renderBottomBorder` (`attach.ts:117,670-677`). `getEditorComponent()`
  returns the factory. Pi's indicator message carries the elapsed the Human
  sees (`Working (7s)` observed live) — nothing installed sets it; the deck
  owns no clock.
- Final: built — `src/working-line.ts`: `installWorkingLine` captures the
  registered editor factory and re-registers one that builds it and patches
  the instance: the top border becomes the base rule (rebuilt via
  `borderColor`, scroll borders keep upstream's), the bottom border gets
  Pi's `renderInBorder` text at its left, rebuilt from border-colored pieces
  (`spliceIndicator`, ANSI-aware label detection, spinner-only degrade), the
  `↓ N more` scroll border left untouched. Seven unit tests (RED first; three
  expectations corrected for miscounted indicator widths — the implementation
  was right). Wired at `session_start` in `src/index.ts`.
- Final: built — separators (`⟩`, six sites), the `› low` tile and the alert
  separators follow the thinking level (`thinking${Level}`, fallback
  `thinkingHigh`) — test RED first, suite 165/165.
- Final: built — the fleet rows lead the deck under their own dotted rule
  (Human verdict 2026-12-02: above the subject line) — test RED first.
- Ruling: monkey-patching the registered editor instance instead of a
  delegating wrapper — Pi calls the hooks on the instance it renders; a
  wrapper that delegated `render()` would never see `renderBottomBorder`.
  Cost if wrong: upstream changes its instance shape; the patch checks every
  hook before use and is a no-op without them.
- Note: the Human's Pi loads the PUBLISHED package (`npm:@aemonge-dev/pi-stardeck`
  0.18.0, a copy), not the working tree — testing requires a path link
  (`pi install /home/aemonge/projects/pi-stardeck`) or a release.

### Round 10 amendment (reviewer, synchronous, before commit)

- Important 1 — the hook patch could never satisfy upstream's own border
  check: `attach.ts` resets `borders` on every render and `native()` demands
  the rendered rows equal exactly what its hooks returned (that check gates
  visual-mode highlighting and the motions' `view`). Redesigned: wrap the
  `render` upstream already installed (its check runs on its own lines), then
  rewrite the two border rows — top back to the plain base rule rebuilt via
  `borderColor` at `width`, bottom with Pi's indicator at its left; content
  rows untouched. Tests RED→GREEN: top/bottom move, idle untouched, scroll
  top border untouched, idempotent double patch.
- Important 2 — the wrapper factory dropped upstream's `OURS` marker, so its
  reload guard would re-wrap into double labels: `Object.assign(wrapper,
  registered)`; and on `/reload` the registered factory can be our own
  previous wrapper — the new wrapper builds on the saved `upstream`, never on
  a wrapper (test RED→GREEN). Confirmed upstream calls `attach` inside its
  factory (`src/index.ts:96`) in its `session_start`, before ours.
- Minors: `formatWorkingElapsed` and its test deleted (no caller — Pi carries
  the elapsed); an absent thinking level stays dim instead of turning violet;
  `installWorkingLine` and the scroll case now tested.
- Gates: working-line 8/8, tooling 32/32, stardeck 165/165, lint, tsc,
  composition PASS (1 extension, 5 commands, 0 tools).

## Round 11 (Human, 2026-12-02): the working line after a hard reload — load order

- Finding (three read-only lanes + the new session file): the "hard reload"
  was a process restart (`2026-12-02T11-44-36-907Z`, `parentSession: null`),
  not `/reload`; no extension error recorded. The takeover never ran: the
  gitignored `.pi/settings.json` declares `".."`, and Pi 1.7.0 pushes
  project-scope packages before user-scope ones, deduping local packages by
  resolved path (first position wins) — so pi-stardeck loaded BEFORE
  `npm:pi-vim-editor`, `installWorkingLine` found no factory and no-op'd,
  upstream installed its raw editor: native `── ⠏ Working ──` on top, bare
  `INSERT` below. Outside the directory the user-scope order (pi-stardeck
  last) worked.
- Ruling (Human: "do A"): the code grows the second chance, the config stays.
  The package decorates another extension's editor, so it must not depend on
  load order; the repo's identity is the user-level path install
  (`pi install "$(pwd -P)"`, README.md, docs/development.md) and nothing asks
  for `--local`.
- Final: built — `src/index.ts` hooks `resources_discover` (fired after the
  whole `session_start` fan-out, reason startup|reload; already typed in the
  pinned 0.84.4) with the same `installWorkingLine(ctx)`. No logic change in
  `src/working-line.ts`: a re-run builds on `upstream`, never nests. Tests:
  wiring RED→GREEN (`test/local-load-probe.test.ts`: the composition
  registers `resources_discover`); a flipped-order sequence test in
  `test/working-line.test.ts` (green by construction — it pins that no
  "already attempted" latch grows). Cost: in the normal order the wrap runs
  twice — one extra editor rebuild per session bind (startup, reload,
  new/resume/fork); `setCustomEditorComponent` restores text, handlers and
  the indicator, so nothing is lost.
- Open: Human live validation — restart Pi inside the repo (keep
  `.pi/settings.json`, that is the repro): plain top rule while working,
  `── ⠦ Working (Ns) ──…── INSERT ─` at the bottom; then `/reload` and
  repeat. Optional hygiene, Human's call: `pi remove --local ..` (needs
  `ALLOW PI CONFIG`).

## Round 12 (Human, 2026-12-02): subject first, the warning joins the deck, a frame rule, FleetRow v2

- Verdict (Human, four live mockups): the subject line leads; the fleet
  band and the warning band follow, each closed by its own dotted rule and
  absent when empty; identity closes. A solid rule frames the block on top
  (the editor's own border closes it below). Reverses round 10's "fleet
  above the deck" and archived move-warning-below-prompt (2026-11-11).
- Verdict (Human): "whatever pi-subagents provides, this repo is pure
  cosmetics" — FleetRow v2 carries the DTO's safe fields (`model`, `effort`,
  token split, `startedAt`, `lastActivityAt`; `durationMs` is consumed to
  date a foreground row, never carried); elapsed is
  painted at render (`now − startedAt`), never scheduled. Goal line amended:
  "no clock" → "no timer". Still out: ids, paths, prompts, output,
  `goal`/`role`/`progressText`.
- Verdict (Human, iterated live over five rounds — "Solarized with a
  gruvbox spin", then "a gradation, not strong steps", then "max is the
  violet, I hate red"): accent stays the original blue `#076678`; the
  thinking ramp is one gradation built in OKLCH — ~35° hue steps, lightness
  pinned near 0.5 so every level clears AA on `#f2e5bc`, chroma rising
  0.03 → 0.15: off `#597374` gray-teal › minimal `#428078` teal ›
  low `#397247` green › medium `#636b1d` olive › high `#84611b` amber ›
  xhigh `#a34f24` rust › max `#6b56b9` violet. Rejected on the way:
  `#458588` (pale — 33% sat), teal `#0b6e6e` for low, a violet-in-the-middle
  ramp that broke the heat order, and a crimson cap. Pi config edit under
  `ALLOW PI CONFIG` (`~/.pi/agent/themes/ramona-gruvbox-light-strong.json`),
  outside the repo; `accent` also repaints Pi's mdHeading/toolTitle/mdLink/
  syntaxFunction.
- Design: one widget. `renderHeaderDeck` emits `[subject, ┈, fleet…, ┈?,
  warning?, ┈?, identity]`; the warning reuses `warningText` (no new wire);
  the below-editor widget `galactica.deck-warning` is deleted.
  `renderFramedDeck` prepends the solid rule (thinking color — the one Pi's
  editor border reads in thinking mode; bash mode paints Pi's border its own
  way and the deck has no bash-mode signal) — frame at the widget, rows in
  the renderer, so deck row indices hold. Fleet rows: wide `󰚩 scout  async  󰗚 reading   turn 2 › 6
  tools › 󰆆 12K › 0:41 › glm-5.4 › high` (trail yields from the front, `+N`
  kept), compact `󰚩 scout › 0:41 › glm-5.4`. `startedAt` is derived only
  from fields pi-subagents dates (`startedAt`, or `progressUpdatedAt −
  durationMs`); an undated run shows no elapsed. Elapsed `m:ss`, `h:mm:ss`
  from one hour; `renderFleetRows` takes `now` for deterministic tests.
- Steps: (1) fleet.ts + fleet.test.ts RED→GREEN (worker lane); (2) deck.ts +
  index.ts + deck.test.ts + surface.test.ts RED→GREEN (main); (3) theme edit;
  (4) gates + baseline `--write`; (5) reviewer; (6) Human live check of the
  four states, an elapsed advancing while a child runs, and bash mode's
  border color beside the frame.
- Review (reviewer, synchronous, before commit): fix-first → both Importants
  taken — `fleet-rows/.openspec.yaml` goal amended to "no timer, no
  prompts"; `packages/pi-stardeck/README.md` redrawn as the framed block
  with the FleetRow v2 vocabulary. Minors taken — stale comments in deck.ts
  (the old palette enumeration, "speaks below the prompt"), bash-mode
  wording here and in code, an epoch-0 `startedAt` paints no elapsed (test),
  `12K` not `12.0K` (test). Noted, not taken: compact `+N` truncation and
  compact styling parity (pre-existing), an `effort` length cap, run-level
  `tokens` left unread (pi-subagents emits it only on workflow children),
  `scripts/warning-preview.mjs` narration (preview tooling; still runs).
- Human live validation 2026-12-02 ("restarted and feel right!"): the four
  states and the frame hold; the "blank row" in the Human's paste was the
  warning band's bell all along — the paste had dropped the glyph.
- Verdict (Human: "the model/context/quota and cpu/memory/cost feel so
  equal"): one key per meaning — context `success` (warning ≥ 85%, dim when
  unknown), quota windows and calendar `warning` at every healthy level and
  `error` from 80% used (the former 60% amber step no longer changes color),
  cpu/memory `muted` (resource warnings still `warning`), mcp `success` when
  all healthy else `error` (the chips' law), cost `borderAccent`; the model
  stays `accent`. Theme: `colors.borderAccent` → `#4e3a7a` dark violet under
  the same `ALLOW PI CONFIG` (Human: `#6b56b9` and `#5c5ca8` read "too
  strong" / "not dark" — "that did the trick" on `#4e3a7a`). Test
  RED→GREEN: one key pinned per tile.

## Round 13 (Human, 2026-12-10): no center column, a count without a hint, warnings named in the band

- Direction (Human: "No center content, just left or right" · "Warnings have
  their proper place"; option A chosen over pasting the whole `/pi-status`
  report): the fleet row's tool class leaves its center column, the identity
  row drops `⟩ /pi-status`, and the warning band carries the condition texts
  themselves.
- Design: `wideRow` builds one left cluster joined by a dim `⟩` — agent,
  `async`, `[󰱱 needs you]`, class — and `CLASS_COLUMN` is deleted; the trail
  stays right and the yield order is unchanged (trail front → whole class →
  whole trail → head truncates). `statusAlertTile` renders the counts alone,
  then one merged count. The deck's `PiStatusSnapshot` gains bounded
  `conditions` (exact severity, source ≤ 64, summary ≤ 240, errors sorted
  first on arrival order, at most four; the key only when non-empty), and
  `renderWarningLine` renders one bell line per condition in `/pi-status`
  wording before the notices line — byte-identical without conditions. `·`
  is trimmed on the band's lines only: `fitWithoutDanglingSeparator` takes
  the separator set (default `›⟩`) because the subject's own dot is Human
  text ("line 2 is sacred").
- Ruling (worker escalation, detached for intercom): the sweep "no width from
  80 to 160 leaves a cluster chevron dangling" could never fail — `label()`
  capped the agent at 40 code points, so a wide-glyph name (80 cells) let
  `fit`'s cut land after a chevron. Capped by cells instead:
  `truncateToWidth(cleaned, AGENT_MAX, '')` with the appended reset stripped
  (pi-tui adds `\u001b[0m` when it truncates). Widest cluster 79 cells, inside
  `FLEET_COMPACT_WIDTH` 80 — raise one, raise the other.
- Steps: `worker` RED→GREEN per change (row → alert → band), one follow-up
  pass for the cell cap, one for the review minors; `reviewer` on the whole
  diff: 0 critical, 0 important, 7 minor — four taken (band-only `·` trim,
  stale test bound, coupling comment, README wording), three declined
  (unreachable head cut, never-emitted empty source/summary, the preview
  script's old narration). Gates: fleet 191/191, status 111, footer 28, vim
  37, tooling 45; `check:package` PASS (70 files); `check:composition` PASS;
  `check:baseline` → `--write` → PASS (92 / 87).
- Human live validation 2026-12-10: "VALID". Round 12's wide-row mock and
  the `/pi-status` hint are superseded by this round;
  `docs/assets/pi-stardeck.gif` still shows them until the tape is
  re-recorded (Human-owned).
- Not ours: `/pi-status` the command and its report; pi-subagents.
