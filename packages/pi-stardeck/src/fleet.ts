import type { Theme } from '@earendil-works/pi-coding-agent';
import { truncateToWidth, visibleWidth } from '@earendil-works/pi-tui';

/** Fleet rows (fleet-rows): live pi-subagents runs rendered inside the
 * Header Deck. A row is the whole contract — it has no slot for ids, keys,
 * paths, prompts, tool arguments, child output, `goal`, `role`, or
 * `progressText`, so none can ever reach the deck. It holds no timer either:
 * the clocks are bare epochs, and elapsed time is painted only when
 * `renderFleetRows` is called. */
export type FleetToolClass = 'reading' | 'grepping' | 'bash' | 'editing';

export type FleetRow = {
  agent: string;
  /** Background (async) run; false for a foreground child. */
  async: boolean;
  /** The child asked for the Human (`needs_attention` / contact_supervisor). */
  attention: boolean;
  toolClass?: FleetToolClass;
  turnCount?: number;
  toolCount?: number;
  /** Total tokens; `tokensIn`/`tokensOut` ride along when the source splits them. */
  tokens?: number;
  tokensIn?: number;
  tokensOut?: number;
  /** Epoch ms. Elapsed is `now - startedAt`, painted at render, never scheduled. */
  startedAt?: number;
  lastActivityAt?: number;
  /** As sent (`zai/glm-5.4`); a row paints the segment after the last `/`. */
  model?: string;
  /** pi-subagents' `thinking` level, as sent. */
  effort?: string;
};

/** Rows shown in a wide frame; the rest ride the last row as `+N`. */
export const FLEET_ROW_CAP = 2;
/** Below this width the rows compact to one line of names. */
export const FLEET_COMPACT_WIDTH = 80;

// Cells: widest left cluster (79) fits FLEET_COMPACT_WIDTH. Raise one, raise the other.
const AGENT_MAX = 40;
const MODEL_MAX = 24;

// Glyphs: the agent lead reuses the deck's model glyph; the class icons are
// the deck's edit icon plus Human-swappable picks.
const AGENT_ICON = '󰚩';
const TOKENS_ICON = '󰆆';
const ATTENTION_ICON = '󰱱';
const CLASS_ICONS: Record<FleetToolClass, string> = {
  reading: '󰗚',
  grepping: '󰈢',
  bash: '󰄠',
  editing: '󰏫',
};

const TOOL_CLASSES: ReadonlyArray<readonly [FleetToolClass, readonly string[]]> = [
  [
    'reading',
    [
      'read',
      'view',
      'open',
      'ls',
      'find',
      'glob',
      'read_file',
      'read_symbol',
      'module_report',
    ],
  ],
  ['grepping', ['grep', 'rg', 'search', 'ast_grep_search', 'symbol_search', 'query']],
  ['bash', ['bash', 'shell', 'sh', 'exec', 'run', 'terminal']],
  [
    'editing',
    [
      'edit',
      'write',
      'apply_patch',
      'ast_grep_replace',
      'multi_edit',
      'notebook_edit',
      'create',
    ],
  ],
];

const ANSI_ESCAPE = new RegExp(
  '\\u001b(?:\\][\\s\\S]*?(?:\\u0007|\\u001b\\\\)|\\[[0-?]*[ -/]*[@-~]|[@-_])',
  'gu',
);
const CONTROL_CHARACTER = new RegExp('[\\u0000-\\u001f\\u007f-\\u009f]', 'gu');

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function label(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = value
    .replace(ANSI_ESCAPE, '')
    .replace(CONTROL_CHARACTER, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
  if (!cleaned) return undefined;
  // A cell cap, not a code-point cap; pi-tui appends a reset when it truncates.
  return truncateToWidth(cleaned, AGENT_MAX, '').replace(ANSI_ESCAPE, '');
}

function count(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return Math.trunc(value);
}

function lastRecord(values: readonly unknown[]): Record<string, unknown> | undefined {
  for (let index = values.length - 1; index >= 0; index -= 1) {
    const value = values[index];
    if (isRecord(value)) return value;
  }
  return undefined;
}

/** Tool *name* → deck activity class. Arguments never enter this map. */
export function fleetToolClass(toolName: unknown): FleetToolClass | undefined {
  if (typeof toolName !== 'string') return undefined;
  for (const [toolClass, names] of TOOL_CLASSES) {
    if (names.includes(toolName)) return toolClass;
  }
  return undefined;
}

function activityCounts(source: Record<string, unknown>, row: FleetRow): void {
  const turnCount = count(source.turnCount);
  if (turnCount !== undefined) row.turnCount = turnCount;
  const toolCount = count(source.toolCount);
  if (toolCount !== undefined) row.toolCount = toolCount;
}

/** The cosmetic metadata a source node may carry. The fleet DTO names the
 * level `effort`; snapshot and progress nodes name it `thinking`. A field
 * lands only when present and well-formed — never as a default. */
function metadata(source: Record<string, unknown>, row: FleetRow): void {
  const model = label(source.model);
  if (model !== undefined) row.model = model;
  const effort = label(source.effort) ?? label(source.thinking);
  if (effort !== undefined) row.effort = effort;
  const startedAt = count(source.startedAt);
  if (startedAt !== undefined) row.startedAt = startedAt;
  const lastActivityAt =
    count(source.lastActivityAt) ??
    (isRecord(source.activity) ? count(source.activity.lastActivityAt) : undefined);
  if (lastActivityAt !== undefined) row.lastActivityAt = lastActivityAt;
}

/** Token usage as sent: a workflow child's `tokens` is a bare total, a fleet
 * entry a `{ input, output, total }` record, a foreground progress its total
 * plus `inputTokens`/`outputTokens`. Only finite non-negative counts land. */
function tokenCounts(source: Record<string, unknown>, row: FleetRow): void {
  const record = isRecord(source.tokens) ? source.tokens : undefined;
  const total = count(record ? record.total : source.tokens);
  if (total !== undefined) row.tokens = total;
  const tokensIn = count(record ? record.input : source.inputTokens);
  if (tokensIn !== undefined) row.tokensIn = tokensIn;
  const tokensOut = count(record ? record.output : source.outputTokens);
  if (tokensOut !== undefined) row.tokensOut = tokensOut;
}

/** A workflow lane's display name is `key · <goal> (agent)` or `key (agent)`;
 * the goal is prompt text and never renders, so the agent is all we keep. */
function childAgent(name: unknown): string | undefined {
  if (typeof name !== 'string') return undefined;
  // Extract before bounding: a long goal can push `(agent)` past the cap.
  const parenthesized = /\(([^()]+)\)\s*$/u.exec(name);
  if (parenthesized?.[1]) return label(parenthesized[1]) ?? undefined;
  const key = /^([^·(]+)/u.exec(name);
  return label(key?.[1]) ?? label(name) ?? undefined;
}

/** A lane row. Its `activity` is a display string (`tool <name>`,
 * `needs attention`, `N turns`), not the root's activity object. */
function childRow(child: Record<string, unknown>): FleetRow | undefined {
  const activity = typeof child.activity === 'string' ? child.activity : '';
  const attention = activity === 'needs attention';
  const live =
    child.state === 'running' ||
    child.state === 'queued' ||
    child.state === 'planned' ||
    (child.state === 'paused' && attention);
  if (!live) return undefined;
  const agent = childAgent(child.name);
  // An anonymous lane never renders — its name is not the deck's to invent.
  if (!agent) return undefined;
  const row: FleetRow = { agent, async: true, attention };
  const toolClass = activity.startsWith('tool ')
    ? fleetToolClass(activity.slice(5))
    : undefined;
  if (toolClass) row.toolClass = toolClass;
  metadata(child, row);
  tokenCounts(child, row);
  return row;
}

/** Labels pi-subagents falls back to when a job carries no agent list — a
 * workflow container, or a live lane whose name lives in its steps. */
const FALLBACK_LABELS = new Set([
  'subagent',
  'workflow',
  'single',
  'parallel',
  'chain',
]);

/** `asyncSnapshot.runs[]` → rows. Live means `queued`/`running`, plus a
 * `paused` run awaiting the Human (a workflow child that detached through
 * `contact_supervisor`); any other paused run is finalized and belongs to
 * the transcript. A run with children renders its live lanes instead of the
 * parent row; a lane's `name` embeds the goal, so only the `(agent)` part
 * ever reaches the deck. A run with a fallback label and no named children
 * is a container or an anonymous lane and renders nothing here — the fleet
 * DTO names those. */
export function parseFleetSnapshot(snapshot: unknown): FleetRow[] {
  if (!isRecord(snapshot) || !Array.isArray(snapshot.runs)) return [];
  const rows: FleetRow[] = [];
  for (const run of snapshot.runs) {
    if (!isRecord(run)) continue;
    const named = label(run.label);
    if (Array.isArray(run.children) && run.children.length > 0) {
      const lanes: FleetRow[] = [];
      for (const child of run.children) {
        const lane = isRecord(child) ? childRow(child) : undefined;
        if (lane) lanes.push(lane);
      }
      // A one-lane run is the lane: its own activity (tool in flight,
      // counts) belongs to that row.
      if (lanes.length === 1 && isRecord(run.activity)) {
        const toolClass = fleetToolClass(run.activity.currentTool);
        if (toolClass && !lanes[0]?.toolClass && lanes[0])
          lanes[0].toolClass = toolClass;
        if (lanes[0]) activityCounts(run.activity, lanes[0]);
      }
      rows.push(...lanes);
      continue;
    }
    if (named === undefined || FALLBACK_LABELS.has(named)) continue;
    const activity = isRecord(run.activity) ? run.activity : {};
    const attention = activity.state === 'needs_attention';
    const live =
      run.state === 'running' ||
      run.state === 'queued' ||
      (run.state === 'paused' && attention);
    if (!live) continue;
    const row: FleetRow = {
      agent: label(run.label) ?? 'subagent',
      async: true,
      attention,
    };
    const toolClass = fleetToolClass(activity.currentTool);
    if (toolClass) row.toolClass = toolClass;
    activityCounts(activity, row);
    metadata(run, row);
    rows.push(row);
  }
  return rows;
}

/** Foreground `details.progress[]` → rows. Reads `agent`, `status`,
 * `currentTool`, `recentTools[].tool`, the counts, model, effort, clocks,
 * and token usage — never `task`, `progressText`, `sessionFile`,
 * `recentOutput*`, `currentToolArgs`, or `recentTools[].args`. */
export function parseFleetProgress(progress: unknown): FleetRow[] {
  if (!Array.isArray(progress)) return [];
  const rows: FleetRow[] = [];
  for (const entry of progress) {
    if (!isRecord(entry)) continue;
    if (entry.status !== 'running' && entry.status !== 'pending') continue;
    const agent = label(entry.agent);
    if (!agent) continue;
    const row: FleetRow = { agent, async: false, attention: false };
    const recentTools = Array.isArray(entry.recentTools) ? entry.recentTools : [];
    // The tool in flight names the class; `recentTools` grows only at each
    // tool's end, so it is the fallback during a first long call.
    const toolClass =
      fleetToolClass(entry.currentTool) ??
      fleetToolClass(lastRecord(recentTools)?.tool);
    if (toolClass) row.toolClass = toolClass;
    activityCounts(entry, row);
    tokenCounts(entry, row);
    metadata(entry, row);
    // A foreground entry knows only how long it has run and when it last
    // reported; the start is their difference, and only when that is a real
    // instant. An undated run shows no elapsed.
    const progressUpdatedAt = count(entry.progressUpdatedAt);
    const durationMs = count(entry.durationMs);
    if (
      progressUpdatedAt !== undefined &&
      durationMs !== undefined &&
      progressUpdatedAt >= durationMs
    ) {
      row.startedAt = progressUpdatedAt - durationMs;
    }
    rows.push(row);
  }
  return rows;
}

/** An RPC `status` reply → rows. Names, clocks, model, effort, and tokens
 * come from the fleet DTO (resolved agents, never the parent `workflow`,
 * and never its `key`, `role`, or `goal`); tool class and counts are
 * enriched from the snapshot by agent. Anything but a successful reply
 * clears the rows — stale never survives a gap. */
export function fleetRowsFromStatusReply(reply: unknown): FleetRow[] {
  if (!isRecord(reply) || reply.success !== true || !isRecord(reply.data)) {
    return [];
  }
  const snapshot = reply.data.asyncSnapshot;
  const snapshotRows = parseFleetSnapshot(snapshot);
  // A workflow's child jobs carry no agents list: in the snapshot they are
  // anonymous runs with real counts. The fleet entry for the same child
  // shares its `startedAt` — the one honest join key; never ids or keys.
  const anonymous = new Map<number, Record<string, unknown>>();
  if (isRecord(snapshot) && Array.isArray(snapshot.runs)) {
    for (const run of snapshot.runs) {
      if (!isRecord(run) || !isRecord(run.activity)) continue;
      if (run.state !== 'running' && run.state !== 'queued') continue;
      const named = label(run.label);
      if (named !== undefined && !FALLBACK_LABELS.has(named)) continue;
      if (Array.isArray(run.children) && run.children.length > 0) continue;
      const startedAt = count(run.startedAt);
      if (startedAt !== undefined) anonymous.set(startedAt, run.activity);
    }
  }
  const fleet =
    isRecord(reply.data.fleet) && Array.isArray(reply.data.fleet.entries)
      ? reply.data.fleet.entries
      : [];
  const rows: FleetRow[] = [];
  for (const entry of fleet) {
    if (!isRecord(entry)) continue;
    const agent = label(entry.agent);
    // One row per agent: the DTO can list a lane as both a job and a
    // control's child, and controls without an agent fall back to a mode
    // name; neither is a row.
    if (!agent || FALLBACK_LABELS.has(agent)) continue;
    if (rows.some((known) => known.agent === agent)) continue;
    // Same-name lanes collapse to one row: the lead lane lends its class
    // and counts, and any lane awaiting the Human marks the row.
    const live = snapshotRows.filter((row) => row.agent === agent);
    const lead = live[0];
    const row: FleetRow = {
      agent,
      async: true,
      attention: live.some((row) => row.attention),
      ...(lead?.toolClass ? { toolClass: lead.toolClass } : {}),
      ...(lead?.turnCount !== undefined ? { turnCount: lead.turnCount } : {}),
      ...(lead?.toolCount !== undefined ? { toolCount: lead.toolCount } : {}),
      ...(lead?.tokens !== undefined ? { tokens: lead.tokens } : {}),
    };
    // The entry's own cosmetics — its token total wins over the lead lane's.
    metadata(entry, row);
    tokenCounts(entry, row);
    const startedAt = count(entry.startedAt);
    const activity = lead
      ? undefined
      : startedAt !== undefined
        ? anonymous.get(startedAt)
        : undefined;
    if (activity) {
      const toolClass = fleetToolClass(activity.currentTool);
      if (toolClass && !row.toolClass) row.toolClass = toolClass;
      activityCounts(activity, row);
    }
    rows.push(row);
  }
  for (const row of snapshotRows) {
    if (!rows.some((known) => known.agent === row.agent)) rows.push(row);
  }
  return rows;
}

const FLEET_EVENT_KEYS = [
  'jobsChanged',
  'asyncStarted',
  'asyncComplete',
  'childStatus',
  'processTerminal',
] as const;

/** The handshake — a `ping` reply (`{ success, data: { events } }`) or the
 * bare ping data that `subagents:rpc:v1:ready` carries — → the fleet event
 * names it advertises, in the feed's order. Anything else yields nothing. */
export function fleetEventNames(handshake: unknown): string[] {
  const source =
    isRecord(handshake) && isRecord(handshake.data) && handshake.success === true
      ? handshake.data
      : handshake;
  const events = isRecord(source) ? source.events : undefined;
  if (!isRecord(events)) return [];
  const names: string[] = [];
  for (const key of FLEET_EVENT_KEYS) {
    const name = events[key];
    if (typeof name === 'string' && name.startsWith('subagent:')) {
      names.push(name);
    }
  }
  return names;
}

function color(theme: Theme, name: string, text: string, bold = false): string {
  const content = bold ? theme.bold(text) : text;
  return theme.fg(name as Parameters<Theme['fg']>[0], content);
}

function formatTokens(value: number): string {
  // `12K`, `48.9K`, `1.25M` — a whole number never carries a `.0`.
  const trim = (text: string): string => text.replace(/\.?0+$/u, '');
  if (value >= 1_000_000) return `${trim((value / 1_000_000).toFixed(2))}M`;
  if (value >= 1_000) return `${trim((value / 1_000).toFixed(1))}K`;
  return String(value);
}

/** `m:ss` under an hour (`0:41`, `12:05`), `h:mm:ss` from one hour
 * (`1:03:04`); a negative or non-finite span paints nothing. */
export function formatElapsed(ms: number): string | undefined {
  if (!Number.isFinite(ms) || ms < 0) return undefined;
  const seconds = Math.floor(ms / 1_000);
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = String(seconds % 60).padStart(2, '0');
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}`
    : `${minutes}:${rest}`;
}

/** The elapsed a row paints against `now`: nothing without a start (an
 * epoch of 0 is no start), and nothing for a start still in the future. */
function elapsedText(row: FleetRow, now: number): string | undefined {
  return !row.startedAt ? undefined : formatElapsed(now - row.startedAt);
}

/** `zai/glm-5.4` → `glm-5.4`: the provider prefix is noise on a row. */
function modelLabel(value: string | undefined): string | undefined {
  const cleaned = label(value);
  if (cleaned === undefined) return undefined;
  const short = cleaned.slice(cleaned.lastIndexOf('/') + 1);
  return short ? Array.from(short).slice(0, MODEL_MAX).join('') : undefined;
}

function compactLine(
  rows: readonly FleetRow[],
  overflow: number,
  width: number,
  theme: Theme,
  now: number,
): string {
  const separator = ` ${color(theme, 'dim', '›')} `;
  const names = rows.map((row) =>
    [
      `${color(theme, 'accent', AGENT_ICON)} ${color(theme, 'accent', row.agent, true)}`,
      elapsedText(row, now),
      modelLabel(row.model),
    ]
      .filter(Boolean)
      .join(separator),
  );
  const line = names.join('   ');
  const appended =
    overflow > 0 ? `${line}${separator}${color(theme, 'dim', `+${overflow}`)}` : line;
  return truncateToWidth(appended, width, '…');
}

function wideRow(
  row: FleetRow,
  overflow: number,
  width: number,
  theme: Theme,
  now: number,
): string {
  const clusterSeparator = ` ${color(theme, 'dim', '⟩')} `;
  const left = [
    `${color(theme, 'accent', AGENT_ICON)} ${color(theme, 'accent', row.agent, true)}`,
    row.async ? color(theme, 'dim', 'async') : '',
    row.attention ? color(theme, 'warning', `[${ATTENTION_ICON} needs you]`) : '',
  ]
    .filter(Boolean)
    .join(clusterSeparator);
  const classText = row.toolClass
    ? `${color(theme, 'success', CLASS_ICONS[row.toolClass])} ${color(theme, 'muted', row.toolClass)}`
    : '';
  const withClass = classText ? `${left}${clusterSeparator}${classText}` : left;

  // The trail yields from its front (turn, tools, tokens, elapsed, model,
  // effort) before the class leaves the left cluster — whole, its chevron
  // with it — and the class before the agent; `+N` is never dropped.
  const separator = ` ${color(theme, 'dim', '›')} `;
  const plus = overflow > 0 ? color(theme, 'dim', `+${overflow}`) : '';
  const elapsed = elapsedText(row, now);
  const model = modelLabel(row.model);
  const effort = label(row.effort);
  const trailParts = [
    row.turnCount !== undefined ? color(theme, 'text', `turn ${row.turnCount}`) : '',
    row.toolCount !== undefined
      ? color(theme, 'text', `${row.toolCount} tool${row.toolCount === 1 ? '' : 's'}`)
      : '',
    row.tokens !== undefined
      ? `${color(theme, 'accent', TOKENS_ICON)} ${color(theme, 'text', formatTokens(row.tokens))}`
      : '',
    elapsed !== undefined ? color(theme, 'text', elapsed) : '',
    model !== undefined ? color(theme, 'muted', model) : '',
    effort !== undefined ? color(theme, 'muted', effort) : '',
  ].filter(Boolean);

  const fit = (head: string, parts: string[]): string | undefined => {
    let remaining = [...parts];
    while (true) {
      const right = [...remaining, plus].filter(Boolean).join(separator);
      if (right === '') return truncateToWidth(head, width, '…');
      if (visibleWidth(head) + 1 + visibleWidth(right) <= width) {
        const fitted = truncateToWidth(head, width - visibleWidth(right) - 1, '…');
        const gap = Math.max(1, width - visibleWidth(fitted) - visibleWidth(right));
        return `${fitted}${' '.repeat(gap)}${right}`;
      }
      if (remaining.length === 0) return undefined;
      remaining = remaining.slice(1);
    }
  };

  return fit(withClass, trailParts) ?? fit(left, trailParts) ?? fit(left, []) ?? '';
}

/** Rows for the deck's fleet section: `[]` when nothing is live. The one
 * place the clock is read — `now` exists to paint elapsed, never to tick. */
export function renderFleetRows(
  rows: readonly FleetRow[],
  width: number,
  theme: Theme,
  now = Date.now(),
): string[] {
  const bounded = Math.max(0, Math.floor(width));
  if (rows.length === 0 || bounded === 0) return [];
  const shown = rows.slice(0, FLEET_ROW_CAP);
  const overflow = rows.length - shown.length;
  if (bounded < FLEET_COMPACT_WIDTH) {
    return [compactLine(shown, overflow, bounded, theme, now)];
  }
  return shown.map((row, index) =>
    wideRow(row, index === shown.length - 1 ? overflow : 0, bounded, theme, now),
  );
}
