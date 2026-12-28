import type {
  ExtensionAPI,
  ExtensionContext,
  Theme,
} from '@earendil-works/pi-coding-agent';

import {
  countCompactions,
  FOOTER_TELEMETRY_CHANNEL,
  formatFooterBranch,
  formatFooterPath,
  GALACTICA_HEADER_CHANNEL,
  type FooterTelemetrySnapshot,
  type GitStatusSummary,
  type HeaderSnapshot,
  normalizeContextPercent,
  parseFooterTelemetry,
  parseGitBranch,
  parseGitStatus,
  parseHeaderSnapshot,
  parsePiStatusSnapshot,
  PI_NATIVE_STATUS_CHANNEL,
  PI_STATUS_SNAPSHOT_CHANNEL,
  FLEET_LIVE_CHANNEL,
  type PiStatusSnapshot,
} from './src/gauge.ts';
import {
  LSP_STATUS_EVENT,
  MCP_STATUS_EVENT,
  parseLspCapability,
  parseMcpCapability,
  type LspCapability,
  type McpCapability,
} from './src/capabilities.ts';
import { shouldRefreshGitAfterTool } from './src/git-refresh.ts';
import {
  buildResourceTelemetry,
  calculateCpuPercent,
  RESOURCE_REFRESH_MS,
  sampleProcessTreeResources,
  updateCpuSmoothing,
  type CpuSmoothingState,
  type ProcessTreeSample,
  type ResourceTelemetry,
} from './src/process-resources.ts';
import { renderFramedDeck, type HeaderDeckState } from './src/deck.ts';
import {
  fleetEventNames,
  fleetRowsFromStatusReply,
  parseFleetProgress,
  type FleetRow,
} from './src/fleet.ts';
import {
  LAZY_PACKAGES_STATUS_KEY,
  lazyPackagesConfigured,
  reduceLazyPackages,
  type LazyPackagesState,
} from './src/lazy-packages.ts';

const WIDGET_KEY = 'galactica.work-identity';
const PI_STATUS_SOURCE_CHANNEL = 'pi-stardeck:status-source/v1';
// pi-subagents in-process RPC (its docs/extension-api.md). Nothing about
// pi-subagents is assumed beyond this contract and the one nudge noted below.
const SUBAGENTS_RPC_READY = 'subagents:rpc:v1:ready';
const SUBAGENTS_RPC_REQUEST = 'subagents:rpc:v1:request';
const SUBAGENTS_RPC_REPLY_PREFIX = 'subagents:rpc:v1:reply:';
// pi-subagents' documented host-facing lifecycle (docs/observability.md) —
// the one non-RPC nudge the feed takes, and only once pi-subagents answered
// the handshake; the reply, never the event, is read.
const SUBAGENT_LIFECYCLE_EVENT = 'task:subagent:lifecycle';
const FLEET_STATUS_COALESCE_MS = 250;
const FLEET_RPC_TIMEOUT_MS = 1_000;
// Rows survive a missed reply; they do not survive this many ms without
// an authoritative snapshot (pi-subagents gone, or never answering).
const FLEET_STALE_MS = 30_000;
const EMPTY_GIT: GitStatusSummary = {
  staged: 0,
  modified: 0,
  untracked: 0,
  conflicts: 0,
};

export interface ContextHeaderDeckSurface {
  setRenderer(renderer: ((width: number, theme: Theme) => string[]) | null): void;
  requestRender(): void;
}

export interface ContextHeaderOptions {
  /** The deck surface is the product: `'deck'` registers the above-editor
   * widget, `'editor-deck'` renders into an embedder's component instead
   * (vim border). The pre-deck legacy title line is retired
   * (simplify-deck-defaults). */
  surface?: 'deck' | 'editor-deck';
  deckSurface?: ContextHeaderDeckSurface;
}

export function installEmptyDeckFooter(
  ctx: ExtensionContext,
  publishStatuses: (statuses: Array<{ key: string; text: string }>) => void = () => {},
  publishAvailability: (available: boolean) => void = () => {},
): () => void {
  ctx.ui.setFooter((_tui, _theme, footerData) => {
    let lastSignature = '';
    let lastAvailability: boolean | undefined;
    return {
      render(): string[] {
        let statuses: Array<{ key: string; text: string }> = [];
        try {
          const getStatuses = (
            footerData as {
              getExtensionStatuses?: () => ReadonlyMap<string, string>;
            }
          ).getExtensionStatuses;
          if (typeof getStatuses !== 'function') throw new Error('unavailable');
          statuses = [...getStatuses.call(footerData)]
            .filter(
              (entry): entry is [string, string] =>
                typeof entry[0] === 'string' &&
                typeof entry[1] === 'string' &&
                entry[1].trim() !== '',
            )
            .map(([key, text]) => ({ key, text }))
            .sort((left, right) => left.key.localeCompare(right.key));
          if (lastAvailability !== true) publishAvailability(true);
          lastAvailability = true;
        } catch {
          if (lastAvailability !== false) publishAvailability(false);
          lastAvailability = false;
        }
        const signature = JSON.stringify(statuses);
        if (signature !== lastSignature) {
          lastSignature = signature;
          publishStatuses(statuses);
        }
        return [];
      },
      invalidate() {},
    };
  });
  return () => ctx.ui.setFooter(undefined);
}

function readSettings(pi: ExtensionAPI): Record<string, unknown> | undefined {
  // SAFETY: `pi.getSettings()` is on the live Pi 1.12.0 runtime but not in the
  // vendored 0.84.4 types — optional, so a runtime without it reads undefined.
  return (
    pi as unknown as { getSettings?: () => Record<string, unknown> }
  ).getSettings?.();
}

export default function galacticaContextHeader(
  pi: ExtensionAPI,
  options: ContextHeaderOptions = {},
): void {
  const editorDeckSurface =
    options.surface === 'editor-deck' ? options.deckSurface : undefined;
  let clearWidget: (() => void) | undefined;
  let clearFooter: (() => void) | undefined;
  let requestRender: (() => void) | undefined;
  let branch = '';
  let gitAvailable = false;
  let gitStatus: GitStatusSummary = { ...EMPTY_GIT };
  let header: HeaderSnapshot | null = null;
  let sessionGeneration = 0;
  let activeCwd = '';
  let activeCtx: ExtensionContext | undefined;
  let gitRefreshInFlight = false;
  let gitRefreshQueued = false;
  let resourceTimer: ReturnType<typeof setInterval> | undefined;
  let resourceRefreshInFlight = false;
  let previousResourceSample: ProcessTreeSample | undefined;
  let cpuSmoothing: CpuSmoothingState | undefined;
  let latestResourceTelemetry: ResourceTelemetry | undefined;
  let lastResourceSignature = '';
  let lspCapability: LspCapability | null = null;
  let mcpCapability: McpCapability | null = null;
  let footerTelemetry: FooterTelemetrySnapshot | undefined;
  let piStatus: PiStatusSnapshot | undefined;
  let lazyPackages: LazyPackagesState | undefined;
  let nativeStatusBridgeAvailable = true;
  // Fleet rows (fleet-rows): async rows come from pi-subagents' status
  // snapshot; foreground children from the `subagent` tool's live progress.
  let fleetAsyncRows: FleetRow[] = [];
  const fleetForeground = new Map<string, FleetRow[]>();
  const fleetStops: Array<() => void> = [];
  let fleetStatusTimer: ReturnType<typeof setTimeout> | undefined;
  let fleetStatusInFlight = false;
  let fleetStatusQueued = false;
  let fleetEventsSubscribed = false;
  let fleetRequestId = 0;
  let fleetLeaseTimer: ReturnType<typeof setTimeout> | undefined;
  let fleetLeaseExpired = false;
  // What the status store reports when the fleet feed degrades.
  let fleetStatus = 'none';
  let fleetNote = '';
  // The one fact the working line reads: whether any child is live.
  let fleetLive = false;

  const sameRows = (left: readonly FleetRow[], right: readonly FleetRow[]): boolean =>
    JSON.stringify(left) === JSON.stringify(right);

  // Fleet rows: the fleet DTO also lists foreground children, so an async
  // row that merely duplicates a live foreground child yields to it (the
  // foreground row carries the tool in flight).
  const fleetRows = (): FleetRow[] => {
    const foreground = [...fleetForeground.values()].flat();
    return [
      ...fleetAsyncRows.filter(
        (row) => !foreground.some((live) => live.agent === row.agent),
      ),
      ...foreground,
    ];
  };

  // Published on a flip only — the rows themselves never leave the deck.
  const publishFleetLive = (): void => {
    const live = fleetRows().length > 0;
    if (live === fleetLive) return;
    fleetLive = live;
    pi.events.emit(FLEET_LIVE_CHANNEL, { protocol: 1, live });
  };

  // One RPC round trip: listen for the reply first, emit the request, give
  // up quietly after FLEET_RPC_TIMEOUT_MS (no pi-subagents, or none
  // listening) so nothing ever waits on a reply that cannot come.
  const fleetRpc = (
    method: 'ping' | 'status',
    onReply: (reply: unknown) => void,
  ): void => {
    const generation = sessionGeneration;
    const replyEvent = `${SUBAGENTS_RPC_REPLY_PREFIX}stardeck-fleet-${++fleetRequestId}`;
    let stop = () => {};
    const finish = () => {
      clearTimeout(timer);
      stop();
      const index = fleetStops.indexOf(finish);
      if (index >= 0) fleetStops.splice(index, 1);
    };
    stop = pi.events.on(replyEvent, (raw) => {
      finish();
      if (generation === sessionGeneration) onReply(raw);
    });
    const timer = setTimeout(finish, FLEET_RPC_TIMEOUT_MS);
    fleetStops.push(finish);
    pi.events.emit(SUBAGENTS_RPC_REQUEST, {
      version: 1,
      requestId: replyEvent.slice(SUBAGENTS_RPC_REPLY_PREFIX.length),
      method,
      params: {},
    });
  };

  const requestFleetStatus = (): void => {
    if (fleetStatusInFlight) {
      fleetStatusQueued = true;
      return;
    }
    fleetStatusInFlight = true;
    const generation = sessionGeneration;
    // Rows are sticky: only an authoritative answer replaces them — a
    // snapshot (even an empty one) or a failed reply. A timeout keeps the
    // last rows and arms a lease instead, so one slow read under load never
    // collapses the section, and a dead pi-subagents cannot leave it open.
    const timeout = setTimeout(
      () => settle([], 'timeout', 'no reply'),
      FLEET_RPC_TIMEOUT_MS,
    );
    const closeTimeout = () => clearTimeout(timeout);
    fleetStops.push(closeTimeout);
    // One read finishes once: a lease firing after this read already settled
    // must not flip `fleetStatusInFlight` under a newer read in flight.
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      // A settled read owns no timer: a stray timeout one second after a
      // successful read would arm a lease and re-read forever (scout lane).
      clearTimeout(timeout);
      const index = fleetStops.indexOf(closeTimeout);
      if (index >= 0) fleetStops.splice(index, 1);
      fleetStatusInFlight = false;
      if (fleetStatusQueued) {
        fleetStatusQueued = false;
        scheduleFleetStatus();
      }
    };
    const settle = (rows: FleetRow[], status: string, note: string): void => {
      if (done) return;
      if (generation !== sessionGeneration) {
        finish();
        return;
      }
      fleetStatus = status;
      fleetNote = note;
      publishCapabilityHealth();
      if (status === 'timeout') {
        if (fleetLeaseExpired) {
          // The lease's own re-read never answered: pi-subagents is gone
          // or wedged, and the rows go with it.
          fleetLeaseExpired = false;
          fleetAsyncRows = [];
          fleetStatus = 'stale';
          fleetNote = 'lease expired';
          publishCapabilityHealth();
          publishFleetLive();
          requestRender?.();
        } else if (!fleetLeaseTimer) {
          fleetLeaseTimer = setTimeout(() => {
            fleetLeaseTimer = undefined;
            fleetLeaseExpired = true;
            requestFleetStatus();
          }, FLEET_STALE_MS);
        }
        finish();
        return;
      }
      if (fleetLeaseTimer) clearTimeout(fleetLeaseTimer);
      fleetLeaseTimer = undefined;
      fleetLeaseExpired = false;
      if (!sameRows(fleetAsyncRows, rows)) {
        fleetAsyncRows = rows;
        publishFleetLive();
        requestRender?.();
      }
      // Rows on screen carry a lease: a run that ends without a final event
      // is re-read here, so the deck never shows a finished child forever.
      if (fleetAsyncRows.length > 0) {
        fleetLeaseTimer = setTimeout(() => {
          fleetLeaseTimer = undefined;
          fleetLeaseExpired = true;
          requestFleetStatus();
        }, FLEET_STALE_MS);
      }
      finish();
    };
    fleetRpc('status', (raw) => {
      const failed =
        typeof raw === 'object' &&
        raw !== null &&
        (raw as { success?: unknown }).success === false
          ? ((raw as { error?: { code?: string } }).error?.code ?? 'failed')
          : undefined;
      if (failed) settle([], 'failed', failed);
      else {
        const rows = fleetRowsFromStatusReply(raw);
        settle(rows, 'ok', rows.length > 0 ? `${rows.length} live` : 'idle');
      }
    });
  };

  const scheduleFleetStatus = (): void => {
    if (fleetStatusTimer) return;
    fleetStatusTimer = setTimeout(() => {
      fleetStatusTimer = undefined;
      requestFleetStatus();
    }, FLEET_STATUS_COALESCE_MS);
  };

  const onFleetHandshake = (raw: unknown): void => {
    const names = fleetEventNames(raw);
    if (names.length === 0) return;
    if (!fleetEventsSubscribed) {
      fleetEventsSubscribed = true;
      for (const name of names) {
        fleetStops.push(pi.events.on(name, scheduleFleetStatus));
      }
      // Not advertised in the ping reply: pi-subagents documents it by name.
      fleetStops.push(pi.events.on(SUBAGENT_LIFECYCLE_EVENT, scheduleFleetStatus));
    }
    scheduleFleetStatus();
  };

  const startFleetFeed = (): void => {
    fleetStops.push(pi.events.on(SUBAGENTS_RPC_READY, onFleetHandshake));
    fleetRpc('ping', onFleetHandshake);
  };

  const stopFleetFeed = (): void => {
    for (const stop of fleetStops.splice(0)) stop();
    if (fleetStatusTimer) clearTimeout(fleetStatusTimer);
    fleetStatusTimer = undefined;
    if (fleetLeaseTimer) clearTimeout(fleetLeaseTimer);
    fleetLeaseTimer = undefined;
    fleetLeaseExpired = false;
    fleetStatusInFlight = false;
    fleetStatusQueued = false;
    fleetEventsSubscribed = false;
    fleetAsyncRows = [];
    fleetForeground.clear();
    publishFleetLive();
    fleetStatus = 'none';
    fleetNote = '';
  };

  const currentHeader = () => header;

  const refreshResources = async (): Promise<void> => {
    if (!activeCtx || resourceRefreshInFlight) return;
    resourceRefreshInFlight = true;
    const generation = sessionGeneration;
    try {
      const sample = await sampleProcessTreeResources();
      if (!activeCtx || generation !== sessionGeneration) return;
      const rawCpuPercent = calculateCpuPercent(previousResourceSample, sample);
      previousResourceSample = sample;
      cpuSmoothing = updateCpuSmoothing(cpuSmoothing, rawCpuPercent);
      const telemetry = buildResourceTelemetry(cpuSmoothing, sample.memoryBytes);
      const signature = [
        Math.round(telemetry.cpuPercent * 10),
        telemetry.memoryBytes,
        telemetry.cpuWarning,
        telemetry.memoryWarning,
      ].join(':');
      latestResourceTelemetry = telemetry;
      if (signature === lastResourceSignature) return;
      lastResourceSignature = signature;
      requestRender?.();
    } finally {
      resourceRefreshInFlight = false;
    }
  };

  const publishCapabilityHealth = () => {
    const conditions: Array<{
      id: string;
      severity: 'warning';
      summary: string;
    }> = [];
    if (!nativeStatusBridgeAvailable) {
      conditions.push({
        id: 'native-status-api',
        severity: 'warning',
        summary: 'Pi native extension statuses are unavailable',
      });
    }
    if (mcpCapability && mcpCapability.healthy < mcpCapability.total) {
      conditions.push({
        id: 'mcp',
        severity: 'warning',
        summary: `${mcpCapability.total - mcpCapability.healthy} MCP servers need attention`,
      });
    }
    if (lspCapability && lspCapability.healthy < lspCapability.total) {
      conditions.push({
        id: 'lsp',
        severity: 'warning',
        summary: `${lspCapability.total - lspCapability.healthy} LSP servers need attention`,
      });
    }
    // The fleet feed speaks through the status store, not a command of its
    // own (simplify-deck-band law: the extra-info toggle is the only deck
    // command). A failed or stale status read is a warning; a healthy feed
    // is the rows themselves.
    if (fleetStatus === 'failed' || fleetStatus === 'stale') {
      conditions.push({
        id: 'fleet-feed',
        severity: 'warning',
        summary: `pi-subagents status ${fleetStatus} (${fleetNote})`,
      });
    }
    pi.events.emit(PI_STATUS_SOURCE_CHANNEL, {
      protocol: 1,
      type: 'snapshot',
      source: 'galactica-context-header',
      conditions,
    });
  };

  const stopLspStatus = pi.events.on(LSP_STATUS_EVENT, (raw) => {
    lspCapability = parseLspCapability(raw);
    requestRender?.();
    publishCapabilityHealth();
  });
  const stopMcpStatus = pi.events.on(MCP_STATUS_EVENT, (raw) => {
    mcpCapability = parseMcpCapability(raw);
    requestRender?.();
    publishCapabilityHealth();
  });
  const stopFooterTelemetry = pi.events.on(FOOTER_TELEMETRY_CHANNEL, (raw) => {
    const next = parseFooterTelemetry(raw);
    if (!next) return;
    footerTelemetry = next;
    requestRender?.();
  });
  const stopPiStatus = pi.events.on(PI_STATUS_SNAPSHOT_CHANNEL, (raw) => {
    const next = parsePiStatusSnapshot(raw);
    if (!next) return;
    piStatus = next;
    requestRender?.();
  });
  const stopHeader = pi.events.on(GALACTICA_HEADER_CHANNEL, (raw) => {
    header = parseHeaderSnapshot(raw);
    requestRender?.();
  });

  const runGit = async (args: string[], cwd: string) => {
    try {
      return await pi.exec('git', args, { cwd, timeout: 2_000 });
    } catch {
      return undefined;
    }
  };

  const refreshGit = async (): Promise<void> => {
    if (!activeCwd) return;
    if (gitRefreshInFlight) {
      gitRefreshQueued = true;
      return;
    }

    gitRefreshInFlight = true;
    try {
      do {
        gitRefreshQueued = false;
        const generation = sessionGeneration;
        const cwd = activeCwd;
        const [branchResult, statusResult] = await Promise.all([
          runGit(['symbolic-ref', '--short', 'HEAD'], cwd),
          runGit(['status', '--porcelain=v1', '--untracked-files=all'], cwd),
        ]);
        if (generation !== sessionGeneration || cwd !== activeCwd) continue;

        gitAvailable = statusResult?.code === 0;
        branch =
          branchResult?.code === 0
            ? parseGitBranch(String(branchResult.stdout ?? ''))
            : '';
        gitStatus = gitAvailable
          ? parseGitStatus(String(statusResult?.stdout ?? ''))
          : { ...EMPTY_GIT };
        requestRender?.();
      } while (gitRefreshQueued && activeCwd);
    } finally {
      gitRefreshInFlight = false;
    }
  };

  pi.on('session_start', (_event, ctx) => {
    clearWidget?.();
    clearFooter?.();
    clearFooter = undefined;
    if (resourceTimer) clearInterval(resourceTimer);
    resourceTimer = undefined;
    ++sessionGeneration;
    activeCtx = ctx;
    activeCwd = '';
    branch = '';
    gitAvailable = false;
    gitStatus = { ...EMPTY_GIT };
    header = null;
    lspCapability = null;
    mcpCapability = null;
    footerTelemetry = undefined;
    piStatus = undefined;
    lazyPackages = reduceLazyPackages(undefined, {
      type: 'session_start',
      configured: lazyPackagesConfigured(readSettings(pi)),
    });
    nativeStatusBridgeAvailable = true;
    resourceRefreshInFlight = false;
    previousResourceSample = undefined;
    cpuSmoothing = undefined;
    latestResourceTelemetry = undefined;
    lastResourceSignature = '';
    publishCapabilityHealth();
    if (!ctx.hasUI) return;
    clearFooter = installEmptyDeckFooter(
      ctx,
      (statuses) => {
        const next = reduceLazyPackages(lazyPackages, {
          type: 'status',
          text: statuses.find((item) => item.key === LAZY_PACKAGES_STATUS_KEY)?.text,
        });
        if (next !== lazyPackages) {
          lazyPackages = next;
          requestRender?.();
        }
        pi.events.emit(PI_NATIVE_STATUS_CHANNEL, {
          protocol: 1,
          type: 'snapshot',
          statuses,
        });
      },
      (available) => {
        nativeStatusBridgeAvailable = available;
        publishCapabilityHealth();
      },
    );
    void refreshResources();
    resourceTimer = setInterval(() => void refreshResources(), RESOURCE_REFRESH_MS);
    activeCwd = ctx.cwd;
    void refreshGit();

    // One width-free state builder feeds the deck — rows and warning band
    // alike (round 12) — and the editor-deck surface, from one live truth.
    const deckState = (): HeaderDeckState => {
      const usage = ctx.getContextUsage();
      const contextWindow = usage?.contextWindow ?? ctx.model?.contextWindow;
      const hasContext =
        typeof usage?.percent === 'number' || typeof usage?.tokens === 'number';
      const liveFleet = fleetRows();
      return {
        header: currentHeader(),
        cwd: formatFooterPath(activeCwd || ctx.cwd, process.env.HOME),
        devbox: process.env.DEVBOX_PROJECT_ROOT !== undefined,
        branch: formatFooterBranch(branch, 80),
        gitAvailable,
        git: gitStatus,
        model: ctx.model?.name || ctx.model?.id || 'no model',
        thinking: pi.getThinkingLevel(),
        ...(hasContext
          ? {
              contextPercent: normalizeContextPercent(
                usage?.percent,
                usage?.tokens,
                contextWindow,
              ),
            }
          : {}),
        compactionCount: countCompactions(ctx.sessionManager.getBranch()),
        ...(latestResourceTelemetry ? { resources: latestResourceTelemetry } : {}),
        ...(footerTelemetry ? { footerTelemetry } : {}),
        ...(piStatus ? { piStatus } : {}),
        ...(lazyPackages ? { lazyPackages } : {}),
        mcp: mcpCapability,
        ...(liveFleet.length > 0 ? { fleet: liveFleet } : {}),
      };
    };

    const renderDeck = (width: number, theme: Theme): string[] => {
      if (width <= 0) return [];
      return renderFramedDeck(deckState(), width, theme);
    };

    // Both surfaces read the same rows, so both start the feed — after any
    // previous feed is stopped, in case a session starts without a shutdown.
    stopFleetFeed();
    startFleetFeed();

    if (editorDeckSurface) {
      requestRender = () => editorDeckSurface.requestRender();
      editorDeckSurface.setRenderer(renderDeck);
      clearWidget = () => {
        requestRender = undefined;
        editorDeckSurface.setRenderer(null);
      };
      return;
    }

    const widgetComponent =
      (render: (width: number, theme: Theme) => string[]) =>
      (tui: unknown, theme: Theme) => {
        requestRender = () => (tui as { requestRender(): void }).requestRender();
        return {
          render(width: number): string[] {
            return render(width, theme);
          },
          invalidate() {},
        };
      };

    // One widget rides above the editor (galactica.work-identity): the
    // framed deck, warning band included (round 12 — the below-prompt
    // warning widget of move-warning-below-prompt is retired).
    ctx.ui.setWidget(WIDGET_KEY, widgetComponent(renderDeck), {
      placement: 'aboveEditor',
    });

    clearWidget = () => {
      requestRender = undefined;
      ctx.ui.setWidget(WIDGET_KEY, undefined);
    };
  });

  pi.on('model_select', () => {
    requestRender?.();
  });

  pi.on('thinking_level_select', () => {
    requestRender?.();
  });
  pi.on('session_compact', () => {
    requestRender?.();
  });
  pi.on('resources_discover', () => {
    lazyPackages = reduceLazyPackages(lazyPackages, { type: 'resources_discover' });
    requestRender?.();
  });

  pi.on('tool_execution_update', (event) => {
    if (event.toolName !== 'subagent') return;
    const partial = event.partialResult as { details?: unknown } | undefined;
    const progress =
      typeof partial?.details === 'object' && partial.details !== null
        ? (partial.details as { progress?: unknown }).progress
        : undefined;
    const rows = parseFleetProgress(progress);
    // Updates can be sparse (one lane at a time) or empty between beats:
    // only a non-empty parse replaces the rows, and only `_end` clears them.
    if (
      rows.length === 0 ||
      sameRows(fleetForeground.get(event.toolCallId) ?? [], rows)
    ) {
      return;
    }
    fleetForeground.set(event.toolCallId, rows);
    publishFleetLive();
    requestRender?.();
  });

  pi.on('tool_execution_end', (event) => {
    if (event.toolName === 'subagent' && fleetForeground.delete(event.toolCallId)) {
      publishFleetLive();
      requestRender?.();
      // A detached child outlives its call: pi-subagents still lists it, and
      // only an authoritative re-read brings its rows back — if it answered.
      if (fleetEventsSubscribed) scheduleFleetStatus();
    }
    if (shouldRefreshGitAfterTool(event.toolName, event.isError)) {
      void refreshGit();
    }
  });

  pi.on('agent_settled', () => {
    void refreshGit();
  });

  pi.on('session_shutdown', () => {
    sessionGeneration += 1;
    activeCwd = '';
    activeCtx = undefined;
    gitAvailable = false;
    if (resourceTimer) clearInterval(resourceTimer);
    resourceTimer = undefined;
    resourceRefreshInFlight = false;
    previousResourceSample = undefined;
    cpuSmoothing = undefined;
    latestResourceTelemetry = undefined;
    lastResourceSignature = '';
    gitRefreshQueued = false;
    stopFleetFeed();
    clearWidget?.();
    clearWidget = undefined;
    clearFooter?.();
    clearFooter = undefined;
    stopHeader();
    stopLspStatus();
    stopMcpStatus();
    stopPiStatus();
    stopFooterTelemetry();
  });
}
