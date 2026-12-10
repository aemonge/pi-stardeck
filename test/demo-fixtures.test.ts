import assert from 'node:assert/strict';
import test from 'node:test';

import {
  fleetEventNames,
  fleetRowsFromStatusReply,
  renderFleetRows,
} from '../packages/pi-stardeck/src/fleet.ts';
import {
  DEMO_MODEL,
  DEMO_REPLY,
  createDemoModelServer,
  fleetHandshake,
  fleetStatusReply,
} from '../demo/fixtures/index.ts';

// The demo fixture must feed the deck through the deck's own parsers: a
// recording is only honest if what it shows is what the real contracts
// produce. These tests run the fixture's replies through fleet.ts and its
// model server through a real HTTP request.

test('the fixture fleet reply feeds the deck through its real parser: two rows with class, counts, tokens, start, model and effort', () => {
  const now = 1_700_000_000_000;
  const reply = fleetStatusReply('req-1', now);
  assert.equal(reply.success, true);
  assert.equal(reply.requestId, 'req-1');
  const rows = fleetRowsFromStatusReply(reply);
  assert.deepEqual(
    rows.map(({ agent }) => agent),
    ['scout', 'reviewer'],
  );
  const [scout, reviewer] = rows;
  assert.ok(scout?.async && reviewer?.async, 'both rows are async children');
  assert.equal(scout?.attention, false);
  assert.equal(scout?.toolClass, 'reading');
  assert.equal(scout?.turnCount, 2);
  assert.equal(scout?.toolCount, 6);
  assert.equal(scout?.tokens, 10_500);
  // The row carries the model as sent; the renderer drops the provider prefix.
  assert.equal(scout?.model, 'zai/glm-5.4');
  assert.equal(scout?.effort, 'high');
  assert.equal(scout?.startedAt, now - 41_000, 'the deck paints now − start');
  assert.equal(reviewer?.toolClass, 'grepping');
  assert.equal(reviewer?.toolCount, 3);
  assert.equal(reviewer?.tokens, 48_900);
  assert.equal(reviewer?.effort, 'low');
  assert.equal(reviewer?.startedAt, now - 62_000);
  // What the recording shows: both rows, elapsed, stripped model, effort.
  const lines = renderFleetRows(
    rows,
    120,
    { fg: (_c: string, t: string) => t, bold: (t: string) => t } as never,
    now + 2_000,
  ).map((line) => line.replace(/\u001b\[[0-?]*[ -/]*[@-~]/gu, ''));
  assert.match(
    lines[0] ?? '',
    /󰚩 scout ⟩ async ⟩ 󰗚 reading\s+turn 2 › 6 tools › 󰆆 10\.5K › 0:43 › glm-5\.4 › high/u,
  );
  assert.match(
    lines[1] ?? '',
    /󰚩 reviewer ⟩ async ⟩ 󰈢 grepping\s+turn 1 › 3 tools › 󰆆 48\.9K › 1:04 › glm-5\.4 › low/u,
  );
});

test('the fixture handshake advertises one fleet event the deck will subscribe to', () => {
  assert.deepEqual(fleetEventNames(fleetHandshake('req-0')), ['subagent:jobs-changed']);
});

test('the fixture model streams the canned reply as OpenAI-compatible SSE and closes with [DONE]', async () => {
  const server = createDemoModelServer(0, { wordsPerSecond: 5_000 });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  try {
    const response = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer demo',
      },
      body: JSON.stringify({
        model: DEMO_MODEL,
        stream: true,
        messages: [{ role: 'user', content: 'anything' }],
      }),
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /text\/event-stream/u);
    const body = await response.text();
    const dataLines = body
      .split('\n')
      .filter((line) => line.startsWith('data: ') && line !== 'data: [DONE]');
    const chunks = dataLines.map(
      (line) =>
        JSON.parse(line.slice('data: '.length)) as {
          object: string;
          choices: Array<{ delta: { content?: string }; finish_reason: string | null }>;
        },
    );
    assert.ok(chunks.every((chunk) => chunk.object === 'chat.completion.chunk'));
    assert.equal(
      chunks.map((chunk) => chunk.choices[0]?.delta.content ?? '').join(''),
      DEMO_REPLY,
      'every prompt gets the same words, in order',
    );
    assert.equal(chunks.at(-1)?.choices[0]?.finish_reason, 'stop');
    assert.ok(body.trimEnd().endsWith('data: [DONE]'));
  } finally {
    server.close();
  }
});

test('the fixture model lists the demo model and refuses everything else', async () => {
  const server = createDemoModelServer(0, { wordsPerSecond: 5_000 });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  try {
    const models = await fetch(`http://127.0.0.1:${port}/v1/models`);
    assert.equal(models.status, 200);
    const listed = (await models.json()) as { data: Array<{ id: string }> };
    assert.deepEqual(
      listed.data.map(({ id }) => id),
      [DEMO_MODEL],
    );
    const other = await fetch(`http://127.0.0.1:${port}/v1/embeddings`, {
      method: 'POST',
    });
    assert.equal(other.status, 404);
  } finally {
    server.close();
  }
});
