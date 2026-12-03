import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';
import { Loader, truncateToWidth, type TUI } from '@earendil-works/pi-tui';

/** The deck's fleet-live signal (`packages/pi-stardeck`): `{ protocol: 1,
 * live }`, published when the live state flips — a boolean; rows, names and
 * counts never leave the deck. */
export const FLEET_LIVE_CHANNEL = 'pi-stardeck:fleet-live/v1';

/** Pi's message while a child is live — Pi's own `Working`, with the cause. */
export const SUB_AGENTS_MESSAGE = 'Working (sub-agents)';

/** Written by the deck's signal, read by the working line at render. */
export type FleetLiveSignal = { live: boolean };

export function parseFleetLive(message: unknown): boolean | undefined {
  if (typeof message !== 'object' || message === null) return undefined;
  const candidate = message as { protocol?: unknown; live?: unknown };
  return candidate.protocol === 1 && typeof candidate.live === 'boolean'
    ? candidate.live
    : undefined;
}

/** Pi's working indicator with our message: the same pi-tui `Loader`, so the
 * same frames, cadence and repaint path; the same two border methods as Pi's
 * `StatusIndicator`. The spinner is read off the rendered line rather than
 * pi-tui's `getRenderedIndicator()`, which the pinned 0.84.x lacks. */
export class SubAgentsIndicator extends Loader {
  /** `color` paints spinner and message alike — Pi 1.7.0 uses the editor's
   * border color for both while the indicator is embedded. `ui` is the TUI
   * the editor factory received; the Loader repaints through its
   * `requestRender` and touches nothing else of it. */
  constructor(ui: Pick<TUI, 'requestRender'>, color: (text: string) => string) {
    super(ui as TUI, color, color, SUB_AGENTS_MESSAGE);
  }

  renderInBorder(width: number): string {
    // The Loader pads one cell each side; Pi passes `width + 2` and unpads.
    const row = super.render(width + 2)[1] ?? '';
    const line = row.startsWith(' ') ? row.slice(1).trimEnd() : row.trimEnd();
    return truncateToWidth(line, width, '');
  }

  renderSpinnerInBorder(width: number): string {
    return truncateToWidth(this.renderInBorder(width), 1, '');
  }
}

/** Keep `signal` in step with the deck and, while the parent streams, let
 * Pi's own indicator say why: `setWorkingMessage` is Pi's public hook and the
 * default returns with the signal. Guarded — the pinned types have it, a
 * foreign host may not. */
export function installSubAgentsLine(
  pi: ExtensionAPI,
  signal: FleetLiveSignal,
): () => void {
  let ctx: ExtensionContext | undefined;
  const setLive = (live: boolean): void => {
    if (live === signal.live) return;
    signal.live = live;
    const setWorkingMessage = ctx?.ui?.setWorkingMessage;
    if (typeof setWorkingMessage !== 'function') return;
    if (live) setWorkingMessage(SUB_AGENTS_MESSAGE);
    else setWorkingMessage();
  };
  pi.on('session_start', (_event, next) => {
    ctx = next;
  });
  pi.on('session_shutdown', () => {
    // Restore Pi's default while the ctx is still ours; a closed session
    // leaves nothing live.
    setLive(false);
    ctx = undefined;
  });
  const stop = pi.events.on(FLEET_LIVE_CHANNEL, (message: unknown) => {
    const live = parseFleetLive(message);
    if (live !== undefined) setLive(live);
  });
  return stop;
}
