import type { ExtensionContext } from '@earendil-works/pi-coding-agent';
import { visibleWidth, type TUI } from '@earendil-works/pi-tui';

import { SubAgentsIndicator, type FleetLiveSignal } from './sub-agents-line.js';

/** Pi's own working indicator, handed to the active editor (Pi 1.7.0). */
export type WorkingStatusIndicator = {
  renderInBorder(width: number): string;
  renderSpinnerInBorder?(width: number): string;
};

type RenderedEditor = {
  render(width: number): string[];
  workingStatusIndicator?: WorkingStatusIndicator;
  borderColor?: (text: string) => string;
};

const ESCAPE = /\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\))/gu;

function plainWidth(text: string): number {
  return visibleWidth(text.replace(ESCAPE, ''));
}

/** Where the rule ends and the label block begins: the first visible cell
 * that is not `─`. Pending escapes are kept so the label stays colored. */
function labelStart(base: string): { index: number; pending: string } {
  let index = 0;
  let pending = '';
  while (index < base.length) {
    const escape =
      /^\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\))/u.exec(
        base.slice(index),
      );
    if (escape) {
      pending += escape[0];
      index += escape[0].length;
      continue;
    }
    const char = String.fromCodePoint(base.codePointAt(index) ?? 0);
    if (char !== '─') return { index, pending };
    index += char.length;
  }
  return { index: -1, pending: '' };
}

/** `── ⠦ Working (1m 18s) ────…── <label block>` — rebuilt from border-colored
 * pieces, never by slicing a colored base. */
export function spliceIndicator(
  base: string,
  width: number,
  indicator: string,
  borderColor: (text: string) => string,
  spinner?: string,
): string {
  const found = labelStart(base);
  const label = found.index < 0 ? '' : found.pending + base.slice(found.index);
  const labelWidth = plainWidth(label);
  const fits = (text: string): boolean =>
    width - 2 - 1 - plainWidth(text) - 1 - labelWidth >= 1;
  if (!fits(indicator)) {
    if (!spinner || !fits(spinner)) return base;
    indicator = spinner;
  }
  const fill = width - 2 - 1 - plainWidth(indicator) - 1 - labelWidth;
  return `${borderColor('──')} ${indicator} ${borderColor('─'.repeat(fill))}${label}`;
}

export function rebuildBottomBorder(
  base: string,
  width: number,
  indicator: string | null,
  borderColor: (text: string) => string,
  spinner?: string,
): string {
  if (!indicator || width <= 0) return base;
  const found = labelStart(base);
  const label = found.index < 0 ? '' : base.slice(found.index);
  // A scroll border (` ↓ N more `) is information, not chrome: leave it.
  if (/[↑↓]/u.test(label) || /\bmore\b/u.test(label)) return base;
  return spliceIndicator(base, width, indicator, borderColor, spinner);
}

const isScrollBorder = (line: string): boolean =>
  /[↑↓]/u.test(line) || /\bmore\b/u.test(line);

/** Move Pi's working indicator from the top border to the bottom-left — and
 * keep the line while a child is live and Pi has no indicator of its own.
 *
 * Upstream pi-vim-editor verifies its own borders after every render (its
 * `native()` check gates visual-mode highlighting), so the hooks it installed
 * must keep returning exactly what they return. This wraps the `render` it
 * already installed instead: its integrity check runs on its own lines, and
 * the two border rows are rewritten afterwards — the top back to the plain
 * base rule, the bottom with the indicator at its left. Content rows are
 * never touched. No timer, no clock of this package's: Pi's indicator
 * animates itself, and so does the deck's (`SubAgentsIndicator`, the same
 * pi-tui Loader) — built on first use, stopped when the signal drops. Pi's
 * own indicator always wins while present. */
export function patchWorkingLine(
  editor: RenderedEditor,
  signal?: FleetLiveSignal,
  tui?: unknown,
): void {
  if (typeof editor.render !== 'function') return;
  const host = editor as RenderedEditor & { workingLinePatched?: boolean };
  if (host.workingLinePatched) return;
  host.workingLinePatched = true;
  const upstreamRender = editor.render.bind(editor);
  let subAgents: SubAgentsIndicator | undefined;
  const indicatorFor = (): WorkingStatusIndicator | undefined => {
    if (editor.workingStatusIndicator) return editor.workingStatusIndicator;
    if (!signal?.live) {
      subAgents?.stop();
      subAgents = undefined;
      return undefined;
    }
    // Pi 1.7.0 paints its embedded indicator with the editor's border color.
    subAgents ??= new SubAgentsIndicator(
      tui as Pick<TUI, 'requestRender'>,
      (text) => editor.borderColor?.(text) ?? text,
    );
    return subAgents;
  };
  host.render = (width: number): string[] => {
    const lines = upstreamRender(width);
    const indicator = indicatorFor();
    if (!indicator || lines.length < 2) return lines;
    const color = (text: string) => editor.borderColor?.(text) ?? text;
    // Pi draws both borders at exactly `width`; the rows are rewritten to it.
    const top = lines[0] ?? '';
    if (!isScrollBorder(top)) lines[0] = color('─'.repeat(width));
    const last = lines.length - 1;
    lines[last] = rebuildBottomBorder(
      lines[last] ?? '',
      width,
      indicator.renderInBorder(Math.max(1, width - 5)),
      color,
      indicator.renderSpinnerInBorder?.(3),
    );
    return lines;
  };
}

/** Capture the editor factory another extension registered (upstream
 * pi-vim-editor), re-register one that builds it and patches the instance.
 * Runs at session_start and again at resources_discover, after the whole
 * session_start fan-out: project-scope packages load before user-scope ones,
 * so upstream may register after the first run. Without a registered factory
 * it is a no-op; re-running builds on upstream, never nests. The wrapper
 * keeps upstream's own factory marker so its reload guard still sees itself. */
export function installWorkingLine(
  ctx: ExtensionContext,
  signal?: FleetLiveSignal,
): void {
  // SAFETY: the editor-component accessors exist only on Pi 1.7.0's ctx.ui,
  // not on the pinned 0.84.x type; both members are optional and guarded.
  const ui = ctx.ui as unknown as {
    getEditorComponent?: () => unknown;
    setEditorComponent?: (factory: unknown) => void;
  };
  const registered = ui.getEditorComponent?.();
  if (typeof registered !== 'function') return;
  if (typeof ui.setEditorComponent !== 'function') return;
  type Factory = (tui: unknown, theme: unknown, keybindings: unknown) => RenderedEditor;
  // On /reload the registered factory can be our own previous wrapper: build
  // on the upstream factory it saved, never on a wrapper.
  const upstream =
    (registered as { upstream?: Factory }).upstream ?? (registered as Factory);
  const wrapper = Object.assign(
    (tui: unknown, theme: unknown, keybindings: unknown): RenderedEditor => {
      const editor = upstream(tui, theme, keybindings);
      patchWorkingLine(editor, signal, tui);
      return editor;
    },
    { upstream },
  );
  // Upstream's reload guard looks for its own marker on the registered factory.
  Object.assign(wrapper, registered);
  ui.setEditorComponent(wrapper);
}
