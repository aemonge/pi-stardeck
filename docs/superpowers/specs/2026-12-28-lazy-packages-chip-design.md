Status: implemented 2026-12-28

# Lazy-packages chip on the Header Deck — design

## Intent

One chip on the deck's identity row says what the lazy package layer is doing:
`󰐱` (md-puzzle, U+F0431), right after the openappa shield and before the `⟩`
separator, painted by state — green while loading, blue once every lazy package
loaded, amber when some failed. The row answers "is the plugin layer up?" without
reading the footer, whose `loading …` text vanishes the moment loading ends.

Glyph decision (Human, 2026-12-28): the package/cube family is already spoken for
by the devbox chip (`󰆧` md-cube_outline); a puzzle piece reads "plugin", which is
exactly what `pi-lazy-packages` loads.

## Goals

- `󰐱` after the shield chip; single-cell, bold, same metrics as its neighbors.
- Three states through theme keys, like every other chip: loading → `success`,
  loaded → `accent`, errors → `warning` (in `ramona-gruvbox-light-strong`:
  `#79740E`, `#076678`, `#B57614`).
- Silent when there is nothing to say: no loader configured → no chip.
- Bounded: the chip carries color only — no package names, no paths, no text.

## Non-goals

- Changing the footer status text or the loader's behavior from this repo.
- Per-package glyphs or counts on the row.
- The vendored `packages/pi-vim-top-border` rail or `pi-vim-editor`.

## Anti-goals

- A chip that shows a state it cannot prove (amber guessed from timing, or a
  red "error" that only means "not installed").
- A raw hex color; chips speak theme tokens only.

## Constraints

- `pi-lazy-packages` 0.1.3 emits no events. Its only signal is the footer
  status `lazy-packages: loading a, b, c…`, cleared in a `finally` that runs for
  success, failure and abort alike; failures are fire-and-forget toasts. The
  loader's `session_start` returns its `ready` promise, so `resources_discover`
  fires only after the load (per its README; unverified live).
- pi-stardeck already rebroadcasts extension statuses as
  `pi-stardeck:native-status/v1` and folds them into
  `HeaderDeckState.piStatus.nativeStatuses` (`packages/pi-stardeck/index.ts`,
  `src/deck.ts`, `identityCluster`).
- Companion chips today: blue = healthy, yellow = degraded, red = error _and_
  off (`companionSeverity` / `renderChip` in `src/deck.ts`). "Absent" paints red.
- Repo gates: `npm run check:baseline` before and `node scripts/check-baseline.mjs
--write` after; prettier, biome, eslint; `npm run check:openspec`; an OpenSpec
  Task and the exact-brief confirmation precede any source mutation.

## Approaches

A. **Generic companion entry** — add `{ keys: ['lazy-packages'], icons: […] }`
to `KNOWN_COMPANION_ICONS` (`src/deck.ts:298-302`). One line, zero logic.
Rejected: the generic rule paints blue while loading (benign text) and red
once loaded or when the loader is absent — the inverse of the spec, and a
false error.

B. **Dedicated chip with a bounded state** (chosen) — one optional field on
`HeaderDeckState`, one pure derivation module, one render branch after the
companion loop. Hidden while the field is unset.

C. **No chip, footer only** — rejected: after the status clears nothing says
"loaded"; the Human asked for the row.

## Decisions (assistant's calls unless marked Human)

- State: `HeaderDeckState.lazyPackages?: 'loading' | 'loaded' | 'errors'`;
  `undefined` renders nothing. This deviates from companions on purpose: for
  the loader, absence is normal, not an error.
- Derivation lives in a new bounded module,
  `packages/pi-stardeck/src/lazy-packages.ts`, consumed by the SDK
  (`packages/pi-stardeck/index.ts`):
  - `session_start` with lazy packages configured (Pi settings `lazyPackages`
    non-empty, or a `lazy-packages` status already observed) → `loading`.
  - `resources_discover` (any reason) while `loading` → `loaded`.
  - A `lazy-packages` status matching `/^\d+ failed\b/` → `errors`; one
    starting with `loading` → `loading`.
  - Once shown, the chip stays for the session; `/reload` replays
    `session_start` → `resources_discover` and lands back on `loaded`.
- Render: in `identityCluster`, push the chip after the companion loop with the
  state's token, through the existing `renderChip`.
- The `errors` vocabulary is a compatibility boundary: it lights up the moment
  any loader version publishes it. Wiring it now is the assistant's call; the
  strict alternative is to ship green/blue only and add amber with its producer.

## The amber producer (open — Human)

Amber needs the loader to report failures as a status that outlives the
`finally`, e.g. `setStatus('lazy-packages', \`${failed} failed\`)`instead of
clearing — about three lines in its`load.ts`. That package is npm-installed
(`~/.pi/agent/npm/node_modules/pi-lazy-packages`, no author or repository
metadata) and is not part of this repo; the change belongs in its source,
never in an installed copy.

- If the Human owns it: the plan adds that patch as its own step, in its repo.
- If not: this repo ships the chip with the dormant `errors` branch and an
  upstream ask; amber lights up when the loader publishes the vocabulary.

## Left to the builder

- Exact settings accessor for `lazyPackages` inside the SDK (fail soft when
  unavailable: fall back to the observed status).
- Test file for the derivation module under `packages/pi-stardeck/test/`.
- Verification: `npm --prefix packages/pi-stardeck test`,
  `npm --prefix packages/pi-stardeck run typecheck`, `npm run format:check`,
  `npm run lint`, `npm run check:package:load`, baseline check/write. Manual:
  the chip goes green → blue on a real launch with the loader configured and
  stays hidden with it unconfigured; amber only with the producer above.
