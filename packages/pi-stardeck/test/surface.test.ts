import assert from 'node:assert/strict';
import test, { after } from 'node:test';

import galacticaContextHeader, { installEmptyDeckFooter } from '../index.ts';
import { FLEET_LIVE_CHANNEL } from '../src/gauge.ts';

test('deck mode captures native statuses through an otherwise empty footer', () => {
  const footerFactories: unknown[] = [];
  const snapshots: Array<Array<{ key: string; text: string }>> = [];
  const availability: boolean[] = [];
  let statusApiAvailable = true;
  const ctx = {
    ui: {
      setFooter(factory: unknown) {
        footerFactories.push(factory);
      },
    },
  };

  const cleanup = installEmptyDeckFooter(
    ctx as never,
    (statuses) => {
      snapshots.push(statuses);
    },
    (available) => {
      availability.push(available);
    },
  );
  const factory = footerFactories[0];
  const statuses = new Map([
    ['ssh', '\u001b[32mconnected\u001b[0m'],
    ['empty', ''],
  ]);

  assert.equal(typeof factory, 'function');
  const component = (
    factory as (
      tui: unknown,
      theme: unknown,
      footerData: { getExtensionStatuses(): ReadonlyMap<string, string> },
    ) => {
      render(width: number): string[];
      invalidate(): void;
    }
  )(
    {},
    {},
    {
      getExtensionStatuses: () => {
        if (!statusApiAvailable) throw new Error('unavailable');
        return statuses;
      },
    },
  );
  assert.deepEqual(component.render(120), []);
  assert.deepEqual(component.render(120), []);
  statusApiAvailable = false;
  assert.deepEqual(component.render(120), []);
  statusApiAvailable = true;
  assert.deepEqual(component.render(120), []);
  assert.deepEqual(snapshots, [
    [{ key: 'ssh', text: '\u001b[32mconnected\u001b[0m' }],
    [],
    [{ key: 'ssh', text: '\u001b[32mconnected\u001b[0m' }],
  ]);
  assert.deepEqual(availability, [true, false, true]);
  assert.doesNotThrow(() => component.invalidate());

  cleanup();
  assert.equal(footerFactories.at(-1), undefined);
});

test('editor-deck publishes a renderer without registering an above-editor widget', async () => {
  const handlers = new Map<string, Array<(event: unknown, ctx?: unknown) => void>>();
  const sharedHandlers = new Map<string, Array<(message: unknown) => void>>();
  const emitted: Array<{ channel: string; message: unknown }> = [];
  const renderers: Array<((width: number, theme: unknown) => string[]) | null> = [];
  const commands: Array<{ name: string }> = [];
  const deckSurface = {
    setRenderer(renderer: ((width: number, theme: unknown) => string[]) | null) {
      renderers.push(renderer);
    },
    requestRender() {},
  };
  const pi = {
    events: {
      on(channel: string, handler: (message: unknown) => void) {
        const current = sharedHandlers.get(channel) ?? [];
        current.push(handler);
        sharedHandlers.set(channel, current);
        return () => {};
      },
      emit(channel: string, message: unknown) {
        emitted.push({ channel, message });
        for (const handler of sharedHandlers.get(channel) ?? []) handler(message);
      },
    },
    on(name: string, handler: (event: unknown, ctx?: unknown) => void) {
      const current = handlers.get(name) ?? [];
      current.push(handler);
      handlers.set(name, current);
    },
    registerCommand(name: string) {
      commands.push({ name });
    },
    exec: async () => ({ code: 1, stdout: '', stderr: '' }),
    getThinkingLevel: () => 'high',
  };
  const footerFactories: unknown[] = [];
  const ctx = {
    mode: 'tui',
    hasUI: true,
    cwd: '/tmp/project',
    model: { name: 'Test Model', contextWindow: 100_000 },
    getContextUsage: () => ({ percent: 25, tokens: 25_000 }),
    sessionManager: {
      getBranch: () => [],
      getSessionId: () => '01a157fd-382e-72a8-ba81-26a10cf103ef',
    },
    ui: {
      setWorkingVisible() {},
      setFooter(factory: unknown) {
        footerFactories.push(factory);
      },
      setWidget() {
        assert.fail('editor-deck must not register an above-editor widget');
      },
    },
  };

  galacticaContextHeader(pi as never, {
    surface: 'editor-deck',
    deckSurface: deckSurface as never,
  });
  assert.deepEqual(
    commands.map(({ name }) => name),
    [],
    'the deck registers no command (round 4: the toggle retired with the band)',
  );
  handlers.get('session_start')?.[0]?.({}, ctx);

  try {
    const renderer = renderers.at(-1);
    assert.equal(typeof renderer, 'function');
    const theme = {
      fg: (_color: string, text: string) => text,
      bold: (text: string) => text,
    };
    const lines = renderer?.(120, theme) ?? [];
    // The ladybug sentinel retired with the session id (reorder-deck-frame
    // 2026-11-11): no reserved glyph anywhere — the frame only speaks when
    // it has something to say.
    assert.equal(
      lines.some((line) => line.includes('󰠭')),
      false,
    );
    assert.equal(
      // Gray-out amendment: dim numeric zeros replace every placeholder dash.
      lines.some((line) => line.includes('—')),
      false,
    );
    assert.ok(lines.length > 0);
    assert.equal(typeof footerFactories[0], 'function');

    for (const handler of sharedHandlers.get('pi-mcp-adapter/status/v1') ?? []) {
      handler({
        version: 1,
        servers: [
          { status: 'connected', disabled: false, toolCount: 3 },
          { status: 'failed', disabled: false, toolCount: 0 },
        ],
      });
    }
    const degradedCapabilities = emitted
      .filter(({ channel }) => channel === 'pi-stardeck:status-source/v1')
      .at(-1)?.message as
      { source?: string; conditions?: Array<Record<string, unknown>> } | undefined;
    assert.equal(degradedCapabilities?.source, 'galactica-context-header');
    assert.deepEqual(degradedCapabilities?.conditions, [
      {
        id: 'mcp',
        severity: 'warning',
        summary: '1 MCP servers need attention',
      },
    ]);

    for (const handler of sharedHandlers.get('pi-mcp-adapter/status/v1') ?? []) {
      handler({
        version: 1,
        servers: [{ status: 'connected', disabled: false, toolCount: 3 }],
      });
    }
    const recoveredCapabilities = emitted
      .filter(({ channel }) => channel === 'pi-stardeck:status-source/v1')
      .at(-1)?.message as { conditions?: unknown[] } | undefined;
    assert.deepEqual(recoveredCapabilities?.conditions, []);

    const emptyFooter = (
      footerFactories[0] as (
        tui: unknown,
        theme: unknown,
        footerData: unknown,
      ) => { render(width: number): string[] }
    )({}, {}, {});
    assert.deepEqual(emptyFooter.render(120), []);
    const unavailableNativeStatuses = emitted
      .filter(({ channel }) => channel === 'pi-stardeck:status-source/v1')
      .at(-1)?.message as { conditions?: unknown[] } | undefined;
    assert.deepEqual(unavailableNativeStatuses?.conditions, [
      {
        id: 'native-status-api',
        severity: 'warning',
        summary: 'Pi native extension statuses are unavailable',
      },
    ]);
  } finally {
    // A skipped shutdown leaks the activity ticker and hangs the runner —
    // the frame's cleanup may never be conditional on assertions.
    handlers.get('session_shutdown')?.[0]?.({});
  }
  assert.equal(renderers.at(-1), null);
  assert.equal(footerFactories.at(-1), undefined);
  await new Promise((resolve) => setImmediate(resolve));
});

test('deck mode registers one framed deck above the editor; the warning rides the deck', async () => {
  const handlers = new Map<string, Array<(event: unknown, ctx?: unknown) => void>>();
  const sharedHandlers = new Map<string, Array<(message: unknown) => void>>();
  const widgets: Array<{
    key: string;
    placement?: string;
    factory:
      | ((
          tui: unknown,
          theme: unknown,
        ) => { render(width: number): string[]; invalidate(): void })
      | undefined;
  }> = [];
  const pi = {
    events: {
      on(channel: string, handler: (message: unknown) => void) {
        const current = sharedHandlers.get(channel) ?? [];
        current.push(handler);
        sharedHandlers.set(channel, current);
        return () => {};
      },
      emit(channel: string, message: unknown) {
        for (const handler of sharedHandlers.get(channel) ?? []) handler(message);
      },
    },
    on(name: string, handler: (event: unknown, ctx?: unknown) => void) {
      const current = handlers.get(name) ?? [];
      current.push(handler);
      handlers.set(name, current);
    },
    registerCommand() {},
    exec: async () => ({ code: 1, stdout: '', stderr: '' }),
    getThinkingLevel: () => 'high',
  };
  const ctx = {
    mode: 'tui',
    hasUI: true,
    cwd: '/tmp/project',
    model: { name: 'Test Model', contextWindow: 100_000 },
    getContextUsage: () => ({ percent: 25, tokens: 25_000 }),
    sessionManager: {
      getBranch: () => [],
      getSessionId: () => '01a157fd-382e-72a8-ba81-26a10cf103ef',
    },
    ui: {
      setWorkingVisible() {},
      setFooter() {},
      setWidget(
        key: string,
        factory:
          | ((
              tui: unknown,
              theme: unknown,
            ) => { render(width: number): string[]; invalidate(): void })
          | undefined,
        options?: { placement?: string },
      ) {
        widgets.push({ key, placement: options?.placement, factory });
      },
    },
  };

  galacticaContextHeader(pi as never);
  handlers.get('session_start')?.[0]?.({}, ctx);

  try {
    // Round 12 (Human, 2026-12-02): one widget — the deck rides above the
    // editor with its solid frame rule; the warning is a deck band.
    assert.deepEqual(
      widgets.map(({ key, placement }) => ({ key, placement })),
      [{ key: 'galactica.work-identity', placement: 'aboveEditor' }],
    );

    const theme = {
      fg: (_color: string, text: string) => text,
      bold: (text: string) => text,
    };
    const tui = { requestRender() {} };
    const deckComponent = widgets[0]?.factory?.(tui, theme);
    assert.equal(typeof deckComponent?.render, 'function');
    const strip = (lines: string[]): string[] =>
      lines.map((line) => line.replace(/\u001b\[[0-9;]*m/g, ''));

    // Clean room: the frame rule leads, no warning band while silent.
    const cleanDeck = strip(deckComponent?.render(120) ?? []);
    assert.equal(cleanDeck[0], '─'.repeat(120), 'the solid frame rule leads');
    assert.equal(cleanDeck.join('\n').includes('🔔'), false);

    // A published status snapshot raises the warning band inside the deck,
    // closed by its own rule, before the identity row.
    for (const handler of sharedHandlers.get('pi-stardeck:pi-status/v1') ?? []) {
      handler({
        protocol: 1,
        type: 'snapshot',
        errors: 0,
        warnings: 0,
        nativeStatusCount: 1,
        nativeStatuses: [{ key: 'appa', text: 'appa unreachable' }],
      });
    }
    const deck = strip(deckComponent?.render(120) ?? []);
    const bell = deck.findIndex((line) => line === '🔔 appa unreachable');
    assert.ok(bell > 0, 'the warning rides the deck');
    assert.equal(deck[bell + 1], '┈'.repeat(120), 'closed by its own rule');
    assert.ok((deck.at(-1) ?? '').includes('/tmp/project'), 'identity closes');
    assert.equal(deck[0], '─'.repeat(120), 'the frame rule still leads');

    // A snapshot carrying conditions raises a multi-line band: one bell
    // line per condition, errors first, then the notices line.
    for (const handler of sharedHandlers.get('pi-stardeck:pi-status/v1') ?? []) {
      handler({
        protocol: 1,
        type: 'snapshot',
        errors: 1,
        warnings: 1,
        nativeStatusCount: 1,
        conditions: [
          {
            id: 'openspec-refresh',
            severity: 'warning',
            source: 'galactica-status',
            summary: 'openspec refresh failed; previous status is retained',
          },
          {
            id: 'engram-index',
            severity: 'error',
            source: 'engram',
            summary: 'index unreachable',
          },
        ],
        nativeStatuses: [{ key: 'appa', text: 'appa unreachable' }],
      });
    }
    const conditioned = strip(deckComponent?.render(120) ?? []);
    const errorLine = conditioned.indexOf('🔔 ERROR engram · index unreachable');
    assert.ok(errorLine > 0, 'the conditions ride the deck');
    assert.deepEqual(conditioned.slice(errorLine, errorLine + 3), [
      '🔔 ERROR engram · index unreachable',
      '🔔 WARN  galactica-status · openspec refresh failed; previous status is retained',
      '🔔 appa unreachable',
    ]);
    assert.equal(
      conditioned[errorLine + 3],
      '┈'.repeat(120),
      'one rule closes the band',
    );
  } finally {
    // A skipped shutdown leaks the activity ticker and hangs the runner —
    // the frame's cleanup may never be conditional on assertions.
    handlers.get('session_shutdown')?.[0]?.({});
  }

  // Session re-entry clears the widget before re-registering it.
  handlers.get('session_start')?.[0]?.({}, ctx);
  assert.deepEqual(
    widgets.slice(-2, -1).map(({ key, factory }) => ({ key, factory })),
    [{ key: 'galactica.work-identity', factory: undefined }],
  );
  assert.deepEqual(
    widgets.slice(-1).map(({ key, placement }) => ({ key, placement })),
    [{ key: 'galactica.work-identity', placement: 'aboveEditor' }],
  );
  // The re-entry above armed fresh timers — close the session again so
  // the runner never waits on a leaked interval.
  handlers.get('session_shutdown')?.[0]?.({});
  await new Promise((resolve) => setImmediate(resolve));
});

test('the deck publishes the fleet-live signal on flips only — foreground and async children alike', async () => {
  const handlers = new Map<string, Array<(event: unknown, ctx?: unknown) => void>>();
  const sharedHandlers = new Map<string, Array<(message: unknown) => void>>();
  const emitted: Array<{ channel: string; message: unknown }> = [];
  const pi = {
    events: {
      on(channel: string, handler: (message: unknown) => void) {
        const current = sharedHandlers.get(channel) ?? [];
        current.push(handler);
        sharedHandlers.set(channel, current);
        return () => {};
      },
      emit(channel: string, message: unknown) {
        emitted.push({ channel, message });
        for (const handler of sharedHandlers.get(channel) ?? []) handler(message);
      },
    },
    on(name: string, handler: (event: unknown, ctx?: unknown) => void) {
      const current = handlers.get(name) ?? [];
      current.push(handler);
      handlers.set(name, current);
    },
    registerCommand() {},
    exec: async () => ({ code: 1, stdout: '', stderr: '' }),
    getThinkingLevel: () => 'high',
  };
  const ctx = {
    mode: 'tui',
    hasUI: true,
    cwd: '/tmp/project',
    model: { name: 'Test Model', contextWindow: 100_000 },
    getContextUsage: () => ({ percent: 25, tokens: 25_000 }),
    sessionManager: {
      getBranch: () => [],
      getSessionId: () => '01a157fd-382e-72a8-ba81-26a10cf103ef',
    },
    ui: {
      setWorkingVisible() {},
      setFooter() {},
      setWidget() {},
    },
  };
  galacticaContextHeader(pi as never);
  handlers.get('session_start')?.[0]?.({}, ctx);
  const live = () =>
    emitted
      .filter(({ channel }) => channel === FLEET_LIVE_CHANNEL)
      .map(({ message }) => message);
  // pi-subagents' documented RPC: answer the latest `method` request.
  const reply = (method: string, data: unknown): void => {
    const request = emitted
      .filter(
        ({ channel, message }) =>
          channel === 'subagents:rpc:v1:request' &&
          (message as { method?: string }).method === method,
      )
      .at(-1)?.message as { requestId?: string } | undefined;
    assert.ok(request?.requestId, `a ${method} request was sent`);
    for (const handler of sharedHandlers.get(
      `subagents:rpc:v1:reply:${request?.requestId}`,
    ) ?? []) {
      handler({ version: 1, requestId: request?.requestId, success: true, data });
    }
  };
  // The feed coalesces bursts (250 ms) before it reads the status.
  const settleFeed = () => new Promise((resolve) => setTimeout(resolve, 320));
  const progress = (toolCount?: number) => ({
    toolName: 'subagent',
    toolCallId: 'call-1',
    partialResult: {
      details: {
        progress: [
          {
            agent: 'scout',
            status: 'running',
            ...(toolCount === undefined ? {} : { toolCount }),
          },
        ],
      },
    },
  });

  try {
    assert.deepEqual(live(), [], 'childless: nothing is said');

    // Foreground: the `subagent` tool's live progress.
    for (const handler of handlers.get('tool_execution_update') ?? [])
      handler(progress());
    assert.deepEqual(
      live(),
      [{ protocol: 1, live: true }],
      'a foreground child flips it',
    );
    for (const handler of handlers.get('tool_execution_update') ?? [])
      handler(progress(2));
    assert.equal(live().length, 1, 'a progress beat is not a flip');
    for (const handler of handlers.get('tool_execution_end') ?? []) {
      handler({ toolName: 'subagent', toolCallId: 'call-1', isError: false });
    }
    assert.deepEqual(
      live(),
      [
        { protocol: 1, live: true },
        { protocol: 1, live: false },
      ],
      'the last child ending flips it back',
    );

    // Async: pi-subagents' status snapshot, after the parent settled.
    reply('ping', {
      events: {
        ready: 'subagents:rpc:v1:ready',
        jobsChanged: 'subagent:jobs-changed',
      },
    });
    await settleFeed();
    reply('status', {
      asyncSnapshot: {
        runs: [{ label: 'scout', state: 'running', startedAt: Date.now() - 41_000 }],
      },
    });
    assert.deepEqual(
      live().at(-1),
      { protocol: 1, live: true },
      'an async run flips it',
    );
    pi.events.emit('subagent:jobs-changed', {});
    await settleFeed();
    reply('status', { asyncSnapshot: { runs: [] } });
    assert.deepEqual(
      live().at(-1),
      { protocol: 1, live: false },
      'an empty snapshot flips it back',
    );
    assert.equal(live().length, 4, 'flips only');
  } finally {
    // A skipped shutdown leaks the activity ticker and hangs the runner —
    // the frame's cleanup may never be conditional on assertions.
    handlers.get('session_shutdown')?.[0]?.({});
  }
  await new Promise((resolve) => setImmediate(resolve));
});

// pi-subagents' ping reply (its docs/extension-api.md) names the events it
// advertises — the handshake the fleet feed fails soft without.
const PI_SUBAGENTS_EVENTS = {
  ready: 'subagents:rpc:v1:ready',
  request: 'subagents:rpc:v1:request',
  replyPrefix: 'subagents:rpc:v1:reply:',
  asyncComplete: 'subagent:async-complete',
  asyncStarted: 'subagent:async-started',
  childStatus: 'subagent:child-status',
  processTerminal: 'subagent:process-terminal',
  jobsChanged: 'subagent:jobs-changed',
};
// A status snapshot with nothing running.
const IDLE_STATUS = {
  fleet: { version: 1, entries: [], totalActive: 0, omitted: 0 },
  asyncSnapshot: { runs: [] },
};
// pi-subagents' host-facing lifecycle: a foreground child's terminal exit,
// a detached child's included (docs/observability.md).
const FOREGROUND_EXIT = {
  id: 'run-1',
  status: 'completed',
  agent: 'worker',
  description: '',
  mode: 'foreground',
  success: true,
};

// The deck on a fake Pi. The feed speaks only through `pi.events`, so the
// test answers its documented RPC envelope and reads its signals off the same
// bus.
const startFleetDeck = () => {
  const handlers = new Map<string, Array<(event: unknown, ctx?: unknown) => void>>();
  const sharedHandlers = new Map<string, Array<(message: unknown) => void>>();
  const emitted: Array<{ channel: string; message: unknown }> = [];
  const pi = {
    events: {
      on(channel: string, handler: (message: unknown) => void) {
        const current = sharedHandlers.get(channel) ?? [];
        current.push(handler);
        sharedHandlers.set(channel, current);
        return () => {};
      },
      emit(channel: string, message: unknown) {
        emitted.push({ channel, message });
        for (const handler of sharedHandlers.get(channel) ?? []) handler(message);
      },
    },
    on(name: string, handler: (event: unknown, ctx?: unknown) => void) {
      const current = handlers.get(name) ?? [];
      current.push(handler);
      handlers.set(name, current);
    },
    registerCommand() {},
    exec: async () => ({ code: 1, stdout: '', stderr: '' }),
    getThinkingLevel: () => 'high',
  };
  const ctx = {
    mode: 'tui',
    hasUI: true,
    cwd: '/tmp/project',
    model: { name: 'Test Model', contextWindow: 100_000 },
    getContextUsage: () => ({ percent: 25, tokens: 25_000 }),
    sessionManager: {
      getBranch: () => [],
      getSessionId: () => '01a157fd-382e-72a8-ba81-26a10cf103ef',
    },
    ui: {
      setWorkingVisible() {},
      setFooter() {},
      setWidget() {},
    },
  };
  galacticaContextHeader(pi as never);
  handlers.get('session_start')?.[0]?.({}, ctx);
  const requests = (method: string) =>
    emitted.filter(
      ({ channel, message }) =>
        channel === 'subagents:rpc:v1:request' &&
        (message as { method?: string }).method === method,
    );
  return {
    pi,
    requests,
    // pi-subagents' documented RPC: answer the latest `method` request.
    reply(method: string, data: unknown): void {
      const requestId = (
        requests(method).at(-1)?.message as { requestId?: string } | undefined
      )?.requestId;
      assert.ok(requestId, `a ${method} request was sent`);
      for (const handler of sharedHandlers.get(`subagents:rpc:v1:reply:${requestId}`) ??
        []) {
        handler({ version: 1, requestId, success: true, data });
      }
    },
    live: () =>
      emitted
        .filter(({ channel }) => channel === FLEET_LIVE_CHANNEL)
        .map(({ message }) => message),
    // A Pi tool event, delivered to every handler the deck registered.
    toolEvent(name: string, event: unknown): void {
      for (const handler of handlers.get(name) ?? []) handler(event);
    },
    // The feed coalesces bursts (250 ms) before it reads the status.
    settleFeed: () => new Promise((resolve) => setTimeout(resolve, 320)),
    // Belongs in a `finally`: a skipped shutdown leaks the activity ticker
    // and hangs the runner.
    stop: () => handlers.get('session_shutdown')?.[0]?.({}),
  };
};

test('a child detached when its subagent call ends comes back live through a status re-read', async () => {
  const deck = startFleetDeck();
  try {
    // The handshake's own read settles idle before the call under test ends.
    deck.reply('ping', { events: PI_SUBAGENTS_EVENTS });
    await deck.settleFeed();
    deck.reply('status', IDLE_STATUS);
    deck.toolEvent('tool_execution_update', {
      toolName: 'subagent',
      toolCallId: 'call-1',
      partialResult: {
        details: { progress: [{ agent: 'worker', status: 'running' }] },
      },
    });
    deck.toolEvent('tool_execution_end', {
      toolName: 'subagent',
      toolCallId: 'call-1',
      isError: false,
    });
    await deck.settleFeed();
    assert.equal(
      deck.requests('status').length,
      2,
      'the handshake read, then one more when the call ends — its child may have detached',
    );
    // pi-subagents keeps a detached child under its foreground control: the
    // untargeted status still lists it until it exits.
    deck.reply('status', {
      fleet: {
        version: 1,
        entries: [{ key: 'fleet-1', agent: 'worker', startedAt: 1_767_225_600_000 }],
        totalActive: 1,
        omitted: 0,
      },
      asyncSnapshot: { runs: [] },
    });
    assert.deepEqual(
      deck.live(),
      [
        { protocol: 1, live: true },
        { protocol: 1, live: false },
        { protocol: 1, live: true },
      ],
      'live while the call runs, dropped when it ends, live again on the re-read',
    );
  } finally {
    deck.stop();
  }
  await new Promise((resolve) => setImmediate(resolve));
});

test('a foreground lifecycle event re-reads the fleet status', async () => {
  const deck = startFleetDeck();
  try {
    deck.reply('ping', { events: PI_SUBAGENTS_EVENTS });
    await deck.settleFeed();
    deck.reply('status', IDLE_STATUS);
    deck.pi.events.emit('task:subagent:lifecycle', FOREGROUND_EXIT);
    await deck.settleFeed();
    assert.equal(
      deck.requests('status').length,
      2,
      'the handshake read, then one more for the foreground lifecycle event',
    );
  } finally {
    deck.stop();
  }
  await new Promise((resolve) => setImmediate(resolve));
});

test('without a pi-subagents handshake a subagent call end and a lifecycle event schedule no status read', async () => {
  const deck = startFleetDeck();
  try {
    assert.equal(deck.requests('ping').length, 1, 'the feed pinged; nobody answered');
    deck.toolEvent('tool_execution_update', {
      toolName: 'subagent',
      toolCallId: 'call-1',
      partialResult: {
        details: { progress: [{ agent: 'worker', status: 'running' }] },
      },
    });
    deck.toolEvent('tool_execution_end', {
      toolName: 'subagent',
      toolCallId: 'call-1',
      isError: false,
    });
    deck.pi.events.emit('task:subagent:lifecycle', FOREGROUND_EXIT);
    await deck.settleFeed();
    assert.deepEqual(
      deck.live(),
      [
        { protocol: 1, live: true },
        { protocol: 1, live: false },
      ],
      'the foreground child ran and its call ended',
    );
    assert.deepEqual(
      deck.requests('status'),
      [],
      'no handshake, no status read — an unanswered read ends in a stale warning',
    );
  } finally {
    deck.stop();
  }
  await new Promise((resolve) => setImmediate(resolve));
});

function plain(text: string): string {
  return text.replace(/\u001b\[[0-?]*[ -/]*[@-~]/gu, '');
}

// Every deck whose session started. A skipped shutdown leaks the activity
// ticker and hangs the runner, so the file shuts them all down on its way out.
const startedDecks: Array<{ fire(name: string, event: unknown): void }> = [];
after(() => {
  for (const deck of startedDecks) deck.fire('session_shutdown', {});
});

// The deck on the editor surface, under a fake Pi whose settings accessor
// answers `settingsOrAbsent` — `undefined` leaves the accessor off entirely.
const startDeck = (settingsOrAbsent: Record<string, unknown> | undefined) => {
  const handlers = new Map<string, Array<(event: unknown, ctx?: unknown) => void>>();
  const renderers: Array<((width: number, theme: unknown) => string[]) | null> = [];
  const seen: Array<{ color: string; text: string }> = [];
  const spyTheme = {
    fg: (color: string, text: string) => {
      seen.push({ color, text });
      return text;
    },
    bold: (text: string) => text,
  };
  const pi = {
    events: {
      on: () => () => {},
      emit() {},
    },
    on(name: string, handler: (event: unknown, ctx?: unknown) => void) {
      const current = handlers.get(name) ?? [];
      current.push(handler);
      handlers.set(name, current);
    },
    registerCommand() {},
    exec: async () => ({ code: 1, stdout: '', stderr: '' }),
    getThinkingLevel: () => 'high',
    ...(settingsOrAbsent === undefined ? {} : { getSettings: () => settingsOrAbsent }),
  };
  const ctx = {
    mode: 'tui',
    hasUI: true,
    cwd: '/tmp/project',
    model: { name: 'Test Model', contextWindow: 100_000 },
    getContextUsage: () => ({ percent: 25, tokens: 25_000 }),
    sessionManager: {
      getBranch: () => [],
      getSessionId: () => '01a157fd-382e-72a8-ba81-26a10cf103ef',
    },
    ui: {
      setWorkingVisible() {},
      setFooter() {},
      setWidget() {},
    },
  };
  const deckSurface = {
    setRenderer(renderer: ((width: number, theme: unknown) => string[]) | null) {
      renderers.push(renderer);
    },
    requestRender() {},
  };

  galacticaContextHeader(pi as never, {
    surface: 'editor-deck',
    deckSurface: deckSurface as never,
  });
  const deck = {
    seen,
    start(ctxOverrides: Record<string, unknown> = {}) {
      // Recorded before the handler runs: a start that throws still shuts down.
      startedDecks.push(deck);
      handlers.get('session_start')?.[0]?.({}, { ...ctx, ...ctxOverrides });
    },
    // A Pi event, delivered to every handler the deck registered.
    fire(name: string, event: unknown): void {
      for (const handler of handlers.get(name) ?? []) handler(event);
    },
    // The captured deck renderer at 120 cells, through a theme that records
    // every color it asks for.
    render(): string[] {
      seen.length = 0;
      const renderer = renderers.at(-1);
      assert.equal(typeof renderer, 'function');
      return renderer?.(120, spyTheme) ?? [];
    },
  };
  return deck;
};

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
