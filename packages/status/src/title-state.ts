import type { SessionSubject } from './active-work.ts';
import type { RoomAim } from './room-aim.ts';

/**
 * Title-state contract v2 (`deck-title-state`).
 *
 * One authoritative object for the deck's upper half: `subject` is authored
 * once, `work` is the room aim's verbatim fields, `activity` is always null
 * since the activity lane retired, and `waiver` suppresses one exact notice text.
 * Rendering code may never write any slot; it only parses defensively.
 */

export const TITLE_STATE_VERSION = 2 as const;

const SUBJECT_MAX = 180;
const IDENTIFIER_MAX = 120;
const TASK_ID_MAX = 32;
const SPAN_ID_MAX = 64;
const WAIVER_ID_MAX = 64;
const NOTICE_MAX = 180;

export type TitleWorkState = {
  change: string;
  /** Room-aim verbatim fields (observe-room-aim render law): printed
   * as-is — the deck is a printer, not a translator. */
  artifactName?: string;
  artifactIdx?: string;
  task?: string;
  nextStep?: string;
};

export type TitleWaiverState = { id: string; notice: string };

export type TitleState = {
  v: typeof TITLE_STATE_VERSION;
  subject: string | null;
  work: TitleWorkState | null;
  /** Always null on the wire since the activity lane retired; kept for v2 parity. */
  activity: null;
  waiver: TitleWaiverState | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function boundedText(
  value: unknown,
  maximum: number,
  { required = true }: { required?: boolean } = {},
): string | null | undefined {
  if (value === null || value === undefined) return required ? null : undefined;
  if (typeof value !== 'string') return null;
  const points = Array.from(value.replace(/\s+/gu, ' ').trim());
  if (points.length === 0) return null;
  if (points.length > maximum) return null;
  return points.join('');
}

function parseTitleWork(value: unknown): TitleWorkState | null | undefined {
  if (value === null) return null;
  if (!isRecord(value)) return undefined;
  const change = boundedText(value.change, IDENTIFIER_MAX);
  if (!change) return undefined;
  const artifactName = boundedText(value.artifactName, IDENTIFIER_MAX, {
    required: false,
  });
  if (artifactName === null) return undefined;
  const artifactIdx = boundedText(value.artifactIdx, TASK_ID_MAX, {
    required: false,
  });
  if (artifactIdx === null) return undefined;
  const task = boundedText(value.task, TASK_ID_MAX, { required: false });
  if (task === null) return undefined;
  const nextStep = boundedText(value.nextStep, NOTICE_MAX, { required: false });
  if (nextStep === null) return undefined;
  return {
    change,
    ...(artifactName ? { artifactName } : {}),
    ...(artifactIdx ? { artifactIdx } : {}),
    ...(task ? { task } : {}),
    ...(nextStep ? { nextStep } : {}),
  };
}

function parseTitleWaiver(value: unknown): TitleWaiverState | null | undefined {
  if (value === null) return null;
  if (!isRecord(value)) return undefined;
  const id = boundedText(value.id, WAIVER_ID_MAX);
  const notice = boundedText(value.notice, NOTICE_MAX);
  if (!id || !notice) return undefined;
  return { id, notice };
}

/**
 * Defensive parser for incoming title-state payloads. Unknown versions,
 * malformed shapes, and out-of-bounds values (target > 120 characters)
 * reject the whole object with `null`; it never throws.
 */
export function parseTitleState(value: unknown): TitleState | null {
  try {
    if (!isRecord(value)) return null;
    if (value.v !== TITLE_STATE_VERSION) return null;
    const subject = boundedText(value.subject, SUBJECT_MAX, { required: false });
    if (subject === null) return null;
    const work = parseTitleWork(value.work);
    if (work === undefined) return null;
    if (value.activity !== null) return null;
    const waiver = parseTitleWaiver(value.waiver);
    if (waiver === undefined) return null;
    return {
      v: TITLE_STATE_VERSION,
      subject: subject ?? null,
      work,
      activity: null,
      waiver,
    };
  } catch {
    return null;
  }
}

/** Collapse whitespace and shorten a live target label to the schema bound. */
/**
 * The aimed work slot — the room aim's five fields, verbatim (render
 * law). `change` is the keystone; every other field drops when missing,
 * and the deck prints what remains exactly as the file wrote it.
 */
export function aimTitleWork(aim: RoomAim): TitleWorkState {
  return {
    change: aim.change,
    ...(aim.artifactName ? { artifactName: aim.artifactName } : {}),
    ...(aim.artifactIdx ? { artifactIdx: aim.artifactIdx } : {}),
    ...(aim.task ? { task: aim.task } : {}),
    ...(aim.nextStep ? { nextStep: aim.nextStep } : {}),
  };
}

/**
 * Build the title state from publisher-owned facts: the authored session
 * subject entry and the room aim's verbatim work fields.
 */
export function buildTitleState(options: {
  subject: SessionSubject;
  /** The room aim — when present it owns the work slot outright. */
  aim?: RoomAim | null;
}): TitleState {
  return {
    v: TITLE_STATE_VERSION,
    subject: options.subject.state === 'set' ? options.subject.title : null,
    work: options.aim ? aimTitleWork(options.aim) : null,
    activity: null,
    waiver: null,
  };
}

/** Checkpoint line for `/galactica-status-debug`: the live title-state JSON. */
export function titleStateDebugLine(title: TitleState): string {
  return `title-state: ${JSON.stringify(title)}`;
}
