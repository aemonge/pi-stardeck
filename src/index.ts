import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';

import galacticaContextHeader from '../packages/pi-stardeck/index.js';
import galacticaStatus from '../packages/status/index.js';
import footerTelemetry from '../packages/footer/index.js';
import { registerStardeckHealth } from './health.js';
import { registerPiStatus } from './pi-status.js';
import { installSubAgentsLine, type FleetLiveSignal } from './sub-agents-line.js';
import { installWorkingLine } from './working-line.js';

export const COCKPIT_SURFACES = {
  contextHeader: 'deck',
} as const;

export const COCKPIT_COMPOSITION = [
  'footer:telemetry',
  'galactica-status:provider',
  `galactica-context-header:${COCKPIT_SURFACES.contextHeader}`,
] as const;

export default function piStardeck(pi: ExtensionAPI): void {
  registerPiStatus(pi);
  // The deck's fleet-live signal has two readers: Pi's own working message
  // while the parent streams, and the working line's own indicator once the
  // parent has settled and children keep running (`Working (sub-agents)`).
  const fleetLive: FleetLiveSignal = { live: false };
  installSubAgentsLine(pi, fleetLive);
  // The working line: Pi's own indicator, moved from the top border of the
  // live editor (upstream pi-vim-editor) to the bottom border's left. Wraps
  // the factory upstream registers at session_start. Project-scope packages
  // load before user-scope ones, so when this package is declared in a
  // project's .pi/settings.json our hook runs before upstream's and finds
  // nothing: resources_discover, after the whole session_start fan-out, is
  // the second chance. Re-running never nests — it costs one more editor
  // rebuild per session bind.
  pi.on('session_start', (_event, ctx) => installWorkingLine(ctx, fleetLive));
  pi.on('resources_discover', (_event, ctx) => installWorkingLine(ctx, fleetLive));
  footerTelemetry(pi);
  galacticaStatus(pi);
  galacticaContextHeader(pi, {
    surface: COCKPIT_SURFACES.contextHeader,
  });
  registerStardeckHealth(pi);
}
