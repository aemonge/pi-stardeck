Status: implemented 2026-12-28

# Lazy-packages chip Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `󰐱` chip after the openappa shield on the Header Deck, green while
`pi-lazy-packages` loads, blue once `resources_discover` lands, amber when the
loader publishes `N failed`, and absent when no lazy packages are configured.

**Architecture:** A pure reducer module owns the state machine; the SDK feeds it
three events (`session_start`, `resources_discover`, footer status) and spreads
the result into `HeaderDeckState`; `identityCluster` renders it through the
existing `renderChip`. No new dependency, no change to the loader.

**Tech Stack:** TypeScript (node `--experimental-strip-types`, `node:test`),
Pi `ExtensionAPI` 1.12.0 runtime against vendored 0.84.4 types.

**Spec:** `docs/superpowers/specs/2026-12-28-lazy-packages-chip-design.md`

## Global Constraints

- Glyph `󰐱` is `\u{F0431}` (md-puzzle); tokens only — loading → `success`,
  loaded → `accent`, errors → `warning`; bold via `renderChip`, no enclosures.
- The chip carries no text: no package names, paths, or counts reach the deck.
- `undefined` state renders nothing. Absence is never painted red.
- `pi.getSettings()` exists only from Pi 1.12.0; the repo typechecks against
  0.84.4 types, so the call is feature-detected through a structural cast and
  the chip stays silent when the accessor is missing.
- Imports use explicit `.ts` extensions; tests use `node:assert/strict` and
  `node:test` with top-level `test(...)`, no `describe`.
- Format touched files with prettier before any gate; eslint covers `packages`.
- Workers do not commit. One `feat(pi-stardeck): lazy-packages chip` commit
  follows Human validation of the whole diff.
- Source mutation waits for the Human's "yes" to this exact brief.

## Review Focus

- Pi without `getSettings()` (pre-1.12.0): chip absent, nothing throws → Task 3.
- `session_start` with `ctx.hasUI === false`: no throw, nothing rendered → Task 3.
- `/reload`: `session_start` paints green again, `resources_discover` blue again → Task 1.
- Status `0 failed` or unrelated text: not an error, state unchanged → Task 1.
- Narrow width (60): the chip survives between the shield and `⟩` → Task 2.

---

### Task 1: Pure lazy-packages state module

**Files:**

- Create: `packages/pi-stardeck/src/lazy-packages.ts`
- Test: `packages/pi-stardeck/test/lazy-packages.test.ts` (precedent: `test/title-state.test.ts:1-26`)

**Interfaces:**

- Produces:
  - `export type LazyPackagesState = 'loading' | 'loaded' | 'errors';`
  - `export type LazyPackagesEvent =`
    `{ type: 'session_start'; configured: boolean } | { type: 'resources_discover' } | { type: 'status'; text: string | undefined };`
  - `export const LAZY_PACKAGES_STATUS_KEY = 'lazy-packages';`
  - `export function lazyPackagesConfigured(settings: unknown): boolean;`
  - `export function lazyPackagesStatus(text: string | undefined): 'loading' | 'errors' | undefined;`
  - `export function reduceLazyPackages(state: LazyPackagesState | undefined, event: LazyPackagesEvent): LazyPackagesState | undefined;`

- [ ] **Step 0: Record the baseline before touching the package tree**

Run: `npm run check:baseline`
Expected: pass (prints the manifest match).

- [ ] **Step 1: Write the failing tests**

```ts
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  lazyPackagesConfigured,
  lazyPackagesStatus,
  reduceLazyPackages,
} from '../src/lazy-packages.ts';

test('configured reads a non-empty lazyPackages list and nothing else', () => {
  assert.equal(lazyPackagesConfigured({ lazyPackages: ['pi-lazy-packages'] }), true);
  assert.equal(lazyPackagesConfigured({ lazyPackages: [] }), false);
  assert.equal(lazyPackagesConfigured({ lazyPackages: 'pi-lazy-packages' }), false);
  assert.equal(lazyPackagesConfigured({}), false);
  assert.equal(lazyPackagesConfigured(undefined), false);
});

test('status vocabulary: loading, N failed, everything else is silence', () => {
  assert.equal(lazyPackagesStatus('loading a, b, c…'), 'loading');
  assert.equal(lazyPackagesStatus('2 failed'), 'errors');
  assert.equal(lazyPackagesStatus('0 failed'), undefined);
  assert.equal(lazyPackagesStatus('ready'), undefined);
  assert.equal(lazyPackagesStatus(undefined), undefined);
});

test('session_start resets: configured loads, unconfigured stays silent', () => {
  assert.equal(
    reduceLazyPackages('loaded', { type: 'session_start', configured: true }),
    'loading',
  );
  assert.equal(
    reduceLazyPackages('errors', { type: 'session_start', configured: false }),
    undefined,
  );
});

test('resources_discover turns loading into loaded and leaves the rest alone', () => {
  assert.equal(reduceLazyPackages('loading', { type: 'resources_discover' }), 'loaded');
  assert.equal(
    reduceLazyPackages(undefined, { type: 'resources_discover' }),
    undefined,
  );
  assert.equal(reduceLazyPackages('errors', { type: 'resources_discover' }), 'errors');
});

test('status events: errors stick, loading wins, silence keeps the state', () => {
  assert.equal(
    reduceLazyPackages('loading', { type: 'status', text: '1 failed' }),
    'errors',
  );
  assert.equal(
    reduceLazyPackages('loaded', { type: 'status', text: undefined }),
    'loaded',
  );
  assert.equal(
    reduceLazyPackages('loaded', { type: 'status', text: 'loading x' }),
    'loading',
  );
  assert.equal(
    reduceLazyPackages('loading', { type: 'status', text: '0 failed' }),
    'loading',
  );
});

test('a reload replays green then blue', () => {
  const start = reduceLazyPackages(undefined, {
    type: 'session_start',
    configured: true,
  });
  const loaded = reduceLazyPackages(start, { type: 'resources_discover' });
  const again = reduceLazyPackages(loaded, { type: 'session_start', configured: true });
  assert.deepEqual([start, loaded, again], ['loading', 'loaded', 'loading']);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd packages/pi-stardeck && node --test --experimental-strip-types test/lazy-packages.test.ts`
Expected: FAIL — cannot find `../src/lazy-packages.ts`.

- [ ] **Step 3: Implement `src/lazy-packages.ts`**

- `lazyPackagesConfigured`: `Array.isArray(settings?.lazyPackages) && length > 0` through a `{ lazyPackages?: unknown }` cast.
- `lazyPackagesStatus`: `/^[1-9]\d* failed\b/u` → `'errors'`; `/^loading\b/u` → `'loading'`; else `undefined`.
- `reduceLazyPackages`: `session_start` → `configured ? 'loading' : undefined`; `resources_discover` → `state === 'loading' ? 'loaded' : state`; `status` → `lazyPackagesStatus(text) ?? state`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd packages/pi-stardeck && node --test --experimental-strip-types test/lazy-packages.test.ts`
Expected: PASS, 6 tests.
Run: `npm --prefix packages/pi-stardeck run typecheck`
Expected: exit 0.

---

### Task 2: The chip on the deck

**Files:**

- Modify: `packages/pi-stardeck/src/deck.ts:15-32` (`HeaderDeckState`), `:340-376` (`identityCluster`)
- Test: `packages/pi-stardeck/test/deck.test.ts` (helpers: `fixture()` :22-77, `plain()` :18-20, `spyTheme` inline :208-215)

**Interfaces:**

- Consumes: `type LazyPackagesState` from Task 1.
- Produces: `HeaderDeckState.lazyPackages?: LazyPackagesState`.

- [ ] **Step 1: Write the failing tests**

Append to `test/deck.test.ts`, following `companion icon colors encode health severity` (:207-234) for the spy theme:

```ts
test('the lazy-packages chip is absent while its state is unset', () => {
  const line1 =
    renderHeaderDeck(fixture(), 120, plainTheme as never).map(plain)[0] ?? '';
  assert.doesNotMatch(line1, /\u{F0431}/u);
});

test('lazy-packages chip color encodes state: green loading, blue loaded, amber errors', () => {
  const seen: Array<{ color: string; text: string }> = [];
  const spyTheme = {
    fg: (semantic: string, text: string) => {
      seen.push({ color: semantic, text });
      return text;
    },
    bold: (text: string) => text,
  } as never;
  const expected = {
    loading: 'success',
    loaded: 'accent',
    errors: 'warning',
  } as const;
  for (const [state, color] of Object.entries(expected)) {
    seen.length = 0;
    const deck = fixture();
    deck.lazyPackages = state as keyof typeof expected;
    const line1 = renderHeaderDeck(deck, 120, spyTheme).map(plain)[0] ?? '';
    assert.match(
      line1,
      /^\u{F01A7} \u{F04E6} \u{F1049} \u{F0498} \u{F0431} \u{27E9} /u,
    );
    assert.equal(seen.find((entry) => entry.text === '\u{F0431}')?.color, color);
  }
});

test('the lazy-packages chip survives a narrow width', () => {
  const deck = fixture();
  deck.lazyPackages = 'loaded';
  const line1 = renderHeaderDeck(deck, 60, plainTheme as never).map(plain)[0] ?? '';
  assert.match(line1, /\u{F0498} \u{F0431} \u{27E9}/u);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd packages/pi-stardeck && node --test --experimental-strip-types test/deck.test.ts`
Expected: FAIL — `lazyPackages` is not a `HeaderDeckState` property; the two chip tests miss `\u{F0431}`.

- [ ] **Step 3: Implement in `src/deck.ts`**

- `HeaderDeckState`: add
  `/** Lazy package layer (pi-lazy-packages); absent adds no chip. */`
  `lazyPackages?: LazyPackagesState;` with a `type` import from `./lazy-packages.ts`.
- Next to `KNOWN_COMPANION_ICONS`:
  `const LAZY_PACKAGES_ICON = '\u{F0431}';`
  `const LAZY_PACKAGES_COLOR: Record<LazyPackagesState, string> = { loading: 'success', loaded: 'accent', errors: 'warning' };`
- In `identityCluster`, after the companion loop and before `return parts.join(' ');`:
  `if (state.lazyPackages) parts.push(renderChip(theme, 'healthy', LAZY_PACKAGES_COLOR[state.lazyPackages], LAZY_PACKAGES_ICON));`

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd packages/pi-stardeck && node --test --experimental-strip-types test/deck.test.ts`
Expected: PASS — every test, including the eight that pin the four-icon prefix (the fixture leaves `lazyPackages` unset).
Run: `npm --prefix packages/pi-stardeck run typecheck`
Expected: exit 0.

---

### Task 3: SDK wiring

**Files:**

- Modify: `packages/pi-stardeck/index.ts` — imports `:27-52`, state `:164`, `session_start` `:539` and `:548-555`, short handlers `:647-656`, `deckState()` `:596`
- Test: `packages/pi-stardeck/test/surface.test.ts` (fake `pi` and `ctx` precedent: `:73-141`, editor-deck surface)

**Interfaces:**

- Consumes: `LAZY_PACKAGES_STATUS_KEY`, `lazyPackagesConfigured`, `reduceLazyPackages`, `type LazyPackagesState` from Task 1; `HeaderDeckState.lazyPackages` from Task 2.

- [ ] **Step 1: Write the failing tests**

In `test/surface.test.ts`, reuse the `:73-141` fake (`handlers` by event name, `renderers` from the deck surface) and add to the fake `pi`: `getSettings: () => ({ lazyPackages: ['pi-lazy-packages'] })`. A spy theme records `{ color, text }` like `deck.test.ts:208-215`.

```ts
const puzzle = (lines: string[]) =>
  lines.some((line) => plain(line).includes('\u{F0431}'));
const puzzleColor = (seen: Array<{ color: string; text: string }>) =>
  seen.find((entry) => entry.text === '\u{F0431}')?.color;

test('the lazy-packages chip goes green on session_start and blue on resources_discover', () => {
  const deck = startDeck({ lazyPackages: ['pi-lazy-packages'] });
  deck.start();
  assert.equal(puzzle(deck.render()), true);
  assert.equal(puzzleColor(deck.seen), 'success');
  deck.fire('resources_discover', { cwd: '/repo', reason: 'startup' });
  deck.render();
  assert.equal(puzzleColor(deck.seen), 'accent');
});

test('no settings accessor: the chip stays silent', () => {
  const deck = startDeck(undefined);
  deck.start();
  deck.fire('resources_discover', { cwd: '/repo', reason: 'startup' });
  assert.equal(puzzle(deck.render()), false);
});

test('no configured lazy packages: the chip stays silent', () => {
  const deck = startDeck({});
  deck.start();
  deck.fire('resources_discover', { cwd: '/repo', reason: 'startup' });
  assert.equal(puzzle(deck.render()), false);
});

test('session_start without a UI neither throws nor renders a chip', () => {
  const deck = startDeck({ lazyPackages: ['pi-lazy-packages'] });
  assert.doesNotThrow(() => deck.start({ hasUI: false }));
});
```

`startDeck(settingsOrAbsent)` is a file-local builder that returns
`{ start(ctxOverrides?), fire(name, event), render(), seen }`; model it on
`startFleetDeck` (`:568-641`). `render()` clears `seen`, calls the captured deck
renderer with `(120, spyTheme)`, and returns its lines; add the 3-line `plain`
helper from `deck.test.ts:18-20` if the file lacks one. Omit `getSettings` from the fake `pi` when the argument is `undefined`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd packages/pi-stardeck && node --test --experimental-strip-types test/surface.test.ts`
Expected: FAIL — no `resources_discover` handler is registered and no `\u{F0431}` renders.

- [ ] **Step 3: Implement in `index.ts`**

- Import `{ LAZY_PACKAGES_STATUS_KEY, lazyPackagesConfigured, reduceLazyPackages, type LazyPackagesState } from './src/lazy-packages.ts'`.
- File-local helper:
  `function readSettings(pi: ExtensionAPI): Record<string, unknown> | undefined {`
  `return (pi as unknown as { getSettings?: () => Record<string, unknown> }).getSettings?.();`
  `}`
  with a two-line comment naming the 1.12.0 / 0.84.4 gap.
- Next to `let piStatus` (:164): `let lazyPackages: LazyPackagesState | undefined;`
- `session_start`, right after `piStatus = undefined;` (:539):
  `lazyPackages = reduceLazyPackages(undefined, { type: 'session_start', configured: lazyPackagesConfigured(readSettings(pi)) });`
- In the `publishStatuses` callback (:548-555), before the `emit`:

  ```ts
  const next = reduceLazyPackages(lazyPackages, {
    type: 'status',
    text: statuses.find((item) => item.key === LAZY_PACKAGES_STATUS_KEY)?.text,
  });
  if (next !== lazyPackages) {
    lazyPackages = next;
    requestRender?.();
  }
  ```

- After the `session_compact` handler (:654-656):
  `pi.on('resources_discover', () => { lazyPackages = reduceLazyPackages(lazyPackages, { type: 'resources_discover' }); requestRender?.(); });`
- `deckState()`, after `...(piStatus ? { piStatus } : {}),` (:596): `...(lazyPackages ? { lazyPackages } : {}),`

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd packages/pi-stardeck && node --test --experimental-strip-types test/surface.test.ts`
Expected: PASS, every test.
Run: `npm --prefix packages/pi-stardeck test`
Expected: PASS — all ten test files.

- [ ] **Step 5: Format, gates, baseline**

Run: `npx prettier --write packages/pi-stardeck/index.ts packages/pi-stardeck/src/deck.ts packages/pi-stardeck/src/lazy-packages.ts packages/pi-stardeck/test/deck.test.ts packages/pi-stardeck/test/lazy-packages.test.ts packages/pi-stardeck/test/surface.test.ts`
Run: `npm run format:check && npm run lint && npm run typecheck`
Expected: exit 0 for each.
Run: `npm run check:baseline`
Expected: FAIL — the package tree changed.
Run: `node scripts/check-baseline.mjs --write && npm run check:baseline`
Expected: pass.
Run: `npm run check:package:load && npm run check:openspec`
Expected: exit 0 for each; no new files beyond those listed above and `baseline/source.sha256`.

- [ ] **Step 6: Hand off for Human validation**

Manual check for the Human: launch Pi with the loader configured and watch the
row go `󰐱` green → blue between the first paint and the end of startup; the
footer's `loading …` line is unchanged. Amber has no producer yet (spec, "The
amber producer"). No commit until the Human confirms.
