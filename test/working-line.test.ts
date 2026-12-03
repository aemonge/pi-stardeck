import assert from 'node:assert/strict';
import test from 'node:test';

import {
  installWorkingLine,
  patchWorkingLine,
  rebuildBottomBorder,
  spliceIndicator,
  type WorkingStatusIndicator,
} from '../src/working-line.ts';
import { SUB_AGENTS_MESSAGE, type FleetLiveSignal } from '../src/sub-agents-line.ts';

const plain = (text: string): string => text.replace(/\u001b\[[0-?]*[ -/]*[@-~]/gu, '');
const rule = (n: number): string => '─'.repeat(n);
const ESC = '\u001b[38;5;1m';
const END = '\u001b[0m';
const color = (t: string) => `${ESC}${t}${END}`;

test('rebuildBottomBorder puts the indicator at the left and keeps the label block', () => {
  const base = `${rule(60)} INSERT ${rule(4)}`;
  const out = rebuildBottomBorder(base, 72, '⠦ Working (1m 18s)', (t) => t);
  assert.equal(plain(out), `── ⠦ Working (1m 18s) ${rule(38)} INSERT ${rule(4)}`);
  assert.equal([...plain(out)].length, 72);
});

test('rebuildBottomBorder preserves ANSI on the base and colors the rebuilt rule', () => {
  const base = color(`${rule(40)} INSERT ${rule(3)}`);
  const out = rebuildBottomBorder(base, 46, '⠋ Working (7s)', color);
  assert.ok(out.startsWith(`${color('──')} ⠋ Working (7s) ${ESC}`));
  assert.ok(plain(out).endsWith(' INSERT ' + rule(3)));
  assert.equal([...plain(out)].length, 46);
});

test('rebuildBottomBorder degrades to the spinner alone when the text cannot fit', () => {
  const base = `${rule(30)} INSERT ${rule(2)}`;
  const out = rebuildBottomBorder(base, 30, '⠦ Working (1m 18s)', (t) => t, '⠦');
  assert.equal(plain(out), `── ⠦ ${rule(15)} INSERT ${rule(2)}`);
});

test('rebuildBottomBorder returns the base untouched without an indicator or on a scroll border', () => {
  const base = `${rule(40)} INSERT ${rule(3)}`;
  assert.equal(
    rebuildBottomBorder(base, 48, null, (t) => t),
    base,
  );
  const scroll = `─── ↓ 4 more ${rule(20)}`;
  assert.equal(
    rebuildBottomBorder(scroll, 40, '⠦ Working (7s)', (t) => t),
    scroll,
  );
});

test('spliceIndicator is ANSI-aware: it never splits an escape sequence', () => {
  const base = color(rule(5)) + color(' INSERT ') + color(rule(1));
  const out = spliceIndicator(base, 30, '⠸ Working', (t) => t);
  // `⠸ Working` is 9 cells, the label block ` INSERT ─` is 9: fill 8.
  assert.equal(plain(out), `── ⠸ Working ${rule(8)} INSERT ${rule(1)}`);
  assert.equal([...plain(out)].length, 30);
});

type Editor = {
  workingStatusIndicator?: WorkingStatusIndicator;
  borderColor: (text: string) => string;
  render(width: number): string[];
};

function fakeEditor(lines: string[], indicator?: WorkingStatusIndicator): Editor {
  const editor: Editor = {
    borderColor: (text) => color(text),
    render(width) {
      void width;
      return [...lines];
    },
  };
  if (indicator) editor.workingStatusIndicator = indicator;
  return editor;
}

test('patchWorkingLine moves the embedded indicator from the top row to the bottom-left', () => {
  const editor = fakeEditor(
    [
      `${color('──')} ⠦ Working (7s) ${color(rule(60))}`,
      'prompt line',
      color(`${rule(50)} INSERT ${rule(2)}`),
    ],
    { renderInBorder: (w: number) => '⠦ Working (7s)'.slice(0, w) },
  );
  patchWorkingLine(editor);
  const lines = editor.render(72);
  assert.equal(lines.length, 3, 'row count is untouched');
  assert.equal(lines[0], color(rule(72)), 'the top row is the plain base rule');
  assert.equal(
    plain(lines[2]),
    `── ⠦ Working (7s) ${rule(72 - 2 - 1 - 14 - 1 - 10)} INSERT ${rule(2)}`,
  );
  assert.equal([...plain(lines[2])].length, 72);
});

test('patchWorkingLine leaves everything alone when idle, on a scroll top border, and when patched twice', () => {
  const idle = fakeEditor([
    color(rule(40)),
    'x',
    color(`${rule(30)} INSERT ${rule(2)}`),
  ]);
  patchWorkingLine(idle);
  assert.deepEqual(idle.render(40).map(plain), [
    rule(40),
    'x',
    `${rule(30)} INSERT ${rule(2)}`,
  ]);
  const scrolled = fakeEditor(
    [color(`── ↑ 3 more ${rule(28)}`), 'x', color(`${rule(30)} INSERT ${rule(2)}`)],
    { renderInBorder: () => '⠦ Working (7s)' },
  );
  patchWorkingLine(scrolled);
  assert.equal(
    plain(scrolled.render(40)[0]),
    `── ↑ 3 more ${rule(28)}`,
    'a scroll border is information, not chrome',
  );
  const once = fakeEditor(
    [color(rule(40)), 'x', color(`${rule(30)} INSERT ${rule(2)}`)],
    { renderInBorder: () => '⠦ Working (7s)' },
  );
  patchWorkingLine(once);
  const first = once.render;
  patchWorkingLine(once);
  assert.equal(once.render, first, 'idempotent');
});

test('patchWorkingLine supplies the sub-agents line while a child is live and Pi has no indicator', async () => {
  const base = color(`${rule(30)} INSERT ${rule(2)}`);
  let renders = 0;
  const tui = {
    requestRender() {
      renders += 1;
    },
  };
  const editor = fakeEditor([color(rule(40)), 'x', base]);
  const signal: FleetLiveSignal = { live: false };
  patchWorkingLine(editor, signal, tui);
  // Childless and idle: the base rule, and nothing animates.
  assert.equal(plain(editor.render(40)[2]), plain(base));
  assert.equal(renders, 0);

  signal.live = true;
  const lines = editor.render(40);
  assert.equal(lines[0], color(rule(40)), 'the top row stays the plain base rule');
  assert.equal(
    plain(lines[2]),
    `── ${plain(lines[2]).slice(3, 4)} ${SUB_AGENTS_MESSAGE} ${rule(4)} INSERT ${rule(2)}`,
  );
  assert.match(
    plain(lines[2]),
    /^── [⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏] Working \(sub-agents\) ─{4} INSERT ──$/u,
  );
  assert.equal([...plain(lines[2])].length, 40);
  assert.ok(
    lines[2].includes(color(SUB_AGENTS_MESSAGE)),
    'the message wears the border color',
  );
  assert.equal(renders, 1, 'one Loader paints for the line');

  // The last child ends: the base returns and the animation stops with it.
  signal.live = false;
  assert.equal(plain(editor.render(40)[2]), plain(base));
  const settled = renders;
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(renders, settled, 'no repaint outlives the line');
});

test('Pi’s own indicator wins while the parent streams, even with a child live', () => {
  let renders = 0;
  const editor = fakeEditor(
    [color(`${rule(40)}`), 'x', color(`${rule(30)} INSERT ${rule(2)}`)],
    {
      renderInBorder: () => '⠦ Working (7s)',
    },
  );
  patchWorkingLine(editor, { live: true }, { requestRender: () => (renders += 1) });
  const lines = editor.render(40);
  assert.equal(
    plain(lines[2]),
    `── ⠦ Working (7s) ${rule(40 - 2 - 1 - 14 - 1 - 10)} INSERT ${rule(2)}`,
    'Pi’s text, interrupt hint included, is never replaced',
  );
  assert.equal(plain(lines[2]).includes('sub-agents'), false);
  assert.equal(renders, 0, 'no second Loader animates behind Pi’s own indicator');
});

test('installWorkingLine re-registers a factory that builds, tags, and patches the upstream editor', () => {
  const TAG = Symbol.for('pi-vim-editor.factory');
  const upstream = (tui: unknown, theme: unknown, kb: unknown) => {
    void tui;
    void theme;
    void kb;
    return fakeEditor([color(rule(40)), 'x', color(`${rule(30)} INSERT ${rule(2)}`)], {
      renderInBorder: () => '⠦ Working (7s)',
    });
  };
  Object.assign(upstream, { [TAG]: true });
  let registered: unknown;
  const ctx = {
    ui: {
      getEditorComponent: () => upstream,
      setEditorComponent: (factory: unknown) => {
        registered = factory;
      },
    },
  } as never;
  installWorkingLine(ctx);
  assert.equal(typeof registered, 'function');
  assert.equal(
    (registered as Record<symbol, unknown>)[TAG],
    true,
    'upstream sees its own marker and skips on reload',
  );
  const editor = (
    registered as (
      tui: unknown,
      theme: unknown,
      kb: unknown,
    ) => { render(width: number): string[] }
  )(null, null, null);
  assert.equal(plain(editor.render(40)[0]), rule(40));
  // On /reload the registered factory may be our own previous wrapper:
  // re-wrapping builds on upstream's factory, never nests wrappers.
  const nested: { wrapper?: { upstream?: unknown } } = {};
  const ctx2 = {
    ui: {
      getEditorComponent: () => registered,
      setEditorComponent: (factory: unknown) => {
        nested.wrapper = factory as { upstream?: unknown };
      },
    },
  } as never;
  installWorkingLine(ctx2);
  assert.equal(
    nested.wrapper?.upstream,
    upstream,
    'the second wrapper builds on upstream, not on the first wrapper',
  );
  // Without a registered factory (order flipped), nothing happens.
  const bare = {
    ui: {
      getEditorComponent: () => undefined,
      setEditorComponent: () => assert.fail('must not register'),
    },
  } as never;
  installWorkingLine(bare);
});

test('installWorkingLine wraps upstream even when it registers after our session_start ran', () => {
  // Project-scope packages load before user-scope ones: declared in a
  // project's .pi/settings.json, this package's session_start runs before
  // pi-vim-editor's, so there is no factory to wrap yet.
  let registered: unknown;
  const ctx = {
    ui: {
      getEditorComponent: () => registered,
      setEditorComponent: (factory: unknown) => {
        registered = factory;
      },
    },
  } as never;
  installWorkingLine(ctx);
  assert.equal(registered, undefined, 'nothing to wrap yet: no-op, no throw');
  // Upstream's own session_start handler registers its factory; the second
  // chance after the fan-out (resources_discover) is what wraps it.
  const TAG = Symbol.for('pi-vim-editor.factory');
  const upstream = () =>
    fakeEditor([color(rule(40)), 'x', color(`${rule(30)} INSERT ${rule(2)}`)], {
      renderInBorder: () => '⠦ Working (7s)',
    });
  Object.assign(upstream, { [TAG]: true });
  registered = upstream;
  installWorkingLine(ctx);
  assert.equal(
    (registered as { upstream?: unknown }).upstream,
    upstream,
    'the wrapper builds on upstream',
  );
  assert.equal(
    (registered as Record<symbol, unknown>)[TAG],
    true,
    'upstream sees its own marker and skips on reload',
  );
  const editor = (
    registered as (
      tui: unknown,
      theme: unknown,
      kb: unknown,
    ) => { render(width: number): string[] }
  )(null, null, null);
  assert.equal(
    plain(editor.render(40)[0]),
    rule(40),
    'the top row is the plain base rule',
  );
});
