import assert from 'node:assert/strict';
import test from 'node:test';
import { visibleWidth } from '@earendil-works/pi-tui';

import {
  FLEET_ROW_CAP,
  fleetEventNames,
  fleetRowsFromStatusReply,
  fleetToolClass,
  formatElapsed,
  parseFleetProgress,
  parseFleetSnapshot,
  renderFleetRows,
  type FleetRow,
} from '../src/fleet.ts';

const plainTheme = {
  fg: (_color: string, text: string) => text,
  bold: (text: string) => text,
};

function plain(text: string): string {
  return text.replace(/\u001b\[[0-?]*[ -/]*[@-~]/gu, '');
}

function row(overrides: Partial<FleetRow> = {}): FleetRow {
  return { agent: 'scout', async: true, attention: false, ...overrides };
}

function snapshot(runs: unknown[]): unknown {
  return { kind: 'async-status-snapshot', version: 1, runs };
}

/** A fixed clock for every render assertion: elapsed is painted, never ticked. */
const NOW = 1_800_000_000_000;

// --- tool-name → class ------------------------------------------------------

test('maps Pi tool names to the deck activity classes', () => {
  assert.equal(fleetToolClass('read'), 'reading');
  assert.equal(fleetToolClass('ls'), 'reading');
  assert.equal(fleetToolClass('grep'), 'grepping');
  assert.equal(fleetToolClass('ast_grep_search'), 'grepping');
  assert.equal(fleetToolClass('bash'), 'bash');
  assert.equal(fleetToolClass('edit'), 'editing');
  assert.equal(fleetToolClass('write'), 'editing');
});

test('unknown and MCP tool names map to no class', () => {
  assert.equal(fleetToolClass('subagent'), undefined);
  assert.equal(fleetToolClass('mcp__chrome_devtools__click'), undefined);
  assert.equal(fleetToolClass(undefined), undefined);
  assert.equal(fleetToolClass(''), undefined);
});

// --- asyncSnapshot.runs[] → rows -------------------------------------------

test('running and queued runs become rows; terminal states do not', () => {
  const rows = parseFleetSnapshot(
    snapshot([
      { id: 'run-1', label: 'scout', state: 'running' },
      { id: 'run-2', label: 'reviewer', state: 'queued' },
      { id: 'run-3', label: 'a', state: 'complete' },
      { id: 'run-4', label: 'b', state: 'failed' },
      { id: 'run-5', label: 'c', state: 'stopped' },
      { id: 'run-6', label: 'd', state: 'partial' },
      { id: 'run-7', label: 'e', state: 'paused' },
    ]),
  );
  assert.deepEqual(
    rows.map(({ agent }) => agent),
    ['scout', 'reviewer'],
  );
  assert.ok(rows.every(({ async }) => async));
});

test('a run row keeps agent, flags, class, counts, model, effort, and its two clocks — never ids, roles, or goals', () => {
  const rows = parseFleetSnapshot(
    snapshot([
      {
        id: 'run-secret',
        kind: 'subagent',
        label: 'scout',
        role: 'task-1',
        goal: 'PROMPT MUST NOT LEAK',
        state: 'running',
        startedAt: 1_700_000_000_000,
        updatedAt: 1_700_000_001_000,
        model: 'zai/glm-5.4',
        thinking: 'high',
        activity: {
          state: 'active',
          currentTool: 'grep',
          lastActivityAt: 1_700_000_000_500,
          currentToolStartedAt: 1_700_000_000_600,
          turnCount: 2,
          toolCount: 4,
        },
      },
    ]),
  );
  assert.deepEqual(rows, [
    {
      agent: 'scout',
      async: true,
      attention: false,
      toolClass: 'grepping',
      turnCount: 2,
      toolCount: 4,
      model: 'zai/glm-5.4',
      effort: 'high',
      startedAt: 1_700_000_000_000,
      lastActivityAt: 1_700_000_000_500,
    },
  ]);
});

test('a lane row keeps model, effort, start time, and the token split when sent', () => {
  // pi-subagents 0.90.0 sends a workflow child's `tokens` as a bare total; a
  // usage record is read for its `input`/`output` only when they are numbers.
  const rows = parseFleetSnapshot(
    snapshot([
      {
        label: 'scout, reviewer',
        state: 'running',
        children: [
          {
            name: 'task-1 · Goal: SECRET (scout)',
            state: 'running',
            model: 'zai/glm-5.4',
            thinking: 'high',
            startedAt: 1_797_000_000_000,
            tokens: { input: 30_000, output: 1_729, total: 31_729, window: 5_000 },
            activity: 'tool read',
          },
          {
            name: 'task-2 (reviewer)',
            state: 'running',
            startedAt: -5,
            tokens: 6_300,
            activity: { lastActivityAt: 1_797_000_000_500 },
          },
        ],
      },
    ]),
  );
  assert.deepEqual(rows, [
    {
      agent: 'scout',
      async: true,
      attention: false,
      toolClass: 'reading',
      model: 'zai/glm-5.4',
      effort: 'high',
      startedAt: 1_797_000_000_000,
      tokens: 31_729,
      tokensIn: 30_000,
      tokensOut: 1_729,
    },
    {
      agent: 'reviewer',
      async: true,
      attention: false,
      tokens: 6_300,
      lastActivityAt: 1_797_000_000_500,
    },
  ]);
  const text = plain(renderFleetRows(rows, 120, plainTheme as never, NOW).join('\n'));
  assert.equal(text.includes('SECRET'), false);
});

test('workflow lanes become rows from the snapshot children — agent only, never the goal text', () => {
  // A workflow launch carries no `progress[]`; its lanes reach a host only
  // through `asyncSnapshot.runs[].children[]`, whose `name` embeds the goal.
  const rows = parseFleetSnapshot(
    snapshot([
      {
        id: 'w',
        kind: 'workflow',
        label: 'scout, reviewer, oracle',
        state: 'running',
        children: [
          {
            name: 'task-1 · Goal: find width-law edge cases SECRET (scout)',
            state: 'running',
            tokens: 6_300,
            activity: 'tool read',
          },
          { name: 'task-2 (reviewer)', state: 'complete', tokens: 12_000 },
          { name: 'task-3 (oracle)', state: 'planned' },
          { name: 'task-4 (worker)', state: 'paused', activity: 'needs attention' },
        ],
      },
    ]),
  );
  assert.deepEqual(rows, [
    {
      agent: 'scout',
      async: true,
      attention: false,
      toolClass: 'reading',
      tokens: 6_300,
    },
    { agent: 'oracle', async: true, attention: false },
    { agent: 'worker', async: true, attention: true },
  ]);
  const text = plain(renderFleetRows(rows, 120, plainTheme as never).join('\n'));
  assert.equal(text.includes('SECRET'), false);
  assert.equal(text.includes('scout, reviewer, oracle'), false, 'no parent row');
});

test('anonymous lanes never render — a child without a derivable agent is skipped', () => {
  const rows = parseFleetSnapshot(
    snapshot([
      {
        label: 'subagent',
        state: 'running',
        children: [
          { state: 'running' },
          { name: 'task-2 (reviewer)', state: 'running' },
        ],
      },
    ]),
  );
  assert.deepEqual(rows, [{ agent: 'reviewer', async: true, attention: false }]);
  assert.deepEqual(
    parseFleetProgress([{ index: 0, status: 'running', task: 'no agent' }]),
    [],
  );
});

test('a run paused for the Human stays live with the attention flag', () => {
  // pi-subagents marks a workflow `paused` + `needs_attention` when a child
  // detaches through contact_supervisor — the one moment the bracket exists.
  const rows = parseFleetSnapshot(
    snapshot([
      { label: 'reviewer', state: 'paused', activity: { state: 'needs_attention' } },
      { label: 'worker', state: 'paused' },
      { label: 'idle', state: 'running', activity: { state: 'needs_attention' } },
    ]),
  );
  assert.deepEqual(rows, [
    { agent: 'reviewer', async: true, attention: true },
    { agent: 'idle', async: true, attention: true },
  ]);
});

test('needs_attention marks the row; async snapshot rows carry no token tile', () => {
  // No snapshot node carries `tokens` (only workflow children do), so the
  // parser must not pretend the tile can appear on an async row.
  const rows = parseFleetSnapshot(
    snapshot([
      {
        label: 'reviewer',
        state: 'running',
        tokens: 12_400,
        activity: { state: 'needs_attention' },
      },
      { label: 'worker', state: 'running', activity: { state: 'active' } },
    ]),
  );
  assert.deepEqual(rows, [
    { agent: 'reviewer', async: true, attention: true },
    { agent: 'worker', async: true, attention: false },
  ]);
});

test('run labels are bounded and stripped of ANSI and control characters', () => {
  const rows = parseFleetSnapshot(
    snapshot([
      {
        label: `\u001b[31m\u0007scout\u001b[0m ${'x'.repeat(200)}`,
        state: 'running',
      },
      { state: 'running' },
      'not a run',
    ]),
  );
  // The anonymous run renders nothing: its name comes from the fleet DTO,
  // never the `subagent` fallback that produced empty-looking rows.
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.agent.startsWith('scout x'), true);
  assert.ok((rows[0]?.agent.length ?? 0) <= 40);
});

test('a wide-glyph agent label is capped at 40 cells, not 40 code points', () => {
  const [wide] = parseFleetSnapshot(
    snapshot([{ label: '任'.repeat(40), state: 'running' }]),
  );
  const cells = visibleWidth(wide?.agent ?? '');
  assert.ok(cells <= 40, `agent is ${cells} cells`);
  // 40 cells of a 2-cell glyph is 20 glyphs, hand-derived.
  assert.equal(wide?.agent, '任'.repeat(20));
  assert.equal(/\u001b/u.test(wide?.agent ?? ''), false, 'no reset rides the cap');
});

test('a malformed snapshot yields no rows', () => {
  assert.deepEqual(parseFleetSnapshot(undefined), []);
  assert.deepEqual(parseFleetSnapshot({ runs: 'nope' }), []);
  assert.deepEqual(parseFleetSnapshot({ runs: [{ state: 'running' }, 7] }), []);
});

// --- status reply → rows (fleet names + snapshot activity) -------------------

test('rows take their names from the fleet DTO and their activity from the snapshot', () => {
  // Live workflow lanes are separate runs whose label falls back to
  // `subagent`; the fleet DTO carries the resolved agent. The parent
  // workflow is `agent: "workflow"` and never renders.
  const reply = {
    version: 1,
    requestId: 'r',
    success: true,
    data: {
      fleet: {
        version: 1,
        totalActive: 3,
        entries: [
          { key: 'fleet-1', agent: 'workflow', startedAt: 1, tokens: { total: 99 } },
          {
            key: 'fleet-2',
            agent: 'scout',
            role: 'task-1',
            goal: 'SECRET GOAL',
            startedAt: 2,
            model: 'zai/glm-5.4',
            effort: 'high',
            tokens: { input: 30_000, output: 1_729, total: 31_729, window: 5_000 },
          },
          {
            key: 'fleet-3',
            agent: 'reviewer',
            role: 'task-2',
            startedAt: 3,
            tokens: { total: 12_000 },
          },
        ],
      },
      asyncSnapshot: {
        runs: [
          { id: 'p', kind: 'workflow', label: 'subagent', state: 'running' },
          {
            id: 'c1',
            kind: 'subagent',
            label: 'subagent',
            state: 'running',
            activity: {
              state: 'active',
              currentTool: 'read',
              turnCount: 2,
              toolCount: 4,
            },
            children: [{ name: 'task-1 (scout)', state: 'running' }],
          },
          { id: 'c2', kind: 'subagent', label: 'subagent', state: 'running' },
        ],
      },
    },
  };
  const rows = fleetRowsFromStatusReply(reply);
  assert.deepEqual(rows, [
    {
      agent: 'scout',
      async: true,
      attention: false,
      toolClass: 'reading',
      turnCount: 2,
      toolCount: 4,
      tokens: 31_729,
      tokensIn: 30_000,
      tokensOut: 1_729,
      model: 'zai/glm-5.4',
      effort: 'high',
      startedAt: 2,
    },
    { agent: 'reviewer', async: true, attention: false, tokens: 12_000, startedAt: 3 },
  ]);
  const text = plain(renderFleetRows(rows, 120, plainTheme as never, NOW).join('\n'));
  assert.equal(text.includes('SECRET'), false);
  assert.equal(text.includes('task-1'), false, 'the role is never a row field');
});

test('one row per agent: duplicate and fallback-named fleet entries never count', () => {
  const reply = {
    success: true,
    data: {
      fleet: {
        version: 1,
        entries: [
          {
            key: 'f1',
            agent: 'scout',
            role: 'task-1',
            startedAt: 1,
            tokens: { total: 100 },
          },
          {
            key: 'f2',
            agent: 'reviewer',
            role: 'task-2',
            startedAt: 2,
            tokens: { total: 200 },
          },
          { key: 'f3', agent: 'scout', startedAt: 3, tokens: { total: 300 } },
          { key: 'f4', agent: 'parallel', startedAt: 4, tokens: { total: 400 } },
          { key: 'f5', agent: 'single', startedAt: 5, tokens: { total: 500 } },
        ],
      },
      asyncSnapshot: { runs: [] },
    },
  };
  const rows = fleetRowsFromStatusReply(reply);
  assert.deepEqual(
    rows.map(({ agent }) => agent),
    ['scout', 'reviewer'],
  );
  const text = plain(renderFleetRows(rows, 120, plainTheme as never).join('\n'));
  assert.equal(text.includes('+'), false, 'no phantom overflow');
});

test('attention survives same-name lanes: one needing the Human marks the row', () => {
  const reply = {
    success: true,
    data: {
      fleet: {
        version: 1,
        entries: [{ key: 'f1', agent: 'scout', startedAt: 1, tokens: { total: 10 } }],
      },
      asyncSnapshot: {
        runs: [
          {
            id: 'a',
            label: 'scout',
            state: 'running',
            activity: {
              state: 'active',
              currentTool: 'read',
              turnCount: 1,
              toolCount: 2,
            },
          },
          {
            id: 'b',
            label: 'scout',
            state: 'paused',
            activity: { state: 'needs_attention' },
          },
        ],
      },
    },
  };
  const [row] = fleetRowsFromStatusReply(reply);
  assert.equal(row?.attention, true, 'the paused-for-Human lane marks the row');
  assert.equal(row?.toolClass, 'reading');
});

test('an anonymous run lends its counts to the fleet row that started with it', () => {
  // A workflow child job carries no agents list: in the snapshot it is a
  // `single` run with real counts and no name. The fleet entry has the name
  // and the same `startedAt` — join on that, never on ids or keys.
  const reply = {
    success: true,
    data: {
      fleet: {
        version: 1,
        entries: [
          {
            key: 'f1',
            agent: 'reviewer',
            role: 'task-2',
            startedAt: 1_797_000,
            tokens: { total: 90_000 },
          },
        ],
      },
      asyncSnapshot: {
        runs: [
          {
            id: 'p',
            kind: 'workflow',
            label: 'workflow',
            state: 'running',
            startedAt: 1_796_000,
          },
          {
            id: 'c',
            kind: 'subagent',
            label: 'single',
            state: 'running',
            startedAt: 1_797_000,
            activity: { state: 'active', turnCount: 11, toolCount: 36 },
          },
        ],
      },
    },
  };
  assert.deepEqual(fleetRowsFromStatusReply(reply), [
    {
      agent: 'reviewer',
      async: true,
      attention: false,
      turnCount: 11,
      toolCount: 36,
      tokens: 90_000,
      startedAt: 1_797_000,
    },
  ]);
});

test('without the fleet capability the snapshot rows stand alone', () => {
  const reply = {
    success: true,
    data: {
      asyncSnapshot: {
        runs: [{ id: 'c', kind: 'subagent', label: 'subagent', state: 'running' }],
      },
    },
  };
  assert.deepEqual(fleetRowsFromStatusReply(reply), []);
});

// --- foreground details.progress[] → rows ----------------------------------

test('foreground progress rows keep agent, status, class, counts, model, effort, and clocks — never the prompt, arguments, or output', () => {
  const rows = parseFleetProgress([
    {
      index: 0,
      agent: 'reviewer',
      status: 'running',
      task: 'TOP SECRET PROMPT',
      recentTools: [
        { tool: 'read', args: '/etc/passwd' },
        { tool: 'edit', args: 'x' },
      ],
      recentOutput: ['child output must not leak'],
      recentOutputLines: ['nor this'],
      currentToolArgs: 'nor this',
      currentToolStartedAt: 1_800_000_030_000,
      toolCount: 7,
      tokens: 3_100,
      inputTokens: 2_900,
      outputTokens: 200,
      durationMs: 41_000,
      progressUpdatedAt: 1_800_000_041_000,
      lastActivityAt: 1_800_000_040_000,
      model: 'zai/glm-5.4',
      thinking: 'high',
    },
    { index: 1, agent: 'scout', status: 'pending' },
    { index: 2, agent: 'done-one', status: 'completed' },
    { index: 3, agent: 'failed-one', status: 'failed' },
  ]);
  assert.deepEqual(rows, [
    {
      agent: 'reviewer',
      async: false,
      attention: false,
      toolClass: 'editing',
      toolCount: 7,
      tokens: 3_100,
      tokensIn: 2_900,
      tokensOut: 200,
      model: 'zai/glm-5.4',
      effort: 'high',
      startedAt: 1_800_000_000_000,
      lastActivityAt: 1_800_000_040_000,
    },
    { agent: 'scout', async: false, attention: false },
  ]);
});

test('a foreground start time is progressUpdatedAt − durationMs, and only when that math holds', () => {
  const startedAt = (entry: Record<string, unknown>): number | undefined =>
    parseFleetProgress([entry])[0]?.startedAt;
  assert.equal(
    startedAt({
      agent: 'a',
      status: 'running',
      progressUpdatedAt: 1_800_000_041_000,
      durationMs: 41_000,
    }),
    1_800_000_000_000,
  );
  assert.equal(
    startedAt({
      agent: 'a',
      status: 'running',
      progressUpdatedAt: 5_000,
      durationMs: 0,
    }),
    5_000,
  );
  assert.equal(
    startedAt({
      agent: 'a',
      status: 'running',
      progressUpdatedAt: 5_000,
      durationMs: 5_000,
    }),
    0,
  );
  // A missing stamp, a missing duration, a duration that predates the stamp,
  // or a non-number: an undated run shows no elapsed, and the key stays absent.
  assert.equal(
    startedAt({ agent: 'a', status: 'running', durationMs: 41_000 }),
    undefined,
  );
  assert.equal(
    startedAt({ agent: 'a', status: 'running', progressUpdatedAt: 1_800_000_041_000 }),
    undefined,
  );
  assert.equal(
    startedAt({
      agent: 'a',
      status: 'running',
      progressUpdatedAt: 1_000,
      durationMs: 5_000,
    }),
    undefined,
  );
  assert.equal(
    startedAt({
      agent: 'a',
      status: 'running',
      progressUpdatedAt: 'x',
      durationMs: 41_000,
    }),
    undefined,
  );
  assert.equal(
    startedAt({
      agent: 'a',
      status: 'running',
      progressUpdatedAt: 5_000,
      durationMs: -1,
    }),
    undefined,
  );
  assert.deepEqual(
    parseFleetProgress([{ agent: 'a', status: 'running', durationMs: 41_000 }]),
    [{ agent: 'a', async: false, attention: false }],
  );
});

test('a foreground row classifies the tool in flight before the last finished one', () => {
  // `recentTools` grows only at tool_execution_end, so during a first long
  // tool call only `currentTool` names what the child is doing.
  const inFlight = parseFleetProgress([
    {
      agent: 'reviewer',
      status: 'running',
      currentTool: 'bash',
      recentTools: [{ tool: 'edit', args: 'x' }],
      toolCount: 3,
    },
  ]);
  assert.equal(inFlight[0]?.toolClass, 'bash');
  const fallback = parseFleetProgress([
    { agent: 'scout', status: 'running', recentTools: [{ tool: 'read', args: 'y' }] },
  ]);
  assert.equal(fallback[0]?.toolClass, 'reading');
});

test('foreground rows never surface a prompt, arguments, or output', () => {
  const rows = parseFleetProgress([
    {
      agent: 'reviewer',
      status: 'running',
      task: 'TOP SECRET PROMPT',
      recentTools: [{ tool: 'bash', args: 'rm -rf /' }],
      recentOutput: ['leak'],
      toolCount: 1,
    },
  ]);
  const text = plain(renderFleetRows(rows, 120, plainTheme as never).join('\n'));
  assert.equal(text.includes('TOP SECRET'), false);
  assert.equal(text.includes('rm -rf'), false);
  assert.equal(text.includes('leak'), false);
  assert.equal(text.includes('reviewer'), true);
});

// --- status reply → rows ----------------------------------------------------

test('a failed, snapshot-less, or malformed status reply clears the rows', () => {
  assert.deepEqual(
    fleetRowsFromStatusReply({
      version: 1,
      requestId: 'r',
      success: false,
      error: { code: 'x', message: 'y' },
    }),
    [],
  );
  assert.deepEqual(
    fleetRowsFromStatusReply({
      version: 1,
      requestId: 'r',
      success: true,
      data: { text: 'idle' },
    }),
    [],
  );
  assert.deepEqual(
    fleetRowsFromStatusReply({
      success: true,
      data: { asyncSnapshot: { runs: [{ label: 'scout', state: 'running' }] } },
    }),
    [{ agent: 'scout', async: true, attention: false }],
  );
  assert.deepEqual(fleetRowsFromStatusReply('nope'), []);
});

// --- handshake → event names -------------------------------------------------

test('the handshake yields the advertised names from a ping reply or the bare ready payload', () => {
  const events = {
    ready: 'subagents:rpc:v1:ready',
    request: 'subagents:rpc:v1:request',
    replyPrefix: 'subagents:rpc:v1:reply:',
    asyncComplete: 'subagent:async-complete',
    asyncStarted: 'subagent:async-started',
    childStatus: 'subagent:child-status',
    processTerminal: 'subagent:process-terminal',
    jobsChanged: 'subagent:jobs-changed',
  };
  const expected = [
    'subagent:jobs-changed',
    'subagent:async-started',
    'subagent:async-complete',
    'subagent:child-status',
    'subagent:process-terminal',
  ];
  assert.deepEqual(
    fleetEventNames({ version: 1, requestId: 'r', success: true, data: { events } }),
    expected,
  );
  // `subagents:rpc:v1:ready` carries the bare ping data, no reply wrapper.
  assert.deepEqual(
    fleetEventNames({ capabilities: {}, events, session: {} }),
    expected,
  );
  assert.deepEqual(
    fleetEventNames({ success: false, error: { code: 'x', message: 'y' } }),
    [],
  );
  assert.deepEqual(fleetEventNames({ events: { jobsChanged: 'not-subagent' } }), []);
  assert.deepEqual(fleetEventNames(undefined), []);
});

// --- elapsed ---------------------------------------------------------------

test('elapsed paints m:ss under an hour and h:mm:ss from one hour', () => {
  assert.equal(formatElapsed(0), '0:00');
  assert.equal(formatElapsed(999), '0:00');
  assert.equal(formatElapsed(41_000), '0:41');
  assert.equal(formatElapsed(725_000), '12:05');
  assert.equal(formatElapsed(3_599_999), '59:59');
  assert.equal(formatElapsed(3_600_000), '1:00:00');
  assert.equal(formatElapsed(3_784_000), '1:03:04');
  assert.equal(formatElapsed(36_000_000), '10:00:00');
});

test('a negative or non-finite elapsed paints nothing', () => {
  assert.equal(formatElapsed(-1), undefined);
  assert.equal(formatElapsed(Number.NaN), undefined);
  assert.equal(formatElapsed(Number.POSITIVE_INFINITY), undefined);
});

// --- renderer ---------------------------------------------------------------

test('no rows render no lines', () => {
  assert.deepEqual(renderFleetRows([], 120, plainTheme as never), []);
  assert.deepEqual(renderFleetRows([row()], 0, plainTheme as never), []);
});

test('wide frames cap the rows and carry the overflow on the last row', () => {
  const rows = ['scout', 'reviewer', 'worker', 'oracle'].map((agent) => row({ agent }));
  const lines = renderFleetRows(rows, 120, plainTheme as never).map(plain);
  assert.equal(lines.length, FLEET_ROW_CAP);
  assert.ok(lines[0]?.includes('scout'));
  assert.ok(lines[1]?.includes('reviewer'));
  assert.equal(lines.join('\n').includes('worker'), false);
  assert.ok(lines.at(-1)?.endsWith(`+${rows.length - FLEET_ROW_CAP}`));
  for (const line of lines) assert.ok(visibleWidth(line) <= 120);
});

test('a wide row shows the left cluster and a right-aligned trail', () => {
  const [line] = renderFleetRows(
    [row({ toolClass: 'grepping', turnCount: 2, toolCount: 4, tokens: 3_100 })],
    120,
    plainTheme as never,
  ).map(plain);
  assert.match(
    line ?? '',
    /^󰚩 scout ⟩ async ⟩ 󰈢 grepping {2,}turn 2 › 4 tools › 󰆆 3\.1K$/u,
  );
  const [single] = renderFleetRows(
    [row({ toolCount: 1 })],
    120,
    plainTheme as never,
  ).map(plain);
  assert.ok(single?.endsWith('1 tool'), 'one tool is singular');
  assert.equal(single?.includes('1 tools'), false);
});

test('the cluster chevron wears dim, like the trail chevron', () => {
  const seen: string[] = [];
  renderFleetRows(
    [row({ toolClass: 'reading', turnCount: 1 })],
    120,
    {
      fg: (name: string, text: string) => {
        seen.push(`${name}:${text}`);
        return text;
      },
      bold: (text: string) => text,
    } as never,
    NOW,
  );
  assert.ok(seen.includes('dim:⟩'), seen.join(' '));
  assert.ok(seen.includes('dim:›'), seen.join(' '));
});

test('a wide row clusters agent, async, needs-you, and class behind single chevrons', () => {
  // Hand-written wants: every flag combination of one row, widest frame,
  // no trail — a doubled or leading `⟩` would show in the literal.
  const needsYou = '[󰱱 needs you]';
  const cases: ReadonlyArray<[Partial<FleetRow>, string]> = [
    [{ async: false }, '󰚩 scout'],
    [{ async: false, attention: true }, `󰚩 scout ⟩ ${needsYou}`],
    [{ async: false, toolClass: 'bash' }, '󰚩 scout ⟩ 󰄠 bash'],
    [
      { async: false, attention: true, toolClass: 'bash' },
      `󰚩 scout ⟩ ${needsYou} ⟩ 󰄠 bash`,
    ],
    [{}, '󰚩 scout ⟩ async'],
    [{ attention: true }, `󰚩 scout ⟩ async ⟩ ${needsYou}`],
    [{ toolClass: 'bash' }, '󰚩 scout ⟩ async ⟩ 󰄠 bash'],
    [{ attention: true, toolClass: 'bash' }, `󰚩 scout ⟩ async ⟩ ${needsYou} ⟩ 󰄠 bash`],
  ];
  for (const [overrides, want] of cases) {
    const [line] = renderFleetRows([row(overrides)], 120, plainTheme as never, NOW).map(
      plain,
    );
    assert.equal(line, want);
  }
});

test('attention rides the agent name in the deck bracket shape', () => {
  const [line] = renderFleetRows(
    [row({ agent: 'reviewer', async: false, attention: true, toolClass: 'bash' })],
    120,
    plainTheme as never,
  ).map(plain);
  assert.ok(line?.includes('[󰱱 needs you]'));
  assert.ok(line?.includes('󰄠 bash'));
  assert.equal(line?.includes('async'), false);
});

test('narrow frames compact to one line of names with the overflow', () => {
  const rows = ['scout', 'reviewer', 'worker'].map((agent) => row({ agent }));
  const lines = renderFleetRows(rows, 72, plainTheme as never).map(plain);
  assert.equal(lines.length, 1);
  assert.equal(lines[0], '󰚩 scout   󰚩 reviewer › +1');
  assert.equal(
    renderFleetRows([row()], 72, plainTheme as never).map(plain)[0],
    '󰚩 scout',
  );
});

test('a compact name trails its elapsed and model — never effort — against the clock passed in', () => {
  const rows = [
    row({ startedAt: NOW - 41_000, model: 'zai/glm-5.4', effort: 'high' }),
    row({
      agent: 'reviewer',
      startedAt: NOW + 5_000,
      model: 'openrouter/anthropic/claude-sonnet-4-5',
    }),
  ];
  const [line] = renderFleetRows(rows, 72, plainTheme as never, NOW).map(plain);
  // The reviewer's start is still in the future: no elapsed, but its model shows.
  assert.equal(line, '󰚩 scout › 0:41 › glm-5.4   󰚩 reviewer › claude-sonnet-4-5');
});

test('a wide row trails with elapsed, model, and effort painted against the clock passed in', () => {
  const scout = row({
    toolClass: 'reading',
    turnCount: 2,
    toolCount: 6,
    tokens: 12_400,
    startedAt: NOW - 41_000,
    model: 'zai/glm-5.4',
    effort: 'high',
  });
  const [line] = renderFleetRows([scout], 120, plainTheme as never, NOW).map(plain);
  assert.match(
    line ?? '',
    /^󰚩 scout ⟩ async ⟩ 󰗚 reading {2,}turn 2 › 6 tools › 󰆆 12\.4K › 0:41 › glm-5\.4 › high$/u,
  );
  // The clock is the caller's: the same row ages when `now` moves.
  const [later] = renderFleetRows([scout], 120, plainTheme as never, NOW + 60_000).map(
    plain,
  );
  assert.ok(later?.endsWith('› 1:41 › glm-5.4 › high'), later);
});

test('elapsed is omitted when the start is missing or still in the future', () => {
  const future = row({ startedAt: NOW + 1_000, model: 'zai/glm-5.4', effort: 'high' });
  const [line] = renderFleetRows([future], 120, plainTheme as never, NOW).map(plain);
  // `glm-5.4` leads the trail here: no `›` precedes it, and no elapsed does either.
  assert.ok(line?.endsWith('glm-5.4 › high'), line);
  assert.equal(/\d+:\d\d/u.test(line ?? ''), false);
  // No start at all: model and effort still paint, elapsed never does.
  const [undated] = renderFleetRows(
    [row({ model: 'zai/glm-5.4', effort: 'high' })],
    120,
    plainTheme as never,
    NOW,
  ).map(plain);
  assert.ok(undated?.endsWith('glm-5.4 › high'), undated);
  assert.equal(/\d+:\d\d/u.test(undated ?? ''), false);
  // An epoch of 0 is no start either — it would otherwise paint the whole
  // of Unix time as the elapsed.
  const [zero] = renderFleetRows(
    [row({ startedAt: 0, model: 'zai/glm-5.4' })],
    120,
    plainTheme as never,
    NOW,
  ).map(plain);
  assert.ok(zero?.endsWith('glm-5.4'), zero);
  assert.equal(/\d+:\d\d/u.test(zero ?? ''), false);
});

test('tokens paint without a trailing .0: 12K, 48.9K, 1.25M', () => {
  const paint = (tokens: number): string =>
    renderFleetRows([row({ tokens })], 120, plainTheme as never, NOW)
      .map(plain)
      .join('');
  assert.ok(paint(12_000).endsWith('󰆆 12K'), paint(12_000));
  assert.ok(paint(48_900).endsWith('󰆆 48.9K'), paint(48_900));
  assert.ok(paint(1_250_000).endsWith('󰆆 1.25M'), paint(1_250_000));
  assert.equal(paint(12_000).includes('12.0K'), false);
});

test('a long trail yields from its front and the overflow count is never what yields', () => {
  const rows = ['scout', 'reviewer', 'worker'].map((agent) =>
    row({
      agent,
      toolClass: 'reading',
      turnCount: 2,
      toolCount: 6,
      tokens: 12_400,
      startedAt: NOW - 41_000,
      model: 'zai/glm-5.4',
      effort: 'high',
    }),
  );
  const lines = renderFleetRows(rows, 80, plainTheme as never, NOW).map(plain);
  assert.equal(lines.length, FLEET_ROW_CAP);
  // At 80 columns the turn count yields first; the class, tools, tokens,
  // elapsed, model, and effort survive with `+1`.
  assert.ok(
    lines.at(-1)?.includes('󰚩 reviewer ⟩ async ⟩ 󰗚 reading'),
    'the class outlives the trail front',
  );
  assert.ok(
    lines.at(-1)?.includes('6 tools › 󰆆 12.4K › 0:41 › glm-5.4 › high › +1'),
    lines.at(-1),
  );
  assert.equal(lines.at(-1)?.includes('turn 2'), false);
  for (const line of lines) assert.ok(visibleWidth(line) <= 80);
});

// Not even an empty trail fits beside the class here: it leaves the cluster
// whole — its chevron with it — while the agent, its markers, and `+1` stay.
test('the class yields whole before the agent', () => {
  const long = 'a-very-long-agent-name-that-eats-the-row';
  const lines = renderFleetRows(
    [
      row({ agent: 'reviewer' }),
      row({
        agent: long,
        attention: true,
        toolClass: 'editing',
        turnCount: 3,
        toolCount: 12,
        tokens: 48_900,
        startedAt: NOW - 63_000,
        model: 'zai/glm-5.4',
        effort: 'high',
      }),
      row({ agent: 'oracle' }),
    ],
    80,
    plainTheme as never,
    NOW,
  ).map(plain);
  assert.equal(lines[1], `󰚩 ${long} ⟩ async ⟩ [󰱱 needs you]     high › +1`);
});

test('no width from 80 to 160 leaves a cluster chevron dangling', () => {
  const rows = [
    row({
      agent: 'a-very-long-agent-name-that-eats-the-row',
      attention: true,
      toolClass: 'editing',
      turnCount: 12,
      toolCount: 345,
      tokens: 1_234_567,
      startedAt: NOW - 41_000,
      model: 'openrouter/anthropic/claude-sonnet-4-5',
      effort: 'high',
    }),
    row({ agent: 'reviewer', toolClass: 'bash' }),
  ];
  // A wide-glyph name is the case a code-point cap lets outgrow the frame;
  // the cap lives in the parser, so this fixture takes the real path through it.
  const wide = '任'.repeat(40);
  const wideLead = fleetRowsFromStatusReply({
    success: true,
    data: {
      fleet: {
        entries: [
          {
            key: 'f1',
            agent: wide,
            startedAt: NOW - 41_000,
            tokens: { total: 1_234_567 },
            model: 'openrouter/anthropic/claude-sonnet-4-5',
            effort: 'high',
          },
        ],
      },
      asyncSnapshot: {
        runs: [
          {
            label: wide,
            state: 'paused',
            activity: {
              state: 'needs_attention',
              currentTool: 'edit',
              turnCount: 12,
              toolCount: 345,
            },
          },
        ],
      },
    },
  })[0];
  assert.ok(wideLead, 'the wide-glyph entry renders a row');
  for (const [name, fixture] of [
    ['ascii', rows],
    ['wide', [wideLead, row({ agent: 'reviewer', toolClass: 'bash' })]],
  ] as const) {
    for (let width = 80; width <= 160; width += 1) {
      for (const line of renderFleetRows(fixture, width, plainTheme as never, NOW)) {
        assert.doesNotMatch(plain(line), /⟩\s*…|⟩\s*$/u, `${name} width ${width}`);
      }
    }
  }
});

test('a narrow wide-frame row drops the trail before the agent and stays within width', () => {
  const [line] = renderFleetRows(
    [
      row({
        agent: 'a-very-long-agent-name-that-eats-the-row',
        toolClass: 'editing',
        turnCount: 12,
        toolCount: 345,
        tokens: 1_234_567,
      }),
    ],
    80,
    plainTheme as never,
  ).map(plain);
  assert.ok(line?.includes('a-very-long-agent-name-that-eats-the-row'));
  assert.ok(visibleWidth(line ?? '') <= 80);
});

test('guard: with an ANSI theme no fleet line ever exceeds its width', () => {
  // The TUI throws on overflow, so this is the invariant the live screen
  // relies on; it passes from day one and exists to keep it that way.
  const palette = {
    accent: '31',
    dim: '90',
    warning: '33',
    success: '32',
    muted: '90',
    text: '37',
  } as const;
  const theme = {
    fg: (name: string, text: string) =>
      `\u001b[${palette[name as keyof typeof palette] ?? '37'}m${text}\u001b[39m`,
    bold: (text: string) => `\u001b[1m${text}\u001b[22m`,
  };
  const rows = ['scout', 'a-very-long-agent-name-that-eats-the-row'].map((agent) =>
    row({
      agent,
      attention: true,
      toolClass: 'editing',
      turnCount: 12,
      toolCount: 345,
      tokens: 1_234_567,
      startedAt: 1_797_000_000_000,
      model: 'openrouter/anthropic/claude-sonnet-4-5',
      effort: 'high',
    }),
  );
  for (let width = 1; width <= 160; width += 1) {
    for (const line of renderFleetRows(
      rows,
      width,
      theme as never,
      1_797_000_041_000,
    )) {
      assert.ok(visibleWidth(line) <= width, `width ${width}: ${visibleWidth(line)}`);
    }
  }
});
