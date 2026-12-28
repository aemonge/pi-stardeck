import type { Theme } from '@earendil-works/pi-coding-agent';
import { truncateToWidth, visibleWidth } from '@earendil-works/pi-tui';

import type { McpCapability } from './capabilities.ts';
import type {
  FooterTelemetrySnapshot,
  GitStatusSummary,
  HeaderSnapshot,
  PiStatusSnapshot,
} from './gauge.ts';
import type { LazyPackagesState } from './lazy-packages.ts';
import type { ResourceTelemetry } from './process-resources.ts';
import { formatDeckCountdown } from './gauge.ts';
import { renderFleetRows, type FleetRow } from './fleet.ts';

export interface HeaderDeckState {
  header: HeaderSnapshot | null;
  cwd: string;
  devbox: boolean;
  branch: string;
  gitAvailable: boolean;
  git: GitStatusSummary;
  model: string;
  thinking?: string;
  contextPercent?: number;
  compactionCount: number;
  resources?: ResourceTelemetry;
  footerTelemetry?: FooterTelemetrySnapshot;
  piStatus?: PiStatusSnapshot;
  mcp: McpCapability | null;
  /** Live pi-subagents rows (fleet-rows); absent or empty adds no pixels. */
  fleet?: FleetRow[];
  /** Lazy package layer (pi-lazy-packages); absent adds no chip. */
  lazyPackages?: LazyPackagesState;
}

const ANSI_ESCAPE = new RegExp(
  '\\u001b(?:\\][\\s\\S]*?(?:\\u0007|\\u001b\\\\)|\\[[0-?]*[ -/]*[@-~]|[@-_])',
  'gu',
);
const CONTROL_CHARACTER = new RegExp('[\\u0000-\\u001f\\u007f-\\u009f]', 'gu');
const TRAILING_ANSI_ESCAPE =
  /\u001b(?:\][\s\S]*?(?:\u0007|\u001b\\)|\[[0-?]*[ -/]*[@-~]|[@-_])\s*$/u;

function safeText(value: string, maximum = 180): string {
  return Array.from(
    value
      .replace(ANSI_ESCAPE, '')
      .replace(CONTROL_CHARACTER, ' ')
      .replaceAll('󰠭', '')
      .replace(/\s+/gu, ' ')
      .trim(),
  )
    .slice(0, maximum)
    .join('');
}

function color(theme: Theme, name: string, text: string, bold = false): string {
  const content = bold ? theme.bold(text) : text;
  return theme.fg(name as Parameters<Theme['fg']>[0], content);
}

function fit(line: string, width: number): string {
  return truncateToWidth(line, Math.max(0, width), '');
}

function trimTrailingFormatting(line: string): string {
  let trimmed = line.trimEnd();
  while (TRAILING_ANSI_ESCAPE.test(trimmed)) {
    trimmed = trimmed.replace(TRAILING_ANSI_ESCAPE, '').trimEnd();
  }
  return trimmed;
}

// The default leaves `·` alone: a subject's own dot is Human text; the band widens it.
function fitWithoutDanglingSeparator(
  line: string,
  width: number,
  separators = '›⟩',
): string {
  let fitted = fit(line, width);
  while (true) {
    const visible = fitted.replace(ANSI_ESCAPE, '').trimEnd();
    const separator = visible.at(-1);
    if (separator === undefined || !separators.includes(separator)) return fitted;
    fitted = trimTrailingFormatting(fitted.slice(0, fitted.lastIndexOf(separator)));
  }
}

function formatDeckPercent(value: number): string {
  const normalized = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  return `${Math.round(normalized)}%`;
}

function formatDeckCpu(value: number): string {
  const normalized = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  return `${normalized.toFixed(1)}%`;
}

function formatDeckBytes(value: number): string {
  const units = ['', 'K', 'M', 'G', 'T'];
  let normalized = Number.isFinite(value) ? Math.max(0, value) : 0;
  let unit = 0;
  while (normalized >= 1024 && unit < units.length - 1) {
    normalized /= 1024;
    unit += 1;
  }
  const decimals = unit > 0 && normalized < 10 ? 1 : 0;
  return `${normalized.toFixed(decimals).replace(/\.0$/u, '')}${units[unit]}`;
}

function formatCost(value: number): string {
  const normalized = Number.isFinite(value) ? Math.max(0, value) : 0;
  if (normalized === 0) return '$0';
  const decimals =
    normalized >= 0.01
      ? 2
      : Math.min(6, Math.max(3, Math.ceil(-Math.log10(normalized)) + 1));
  return `$${normalized.toFixed(decimals).replace(/\.?0+$/u, '')}`;
}

function wrapFocus(text: string, width: number, maximumLines: number): string[] {
  const words = safeText(text, 360).split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (visibleWidth(candidate) <= width) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    current = word;
    if (lines.length >= maximumLines) break;
  }
  if (lines.length < maximumLines && current) lines.push(current);
  if (words.length > 0 && lines.length === maximumLines) {
    lines[maximumLines - 1] = truncateToWidth(
      lines[maximumLines - 1] ?? '',
      width,
      '…',
    );
  }
  return lines.slice(0, maximumLines);
}

function bandWrap(
  content: string,
  width: number,
  theme: Theme,
  contentColor: string,
): string[] {
  return wrapFocus(content, Math.max(1, width), 2).map((line) =>
    color(theme, contentColor, line),
  );
}

function titleBandLines(
  state: HeaderDeckState,
  width: number,
  theme: Theme,
  lead?: { text: string; width: number },
): string[] {
  const wrapWidth = lead ? Math.max(1, width - lead.width) : width;
  // Human amendment 2026-10-23: line 2 is sacred — Subject and the Work
  // tile only; no timers, no icons, no chrome. The session clock is
  // discarded; liveness lives in the turn cluster on the activity lane.
  const title = state.header?.title ?? null;
  if (title) {
    const subject = safeText(title.subject ?? '');
    if (!subject) {
      // Human amendment 2026-10-19: the empty slot renders its dim
      // placeholder — mirroring the Work side's `— no change owns the
      // moment` — never an empty band while the session talks.
      return bandWrap('— no subject', wrapWidth, theme, 'dim');
    }
    // Human layout law 2026-11-10: the left band is Human-owned title —
    // it can never mirror openspec, so the mirror coloring is gone and
    // the band renders accent unconditionally.
    return bandWrap(subject, wrapWidth, theme, 'accent');
  }
  // Pre-title publishers: the legacy selection keeps the band alive.
  const selection = state.header?.selection;
  const titles = (selection?.titles ?? [])
    .map((value) => safeText(value))
    .filter(Boolean);
  if (!selection || titles.length === 0) {
    if (!state.header) {
      // Frozen contract (amended 2026-10-23): a publisher that reports
      // nothing keeps the collapsed frame — an empty band, no dashes.
      return [''];
    }
    return bandWrap('— no subject', width, theme, 'dim');
  }
  const selectionColor = ['accent', 'success'].includes(selection.color)
    ? 'accent'
    : selection.color;
  return bandWrap(titles.join(' › '), wrapWidth, theme, selectionColor);
}

/** The theme's per-level thinking color — the same table Pi's editor border
 * reads in thinking mode (`thinkingOff` … `thinkingMax`; the ramp itself
 * lives in the theme). Unknown levels keep the deck's violet. */
function thinkingColor(level: string | undefined): string {
  const known = new Set(['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']);
  return level && known.has(level)
    ? `thinking${level[0]?.toUpperCase() ?? ''}${level.slice(1)}`
    : 'thinkingHigh';
}

function semanticSeparator(theme: Theme, lineColor = 'thinkingHigh'): string {
  return color(theme, lineColor, '⟩', true);
}

function minorSeparator(theme: Theme): string {
  return color(theme, 'accent', '›');
}
function loud(theme: Theme, name: string, text: string): string {
  return `\u001b[7m${color(theme, name, text, true)}\u001b[27m`;
}

function alignedSingleRow(left: string, right: string, width: number): string {
  if (!right) return fit(left, width);
  const rightWidth = visibleWidth(right);
  if (rightWidth >= width) return fit(right, width);
  const fittedLeft = truncateToWidth(left, width - rightWidth - 1, '…');
  const gap = Math.max(1, width - visibleWidth(fittedLeft) - rightWidth);
  return `${fittedLeft}${' '.repeat(gap)}${right}`;
}

/** The band's current label slot is retired (simplify-deck-band): the
 * observed-activity line, turn chronometer, and span rows are gone — the
 * workspace loader (pi-run-timestamps) owns the live time story. */

function gitRight(state: HeaderDeckState, theme: Theme): string {
  // Gray-out amendment (Human-directed): absent Git shows a dim marker.
  if (!state.branch && !state.gitAvailable) {
    return color(theme, 'dim', ` (no Git)`);
  }
  const branch = color(
    theme,
    state.branch ? 'success' : 'dim',
    ` ${safeText(state.branch || '(detached)', 32)}`,
  );
  const entries = [
    [state.git.staged, 'success', ''],
    [state.git.modified, 'warning', ''],
    [state.git.untracked, 'accent', ''],
    [state.git.conflicts, 'error', ''],
  ] as const;
  const dirty = entries
    .filter(([count]) => count > 0)
    .map(([count, semanticColor, icon]) =>
      color(theme, semanticColor, `${icon} ${count}`),
    );
  const status = !state.gitAvailable
    ? ''
    : dirty.length > 0
      ? dirty.join(` ${minorSeparator(theme)} `)
      : color(theme, 'success', ' clean');
  if (!status) return branch;
  return `${branch} ${minorSeparator(theme)} ${status}`;
}

function globalLeft(state: HeaderDeckState, theme: Theme): string {
  return `${color(theme, 'accent', `󰚩 ${safeText(state.model, 80)}`)} ${minorSeparator(theme)} ${color(
    theme,
    state.thinking ? thinkingColor(state.thinking) : 'dim',
    safeText(state.thinking || 'off', 16),
  )}`;
}

function projectDeckLeft(
  state: HeaderDeckState,
  theme: Theme,
  width: number,
  lineColor: string,
): string {
  // Identity row (post-verdict reshape): path › git — the chips moved up
  // to lead the subject; truncation eats the git segment first, then the
  // path.
  const path = color(theme, 'success', `\u{F07B} ${safeText(state.cwd)}`);
  const gitSegment =
    width >= 79 ? truncateToWidth(gitRight(state, theme), 52, '…') : '';
  return gitSegment
    ? `${path} ${semanticSeparator(theme, lineColor)} ${gitSegment}`
    : path;
}

type CompanionSpec = {
  keys: readonly string[];
  icons: readonly string[];
};

// Human icon swap 2026-10-19: every chip is a Nerd Font PUA glyph with
// identical single-cell metrics (verified via font cmap + advance in two
// NF families) — the base-font symbols (↻ ⌬ ⛨) rendered two cells in
// some terminals and no spacing rule could compensate. md-sync keeps
// engram's loop semantics; md-graph reads knowledge-graph; md-shield
// keeps appa's shield — all md- family, matching visual weight.
const KNOWN_COMPANION_ICONS: ReadonlyArray<CompanionSpec> = [
  { keys: ['engram'], icons: ['\u{F04E6}'] },
  { keys: ['graphify'], icons: ['\u{F1049}'] },
  { keys: ['appa', 'openappa'], icons: ['\u{F0498}'] },
];
const LAZY_PACKAGES_ICON = '\u{F0431}';
const LAZY_PACKAGES_COLOR: Record<LazyPackagesState, string> = {
  loading: 'success',
  loaded: 'accent',
  errors: 'warning',
};

// Severity-shaped chips: shape is the grayscale-proof channel — [] wraps
// error-or-off, () wraps degraded, bare is healthy — while color keeps the
// fine grain underneath (off muted, degraded warning, error error,
// healthy accent/success). Mnemonic: the more enclosed, the worse.
const COMPANION_DEGRADE_PATTERN = /(warn|stale|update recommended|needs attention)/iu;
const COMPANION_ERROR_PATTERN = /(error|fail|down|unreachable|unhealthy)/iu;

type ChipSeverity = 'healthy' | 'degraded' | 'error' | 'off';

function companionSeverity(text: string | undefined): ChipSeverity {
  // Error-grade words win over degrade-grade when both appear.
  if (text === undefined) return 'off';
  if (COMPANION_ERROR_PATTERN.test(text)) return 'error';
  if (COMPANION_DEGRADE_PATTERN.test(text)) return 'degraded';
  return 'healthy';
}

function renderChip(
  theme: Theme,
  severity: ChipSeverity,
  healthyColor: string,
  icons: string,
): string {
  // Human verdict 2026-10-19 — variant C of scripts/chips-preview.mjs:
  // bold foreground colors alone. No enclosures, no reverse-video.
  // Blue = healthy/OK, yellow = degraded, red = error/off/KO; the
  // notice slot carries the why (off vs error read identically here).
  const name =
    severity === 'healthy'
      ? healthyColor
      : severity === 'degraded'
        ? 'warning'
        : 'error';
  return color(theme, name, icons, true);
}

function identityCluster(state: HeaderDeckState, theme: Theme): string {
  // Line-1 corner identity: devbox lead chip, then the companion chips, then
  // the lazy-packages chip.
  // Returns the assembled text plus whether the last chip is bare — bare
  // chips keep the wide gap to their right (0.7.1 amendment: the major
  // separator rides double-spaced after a bare trailing chip, matching
  // the bare→bare chip spacing).
  const texts = new Map<string, string>();
  for (const item of state.piStatus?.nativeStatuses ?? []) {
    if (texts.has(item.key)) continue;
    texts.set(item.key, item.text);
  }
  const parts: string[] = [];
  {
    // Human amendment 2026-10-19: the devbox chip never appears or
    // disappears — in-devbox renders bold blue OK, outside renders
    // bold red KO. DEVBOX_PROJECT_ROOT at pi launch decides.
    parts.push(
      renderChip(theme, state.devbox ? 'healthy' : 'error', 'accent', '\u{F01A7}'),
    );
  }
  for (const companion of KNOWN_COMPANION_ICONS) {
    const published = companion.keys
      .map((key) => texts.get(key))
      .find((text) => text !== undefined);
    for (const key of companion.keys) texts.delete(key);
    parts.push(
      renderChip(
        theme,
        companionSeverity(published),
        'accent',
        companion.icons.join(' '),
      ),
    );
  }
  if (state.lazyPackages)
    parts.push(
      renderChip(
        theme,
        'healthy',
        LAZY_PACKAGES_COLOR[state.lazyPackages],
        LAZY_PACKAGES_ICON,
      ),
    );
  // Uniform single-cell icons: plain single-space join, single gap
  return parts.join(' ');
}

const BLOCKED_NOTICE = '\u26d4 blocked';

function companionWarningTexts(state: HeaderDeckState): string[] {
  // Same sources as the capability-health chips: the known companions'
  // native-status texts, ordered after blocked/approval.
  const texts = new Map<string, string>();
  for (const item of state.piStatus?.nativeStatuses ?? []) {
    if (texts.has(item.key)) continue;
    texts.set(item.key, item.text);
  }
  const warnings: string[] = [];
  for (const companion of KNOWN_COMPANION_ICONS) {
    const published = companion.keys
      .map((key) => texts.get(key))
      .find((text) => text !== undefined);
    const severity = companionSeverity(published);
    if (published !== undefined && (severity === 'degraded' || severity === 'error')) {
      warnings.push(safeText(published, 180));
    }
  }
  return warnings;
}

/**
 * Aggregate the deck's scattered warning signals into one notice slot
 * (Task 3.1). Ordered per the spec's accepted mixed render: the companion
 * group (blocked, approval, warning texts), then the diagnostics count —
 * `·`-joined, empty when clean.
 */
function collectDeckNotices(state: HeaderDeckState): string[] {
  const header = state.header;
  const notices: string[] = [];
  if (header?.blocked) notices.push(BLOCKED_NOTICE);
  notices.push(...companionWarningTexts(state));
  const diagnostics = header?.diagnostics?.count;
  if (diagnostics !== undefined && diagnostics > 0) {
    notices.push(`${diagnostics} diagnostic${diagnostics === 1 ? '' : 's'}`);
  }
  // Task 3.2: a set waiver suppresses exactly its matching notice text
  // (suppression-only pending Human review); absence restores the notice.
  const waiver = header?.title?.waiver ?? null;
  return waiver ? notices.filter((notice) => notice !== waiver.notice) : notices;
}

function warningText(state: HeaderDeckState, theme: Theme): string {
  // Dynamic line, Human-directed 2026-11-11 (reorder-deck-frame): the
  // warning exists only when there is something to say. Silence renders
  // nothing, never a reserved slot.
  const notices = collectDeckNotices(state);
  if (notices.length === 0) return '';
  // Blocked carries the error severity it wore on the deleted lifecycle
  // tile; every other notice renders at warning.
  const semantic = notices.includes(BLOCKED_NOTICE) ? 'error' : 'warning';
  // The notice glyph is the bell — Human-directed 2026-11-11: the Nerd
  // alert didn't read as warning to the Human's eye. Severity stays
  // color-driven; the icon stays constant.
  return color(theme, semantic, `\u{1F514} ${notices.join(' · ')}`);
}

export function renderWarningLine(
  state: HeaderDeckState,
  width: number,
  theme: Theme,
): string[] {
  // Round 12: the warning band's content — `renderHeaderDeck` places it
  // under the fleet band and closes it with the deck's dotted rule; silent
  // when there is nothing to say.
  const boundedWidth = Math.max(0, Math.floor(width));
  if (boundedWidth === 0) return [];
  // One bell line per Pi-status condition, errors first, in `/pi-status`
  // wording; the notices line rides last.
  const conditions = (state.piStatus?.conditions ?? []).map((condition) =>
    color(
      theme,
      condition.severity,
      `\u{1F514} ${condition.severity === 'error' ? 'ERROR' : 'WARN '} ${safeText(condition.source, 64)} · ${safeText(condition.summary, 240)}`,
    ),
  );
  const warning = warningText(state, theme);
  return [...conditions, ...(warning === '' ? [] : [warning])].map((line) =>
    fitWithoutDanglingSeparator(line, boundedWidth, '›⟩·'),
  );
}

function machineCornerSegments(
  state: HeaderDeckState,
  theme: Theme,
  lineColor: string,
  nowMs = Date.now(),
): string[][] {
  // Machine tail (deck-machine-corner; deck-corner-context; swap
  // amendment): GROUPED icon-led readings — quota (flame + countdown),
  // process (cpu › mem › mcp), context (ctx › sums), cost — minor
  // separators inside a group, big separators between groups; groups
  // yield right-to-left on narrow frames.
  const quotaGroup: string[] = [];
  const flame = windowQuotaTiles(state, theme, lineColor, nowMs);
  if (flame !== '') quotaGroup.push(flame);
  const processGroup: string[] = [];
  const resources = state.resources;
  if (resources) {
    // Round 12 (Human: "they feel so equal"): the machine wears muted so the
    // tiles read by meaning; a resource warning still escalates to warning.
    const resourceColor =
      resources.cpuWarning || resources.memoryWarning ? 'warning' : 'muted';
    processGroup.push(
      color(theme, resourceColor, `\u{F035B} ${formatDeckCpu(resources.cpuPercent)}`),
    );
    processGroup.push(
      color(
        theme,
        resourceColor,
        `\u{F061A} ${formatDeckBytes(resources.memoryBytes)}`,
      ),
    );
  }
  if (state.mcp) {
    // State, like the chips: all healthy reads success, anything less error.
    processGroup.push(
      color(
        theme,
        state.mcp.healthy === state.mcp.total ? 'success' : 'error',
        `${state.mcp.healthy}/${state.mcp.total}`,
      ),
    );
  }
  const costGroup: string[] = [];
  const cost = costTile(state, theme);
  if (cost !== '') costGroup.push(cost);
  return [quotaGroup, processGroup, costGroup].filter((group) => group.length > 0);
}

/** Context (+ compaction summary count) tiles — simplify-deck-band moved
 * them out of the machine tail into the engine cluster, where the model
 * cluster reads as one global group. Success below, warning at ≥ 85% (the
 * threshold the context tile carried engine-left), dim when unknown. */
function contextTiles(state: HeaderDeckState, theme: Theme): string[] {
  const ctxColor =
    state.contextPercent !== undefined && state.contextPercent >= 85
      ? 'warning'
      : state.contextPercent === undefined
        ? 'dim'
        : 'success';
  const tiles: string[] = [];
  if (state.contextPercent !== undefined) {
    tiles.push(
      color(theme, ctxColor, `\u{F0F86} ${formatDeckPercent(state.contextPercent)}`),
    );
  }
  if (state.compactionCount > 0) {
    tiles.push(color(theme, ctxColor, `\u{F039E} ${state.compactionCount}`));
  }
  return tiles;
}

function machineCornerNotices(
  state: HeaderDeckState,
  theme: Theme,
  width: number,
  lineColor: string,
  nowMs = Date.now(),
): string {
  // Extra-info row left (simplify-deck-band): the machine tail yields
  // right-to-left (cost first) into whatever width remains beside the
  // engine cluster's right end.
  const groups = machineCornerSegments(state, theme, lineColor, nowMs);
  for (let keep = groups.length; keep >= 1; keep -= 1) {
    const tail = groups
      .slice(0, keep)
      .map((group) => group.join(` ${minorSeparator(theme)} `))
      .join(` ${semanticSeparator(theme, lineColor)} `);
    if (visibleWidth(tail) <= width) return tail;
  }
  return '';
}

/** The engine cluster's groups, dropping right-to-left: model › thinking,
 * then context (+ compaction summary), then the long-horizon quota. */
function engineSegments(state: HeaderDeckState, theme: Theme): string[] {
  const groups = [globalLeft(state, theme)];
  const context = contextTiles(state, theme);
  if (context.length > 0) {
    groups.push(context.join(` ${minorSeparator(theme)} `));
  }
  const quota = simpleQuotaTile(state, theme);
  if (quota) groups.push(quota);
  return groups;
}

function simpleQuotaTile(state: HeaderDeckState, theme: Theme): string {
  const telemetry = state.footerTelemetry;
  if (!telemetry) return '';
  const windows = telemetry.quotaWindows ?? [];
  if (windows.length === 0) {
    const quota = telemetry.quotaPercent;
    if (quota === undefined) return '';
    // Round 12: the budget is amber at every healthy level and red from 80%
    // used — the former 60% step no longer changes color.
    const quotaColor = quota >= 80 ? 'error' : 'warning';
    return color(theme, quotaColor, ` ${formatDeckPercent(quota)}`);
  }
  // With windows, the long-range calendar tile joins the left group; the
  // coding flame stays with the live resources on the right.
  const calendar = windows.find((window) => /^[\d.]+d$/u.test(window.label));
  if (!calendar) return '';
  return color(
    theme,
    calendar.percent >= 80 ? 'error' : 'warning',
    `󰃰 ${calendar.label} ${formatDeckPercent(calendar.percent)}`,
  );
}

function windowQuotaTiles(
  state: HeaderDeckState,
  theme: Theme,
  lineColor: string,
  nowMs = Date.now(),
): string {
  const telemetry = state.footerTelemetry;
  const windows = telemetry?.quotaWindows ?? [];
  if (windows.length === 0) return '';
  // Icons carry window identity: minute/hour windows are the coding window and
  // wear the permanent flame with its reset countdown; day windows are the long
  // window on the calendar. Telemetry lists windows shortest-first, so the
  // first of each class is the tightest one.
  const coding = windows.find((window) => /^[\d.]+[mh]$/u.test(window.label));
  const tiles: string[] = [];
  if (coding) {
    tiles.push(
      color(
        theme,
        coding.percent >= 80 ? 'error' : 'warning',
        coding.resetAt !== undefined
          ? `󰈸 ${formatDeckPercent(coding.percent)} › 󰅐 ${formatDeckCountdown(coding.resetAt, nowMs)}`
          : `󰈸 ${formatDeckPercent(coding.percent)}`,
      ),
    );
  }
  return tiles.join(` ${semanticSeparator(theme, lineColor)} `);
}

function costTile(state: HeaderDeckState, theme: Theme): string {
  const telemetry = state.footerTelemetry;
  if (!telemetry) return '';
  // Round 12: money wears borderAccent — the one chrome key the theme can
  // retune without touching any tile's meaning.
  return color(theme, 'borderAccent', `󰜦 ${formatCost(telemetry.totalCost)}`);
}

function statusAlertTile(
  state: HeaderDeckState,
  width: number,
  theme: Theme,
  lineColor: string,
): string {
  // The severity counts ride the identity row's right end: both counts
  // while they fit, then one merged count, then yield.
  const errors = state.piStatus?.errors ?? 0;
  const warnings = state.piStatus?.warnings ?? 0;
  if (errors === 0 && warnings === 0) return '';

  const groups = [
    errors > 0 ? loud(theme, 'error', `󰅙 ${errors}`) : '',
    warnings > 0 ? loud(theme, 'warning', ` ${warnings}`) : '',
  ].filter(Boolean);
  const summary = groups.join(color(theme, lineColor, ' › '));
  if (visibleWidth(summary) < width) return summary;

  const total = errors + warnings;
  const severity = errors > 0 ? 'error' : 'warning';
  const icon = errors > 0 ? '󰅙' : '';
  const count = loud(theme, severity, `${icon} ${total}`);
  return visibleWidth(count) < width ? count : '';
}

export function renderHeaderDeck(
  state: HeaderDeckState,
  width: number,
  theme: Theme,
): string[] {
  const boundedWidth = Math.max(0, Math.floor(width));
  if (boundedWidth === 0) return [];

  const lineColor = thinkingColor(state.thinking);
  // simplify-deck-band amendment: the primary rule renders dotted in the
  // rule color — the frame reads as one texture, not three hard lines.
  // The extra band's top border keeps its dim wrapper as the toggle's own
  // seam.
  const dottedRule = `\u001b[2m${color(theme, 'text', '┈'.repeat(boundedWidth))}\u001b[22m`;
  // Line 1 right (round 4, Human verdict 2026-12-01): the engine cluster —
  // model › thinking ⟩ context › summaries ⟩ quota — rides beside the
  // subject, reserving its room so the Human-owned subject wraps rather
  // than truncates; below 24 cells of subject room it yields entirely.
  const engineGroups = engineSegments(state, theme);
  // Post-verdict reshape: the identity chips LEAD the subject —
  // `chips ⟩ subject` — and the path/git row moves below the subject seam.
  const identity = identityCluster(state, theme);
  const lead = {
    text: `${identity} ${semanticSeparator(theme, lineColor)} `,
    width: visibleWidth(identity) + 3,
  };
  // The cluster yields right-to-left (quota, summaries, context — model ›
  // thinking last) to keep the subject on one line; the subject wraps only
  // when even the model cannot share it, and never truncates for chrome.
  const separator = ` ${semanticSeparator(theme, lineColor)} `;
  // Measured unwrapped, so the cluster compacts before the subject wraps.
  const naturalLine = titleBandLines(state, 1_000, theme, lead)[0] ?? '';
  const naturalWidth = lead.width + visibleWidth(naturalLine);
  let keep = engineGroups.length;
  while (
    keep > 1 &&
    naturalWidth + 1 + visibleWidth(engineGroups.slice(0, keep).join(separator)) >
      boundedWidth
  ) {
    keep -= 1;
  }
  let engineRight =
    boundedWidth - visibleWidth(engineGroups.slice(0, keep).join(separator)) - 1 >= 24
      ? engineGroups.slice(0, keep).join(separator)
      : '';
  const subjectRoom = Math.max(24, boundedWidth - visibleWidth(engineRight) - 1);
  let focusLines = titleBandLines(state, subjectRoom, theme, lead);
  // Never truncate for chrome: bandWrap caps at two lines and drops the
  // tail silently, so compare content — when the cluster's room would cost
  // the Human-owned title its last word, the cluster yields entirely.
  if (engineRight !== '') {
    // The cluster renders only when the subject is identical with and
    // without it — no word lost (bandWrap caps at two lines and drops the
    // tail silently), no extra line, and no cut on line 1 by the row fit.
    const whole = titleBandLines(state, boundedWidth, theme, lead);
    // wrapFocus leaves an over-wide lone word untruncated, so the test is
    // whether line 1 fits the room the row fit will give it — the chip lead
    // included.
    const fits =
      visibleWidth(focusLines[0] ?? '') <= Math.max(0, subjectRoom - lead.width);
    const intact =
      focusLines.length === whole.length &&
      focusLines.every((line, index) => line === whole[index]) &&
      fits;
    if (!intact) {
      focusLines = whole;
      engineRight = '';
    }
  }
  focusLines[0] = `${lead.text}${focusLines[0] ?? ''}`;
  const titleRows = [
    alignedSingleRow(focusLines[0] ?? '', engineRight, boundedWidth),
    ...focusLines.slice(1),
  ];

  // Line 2 right: the severity alert, then the machine tail (resources ›
  // cost), which yields right-to-left so the identity never drops. The
  // OpenSpec aim chip is retired with OpenSpec.
  const identityLeft = projectDeckLeft(state, theme, boundedWidth, lineColor);
  // The alert compacts only when the row itself is narrow (the path
  // truncates beside it); the tail then yields so the identity never drops.
  const alert = statusAlertTile(state, Math.max(0, boundedWidth - 2), theme, lineColor);
  const tailRoom = Math.max(
    0,
    boundedWidth - visibleWidth(identityLeft) - visibleWidth(alert) - 3,
  );
  const tail = machineCornerNotices(state, theme, tailRoom, lineColor);
  const machineRight = alert
    ? `${alert}${tail ? ` ${semanticSeparator(theme, lineColor)} ${tail}` : ''}`
    : tail;
  const identityLine = alignedSingleRow(
    identityLeft,
    machineRight.trimEnd(),
    boundedWidth,
  );
  // Round 12 (Human verdict 2026-12-02, four live mockups): the subject
  // leads; the fleet band and the warning band follow, each closed by its
  // own dotted rule and absent when empty; identity closes. The block is
  // framed on top by renderFramedDeck and below by the editor's border.
  const fleetLines = renderFleetRows(state.fleet ?? [], boundedWidth, theme);
  const warningLines = renderWarningLine(state, boundedWidth, theme);
  const rows: string[] = [
    ...titleRows,
    dottedRule,
    ...(fleetLines.length > 0 ? [...fleetLines, dottedRule] : []),
    ...(warningLines.length > 0 ? [...warningLines, dottedRule] : []),
    identityLine,
  ];
  return rows.map((line) => fitWithoutDanglingSeparator(line, boundedWidth));
}

/** The deck the widget renders: the solid frame rule — the thinking color
 * Pi's editor border reads at this level in thinking mode (bash mode paints
 * Pi's border its own way; the deck has no bash-mode signal) — above the
 * rows. Frame here, rows in renderHeaderDeck: a rule of the widget, not a
 * row of the deck. */
export function renderFramedDeck(
  state: HeaderDeckState,
  width: number,
  theme: Theme,
): string[] {
  const boundedWidth = Math.max(0, Math.floor(width));
  if (boundedWidth === 0) return [];
  const rule = color(theme, thinkingColor(state.thinking), '─'.repeat(boundedWidth));
  return [rule, ...renderHeaderDeck(state, boundedWidth, theme)];
}
