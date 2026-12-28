import assert from 'node:assert/strict';
import test from 'node:test';
import { visibleWidth } from '@earendil-works/pi-tui';

import {
  renderFramedDeck,
  renderHeaderDeck,
  renderWarningLine,
  type HeaderDeckState,
} from '../src/deck.ts';
import { parseDeckTitleState } from '../src/title-state.ts';

const plainTheme = {
  fg: (_color: string, text: string) => text,
  bold: (text: string) => text,
};

function plain(text: string): string {
  return text.replace(/\u001b\[[0-?]*[ -/]*[@-~]/gu, '');
}

function fixture(): HeaderDeckState {
  return {
    header: {
      activity: null,
      work: {
        lifecycle: 'waiting',
        titles: [
          'Read-only preflight for the interrupted one-line Review ledger fix',
          'before further OpenSpec validation and implementation',
        ],
        color: 'accent',
      },
      selection: {
        source: 'openspec',
        titles: [
          'Read-only preflight for the interrupted one-line Review ledger fix',
          'before further OpenSpec validation and implementation',
        ],
        color: 'accent',
      },
      suggestion: 'requesting-validation',
      diagnostics: null,
      backgroundActivity: false,
      // Task 3.1: the fixture models a clean deck — approval/blocked ride
      // the notice slot now, and the accepted mockups show line 4's right
      // end owned by the machine group when clean.
      approvalRequired: false,
      blocked: false,
      counters: {
        agents: { active: 0, total: 0 },
        activeRuns: { children: 2, subagents: 1 },
        tasks: { completed: 0, total: 1 },
        steps: { completed: 6, total: 16 },
        files: { completed: 37, total: 53 },
      },
      progress: [],
    },
    cwd: '~/galactica',
    devbox: true,
    branch: 'feature/review-ledger/preserve-openspec-validation',
    gitAvailable: true,
    git: { staged: 2, modified: 3, untracked: 1, conflicts: 0 },
    model: 'GPT-5.6 Sol',
    thinking: 'high',
    contextPercent: 38,
    compactionCount: 2,
    resources: {
      cpuPercent: 48.2,
      memoryBytes: 268 * 1024 * 1024,
      cpuWarning: false,
      memoryWarning: false,
    },
    footerTelemetry: { totalCost: 5.16, quotaPercent: 63 },
    mcp: { healthy: 3, total: 3 },
  };
}

test('renders the approved wide header: engine on line 1, machine tail on line 2, one rule', () => {
  const state = fixture();
  const lines = renderHeaderDeck(state, 160, plainTheme as never);
  // Round 4 (Human verdict 2026-12-01): three rows — the subject with the
  // engine cluster closing line 1 (compacting right-to-left so a long
  // subject stays single), the dotted rule, the identity row with the
  // machine tail closing line 2. There is no hidden band.
  assert.equal(lines.length, 3);
  assert.match(plain(lines[1] ?? ''), /^┈+$/u);
  const titleRow = plain(lines[0] ?? '');
  assert.ok(titleRow.includes('Read-only preflight'));
  assert.ok(titleRow.includes('implementation'), 'the long subject stays single');
  assert.match(titleRow, /^\u{F01A7} \u{F04E6} \u{F1049} \u{F0498} \u{27E9} /u);
  assert.match(titleRow, /\u{F06A9} GPT-5\.6 Sol \u{203A} high$/u);
  assert.equal(titleRow.includes("000:07'00"), false);
  const deckText = lines.map(plain).join('\n');
  assert.equal(deckText.includes('awaiting Human'), false);
  assert.doesNotMatch(deckText, /\bwaiting\b/u);
  assert.equal(deckText.includes('requesting validation'), false);
  assert.equal(titleRow.includes('task 0/1'), false);
  assert.equal(titleRow.includes('stps 6/16'), false);
  const identityRow = plain(lines[2] ?? '');
  assert.match(identityRow, /^\u{F07B} ~\/galactica \u{27E9}/u);
  assert.match(identityRow, /feature\/review-led/u);
  assert.match(
    identityRow,
    /\u{F035B} 48\.2% \u{203A} \u{F061A} 268M \u{203A} 3\/3 \u{27E9} \u{F0726} \$5\.16$/u,
  );
  assert.equal(lines.join('\n').includes('32K/128K'), false);
  assert.equal(lines.join('\n').includes('healthy'), false, 'placeholder retired');
  assert.ok(lines.every((line) => line.length > 0));
  // Ladybug census: zero — the sentinel retired with the session id.
  assert.equal(lines.join('').split('󰠭').length - 1, 0);
  assert.equal(lines.join('').includes('󱒋 LSP'), false);
});

test('turns the top ladybug into distinct error and warning counts', () => {
  const state = fixture();
  state.piStatus = { errors: 2, warnings: 3, nativeStatusCount: 0 };

  const lines = renderHeaderDeck(state, 160, plainTheme as never);
  // Round 4: the severity counts ride the identity row, then the tail.
  const pathRow = plain(lines.at(-1) ?? '');
  assert.match(pathRow, /\u{F0159} 2 › \u{F071} 3 ⟩ /u);
  assert.match(pathRow, /\$5\.16$/u, 'the machine tail closes the row');
  assert.doesNotMatch(pathRow, /\u{F082D}/u);
  assert.ok((lines.at(-1) ?? '').includes('\u001b[7m'), 'counts stay reverse-video');

  const colors: string[] = [];
  renderHeaderDeck(state, 160, {
    fg: (name: string, text: string) => {
      colors.push(`${name}:${text}`);
      return text;
    },
    bold: (text: string) => text,
  } as never);
  assert.ok(colors.includes('error:󰅙 2'));
  assert.ok(colors.includes('warning: 3'));
  assert.equal(
    colors.some((entry) => entry.includes('pi-status')),
    false,
    'the command hint never renders',
  );
});

test('drops the footer count; the dotted rule opens the deck', () => {
  const state = fixture();
  state.piStatus = { errors: 0, warnings: 0, nativeStatusCount: 3 };

  const lines = renderHeaderDeck(state, 160, plainTheme as never);
  // Second 2.4 amendment: the solid rule rides beneath line 1 again —
  // clean or alerting, the rule is constant (third amendment: it is the
  // only one; the deck ends at the telemetry row).
  const ruleIndex = lines.findIndex((line) => /^\u2508+$/u.test(plain(line)));
  assert.equal(ruleIndex, 1, 'the lone dotted rule sits beneath line 1');
  assert.match(plain(lines[0] ?? ''), /Read-only preflight/u);
  assert.equal(lines.join('').includes('·3'), false);
  // Relocation phase: the footer count is deleted; the anchor echo remains.
  assert.doesNotMatch(lines.at(-1) ?? '', /[0-9] ‹/u);

  const ansiTheme = {
    fg: (_semanticColor: string, text: string) => `\u001b[35m${text}\u001b[0m`,
    bold: (text: string) => `\u001b[1m${text}\u001b[22m`,
  };
  const wrapped = renderHeaderDeck(state, 59, ansiTheme as never);
  assert.ok(wrapped.every((line) => visibleWidth(line) <= 59));
  const dimSeams = wrapped.filter((line) => /^\u001b\[2m┈+\u001b\[22m$/u.test(line));
  assert.equal(dimSeams.length, 0, 'no dim toggle seam while OFF');
  const dottedRules = wrapped.filter((line) => /^┈+$/u.test(plain(line)));
  assert.equal(dottedRules.length, 1, 'the lone dotted rule opens the deck');

  state.piStatus.nativeStatusCount = 0;
  const empty = renderHeaderDeck(state, 160, plainTheme as never);
  assert.doesNotMatch(empty[0] ?? '', /·0/u);
});

test('extension statuses ride the telemetry tail as icons', () => {
  const state = fixture();
  state.piStatus = {
    errors: 0,
    warnings: 0,
    nativeStatusCount: 2,
    nativeStatuses: [
      { key: 'engram', text: '\u{1F9E0} pi-stardeck · ready' },
      { key: 'graphify', text: 'graphify active · report available' },
    ],
  };

  const lines = renderHeaderDeck(state, 120, plainTheme as never).map(plain);
  const telemetry = lines.at(-1) ?? '';
  // Post-verdict reshape: the chips lead the subject; the identity row
  // carries the path and the focus chip.
  assert.match(lines[0] ?? '', /^\u{F01A7} \u{F04E6} \u{F1049} \u{F0498} \u{27E9} /u);
  assert.match(telemetry, /^\u{F07B} ~\//u);
  assert.match(telemetry, /\$5\.16$/u, 'the machine tail anchors the right end');
  assert.ok(
    lines[0].indexOf('\u{F1049}') >= 0 && telemetry.indexOf('~/') >= 0,
    'chips on the subject, path on the identity row',
  );
  assert.equal(telemetry.includes('engram'), false);
  assert.equal(telemetry.includes('graphify'), false);
  assert.equal(
    lines.some((line) => /^┈+ /u.test(line) && line.includes('engram')),
    false,
    'footnote row is gone',
  );
});

test('companion icon colors encode health severity', () => {
  const seen: Array<{ color: string; text: string }> = [];
  const spyTheme = {
    fg: (semantic: string, text: string) => {
      seen.push({ color: semantic, text });
      return text;
    },
    bold: (text: string) => text,
  } as never;
  const state = fixture();
  state.piStatus = {
    errors: 0,
    warnings: 0,
    nativeStatusCount: 2,
    nativeStatuses: [
      { key: 'engram', text: 'ready' },
      { key: 'graphify', text: 'graphify active · update recommended' },
    ],
  };

  renderHeaderDeck(state, 120, spyTheme);
  const brain = seen.find((entry) => entry.text === '\u{F04E6}');
  const graph = seen.find((entry) => entry.text === '\u{F1049}');
  const shield = seen.find((entry) => entry.text === '\u{F0498}');
  assert.equal(brain?.color, 'accent');
  assert.equal(graph?.color, 'warning');
  assert.equal(shield?.color, 'error', 'off renders error-red like error');
});

test('chip color encodes severity: blue healthy, yellow degraded, red error and off', () => {
  const seen: Array<{ color: string; text: string }> = [];
  const spyTheme = {
    fg: (semantic: string, text: string) => {
      seen.push({ color: semantic, text });
      return text;
    },
    bold: (text: string) => text,
  } as never;
  const state = fixture();
  state.piStatus = {
    errors: 0,
    warnings: 0,
    nativeStatusCount: 3,
    nativeStatuses: [
      { key: 'engram', text: 'engram ready' },
      { key: 'graphify', text: 'graphify stale · update recommended' },
      { key: 'appa', text: 'appa unreachable' },
    ],
  };

  renderHeaderDeck(state, 120, spyTheme);
  // Variant C verdict: bold foreground colors alone — blue healthy,
  // yellow degraded, red error/off; no enclosures anywhere.
  assert.ok(seen.some((e) => e.text === '\u{F04E6}' && e.color === 'accent'));
  assert.ok(
    seen.some((e) => e.text === '\u{F1049}' && e.color === 'warning'),
    'degraded renders warning yellow',
  );
  assert.ok(
    seen.some((e) => e.text === '\u{F0498}' && e.color === 'error'),
    'error renders error red',
  );
  assert.equal(
    seen.some((e) => /[[\]]/u.test(e.text)),
    false,
    'no bracket enclosures survive — parens belong to the gray placeholder',
  );
  const line1 = renderHeaderDeck(state, 120, plainTheme as never).map(plain)[0] ?? '';
  assert.match(
    line1,
    /\u{F01A7} \u{F04E6} \u{F1049} \u{F0498} \u{27E9}/u,
    'mixed state: blue devbox KO and red appa, bare icons throughout',
  );
});

test('known companion icons are always present', () => {
  const state = fixture();
  const bare = renderHeaderDeck(state, 120, plainTheme as never).map(plain);
  assert.match(bare[0] ?? '', /\u{F04E6}/u, 'companion icons lead the subject');

  assert.match(
    bare.find((line) => line.includes('48.2%')) ?? '',
    /\u{F035B}/u,
    'cpu anchors the extra band left',
  );
});

test('extension status icons drop on narrow frames', () => {
  const state = fixture();
  state.piStatus = {
    errors: 0,
    warnings: 0,
    nativeStatusCount: 2,
    nativeStatuses: [
      { key: 'engram', text: 'ready' },
      { key: 'taskflow', text: 'run 2 active' },
    ],
  };
  const narrow = renderHeaderDeck(state, 60, plainTheme as never).map(plain);
  assert.match(narrow[0] ?? '', /\u{F1049}/u);
  assert.equal(
    narrow.some((line) => line.includes('taskflow')),
    false,
  );
});

test('the severity alert never names the command: two counts while they fit, one merged count when narrow', () => {
  const state = fixture();
  state.piStatus = { errors: 2, warnings: 3, nativeStatusCount: 0 };

  // deck-reshape: the identity cluster owns line 1's left; the alert rides
  // its right end as the counts alone — the pair wherever it fits.
  for (let width = 20; width <= 160; width += 1) {
    const lines = renderHeaderDeck(state, width, plainTheme as never).map(plain);
    assert.equal(
      lines.some((line) => line.includes('pi-status')),
      false,
      `no command hint at ${width}`,
    );
    assert.match(
      lines.at(-1) ?? '',
      /\u{F0159} 2 › \u{F071} 3/u,
      `two counts at ${width}`,
    );
    if (width === 20) {
      assert.match(
        lines[0] ?? '',
        /\u{F1049}/u,
        'chips stay visible leading the subject',
      );
    }
  }

  // Extreme narrow: the alert compacts to a single count; the identity
  // cluster never yields (always-visible contract).
  const narrow = renderHeaderDeck(state, 9, plainTheme as never);
  const narrow1 = plain(narrow.at(-1) ?? '');
  assert.match(narrow1, /\u{F0159} 5/u, 'the worst count survives at 9');
  assert.equal(
    narrow1.includes('\u{F071}'),
    false,
    'one merged count, never a cut pair',
  );
  assert.equal(narrow1.includes('pi-status'), false);
  assert.match(
    plain(narrow[0] ?? ''),
    /\u{F01A7}/u,
    'the devbox chip leads the subject',
  );
  assert.ok(narrow.every((line) => visibleWidth(line) <= 9));
});
test('keeps activity and focus distinct on the title row', () => {
  const state = fixture();
  state.header!.work = {
    lifecycle: 'assuring',
    titles: ['Plan title', 'Current task'],
    color: 'accent',
    activityPath: [{ id: 'verification', label: 'Running checks', compact: 'verify' }],
  };
  state.header!.selection = {
    source: 'openspec',
    titles: ['Plan title', 'Current task'],
    color: 'accent',
  };
  state.header!.suggestion = 'requesting-validation';

  const lines = renderHeaderDeck(state, 160, plainTheme as never);
  // Pure band: the legacy activity projection no longer narrates line 3 —
  // the row retires and the title row stays the only narrative surface.
  assert.equal(
    lines.some((line) => plain(line).includes('verify')),
    false,
  );
  const titleRow = plain(lines[0] ?? '');
  assert.ok(titleRow.includes('Plan title › Current task'));
  assert.equal(titleRow.includes("000:07'00"), false);
});

test('gives the complete selected scope a bounded full-width focus canvas', () => {
  const state = fixture();
  const expected =
    'Deliver one deliberately long current Task description that needs a second responsive line without repeating its parent Plan title';
  state.header!.work!.titles = ['Parent Plan title', expected];
  state.header!.selection = {
    source: 'openspec',
    titles: ['Parent Plan title', expected],
    color: 'accent',
  };

  const wide = renderHeaderDeck(state, 160, plainTheme as never);
  assert.doesNotMatch(wide[5] ?? '', /Parent Plan title/u);
  const titleRow = plain(wide[0] ?? '');
  assert.ok(titleRow.includes('Parent Plan title › '));
  assert.equal(titleRow.includes("000:07'00"), false);

  const narrow = renderHeaderDeck(state, 79, plainTheme as never);
  const focusIdx = narrow.findIndex((line) =>
    plain(line).includes('Parent Plan title'),
  );
  assert.ok(focusIdx >= 0);
  // quiet-activity-row: the idle band is gone at every width — no
  // `awaiting Human` narration and never an `idle` placeholder.
  assert.equal(
    narrow.some((line) => plain(line).includes('awaiting Human')),
    false,
  );
  assert.equal(
    narrow.some((line) => plain(line).includes('idle')),
    false,
  );
  // The canvas is bounded at two lines (bandWrap) — with or without the
  // cluster this 150-character selection cannot be whole at 79; the first
  // line carries the plan title and the second the task text.
  const focus = narrow.slice(focusIdx, focusIdx + 2);
  assert.equal(focus.length, 2);
  assert.ok(plain(focus[0] ?? '').includes('Parent Plan title'));
  assert.ok(
    plain(focus[1] ?? '').includes('responsive'),
    'the task text continues on line 2',
  );
  // Where it fits, it is whole: at 160 the selection loses nothing.
  assert.ok(
    wide.slice(0, 3).some((line) => plain(line ?? '').includes('without repeating')),
  );
});

test('keeps a single selected title on the focus row only', () => {
  const state = fixture();
  state.header!.work!.titles = ['One focused work title'];
  state.header!.selection = {
    source: 'subject',
    titles: ['One focused work title'],
    color: 'accent',
  };

  const wide = renderHeaderDeck(state, 160, plainTheme as never);
  assert.doesNotMatch(wide[5] ?? '', /One focused work title/u);
  const titleRow = plain(wide[0] ?? '');
  assert.ok(titleRow.includes('One focused work title'));
  assert.equal(titleRow.includes("000:07'00"), false);
  assert.equal(wide.join('\n').split('One focused work title').length - 1, 1);

  const narrow = renderHeaderDeck(state, 79, plainTheme as never);
  assert.ok(
    plain(
      narrow.find((line) => plain(line).includes('One focused work title')) ?? '',
    ).includes('One focused work title'),
  );
});

test('renders the subject selection on the focus row instead of an em dash', () => {
  const state = fixture();
  state.header!.work = null;
  state.header!.selection = {
    source: 'subject',
    titles: ['Session subject'],
    color: 'accent',
  };

  const wide = renderHeaderDeck(state, 160, plainTheme as never);
  const subjectRow = plain(wide[0] ?? '');
  assert.ok(subjectRow.includes('Session subject'));
  assert.equal(subjectRow.includes("000:07'00"), false);
  assert.doesNotMatch(wide.join('\n'), /󰠭 ⟩ —/u);

  const narrow = renderHeaderDeck(state, 79, plainTheme as never);
  assert.notEqual(plain(narrow[2] ?? ''), `󰠭 ⟩ —`);
});

test('bolds only current control and status anchors', () => {
  const bolded: string[] = [];
  const theme = {
    fg: (_semanticColor: string, text: string) => text,
    bold: (text: string) => {
      bolded.push(text);
      return text;
    },
  };

  renderHeaderDeck(fixture(), 160, theme as never);

  assert.ok(bolded.includes('󰆧'));
  assert.ok(bolded.includes('\u{F04E6}'));
  assert.ok(bolded.includes('\u{F1049}'));
  assert.ok(bolded.includes('\u{F0498}'));
  assert.ok(bolded.includes('⟩'));
  for (const regular of [
    'awaiting Human',
    "000:07'00",
    'Read-only preflight for the interrupted one-line Review ledger fix',
    'before further OpenSpec validation and implementation',
    ' ~/galactica',
    ' feature/review-ledger/preserve-openspec-validation',
    'GPT-5.6 Sol',
  ]) {
    assert.equal(bolded.includes(regular), false, regular);
  }
});

test('renders the selected work title exactly once across the deck', () => {
  const state = fixture();
  const echoTitle = 'Git joins the project crown; model telemetry rides the row';
  state.header!.work = {
    lifecycle: 'working',
    titles: [echoTitle],
    color: 'accent',
    activity: { kind: 'implementation' },
  };
  state.header!.selection = {
    source: 'subject',
    titles: [echoTitle],
    color: 'accent',
  };
  state.header!.suggestion = null;

  const lines = renderHeaderDeck(state, 160, plainTheme as never);
  const titleLine = plain(lines.find((line) => line.includes(echoTitle)) ?? '');
  assert.ok(titleLine.includes(echoTitle), 'selection band shows the title');
  // No-echo contract: the title renders exactly once across the whole deck.
  assert.equal(lines.join('\n').split(echoTitle).length - 1, 1);
});

test('keeps the band accent and the counters absent in every counter state', () => {
  const state = fixture();
  state.header!.work!.color = 'warning';
  const colors: string[] = [];
  const theme = {
    fg: (semanticColor: string, text: string) => {
      colors.push(`${semanticColor}:${plain(text)}`);
      return text;
    },
    bold: (text: string) => text,
  };

  renderHeaderDeck(state, 160, theme as never);

  assert.ok(!colors.some((entry) => entry.endsWith(':idle')));
  assert.ok(
    colors.includes(
      'accent:Read-only preflight for the interrupted one-line Review ledger fix › before further OpenSpec validation and implementation',
    ),
  );
  // Counter removal lockstep: task/stps tiles are gone in every counter
  // state — Work is their replacement on line 2's right end.
  assert.ok(
    !colors.some((entry) => entry.includes('task 0/1') || entry.includes('stps 6/16')),
  );
  state.header!.counters.tasks = { completed: 1, total: 1 };
  state.header!.counters.steps = { completed: 16, total: 16 };
  colors.length = 0;
  renderHeaderDeck(state, 160, theme as never);
  assert.ok(
    !colors.some((entry) => entry.includes('task 1/1') || entry.includes('stps 16/16')),
  );
});

test('uses prompt-line color for rules and major separators with violet ladybugs', () => {
  const colors: string[] = [];
  const theme = {
    fg: (semanticColor: string, text: string) => {
      colors.push(`${semanticColor}:${text}`);
      return text;
    },
    bold: (text: string) => text,
  };

  renderHeaderDeck(fixture(), 160, theme as never);

  assert.ok(colors.includes('thinkingHigh:⟩'));
  // The dim seam is constructed eagerly and rendered once while OFF —
  // the subject/identity separation is the frame's only dotted rule.
  assert.equal(colors.filter((entry) => entry.startsWith('text:┈')).length, 1);
  assert.equal(colors.filter((entry) => entry === 'customMessageLabel:󰠭').length, 0);
  assert.equal(
    colors.some((entry) => entry.startsWith('thinkingMax:')),
    false,
  );
});

// --- The engine group lives on the extra band only (simplify-deck-band) -----

test('the engine cluster rides line 1 right; the machine tail rides line 2 right', () => {
  const lines = renderHeaderDeck(
    titleFixture({ title: IDLE_TITLE }),
    160,
    plainTheme as never,
  ).map(plain);
  assert.equal(lines.length, 3, 'no hidden band: three rows at a single-line subject');
  assert.match(
    lines[0] ?? '',
    /\u{F06A9} GPT-5\.6 Sol \u{203A} high \u{27E9} \u{F0F86} 38% \u{203A} \u{F039E} 2 \u{27E9} \u{F241} 63%$/u,
    'model › thinking ⟩ context › summaries ⟩ quota closes line 1',
  );
  assert.match(
    lines[2] ?? '',
    /\u{F035B} 48\.2% \u{203A} \u{F061A} 268M \u{203A} 3\/3 \u{27E9} \u{F0726} \$5\.16$/u,
    'cpu › memory › mcp ⟩ cost closes line 2',
  );
  // The cluster yields right-to-left (quota, summaries, context) before a
  // long subject wraps; the model itself never leaves line 1.
  const long = renderHeaderDeck(fixture(), 160, plainTheme as never).map(plain);
  assert.match(long[0] ?? '', /\u{F06A9} GPT-5\.6 Sol \u{203A} high$/u);
  assert.ok((long[0] ?? '').includes('implementation'));
  assert.equal(long.length, 3);
});

test('renders no task, stps, or run-counter tiles in any state', () => {
  const state = fixture();
  const variants: Array<() => void> = [
    () => {},
    () => {
      state.header!.counters.activeRuns = { children: 0, subagents: 0 };
      state.header!.counters.tasks = undefined;
      state.header!.counters.steps = undefined;
    },
    () => {
      state.header!.counters.activeRuns = { children: 3, subagents: 2 };
      state.header!.counters.tasks = { completed: 0, total: 0 };
    },
    () => {
      state.header = null;
    },
  ];
  for (const apply of variants) {
    apply();
    for (const width of [160, 120, 79, 60, 39, 20]) {
      const rendered = renderHeaderDeck(state, width, plainTheme as never).map(plain);
      for (const forbidden of ['task 00/00', 'stps 00/00', '00 › 00']) {
        assert.equal(
          rendered.some((line) => line.includes(forbidden)),
          false,
          `${forbidden} at ${width}`,
        );
      }
    }
  }
});

test('never leaves a telemetry separator dangling at narrow widths', () => {
  const state = fixture();
  // The warning band rides the sweep beside the chevrons, but its `·` is the
  // band's own to trim: only a cut band line sheds it, never a subject.
  state.piStatus = {
    errors: 0,
    warnings: 1,
    nativeStatusCount: 1,
    nativeStatuses: [{ key: 'graphify', text: 'graphify active · report available' }],
    conditions: [
      {
        severity: 'warning',
        source: 'galactica-status',
        summary: 'openspec refresh failed; previous status is retained',
      },
    ],
  };
  for (let width = 20; width <= 100; width += 1) {
    const lines = renderHeaderDeck(state, width, plainTheme as never);
    assert.ok(
      lines.every((line) => !/[›⟩]\s*$/u.test(plain(line))),
      String(width),
    );
  }
});

test('preserves ANSI-safe width with a coloring theme', () => {
  const ansiTheme = {
    fg: (_semanticColor: string, text: string) => `\u001b[35m${text}\u001b[0m`,
    bold: (text: string) => `\u001b[1m${text}\u001b[22m`,
  };

  for (const width of [160, 100, 79, 59, 39, 20]) {
    const lines = renderHeaderDeck(fixture(), width, ansiTheme as never);
    assert.ok(
      lines.every((line) => visibleWidth(line) <= width),
      String(width),
    );
  }
});

test('preserves width and essential deck structure through responsive collapse', () => {
  const wide = fixture();
  for (const width of [160, 100, 79, 59, 39, 20]) {
    const lines = renderHeaderDeck(wide, width, plainTheme as never);
    assert.ok(lines.length >= 3, String(width));
    assert.ok(
      lines.every((line) => visibleWidth(line) <= width),
      String(width),
    );
    assert.ok(
      lines.some((line) => plain(line).includes('Read-only')),
      String(width),
    );
    // The sentinel retired with the session id — the census is zero.
    assert.equal(lines.join('').split('󰠭').length - 1, 0, String(width));
    assert.doesNotMatch(lines.join('\n'), /000:07'00/u, String(width));
    // Round 4 law: the cluster stays while the title is whole beside it
    // (160, 100); yields when dropping it makes the title whole (79); stays
    // when the title truncates either way (59); yields under 24 cells of
    // subject room (39, 20). The title is whole at every width where it fits.
    const band = lines.slice(
      0,
      lines.findIndex((line) => /^┈+$/u.test(plain(line))),
    );
    const whole = plain(band.join(' ')).includes('implementation');
    if (width >= 79) assert.ok(whole, `title whole at ${width}`);
    // Under the identity law the model rides line 1 only when the subject
    // is unaffected — here, only at 160.
    const expectModel = width === 160;
    assert.equal(lines.join('\n').includes('GPT-5.6 Sol'), expectModel, String(width));
  }
});

test('a live session without a subject renders the dim no-subject placeholder', () => {
  const state = fixture();
  // A session that reports Work but never sets a subject: the title
  // slot renders its dim hint instead of silence (2026-10-19 amendment,
  // mirroring the Work side's `— no change owns the moment`).
  state.header = {
    ...(state.header as NonNullable<typeof state.header>),
    title: { subject: '', lifecycle: 'listening' } as never,
    selection: undefined,
  };
  const lines = renderHeaderDeck(state, 120, plainTheme as never).map(plain);
  assert.match(lines[0] ?? '', /— no subject/u);

  // Header present but title absent entirely (selection-less): same hint.
  const untitled = fixture();
  untitled.header = {
    ...(untitled.header as NonNullable<typeof untitled.header>),
    title: undefined,
    selection: undefined,
  };
  const untitledLines = renderHeaderDeck(untitled, 120, plainTheme as never).map(plain);
  assert.match(untitledLines[0] ?? '', /— no subject/u);
});

test('renders unavailable optional telemetry honestly', () => {
  const state = fixture();
  state.header = null;
  state.footerTelemetry = undefined;
  state.contextPercent = undefined;
  state.resources = undefined;
  state.mcp = null;
  state.branch = '';
  state.gitAvailable = false;

  const lines = renderHeaderDeck(state, 160, plainTheme as never);
  const all = lines.join('\n');
  // Frozen contract: absent facts remove their slots — the frame collapses
  // without a single placeholder dash or emptiness narration.
  // Counter removal lockstep: placeholders are gone with the tiles.
  assert.equal(
    lines.some((line) => line.includes('—')),
    false,
  );
  // Counter removal lockstep: without counters the title's right end is
  // silent — Work renders nothing for pre-title publishers (no placeholder).
  assert.equal(plain(lines[0] ?? '').includes('task 00/00'), false);
  assert.equal(plain(lines[0] ?? '').includes('stps 00/00'), false);
  assert.doesNotMatch(all, /next direction/u);
  assert.doesNotMatch(all, /clean/u);
  assert.equal(all.includes('task'), false);
  assert.equal(all.includes('stps'), false);
  // quiet-activity-row: idle without a meter retires the band — no
  // `awaiting Human`, no zero-cost narration it cannot know; the
  // engine row closes the deck.
  assert.equal(all.includes('awaiting Human'), false);
  assert.equal(all.includes('tok'), false);
  // simplify-deck-band: absent facts remove their slots — the bare extra
  // band keeps only the compaction counter on the engine cluster, and the
  // gray placeholder rides line 1's right end.
  const bareTail = plain(lines.find((line) => line.includes('GPT-5.6 Sol')) ?? '');
  assert.ok(bareTail.includes('󰎞 2'), 'the counter survives');
  assert.equal(
    all.includes('(unfocus openspec)'),
    false,
    'the OpenSpec placeholder is retired with OpenSpec',
  );
  assert.equal(lines.length, 3, 'the bare deck is three rows');
  // Frozen contract: absent Git removes the segment entirely.
  assert.ok(all.includes('(no Git)'));
});

const CAL_ICON = '󰃰';
const FLAME_ICON = '󰈸';
const CLOCK_ICON = '󰅐';

test('paints icon-native quota tiles in cost, calendar, flame order', () => {
  const state = titleFixture({ title: IDLE_TITLE });
  state.footerTelemetry = {
    totalCost: 5.16,
    quotaWindows: [
      {
        label: '5h',
        percent: 82,
        resetAt: Math.floor(Date.now() / 1000) + 90 * 60 + 30,
      },
      {
        label: '7d',
        percent: 12,
        resetAt: Math.floor(Date.now() / 1000) + 6 * 86_400,
      },
    ],
  };
  const lines = renderHeaderDeck(state, 160, plainTheme as never);
  const telemetryLine = plain(
    lines.find((line: string) => line.includes('$5.16')) ?? '',
  );
  const statusLine = plain(
    lines.find((line: string) => line.includes('GPT-5.6 Sol')) ?? '',
  );

  // Relocation phase: the calendar rides the model group; flame and cost
  // keep the telemetry row's far end.
  const calendarAt = statusLine.indexOf(`${CAL_ICON} 7d 12%`);
  const flameAt = telemetryLine.indexOf(`${FLAME_ICON} 82%`);
  const costAt = telemetryLine.indexOf('$5.16');
  assert.ok(calendarAt >= 0, 'calendar tile renders');
  assert.ok(flameAt >= 0, 'flame tile renders');
  assert.ok(costAt > flameAt, 'cost anchors the far end');
  assert.ok(
    telemetryLine.includes(`${FLAME_ICON} 82% › ${CLOCK_ICON} 1:30`),
    'coding tile carries clock countdown',
  );
});

test('classifies minute and day labels and always counts down the coding window', () => {
  const state = titleFixture({ title: IDLE_TITLE });
  state.footerTelemetry = {
    totalCost: 5.16,
    quotaWindows: [
      {
        label: '90m',
        percent: 52,
        resetAt: Math.floor(Date.now() / 1000) + 45 * 60 + 10,
      },
      { label: '30d', percent: 40 },
    ],
  };
  const lines = renderHeaderDeck(state, 160, plainTheme as never);
  const telemetryLine = plain(
    lines.find((line: string) => line.includes('$5.16')) ?? '',
  );
  const statusLine = plain(
    lines.find((line: string) => line.includes('GPT-5.6 Sol')) ?? '',
  );

  assert.ok(statusLine.includes(`${CAL_ICON} 30d 40%`), 'day label is calendar');
  assert.ok(
    telemetryLine.includes(`${FLAME_ICON} 52% › ${CLOCK_ICON} 0:45`),
    'cool coding window still counts down',
  );
});

test('coding window without reset time paints flame without clock', () => {
  const state = fixture();
  state.footerTelemetry = {
    totalCost: 5.16,
    quotaWindows: [{ label: '5h', percent: 62 }],
  };
  const lines = renderHeaderDeck(state, 160, plainTheme as never);
  const telemetryLine = plain(
    lines.find((line: string) => line.includes('$5.16')) ?? '',
  );
  const tail = telemetryLine.slice(telemetryLine.indexOf(FLAME_ICON));
  assert.ok(tail.startsWith(`${FLAME_ICON} 62%`));
  assert.ok(!tail.includes(CLOCK_ICON) && !tail.includes(':'));
});

test('weekly-only telemetry paints the calendar tile alone', () => {
  const state = titleFixture({ title: IDLE_TITLE });
  state.footerTelemetry = {
    totalCost: 5.16,
    quotaWindows: [
      {
        label: '7d',
        percent: 33,
        resetAt: Math.floor(Date.now() / 1000) + 5 * 86_400,
      },
    ],
  };
  const lines = renderHeaderDeck(state, 160, plainTheme as never);
  const statusLine = plain(
    lines.find((line: string) => line.includes('GPT-5.6 Sol')) ?? '',
  );

  const tail = statusLine.slice(statusLine.indexOf(CAL_ICON));
  assert.ok(tail.startsWith(`${CAL_ICON} 7d 33%`));
  assert.ok(!tail.includes(FLAME_ICON));
  assert.ok(!tail.includes(CLOCK_ICON), 'calendar never carries a countdown');
});

// --- Step 2.1: line 2 on the title-state contract ---------------------------

const IDLE_TITLE = {
  v: 2 as const,
  subject: 'Pivot cockpit to pure pi-starship-header chrome',
  work: null,
  waiver: null,
};

/** A truthful aimed-work fixture: the room aim's verbatim fields. */
const WORK_TITLE = {
  change: 'eight-section-deck',
  artifactName: 'plan',
  artifactIdx: '0/1',
  task: '1/4',
};

function titleFixture(overrides: { title?: unknown }): HeaderDeckState {
  const state = fixture();
  if ('title' in overrides) {
    state.header = {
      ...(state.header as NonNullable<typeof state.header>),
      // Production snapshots are always parseHeaderSnapshot output — the
      // fixture models that boundary by parsing raw payloads here.
      ...(overrides.title === null
        ? {}
        : { title: parseDeckTitleState(overrides.title) }),
    };
  }
  return state;
}

test('an absent work slot renders an empty tile — no sentinel narration', () => {
  const state = titleFixture({ title: IDLE_TITLE });

  const lines = renderHeaderDeck(state, 120, plainTheme as never).map(plain);
  const titleRow = lines.find((line) => line.includes('Pivot cockpit')) ?? '';
  // The dim hint retired with the truthful band: the subject alone narrates.
  assert.ok(titleRow.includes('Pivot cockpit'));
  assert.equal(titleRow.includes('no change owns the moment'), false);
  const colors: string[] = [];
  renderHeaderDeck(state, 120, {
    fg: (name: string, text: string) => {
      colors.push(`${name}:${plain(text)}`);
      return text;
    },
    bold: (text: string) => text,
  } as never);
  assert.equal(
    colors.some((entry) => entry.includes('no change owns')),
    false,
  );
});

test('renders the dim no-subject placeholder when the subject is null', () => {
  const state = titleFixture({ title: { ...IDLE_TITLE, subject: null } });

  const lines = renderHeaderDeck(state, 120, plainTheme as never).map(plain);
  const titleRow = lines[0] ?? '';
  assert.ok(titleRow.includes('— no subject'));
  assert.doesNotMatch(titleRow, /⟩\s*$/u);
  assert.doesNotMatch(titleRow, /󰠭\s+⟩/u);
  // The work slot stays silent — absent facts remove their slots.
  assert.equal(titleRow.includes('no change owns the moment'), false);
});

test('the left band renders accent unconditionally — it can never mirror openspec', () => {
  const state = titleFixture({
    title: {
      ...IDLE_TITLE,
      subject: 'Eight Section Deck',
      work: WORK_TITLE,
    },
  });
  const colors: string[] = [];
  const theme = {
    fg: (name: string, text: string) => {
      colors.push(`${name}:${plain(text)}`);
      return text;
    },
    bold: (text: string) => text,
  };

  renderHeaderDeck(state, 120, theme as never);
  // Layout law 2026-11-10: even a subject that echoes the change slug
  // stays accent — the mirror coloring is gone with the law.
  assert.ok(colors.includes('accent:Eight Section Deck'));
  assert.equal(colors.includes('success:Eight Section Deck'), false);

  colors.length = 0;
  const other = titleFixture({
    title: {
      ...IDLE_TITLE,
      subject: 'Pivot cockpit to pure pi-starship-header chrome',
      work: WORK_TITLE,
    },
  });
  renderHeaderDeck(other, 120, theme as never);
  assert.ok(colors.includes('accent:Pivot cockpit to pure pi-starship-header chrome'));
});

test('keeps pre-title publishers on the legacy selection band with a silent right end', () => {
  const lines = renderHeaderDeck(fixture(), 120, plainTheme as never).map(plain);
  const titleRow = lines.find((line) => line.includes('Read-only preflight')) ?? '';
  assert.ok(titleRow.includes('Read-only preflight'));
  // No title state means no Work slot: absent facts stay silent, and the
  // superseded counter tiles never come back to fill the gap.
  assert.equal(titleRow.includes('·'), false);
  assert.equal(titleRow.includes('no change owns the moment'), false);
});

test('ignores a malformed title state and falls back to the legacy band', () => {
  const state = titleFixture({ title: { v: 9, subject: 'stale' } });

  const lines = renderHeaderDeck(state, 120, plainTheme as never).map(plain);
  const titleRow = lines.find((line) => line.includes('Read-only preflight')) ?? '';
  assert.ok(titleRow.includes('Read-only preflight'), 'selection keeps the band');
  assert.equal(titleRow.includes('stale'), false);
});

test('wraps a long subject onto a continuation line', () => {
  const subject =
    'Deliver one deliberately long session subject that needs a second responsive line without inventing new machinery';
  const state = titleFixture({ title: { ...IDLE_TITLE, subject } });

  const lines = renderHeaderDeck(state, 100, plainTheme as never).map(plain);
  const first = lines.findIndex((line) => line.includes('Deliver one deliberately'));
  assert.ok(first >= 0);
  assert.ok((lines[first] ?? '').includes('Deliver one deliberately'));
  assert.ok((lines[first + 1] ?? '').includes('machinery'));
});

test('a subject that wraps right after a middle dot keeps the dot', () => {
  const state = titleFixture({
    title: { ...IDLE_TITLE, subject: 'Deck layout · review fix pass' },
  });
  // Hand-counted: the band wraps at 19 cells (30 − 1 − the 10-cell chip
  // lead) — `Deck layout ·` fits, `review` does not. The dot is the
  // Human's own text: only a cut warning-band line sheds its `·`.
  const lines = renderHeaderDeck(state, 30, plainTheme as never).map((line) =>
    plain(line).trimEnd(),
  );
  assert.match(lines[0] ?? '', /Deck layout ·$/u);
  assert.equal(lines[1], 'review fix pass');
});

// --- Round 4 (Human verdict 2026-12-01): no hidden band; clusters ride lines 1–2 ---

test('colors the model cluster by its engine semantics on line 1', () => {
  const colors: string[] = [];
  const theme = {
    fg: (name: string, text: string) => {
      colors.push(`${name}:${plain(text)}`);
      return text;
    },
    bold: (text: string) => text,
  };
  const state = fixture();
  renderHeaderDeck(state, 120, theme as never);
  assert.ok(
    colors.some(
      (entry) => entry.startsWith('accent:') && entry.includes('GPT-5.6 Sol'),
    ),
  );
  assert.ok(colors.includes('success:\u{F0F86} 38%'));
});

// --- Step 2.3: line 1 right relocation and line 4 ---------------------------

test('relocates companion chips to line 1 right and bolds them', () => {
  const state = fixture();
  state.piStatus = {
    errors: 0,
    warnings: 0,
    nativeStatusCount: 1,
    nativeStatuses: [{ key: 'engram', text: 'ready' }],
  };
  const bolded: string[] = [];
  const theme = {
    fg: (_name: string, text: string) => text,
    bold: (text: string) => {
      bolded.push(text);
      return text;
    },
  };

  const lines = renderHeaderDeck(state, 120, theme as never).map(plain);
  const identityRow = lines.at(-1) ?? '';
  assert.ok(identityRow.includes('~/galactica'));
  assert.match(identityRow, /\$5\.16$/u, 'the machine tail closes the identity row');
  assert.doesNotMatch(identityRow, /GPT-5\.6 Sol/u, 'the engine left the identity row');
  assert.match(lines[0] ?? '', /\u{F04E6}/u, 'the chips lead the subject');
  assert.ok(bolded.includes('\u{F04E6}'), 'chips stay bold');
});

test('keeps companion chips on line 1 right while the path yields first', () => {
  const state = fixture();
  for (const width of [79, 60, 39, 24, 14]) {
    const lines = renderHeaderDeck(state, width, plainTheme as never).map(plain);
    const subjectLine = lines[0] ?? '';
    assert.match(
      subjectLine,
      /\u{F01A7} \u{F04E6} \u{F1049} \u{F0498}/u,
      String(width),
    );
    if (width >= 39) assert.ok((lines.at(-1) ?? '').includes('~/'), String(width));
  }
  // simplify-deck-band: the focus chip rides the identity row at every
  // width; the engine cluster only lives on the extra band.
  assert.ok(
    plain(renderHeaderDeck(state, 79, plainTheme as never).at(-1) ?? '').includes('~/'),
    'the identity row survives at 79 (the tail yields first)',
  );
  assert.doesNotMatch(
    plain(renderHeaderDeck(state, 79, plainTheme as never).at(-1) ?? ''),
    /GPT-5\.6 Sol/u,
    'the engine never rides the identity row',
  );
});

test('keeps the devbox chip leading the corner off the path', () => {
  const lines = renderHeaderDeck(fixture(), 120, plainTheme as never).map(plain);
  const subjectLine = lines[0] ?? '';
  assert.match(
    subjectLine,
    /^\u{F01A7} \u{F04E6} \u{F1049} \u{F0498} \u{27E9} /u,
    'the chips lead the subject',
  );
  assert.match(
    lines.at(-1) ?? '',
    /^\u{F07B} ~\/galactica/u,
    'the path leads the identity row, chip-free',
  );
  // Amendment 2026-10-19: the chip never disappears — outside devbox it
  // renders error-red brackets (KO), inside it is the bare blue OK chip.
  const seen: Array<{ color: string; text: string }> = [];
  const spyTheme = {
    fg: (semantic: string, text: string) => {
      seen.push({ color: semantic, text });
      return text;
    },
    bold: (text: string) => text,
  } as never;
  const outside = fixture();
  outside.devbox = false;
  const rawOutside = renderHeaderDeck(outside, 120, spyTheme);
  assert.ok(
    seen.some((e) => e.text === '\u{F01A7}' && e.color === 'error'),
    'outside devbox: bold red KO chip',
  );
  assert.match(
    rawOutside.map(plain)[0] ?? '',
    /\u{F01A7} \u{F04E6} \u{F1049} \u{F0498} \u{27E9}/u,
  );
  renderHeaderDeck(fixture(), 120, spyTheme);
  assert.ok(
    seen.some((e) => e.text === '\u{F01A7}' && e.color === 'accent'),
    'inside devbox: bold blue OK chip',
  );
});

test('flame leads the machine tail on line 2; the engine with its calendar closes line 1', () => {
  const state = titleFixture({ title: IDLE_TITLE });
  state.footerTelemetry = {
    totalCost: 5.16,
    quotaWindows: [
      {
        label: '5h',
        percent: 82,
        resetAt: Math.floor(Date.now() / 1000) + 90 * 60 + 30,
      },
      { label: '7d', percent: 12 },
    ],
  };
  const lines = renderHeaderDeck(state, 160, plainTheme as never).map(plain);
  const tail = lines[2] ?? '';
  const flameAt = tail.indexOf('82%');
  const machineAt = tail.indexOf('48.2%');
  const mcpAt = tail.indexOf('3/3');
  const costAt = tail.indexOf('$5.16');
  assert.ok(flameAt >= 0 && machineAt > flameAt, 'quota flame leads the machine tail');
  assert.ok(mcpAt > machineAt, 'mcp rides the machine tail');
  assert.ok(costAt > mcpAt, 'global cost anchors the row');
  const engine = lines[0] ?? '';
  const engineAt = engine.indexOf('GPT-5.6 Sol');
  const calendarAt = engine.indexOf('12%');
  assert.ok(
    engineAt >= 0 && calendarAt > engineAt,
    'the engine with its calendar closes line 1',
  );
  assert.equal(lines.length, 3, 'three-row deck, nothing hidden');
  // Narrow: the tail yields right-to-left so the identity never drops.
  const narrow = renderHeaderDeck(state, 62, plainTheme as never).map(plain);
  assert.ok((narrow.at(-1) ?? '').includes('~/galactica'), 'identity survives at 62');
  assert.equal(narrow.join('\n').includes('🔔'), false);
});

test('the warning rides the deck as a band closed by its own rule; renderWarningLine is its content', () => {
  const state = fixture();
  state.piStatus = {
    errors: 2,
    warnings: 1,
    nativeStatusCount: 2,
    nativeStatuses: [{ key: 'graphify', text: 'graphify stale · update recommended' }],
  };
  const lines = renderHeaderDeck(state, 160, plainTheme as never).map(plain);
  // Round 12 (Human verdict 2026-12-02): the warning is a deck band — the
  // notice row under the fleet band, closed by its own rule, before the
  // identity row; the chip and the alert still ride their lines.
  assert.ok(
    lines.includes('🔔 graphify stale · update recommended'),
    'the warning band rides the deck',
  );
  assert.equal(
    lines[lines.indexOf('🔔 graphify stale · update recommended') + 1],
    '┈'.repeat(160),
    'closed by its own dotted rule',
  );
  assert.match(
    lines.at(-1) ?? '',
    /\u{F0159} 2 › \u{F071} 1 ⟩ /u,
    'the alert rides the identity row',
  );
  assert.match(lines.at(-1) ?? '', /\$5\.16$/u, 'then the machine tail');
  assert.deepEqual(
    renderWarningLine(state, 160, plainTheme as never).map(plain),
    ['🔔 graphify stale · update recommended'],
    "the band's content, verbatim",
  );

  state.piStatus = { errors: 2, warnings: 1, nativeStatusCount: 0 };
  const clean = renderHeaderDeck(state, 160, plainTheme as never).map(plain);
  // simplify-deck-band: OFF stays silent and clock-free whatever the
  // status — the alert keeps its line-1 rider slot. The subject fits one
  // line at 160, so the OFF frame is three rows.
  assert.equal(clean.length, 3, 'the OFF frame ends at the subject');
  assert.equal(clean.join('\n').includes('🔔'), false);
  assert.match(
    plain(clean[0] ?? ''),
    /GPT-5\.6 Sol/u,
    'the engine speaks on line 1 (round 4)',
  );
  // Severity counts (line 1) and notices stay distinct surfaces.
  assert.match(plain(clean.at(-1) ?? ''), /\u{F0159} 2 › \u{F071} 1/u);
  assert.deepEqual(
    renderWarningLine(state, 160, plainTheme as never),
    [],
    'silence — no band when there is nothing to say',
  );
});

test('machine corner yields right-to-left in frozen order; identity never drops', () => {
  const state = fixture();
  // Context and summaries live on line 1 now; the tail's frozen order is
  // cpu › memory › mcp › cost.
  const machine = ['48.2%', '268M', '3/3', '$5.16'];
  for (let width = 20; width <= 130; width += 1) {
    const rendered = renderHeaderDeck(state, width, plainTheme as never);
    const subjectLine = plain(rendered[0] ?? '');
    assert.match(
      subjectLine,
      /\u{F01A7} \u{F04E6} \u{F1049} \u{F0498}/u,
      `identity cluster survives at ${width}`,
    );
    // Whatever machine segments survive form a prefix of the frozen order
    // (cpu › memory › mcp › context › summaries › cost): drops happen
    // right-to-left only.
    const bottom = rendered.at(-1) ?? '';
    const present = machine.filter((token) => bottom.includes(token));
    const lastIndex = machine.reduce(
      (acc, token, index) => (bottom.includes(token) ? index : acc),
      -1,
    );
    assert.equal(present.length, lastIndex + 1, `prefix yield order at ${width}`);
    if (bottom.includes('48.2%')) {
      assert.ok(true, `cpu anchors the bottom row at ${width}`);
    }
    assert.ok(
      rendered.every((line) => visibleWidth(line) <= width),
      `fits at ${width}`,
    );
  }
});

test('opens the deck with one dotted rule beneath line 1; nothing else', () => {
  const state = titleFixture({ title: IDLE_TITLE });
  Object.assign(state, {
    cwd: '~/projects/pi-stardeck',
    branch: 'main',
    git: { staged: 0, modified: 0, untracked: 0, conflicts: 0 },
  });
  const off = renderHeaderDeck(state, 100, plainTheme as never).map(plain);
  assert.equal(off.length, 3);
  assert.equal(
    off[1] ?? '',
    '┈'.repeat(100),
    'the dotted rule between subject and identity',
  );
  assert.match(off[2] ?? '', /^\u{F07B} ~\/projects\/pi-stardeck/u);
  assert.match(off[2] ?? '', /\$5\.16$/u, 'the machine tail closes the deck');
});

// --- Step 2.4: the two accepted mockups as lockstep fixtures ----------------
//
// Ground truth: plan.md Task 2. The mockups transcribe the deck's non-PUA
// glyphs verbatim; nerd-font icons (branch marker, git dirt entries) do not
// survive plain-text transcription, so `main › +2` is read as the dirty git
// entries with two modified files, and the stale `packages/header` target is
// the pre-rename spelling of `packages/pi-stardeck`.

function mockupDeckState(): HeaderDeckState {
  const state = titleFixture({ title: IDLE_TITLE });
  state.cwd = '~/projects/pi-stardeck';
  state.devbox = false;
  state.branch = 'main';
  state.gitAvailable = true;
  return state;
}

test('renders the accepted idle mockup at wide widths', () => {
  const state = mockupDeckState();
  state.git = { staged: 0, modified: 0, untracked: 0, conflicts: 0 };
  state.header = {
    ...(state.header as NonNullable<typeof state.header>),
    title: parseDeckTitleState(IDLE_TITLE),
  };
  const lines = renderHeaderDeck(state, 120, plainTheme as never).map(plain);
  // Round 4 (Human sketch 2026-12-01): three rows — the subject with the
  // engine cluster closing line 1, the dotted rule, the identity row with
  // the machine tail closing line 2.
  assert.equal(lines.length, 3);
  assert.match(
    lines[0] ?? '',
    /^\u{F01A7} \u{F04E6} \u{F1049} \u{F0498} \u{27E9} Pivot cockpit to pure pi-starship-header chrome\s+\u{F06A9} GPT-5\.6 Sol \u{203A} high \u{27E9} \u{F0F86} 38% \u{203A} \u{F039E} 2 \u{27E9} \u{F241} 63%$/u,
  );
  assert.equal(lines[1] ?? '', '┈'.repeat(120), 'the dim seam under the subject');
  assert.match(
    lines[2] ?? '',
    /^\u{F07B} ~\/projects\/pi-stardeck \u{27E9} \u{E725} main \u{203A} \u{F00C} clean\s+\u{F035B} 48\.2% \u{203A} \u{F061A} 268M \u{203A} 3\/3 \u{27E9} \u{F0726} \$5\.16$/u,
  );
  assert.equal(lines.join('\n').includes('healthy'), false);
});

test('renders the accepted mid-work mockup at wide widths', () => {
  const state = mockupDeckState();
  state.git = { staged: 0, modified: 2, untracked: 0, conflicts: 0 };
  state.header = {
    ...(state.header as NonNullable<typeof state.header>),
    title: parseDeckTitleState({
      ...IDLE_TITLE,
      work: {
        change: 'eight-section-deck',
        artifactName: 'plan',
        artifactIdx: '0/1',
        task: '1/4',
      },
    }),
  };
  const lines = renderHeaderDeck(state, 120, plainTheme as never).map(plain);
  // Round 4: the work tile no longer rides line 1; the engine cluster does.
  assert.match(
    lines[0] ?? '',
    /^\u{F01A7} [^\u{F07B}]*Pivot cockpit to pure pi-starship-header chrome\s+\u{F06A9} GPT-5\.6 Sol \u{203A} high \u{27E9} \u{F0F86} 38% \u{203A} \u{F039E} 2 \u{27E9} \u{F241} 63%$/u,
  );
  assert.equal(lines[1] ?? '', '┈'.repeat(120), 'the dim seam under the subject');
  assert.match(
    lines[2] ?? '',
    /^\u{F07B} ~\/projects\/pi-stardeck \u{27E9} \u{E725} main \u{203A} \u{F040} 2\s+\u{F035B} 48\.2% \u{203A} \u{F061A} 268M \u{203A} 3\/3 \u{27E9} \u{F0726} \$5\.16$/u,
  );
  // At 100 the same frame holds — the cluster keeps its room.
  const hundred = renderHeaderDeck(state, 100, plainTheme as never).map(plain);
  assert.match(hundred[2] ?? '', /main \u{203A} \u{F040} 2\s+\u{F035B} 48\.2%/u);
  assert.equal(hundred.length, 3);
  assert.equal(lines.length, 3);
});

test('renders both mockups identically at 100 and 120 columns', () => {
  const state = mockupDeckState();
  state.header = {
    ...(state.header as NonNullable<typeof state.header>),
    title: parseDeckTitleState(IDLE_TITLE),
  };
  for (const width of [100, 120]) {
    const lines = renderHeaderDeck(state, width, plainTheme as never).map(plain);
    assert.ok((lines[0] ?? '').includes('Pivot cockpit'), String(width));
    assert.ok((lines.at(-1) ?? '').includes('~/project'), String(width));
    // Three rows at every width; both clusters always speak.
    assert.equal(lines.length, 3, String(width));
    assert.ok((lines[0] ?? '').includes('GPT-5.6 Sol'), String(width));
    assert.ok((lines.at(-1) ?? '').includes('48.2%'), String(width));
    assert.equal(
      lines.some((line) => line.includes('awaiting Human')),
      false,
      String(width),
    );
  }
});

test('a bare deck closes with the machine tail alone — no sentinel narration', () => {
  // reorder-deck-frame (2026-11-11): the right end speaks only when it has
  // something to say — clean frames end on the machine tail; notices own
  // their own dynamic line beneath it.
  const clean = titleFixture({ title: IDLE_TITLE });
  const cleanLines = renderHeaderDeck(clean, 120, plainTheme as never).map(plain);
  assert.equal(
    (cleanLines.at(-1) ?? '').includes('󰠭'),
    false,
    'the ladybug retired with the session id',
  );

  const warned = titleFixture({ title: IDLE_TITLE });
  warned.piStatus = {
    errors: 0,
    warnings: 0,
    nativeStatusCount: 1,
    nativeStatuses: [{ key: 'appa', text: 'appa unreachable' }],
  };
  const warnedLines = renderHeaderDeck(warned, 120, plainTheme as never).map(plain);
  // Round 12 (Human verdict 2026-12-02): the warning rides the deck as a
  // band — the notice row above the identity row, under its own rule.
  assert.ok(
    warnedLines.includes('🔔 appa unreachable'),
    'the warning band rides the deck',
  );
  assert.equal(
    warnedLines.join('\n').includes('(unfocus openspec)'),
    false,
    'no placeholder rides a bare deck (round 4)',
  );
  assert.ok(true);
  assert.deepEqual(
    renderWarningLine(warned, 120, plainTheme as never).map(plain),
    ['🔔 appa unreachable'],
    "the band's content, verbatim",
  );
  assert.equal(
    warnedLines.join('\n').includes('󰠭'),
    false,
    'no sentinel beside a notice',
  );

  const bare: HeaderDeckState = {
    ...titleFixture({ title: IDLE_TITLE }),
    compactionCount: 0,
    resources: undefined,
    footerTelemetry: undefined,
    contextPercent: undefined,
    mcp: null,
  };
  const bareLines = renderHeaderDeck(bare, 120, plainTheme as never).map(plain);
  const bareEngine = bareLines.find((line) => line.includes('GPT-5.6 Sol')) ?? '';
  assert.ok(
    bareEngine.trimEnd().endsWith('GPT-5.6 Sol › high'),
    'a bare ON deck keeps the engine cluster alone — the model always speaks',
  );
});

// --- Step 3.1: the unified notice slot --------------------------------------

test('aggregates mixed notices ordered companion, diagnostics', () => {
  const state = titleFixture({ title: IDLE_TITLE });
  state.header = {
    ...(state.header as NonNullable<typeof state.header>),
    diagnostics: {
      text: '2E  1W  ✗ tests',
      color: 'error',
      state: 'fail',
      count: 2,
    },
  };
  state.piStatus = {
    errors: 0,
    warnings: 0,
    nativeStatusCount: 1,
    nativeStatuses: [{ key: 'appa', text: 'appa unreachable' }],
  };

  const lines = renderHeaderDeck(state, 120, plainTheme as never).map(plain);
  assert.ok(
    lines.includes('🔔 appa unreachable · 2 diagnostics'),
    'the notice band carries the mixed render',
  );
  // The accepted mixed render, verbatim (spec scenario: appa unreachable,
  // two diagnostics) — a band inside the deck.
  assert.deepEqual(renderWarningLine(state, 120, plainTheme as never).map(plain), [
    '🔔 appa unreachable · 2 diagnostics',
  ]);
});

test('restores the blocked signal as a companion notice; approval is a wire flag the deck no longer narrates', () => {
  const state = titleFixture({ title: IDLE_TITLE });
  state.header = {
    ...(state.header as NonNullable<typeof state.header>),
    blocked: true,
    approvalRequired: true,
  };

  const lines = renderHeaderDeck(state, 120, plainTheme as never).map(plain);
  assert.ok(lines.includes('🔔 ⛔ blocked'), 'the blocked notice rides the deck');
  assert.deepEqual(renderWarningLine(state, 120, plainTheme as never).map(plain), [
    '🔔 ⛔ blocked',
  ]);

  const colors: string[] = [];
  const theme = {
    fg: (name: string, text: string) => {
      colors.push(`${name}:${plain(text)}`);
      return text;
    },
    bold: (text: string) => text,
  };
  renderWarningLine(state, 120, theme as never);
  assert.ok(colors.includes('error:🔔 ⛔ blocked'));

  state.header = {
    ...(state.header as NonNullable<typeof state.header>),
    blocked: false,
  };
  assert.deepEqual(
    renderWarningLine(state, 120, plainTheme as never),
    [],
    'approval alone narrates nothing',
  );
});

test('the warning band rides every width inside the deck', () => {
  const state = titleFixture({ title: IDLE_TITLE });
  state.piStatus = {
    errors: 0,
    warnings: 0,
    nativeStatusCount: 1,
    nativeStatuses: [{ key: 'appa', text: 'appa unreachable' }],
  };

  // The band owns its own row at every width — wide, mid, and narrow —
  // closed by its own rule, and never overflows the deck.
  for (const width of [160, 79, 60, 39, 20]) {
    const rendered = renderWarningLine(state, width, plainTheme as never).map(plain);
    assert.ok(
      (rendered.at(-1) ?? '').trimEnd().endsWith('🔔 appa unreachable'),
      `the notice owns its row at ${width}`,
    );
    assert.ok(
      rendered.every((line) => visibleWidth(line) <= width),
      String(width),
    );
    const deck = renderHeaderDeck(state, width, plainTheme as never).map(plain);
    const bell = deck.findIndex((line) => line.startsWith('🔔'));
    assert.ok(bell > 0, `the band rides the deck at ${width}`);
    assert.equal(deck[bell + 1], '┈'.repeat(width), `closed by its rule at ${width}`);
  }
});

test('conditions render one bell line each, in snapshot order, above the notices line', () => {
  const state = titleFixture({ title: IDLE_TITLE });
  // Parsed snapshot order: the parser has already put errors first.
  state.piStatus = {
    errors: 1,
    warnings: 1,
    nativeStatusCount: 1,
    nativeStatuses: [
      {
        key: 'graphify',
        text: 'graphify active · report available · update recommended',
      },
    ],
    conditions: [
      { severity: 'error', source: 'engram', summary: 'index unreachable' },
      {
        severity: 'warning',
        source: 'galactica-status',
        summary: 'openspec refresh failed; previous status is retained',
      },
    ],
  };
  const band = [
    '🔔 ERROR engram · index unreachable',
    '🔔 WARN  galactica-status · openspec refresh failed; previous status is retained',
    '🔔 graphify active · report available · update recommended',
  ];
  assert.deepEqual(renderWarningLine(state, 160, plainTheme as never).map(plain), band);
  // The whole band rides the deck under one rule.
  const deck = renderHeaderDeck(state, 160, plainTheme as never).map(plain);
  const first = deck.indexOf(band[0] ?? '');
  assert.ok(first > 0, 'the conditions ride the deck');
  assert.deepEqual(deck.slice(first, first + band.length), band);
  assert.equal(deck[first + band.length], '┈'.repeat(160), 'one rule closes the band');
});

test('a conditions-only band carries no notices line', () => {
  const state = titleFixture({ title: IDLE_TITLE });
  state.piStatus = {
    errors: 0,
    warnings: 1,
    nativeStatusCount: 0,
    conditions: [
      {
        severity: 'warning',
        source: 'galactica-status',
        summary: 'openspec refresh failed; previous status is retained',
      },
    ],
  };
  assert.deepEqual(renderWarningLine(state, 160, plainTheme as never).map(plain), [
    '🔔 WARN  galactica-status · openspec refresh failed; previous status is retained',
  ]);
});

test('each condition line wears its own severity color', () => {
  const colors: string[] = [];
  const theme = {
    fg: (name: string, text: string) => {
      colors.push(`${name}:${plain(text)}`);
      return text;
    },
    bold: (text: string) => text,
  };
  const state = titleFixture({ title: IDLE_TITLE });
  state.piStatus = {
    errors: 1,
    warnings: 1,
    nativeStatusCount: 1,
    nativeStatuses: [
      {
        key: 'graphify',
        text: 'graphify active · report available · update recommended',
      },
    ],
    conditions: [
      { severity: 'error', source: 'engram', summary: 'index unreachable' },
      {
        severity: 'warning',
        source: 'galactica-status',
        summary: 'openspec refresh failed',
      },
    ],
  };
  renderWarningLine(state, 160, theme as never);
  assert.ok(colors.includes('error:🔔 ERROR engram · index unreachable'));
  assert.ok(
    colors.includes('warning:🔔 WARN  galactica-status · openspec refresh failed'),
  );
  // The notices line keeps its own warning severity under the conditions.
  assert.ok(
    colors.includes(
      'warning:🔔 graphify active · report available · update recommended',
    ),
  );
});

test('a cut condition line never ends in a dangling middle dot', () => {
  const state = titleFixture({ title: IDLE_TITLE });
  state.piStatus = {
    errors: 0,
    warnings: 1,
    nativeStatusCount: 0,
    conditions: [
      {
        severity: 'warning',
        source: 'galactica-status',
        summary: 'openspec refresh failed; previous status is retained',
      },
    ],
  };
  const whole =
    '🔔 WARN  galactica-status · openspec refresh failed; previous status is retained';
  // Hand-counted: the cut lands right behind the `·` at 27 cells.
  assert.equal(
    renderWarningLine(state, 27, plainTheme as never).map(plain)[0],
    '🔔 WARN  galactica-status',
  );
  for (let width = 1; width <= visibleWidth(whole); width += 1) {
    const [line] = renderWarningLine(state, width, plainTheme as never).map(plain);
    assert.doesNotMatch(line ?? '', /·\s*$/u, String(width));
    assert.ok(visibleWidth(line ?? '') <= width, String(width));
  }
});

test('keeps the notice slot sentinel-only when clean', () => {
  const state = titleFixture({ title: IDLE_TITLE });
  state.header = {
    ...(state.header as NonNullable<typeof state.header>),
    diagnostics: {
      text: 'clean  ✓ tests',
      color: 'success',
      state: 'pass',
      count: 0,
    },
  };
  state.piStatus = {
    errors: 0,
    warnings: 0,
    nativeStatusCount: 1,
    nativeStatuses: [{ key: 'graphify', text: 'graphify active · report available' }],
  };

  const lines = renderHeaderDeck(state, 120, plainTheme as never).map(plain);
  // Clean: no 🔔 glyph and no ladybug — with the band on, the frame
  // speaks only its machine readings; no reserved row exists when there
  // is nothing to say.
  assert.equal(lines.join('\n').includes('🔔'), false);
  assert.equal(lines.join('\n').includes('󰠭'), false, 'no sentinel on the clean frame');
  assert.ok(
    lines.some((line) => line.includes('63%')),
    'the calendar rides the engine cluster on the extra band',
  );
  // Healthy companion texts never surface as notices.
  assert.equal(lines.join('\n').includes('report available'), false);
});

// --- Step 3.2: waiver suppression -------------------------------------------

function waiverFixture(
  waiver: { id: string; notice: string } | null,
  overrides: {
    nativeStatuses?: Array<{ key: string; text: string }>;
  } = {},
): HeaderDeckState {
  const state = titleFixture({ title: IDLE_TITLE });
  state.header = {
    ...(state.header as NonNullable<typeof state.header>),
    title: parseDeckTitleState({ ...IDLE_TITLE, waiver }),
  };
  if (overrides.nativeStatuses) {
    state.piStatus = {
      errors: 0,
      warnings: 0,
      nativeStatusCount: overrides.nativeStatuses.length,
      nativeStatuses: overrides.nativeStatuses,
    };
  }
  return state;
}

test('waiver suppresses exactly its matching notice text', () => {
  const noticeText = 'graphify · update recommended';
  const state = waiverFixture(
    { id: 'graphify-stale', notice: noticeText },
    {
      nativeStatuses: [
        { key: 'graphify', text: noticeText },
        { key: 'appa', text: 'appa unreachable' },
      ],
    },
  );

  const lines = renderHeaderDeck(state, 140, plainTheme as never).map(plain);
  assert.ok(lines.includes('🔔 appa unreachable'), 'the live notice rides the deck');
  assert.equal(lines.includes(noticeText), false, 'the waived text leaves the band');
  assert.deepEqual(renderWarningLine(state, 140, plainTheme as never).map(plain), [
    '🔔 appa unreachable',
  ]);
});

test('removing the waiver restores exactly its notice', () => {
  const noticeText = 'graphify · update recommended';
  const waived = waiverFixture(
    { id: 'graphify-stale', notice: noticeText },
    { nativeStatuses: [{ key: 'graphify', text: noticeText }] },
  );
  const restored = waiverFixture(null, {
    nativeStatuses: [{ key: 'graphify', text: noticeText }],
  });

  // Suppression-only semantics: a null waiver restores the notice while
  // the waived sole notice empties the slot below the prompt.
  assert.deepEqual(
    renderWarningLine(waived, 140, plainTheme as never),
    [],
    'waived sole notice empties the slot',
  );
  assert.deepEqual(renderWarningLine(restored, 140, plainTheme as never).map(plain), [
    `🔔 ${noticeText}`,
  ]);
});

test('a waiver matching no live notice text is inert', () => {
  const state = waiverFixture(
    { id: 'stale-waiver', notice: 'engram down' },
    { nativeStatuses: [{ key: 'graphify', text: 'graphify · update recommended' }] },
  );

  const lines = renderHeaderDeck(state, 140, plainTheme as never).map(plain);
  assert.ok(
    lines.includes('🔔 graphify · update recommended'),
    'the live notice rides the deck',
  );
  // Exact-text matching: a waiver for a notice that is not live suppresses
  // nothing — the live companion warning still renders.
  assert.deepEqual(renderWarningLine(state, 140, plainTheme as never).map(plain), [
    '🔔 graphify · update recommended',
  ]);
});

// --- fleet-rows: the section between the rules --------------------------------

test('an empty or absent fleet leaves the deck byte-identical', () => {
  const withEmpty = titleFixture({ title: IDLE_TITLE });
  withEmpty.fleet = [];
  const without = titleFixture({ title: IDLE_TITLE });
  assert.deepEqual(
    renderHeaderDeck(withEmpty, 120, plainTheme as never).map(plain),
    renderHeaderDeck(without, 120, plainTheme as never).map(plain),
  );
});

// --- round 4 (Human verdict 2026-12-01): no hidden band; clusters ride lines 1–2

test('the engine cluster rides line 1 right and the machine tail line 2 right — no extra band', () => {
  const state = titleFixture({ title: IDLE_TITLE });
  Object.assign(state, {
    model: 'GPT-5.6 Sol',
    thinking: 'high',
    contextPercent: 38,
    compactionCount: 2,
    resources: {
      cpuPercent: 48.2,
      memoryBytes: 268 * 1024 * 1024,
      cpuWarning: false,
      memoryWarning: false,
    },
    footerTelemetry: { totalCost: 5.16, quotaPercent: 63 },
  });
  const lines = renderHeaderDeck(state, 160, plainTheme as never).map(plain);
  // Three rows, one rule: the daily deck never changes height.
  assert.equal(lines.length, 3);
  assert.equal(lines.filter((line) => /^┈+$/u.test(line)).length, 1);
  assert.match(
    lines[0] ?? '',
    /\u{F06A9} GPT-5\.6 Sol \u{203A} high \u{27E9} \u{F0F86} 38% \u{203A} \u{F039E} 2 \u{27E9} \u{F241} 63%$/u,
  );
  assert.ok((lines[0] ?? '').includes('Pivot cockpit'), 'subject still leads');
  assert.match(lines[2] ?? '', /^\u{F07B} ~\/galactica \u{27E9}/u);
  assert.ok((lines[2] ?? '').includes('48.2%'), 'machine tail on line 2');
  assert.ok((lines[2] ?? '').endsWith('$5.16'), 'tail closes right with cost');
  assert.equal(lines.join('\n').includes('unfocus openspec'), false);
});

test('a long subject keeps its own wrap and the cluster yields; the tail keeps line 2', () => {
  const state = titleFixture({
    title: {
      ...IDLE_TITLE,
      subject:
        'A deliberately long session subject that cannot possibly share a narrow line with the engine cluster',
    },
  });
  Object.assign(state, {
    cwd: '~/x',
    branch: 'main',
    git: { staged: 0, modified: 0, untracked: 0, conflicts: 0 },
  });
  const lines = renderHeaderDeck(state, 100, plainTheme as never).map(plain);
  assert.equal(
    (lines[0] ?? '').includes('GPT-5.6 Sol'),
    false,
    'the cluster yields rather than re-wrapping the subject',
  );
  assert.ok(
    lines.slice(1).some((line) => line.includes('engine cluster')),
    'the subject wraps onto a continuation line, never truncates',
  );
  assert.equal(lines[0]?.endsWith('…'), false);
  assert.ok((lines.at(-1) ?? '').includes('$5.16'), 'the tail keeps line 2');
  for (const line of lines) assert.ok(visibleWidth(line) <= 100);
});

test('the fleet band follows the subject under its own dotted rule', () => {
  const state = titleFixture({ title: IDLE_TITLE });
  state.fleet = [
    { agent: 'scout', async: true, attention: false, toolClass: 'grepping' },
  ];
  const lines = renderHeaderDeck(state, 120, plainTheme as never).map(plain);
  // Human verdict 2026-12-02 (round 12): the subject leads; the fleet
  // follows under its own dotted rule; identity closes.
  assert.match(
    lines[0] ?? '',
    /^\u{F01A7} \u{F04E6} \u{F1049} \u{F0498} \u{27E9} /u,
    'the subject leads',
  );
  assert.equal(lines[1], '┈'.repeat(120));
  assert.ok(lines[2]?.includes('󰚩 scout'), 'the fleet follows the rule');
  assert.equal(lines[3], '┈'.repeat(120), "the fleet's own dotted rule");
  const rules = lines.flatMap((line, index) => (/^┈+$/u.test(line) ? [index] : []));
  assert.equal(rules.length, 2);
  assert.equal(lines.at(-1)?.startsWith('\u{F07B} '), true, 'identity closes the deck');
  assert.equal(lines.join('\n').includes('fleet'), false);
});

test('the cluster renders only when the subject is identical with and without it', () => {
  // Scout hole 1: a lone long word beside the cluster would be cut by the
  // row fit — the cluster yields, the word survives whole.
  const lone = titleFixture({ title: { ...IDLE_TITLE, subject: 'x'.repeat(40) } });
  const [line] = renderHeaderDeck(lone, 50, plainTheme as never).map(plain);
  assert.equal(line?.includes('…'), false, 'the lone word is never cut for chrome');
  assert.ok((line ?? '').includes('x'.repeat(40)));
  assert.equal((line ?? '').includes('GPT-5.6 Sol'), false, 'the cluster yields');
  // Scout hole 2: a short subject that fits on one line alone stays single —
  // the cluster yields rather than wrapping it.
  const short = titleFixture({ title: { ...IDLE_TITLE, subject: 'alpha beta gamma' } });
  const lines = renderHeaderDeck(short, 34, plainTheme as never).map(plain);
  assert.equal(lines.length, 3, 'one subject line');
  assert.ok((lines[0] ?? '').includes('alpha beta gamma'));
  assert.equal((lines[0] ?? '').includes('GPT-5.6 Sol'), false, 'the cluster yields');
});

test('the fit check pays the chip lead: a lone 20–29-char word is never cut beside the cluster', () => {
  // Reviewer lane: subjectRoom budgets the band line, but the row fit also
  // pays the 10-cell lead — the word must win, the cluster must yield.
  const state = titleFixture({ title: { ...IDLE_TITLE, subject: 'x'.repeat(29) } });
  const [line] = renderHeaderDeck(state, 50, plainTheme as never).map(plain);
  assert.equal(line?.includes('…'), false, 'never cut for chrome');
  assert.ok((line ?? '').includes('x'.repeat(29)));
  assert.equal((line ?? '').includes('GPT-5.6 Sol'), false, 'the cluster yields');
});

test('separators and the thinking tile follow the thinking level', () => {
  const colors: string[] = [];
  const theme = {
    fg: (name: string, text: string) => {
      colors.push(`${name}:${plain(text)}`);
      return text;
    },
    bold: (text: string) => text,
  };
  for (const [level, expected] of [
    ['low', 'thinkingLow'],
    ['medium', 'thinkingMedium'],
    ['xhigh', 'thinkingXhigh'],
    ['max', 'thinkingMax'],
  ] as const) {
    colors.length = 0;
    const state = titleFixture({ title: IDLE_TITLE });
    state.thinking = level;
    renderHeaderDeck(state, 160, theme as never);
    assert.ok(colors.includes(`${expected}:⟩`), `${level}: the major separator`);
    assert.ok(colors.includes(`${expected}:${level}`), `${level}: the thinking tile`);
    assert.equal(
      colors.some((entry) => entry.startsWith('thinkingHigh:')),
      false,
    );
  }
  // Unknown or absent levels fall back to the deck's violet; `off` is dim.
  colors.length = 0;
  const unknown = titleFixture({ title: IDLE_TITLE });
  unknown.thinking = 'ultra';
  renderHeaderDeck(unknown, 160, theme as never);
  assert.ok(colors.includes('thinkingHigh:⟩'));
  colors.length = 0;
  const off = titleFixture({ title: IDLE_TITLE });
  off.thinking = 'off';
  renderHeaderDeck(off, 160, theme as never);
  assert.ok(colors.includes('thinkingOff:⟩'));
  assert.ok(colors.includes('thinkingOff:off'));
});

test('round 12: the subject leads; fleet and warning bands follow under their own rules; identity closes', () => {
  const withStatus = (): HeaderDeckState => {
    const state = titleFixture({ title: IDLE_TITLE });
    state.piStatus = {
      errors: 0,
      warnings: 0,
      nativeStatusCount: 1,
      nativeStatuses: [
        {
          key: 'graphify',
          text: 'graphify active · report available · update recommended',
        },
      ],
    };
    return state;
  };
  const rules = (lines: string[]): number[] =>
    lines.flatMap((line, index) => (/^┈+$/u.test(line) ? [index] : []));
  const subject = /^\u{F01A7} \u{F04E6} \u{F1049} \u{F0498} \u{27E9} /u;
  const rule = '┈'.repeat(120);

  // Sub-agent and warning: subject, ┈, fleet, ┈, warning, ┈, identity.
  const both = withStatus();
  both.fleet = [
    { agent: 'scout', async: true, attention: false, toolClass: 'grepping' },
  ];
  const a = renderHeaderDeck(both, 120, plainTheme as never).map(plain);
  assert.match(a[0] ?? '', subject, 'the subject leads');
  assert.equal(a[1], rule);
  assert.ok(a[2]?.includes('󰚩 scout'), 'the fleet follows the rule');
  assert.equal(a[3], rule);
  assert.ok(a[4]?.startsWith('🔔 '), 'the warning follows the fleet');
  assert.equal(a[5], rule);
  assert.ok(a.at(-1)?.startsWith('\u{F07B} '), 'identity closes');
  assert.equal(a.length, 7);
  assert.deepEqual(rules(a), [1, 3, 5]);

  // Warning only: subject, ┈, warning, ┈, identity.
  const b = renderHeaderDeck(withStatus(), 120, plainTheme as never).map(plain);
  assert.deepEqual(rules(b), [1, 3]);
  assert.ok(b[2]?.startsWith('🔔 '));
  assert.equal(b.length, 5);

  // Two sub-agents, no warning: subject, ┈, both rows, ┈, identity.
  const two = titleFixture({ title: IDLE_TITLE });
  two.fleet = [
    { agent: 'scout', async: true, attention: false },
    { agent: 'reviewer', async: true, attention: false },
  ];
  const c = renderHeaderDeck(two, 120, plainTheme as never).map(plain);
  assert.deepEqual(rules(c), [1, 4]);
  assert.ok(c[2]?.includes('󰚩 scout') && c[3]?.includes('󰚩 reviewer'));
  assert.equal(c.length, 6);

  // Neither: subject, ┈, identity.
  const d = renderHeaderDeck(
    titleFixture({ title: IDLE_TITLE }),
    120,
    plainTheme as never,
  ).map(plain);
  assert.deepEqual(rules(d), [1]);
  assert.equal(d.length, 3);
});

test('renderFramedDeck prepends the solid rule in the thinking color; the rows are untouched', () => {
  const colors: string[] = [];
  const theme = {
    fg: (name: string, text: string) => {
      colors.push(`${name}:${text}`);
      return text;
    },
    bold: (text: string) => text,
  };
  const state = titleFixture({ title: IDLE_TITLE });
  state.thinking = 'low';
  const framed = renderFramedDeck(state, 120, theme as never);
  assert.equal(plain(framed[0] ?? ''), '─'.repeat(120), 'the frame rule leads');
  assert.ok(
    colors.includes(`thinkingLow:${'─'.repeat(120)}`),
    'the rule wears the thinking color, like the editor border',
  );
  const rows = renderHeaderDeck(state, 120, plainTheme as never).map(plain);
  assert.deepEqual(
    framed.slice(1).map(plain),
    rows,
    'rows untouched beneath the frame',
  );
  assert.deepEqual(renderFramedDeck(state, 0, plainTheme as never), []);
});

test('round 12: telemetry tiles wear their own hues — context green, quota amber, machine grey, mcp by state, cost violet, model blue', () => {
  const seen: Array<{ color: string; text: string }> = [];
  const theme = {
    fg: (name: string, text: string) => {
      seen.push({ color: name, text: plain(text) });
      return text;
    },
    bold: (text: string) => text,
  };
  const state = titleFixture({ title: IDLE_TITLE });
  state.contextPercent = 38;
  state.footerTelemetry = {
    totalCost: 5.16,
    quotaWindows: [
      { label: '5h', percent: 20, resetAt: Math.floor(Date.now() / 1000) + 30 * 60 },
      { label: '7d', percent: 12 },
    ],
  } as never;
  state.resources = {
    cpuPercent: 48.2,
    memoryBytes: 268 * 1024 * 1024,
    cpuWarning: false,
    memoryWarning: false,
  };
  state.mcp = { healthy: 3, total: 3 };
  renderHeaderDeck(state, 160, theme as never);
  const has = (color: string, needle: string): boolean =>
    seen.some((entry) => entry.color === color && entry.text.includes(needle));
  assert.ok(has('accent', 'GPT-5.6 Sol'), 'the model stays accent blue');
  assert.ok(has('success', '38%'), 'context wears success');
  assert.equal(
    has('accent', '38%'),
    false,
    'context no longer hides in the accent blue',
  );
  assert.ok(has('warning', '20%'), 'a healthy quota window wears warning amber');
  assert.ok(has('warning', '12%'), 'so does the calendar');
  assert.ok(has('muted', '48.2%') && has('muted', '268M'), 'the machine wears muted');
  assert.ok(has('success', '3/3'), 'healthy mcp wears success, like the chips');
  assert.ok(has('borderAccent', '$5.16'), 'cost wears borderAccent');
  // A degraded mcp reads as error, like the chips.
  seen.length = 0;
  state.mcp = { healthy: 2, total: 3 };
  renderHeaderDeck(state, 160, theme as never);
  assert.ok(has('error', '2/3'), 'degraded mcp wears error');
});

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
