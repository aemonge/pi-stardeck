import assert from 'node:assert/strict';
import test from 'node:test';

import {
  FLEET_LIVE_CHANNEL,
  installSubAgentsLine,
  parseFleetLive,
  SUB_AGENTS_MESSAGE,
  SubAgentsIndicator,
} from '../src/sub-agents-line.ts';

const plain = (text: string): string => text.replace(/\u001b\[[0-?]*[ -/]*[@-~]/gu, '');
const FRAMES = /[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]/u;
const color = (text: string) => `\u001b[38;5;3m${text}\u001b[0m`;

test('SubAgentsIndicator renders Pi’s border shape: spinner, message, border color, cut to width', () => {
  const indicator = new SubAgentsIndicator({ requestRender() {} }, color);
  try {
    const line = indicator.renderInBorder(40);
    // Pi 1.7.0 colors spinner and message alike with the editor border.
    assert.equal(plain(line), `${plain(line)[0]} ${SUB_AGENTS_MESSAGE}`);
    assert.ok(FRAMES.test(plain(line)[0] ?? ''), 'a braille frame leads');
    assert.ok(line.startsWith('\u001b[38;5;3m'), 'the frame wears the border color');
    assert.ok(line.includes(`\u001b[38;5;3m${SUB_AGENTS_MESSAGE}\u001b[0m`));
    assert.equal([...plain(line)].length, 22);
    assert.equal([...plain(line)].length, [...plain(SUB_AGENTS_MESSAGE)].length + 2);

    // Pi's own shape: the Loader word-wraps, so a narrow border shows the
    // first row — `⠦ Working` — exactly as Pi's indicator does with a long
    // message; the editor's spinner fallback covers the widths below it.
    const narrow = indicator.renderInBorder(12);
    assert.equal(plain(narrow), `${plain(line)[0]} Working`);

    const spinner = indicator.renderSpinnerInBorder(3);
    assert.equal([...plain(spinner)].length, 1, 'the spinner alone');
    assert.ok(spinner.startsWith('\u001b[38;5;3m'));
    assert.equal(indicator.renderSpinnerInBorder(0), '');
  } finally {
    indicator.stop();
  }
});

test('SubAgentsIndicator animates through the TUI and stops cleanly', async () => {
  let renders = 0;
  const indicator = new SubAgentsIndicator(
    {
      requestRender() {
        renders += 1;
      },
    },
    (text) => text,
  );
  try {
    assert.equal(renders, 1, 'the first frame paints at construction');
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.ok(renders > 1, 'the Loader interval repaints');
  } finally {
    indicator.stop();
  }
  const settled = renders;
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(renders, settled, 'stop() ends the animation');
});

test('parseFleetLive accepts only the protocol message', () => {
  assert.equal(parseFleetLive({ protocol: 1, live: true }), true);
  assert.equal(parseFleetLive({ protocol: 1, live: false }), false);
  assert.equal(parseFleetLive({ live: true }), undefined);
  assert.equal(parseFleetLive({ protocol: 1 }), undefined);
  assert.equal(parseFleetLive({ protocol: 2, live: true }), undefined);
  assert.equal(parseFleetLive({ protocol: 1, live: 'yes' }), undefined);
  assert.equal(parseFleetLive(null), undefined);
  assert.equal(parseFleetLive('live'), undefined);
});

type Harness = {
  handlers: Map<string, Array<(event: unknown, ctx?: unknown) => void>>;
  channels: Map<string, Array<(message: unknown) => void>>;
  emit(channel: string, message: unknown): void;
  pi: unknown;
};

function harness(): Harness {
  const handlers = new Map<string, Array<(event: unknown, ctx?: unknown) => void>>();
  const channels = new Map<string, Array<(message: unknown) => void>>();
  const h: Harness = {
    handlers,
    channels,
    emit(channel, message) {
      for (const handler of channels.get(channel) ?? []) handler(message);
    },
    pi: {
      events: {
        on(channel: string, handler: (message: unknown) => void) {
          const current = channels.get(channel) ?? [];
          current.push(handler);
          channels.set(channel, current);
          return () => {
            channels.set(
              channel,
              (channels.get(channel) ?? []).filter((known) => known !== handler),
            );
          };
        },
        emit(channel: string, message: unknown) {
          h.emit(channel, message);
        },
      },
      on(name: string, handler: (event: unknown, ctx?: unknown) => void) {
        const current = handlers.get(name) ?? [];
        current.push(handler);
        handlers.set(name, current);
      },
    },
  };
  return h;
}

test('installSubAgentsLine flips the signal and swaps Pi’s working message on a flip only', () => {
  const h = harness();
  const messages: unknown[][] = [];
  const signal = { live: false };
  const ctx = {
    ui: {
      setWorkingMessage(...args: unknown[]) {
        messages.push(args);
      },
    },
  };
  installSubAgentsLine(h.pi as never, signal);
  h.handlers.get('session_start')?.[0]?.({}, ctx);

  h.emit(FLEET_LIVE_CHANNEL, { protocol: 1, live: true });
  assert.equal(signal.live, true);
  assert.deepEqual(messages, [[SUB_AGENTS_MESSAGE]]);

  // Not a flip: nothing repaints, nothing is said twice.
  h.emit(FLEET_LIVE_CHANNEL, { protocol: 1, live: true });
  assert.equal(messages.length, 1);

  h.emit(FLEET_LIVE_CHANNEL, { protocol: 1, live: false });
  assert.equal(signal.live, false);
  assert.deepEqual(messages.at(-1), [], 'the default message is restored');

  // Malformed traffic never moves the signal.
  h.emit(FLEET_LIVE_CHANNEL, { live: true });
  h.emit(FLEET_LIVE_CHANNEL, 'live');
  assert.equal(signal.live, false);
  assert.equal(messages.length, 2);
  assert.ok(h.channels.has(FLEET_LIVE_CHANNEL), 'subscribed to the deck channel');

  h.emit(FLEET_LIVE_CHANNEL, { protocol: 1, live: true });
  assert.equal(signal.live, true);
  h.handlers.get('session_shutdown')?.[0]?.({});
  assert.equal(signal.live, false, 'a closed session leaves nothing live');
  assert.deepEqual(messages.at(-1), [], 'and Pi’s default message is restored');
});

test('installSubAgentsLine fails soft without a session or without the Pi API', () => {
  const h = harness();
  const signal = { live: false };
  const bare = { ui: {} };
  installSubAgentsLine(h.pi as never, signal);
  // Before session_start there is no ctx: the signal still follows the deck.
  h.emit(FLEET_LIVE_CHANNEL, { protocol: 1, live: true });
  assert.equal(signal.live, true);
  h.handlers.get('session_start')?.[0]?.({}, bare);
  h.emit(FLEET_LIVE_CHANNEL, { protocol: 1, live: false });
  h.emit(FLEET_LIVE_CHANNEL, { protocol: 1, live: true });
  assert.equal(signal.live, true);
});
