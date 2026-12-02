import { createServer, type Server } from 'node:http';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';

/** Demo-only fixture for the pi-stardeck VHS recording (demo/pi-stardeck.tape).
 *
 * Three fakes, all local and credential-free, so the recording can show the
 * whole cockpit without a provider key, pi-subagents, or any companion:
 *   1. a native status (`ctx.ui.setStatus`) — the deck's warning band;
 *   2. pi-subagents' documented in-process RPC (`subagents:rpc:v1:*`) answered
 *      with two live rows — the fleet band, elapsed and all;
 *   3. a compatible OpenAI endpoint on 127.0.0.1 — a real agent turn, so the
 *      working line rides the editor's bottom border. Every prompt gets the
 *      same canned reply, one word at a time; the request body is never read.
 *
 * The fixture reads no key, path, or prompt. It ships in the package tarball
 * as demo material, like the tape, and is never published as a package. */

export const DEMO_PORT = 4871;
export const DEMO_PROVIDER = 'demo';
export const DEMO_MODEL = 'demo-chat';
export const DEMO_WORDS_PER_SECOND = 6;

export const DEMO_REPLY =
  'Cockpit tour. The framed deck above the editor: the subject line with the ' +
  'engine cluster, the fleet rows while children run, the warning band while ' +
  'something needs you, then identity and the machine tail. While I work, the ' +
  'working line rides the bottom border; Escape returns the editor to Normal mode.';

const FLEET_EVENT = 'subagent:jobs-changed';
const REQUEST_CHANNEL = 'subagents:rpc:v1:request';
const REPLY_PREFIX = 'subagents:rpc:v1:reply:';
const READY_CHANNEL = 'subagents:rpc:v1:ready';
const WARNING_STATUS = 'graphify active · report available · update recommended';

type Json = Record<string, unknown>;

/** The handshake the deck subscribes to: one event name, in the feed's order. */
export function fleetHandshake(requestId: string): Json {
  return {
    version: 1,
    requestId,
    success: true,
    data: { events: { jobsChanged: FLEET_EVENT } },
  };
}

/** A `status` reply in pi-subagents' shape: the fleet DTO names the rows and
 * carries model, effort, start and tokens; the snapshot lends each row its
 * tool class and counts. `now` is the only input, so elapsed starts honest. */
export function fleetStatusReply(requestId: string, now: number): Json {
  const agents = [
    {
      agent: 'scout',
      model: 'zai/glm-5.4',
      effort: 'high',
      startedAt: now - 41_000,
      tool: 'read',
      turnCount: 2,
      toolCount: 6,
      tokens: { input: 9_200, output: 1_300, total: 10_500 },
    },
    {
      agent: 'reviewer',
      model: 'zai/glm-5.4',
      effort: 'low',
      startedAt: now - 62_000,
      tool: 'grep',
      turnCount: 1,
      toolCount: 3,
      tokens: { input: 45_900, output: 3_000, total: 48_900 },
    },
  ];
  const entries = agents.map(({ agent, model, effort, startedAt, tokens }) => ({
    key: `fleet-${agent}`,
    agent,
    model,
    effort,
    startedAt,
    tokens,
  }));
  const runs = agents.map(
    ({ agent, model, effort, startedAt, tool, turnCount, toolCount, tokens }) => ({
      id: `run-${agent}`,
      kind: 'child',
      label: agent,
      state: 'running',
      startedAt,
      model,
      thinking: effort,
      activity: {
        state: 'running',
        currentTool: tool,
        turnCount,
        toolCount,
        lastActivityAt: now - 2_000,
      },
      tokens,
    }),
  );
  return {
    version: 1,
    requestId,
    success: true,
    data: {
      fleet: {
        version: 1,
        entries,
        totalActive: entries.length,
        topLevelAsyncCapacity: { used: entries.length, limit: 4 },
        omitted: 0,
      },
      asyncSnapshot: {
        kind: 'pi-subagents.async-status-snapshot',
        version: 1,
        generatedAt: now,
        runs,
      },
    },
  };
}

function sseChunk(
  delta: Record<string, unknown>,
  finish_reason: string | null,
): string {
  const payload = {
    id: 'demo',
    object: 'chat.completion.chunk',
    created: Math.floor(Date.now() / 1_000),
    model: DEMO_MODEL,
    choices: [{ index: 0, delta, finish_reason }],
  };
  return `data: ${JSON.stringify(payload)}\n\n`;
}

/** An OpenAI-compatible endpoint that answers every chat request with
 * `DEMO_REPLY`, one word at a time, then `[DONE]`. `wordsPerSecond` paces the
 * stream so the working line stays on screen; tests pass a fast rate. */
export function createDemoModelServer(
  port = DEMO_PORT,
  options: { wordsPerSecond?: number } = {},
): Server {
  const paceMs =
    1_000 / Math.max(0.001, options.wordsPerSecond ?? DEMO_WORDS_PER_SECOND);
  return createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (request.method === 'GET' && pathname === '/v1/models') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify({
          object: 'list',
          data: [{ id: DEMO_MODEL, object: 'model', owned_by: 'demo' }],
        }),
      );
      return;
    }
    if (request.method !== 'POST' || pathname !== '/v1/chat/completions') {
      response.writeHead(404, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ error: { message: 'demo: not found' } }));
      return;
    }
    // The body is drained, never parsed: the demo does not read prompts.
    request.resume();
    response.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });
    response.write(sseChunk({ role: 'assistant', content: '' }, null));
    const words = DEMO_REPLY.split(' ');
    let index = 0;
    const timer = setInterval(() => {
      if (index < words.length) {
        const last = index === words.length - 1;
        response.write(
          sseChunk({ content: `${words[index]}${last ? '' : ' '}` }, null),
        );
        index += 1;
        return;
      }
      clearInterval(timer);
      response.write(sseChunk({}, 'stop'));
      response.write('data: [DONE]\n\n');
      response.end();
    }, paceMs);
    response.on('close', () => clearInterval(timer));
  });
}
export default function piStardeckDemoFixtures(pi: ExtensionAPI): void {
  const server = createDemoModelServer();
  // The socket must not be what keeps Pi alive: print mode exits when the
  // turn ends, and a session's shutdown closes the socket explicitly.
  server.unref();
  server.listen(DEMO_PORT, '127.0.0.1');
  pi.on('session_shutdown', () => {
    server.close();
    server.closeAllConnections();
  });
  // The compatible-endpoint form (Pi docs: custom-provider.md). `$DEMO_KEY`
  // resolves from the recording shell; the localhost server ignores it.
  // SAFETY: the pinned 0.84.x types predate the compatible-endpoint
  // ProviderConfig shape (baseUrl + api + models with cost); the live Pi
  // 1.7.0 runtime accepts it as documented, and nothing else is reached on pi.
  (
    pi as unknown as {
      registerProvider(name: string, config: Record<string, unknown>): void;
    }
  ).registerProvider(DEMO_PROVIDER, {
    name: 'Demo (localhost)',
    baseUrl: `http://127.0.0.1:${DEMO_PORT}/v1`,
    apiKey: '$DEMO_KEY',
    api: 'openai-completions',
    models: [
      {
        type: 'chat',
        id: DEMO_MODEL,
        name: 'Demo Chat',
        reasoning: false,
        input: ['text'],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: 128_000,
        maxTokens: 8_192,
      },
    ],
  });
  // The fleet feed: answer the deck's ping/status round trips. Registered at
  // factory time so it is listening before either package's session_start.
  pi.events.on(REQUEST_CHANNEL, (raw) => {
    const message = raw as { requestId?: unknown; method?: unknown } | null;
    if (typeof message?.requestId !== 'string') return;
    const reply =
      message.method === 'status'
        ? fleetStatusReply(message.requestId, Date.now())
        : fleetHandshake(message.requestId);
    pi.events.emit(`${REPLY_PREFIX}${message.requestId}`, reply);
  });
  pi.on('session_start', (_event, ctx) => {
    // The warning band: one degraded companion status, the deck's own wire.
    ctx.ui.setStatus('graphify', WARNING_STATUS);
    // The feed's handshake, in case the deck's own ping raced ahead of us.
    pi.events.emit(READY_CHANNEL, fleetHandshake('demo-ready'));
  });
}
