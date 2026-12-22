// Parser for the hand-written golden tables (TASK-050, TASK-051; TEST_STRATEGY §7.1).
//
// The tables are pipe-separated template strings, so they read like the golden TSV columns
// and stay exactly as typed (Prettier does not reformat template-literal content). Blank
// lines and lines that start with `#` are ignored. Every cell is trimmed and NFC-normalized,
// so comparisons are stable whatever order an editor stored the vowel marks in.
import type { ProvisionalReason, RowStatus } from '../reference/he-reference.ts';

export type VowelledReview = 'needs-review' | 'approved';

export interface EnGoldenRow {
  readonly set: string;
  readonly time: string;
  readonly h: number;
  readonly m: number;
  readonly phrase: string;
}

export interface HeGoldenRow {
  readonly set: string;
  readonly time: string;
  readonly h: number;
  readonly m: number;
  readonly plain: string;
  readonly vowelled: string;
  readonly status: RowStatus;
  /** Only the plain text of CONFIRMED rows is the user's; every vowelling is reviewed (UD-12). */
  readonly vowelledReview: VowelledReview;
  /** The provisional reasons named in the basis column (C-12), in the reference order. */
  readonly reasons: readonly ProvisionalReason[];
  /** The whole basis column, for example "UD-11 UD-13 user-row" or "P-b P-c". */
  readonly basis: string;
}

const TIME_PATTERN = /^(1[0-2]|[1-9]):([0-5]\d)$/;
const REASON_ORDER: readonly ProvisionalReason[] = [':00', 'P-a', 'P-b', 'P-c'];

export function parseTimeText(where: string, text: string): { h: number; m: number } {
  const match = TIME_PATTERN.exec(text);
  if (match === null) {
    throw new Error(`${where}: invalid time "${text}" (expected H:MM, hour 1..12)`);
  }
  return { h: Number(match[1]), m: Number(match[2]) };
}

/** Splits a pipe table into trimmed, NFC-normalized cells, checking the column count. */
export function parsePipeRows(where: string, source: string, columns: number): string[][] {
  const result: string[][] = [];
  const lines = source.split('\n');
  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) {
      return;
    }
    const cells = line.split('|').map((cell) => cell.trim().normalize('NFC'));
    if (cells.length !== columns || cells.includes('')) {
      const at = `${where} line ${index + 1}`;
      throw new Error(`${at}: expected ${columns} non-empty cells: ${line}`);
    }
    result.push(cells);
  });
  return result;
}

function cellAt(cells: readonly string[], index: number): string {
  const value = cells[index];
  if (value === undefined) {
    throw new Error(`missing cell ${index} in "${cells.join(' | ')}"`);
  }
  return value;
}

function parseStatus(where: string, text: string): RowStatus {
  if (text === 'confirmed' || text === 'provisional') {
    return text;
  }
  throw new Error(`${where}: unknown status "${text}"`);
}

function parseReview(where: string, text: string): VowelledReview {
  if (text === 'needs-review' || text === 'approved') {
    return text;
  }
  throw new Error(`${where}: unknown vowelled review state "${text}"`);
}

/** Columns: time | phrase. */
export function parseEnSet(setId: string, source: string): EnGoldenRow[] {
  return parsePipeRows(setId, source, 2).map((cells) => {
    const time = cellAt(cells, 0);
    return { set: setId, time, ...parseTimeText(setId, time), phrase: cellAt(cells, 1) };
  });
}

/** Columns: time | plain | vowelled | status | vowelled review | basis. */
export function parseHeSet(setId: string, source: string): HeGoldenRow[] {
  return parsePipeRows(setId, source, 6).map((cells) => {
    const time = cellAt(cells, 0);
    const basis = cellAt(cells, 5);
    const tokens = new Set(basis.split(/\s+/u));
    return {
      set: setId,
      time,
      ...parseTimeText(setId, time),
      plain: cellAt(cells, 1),
      vowelled: cellAt(cells, 2),
      status: parseStatus(setId, cellAt(cells, 3)),
      vowelledReview: parseReview(setId, cellAt(cells, 4)),
      reasons: REASON_ORDER.filter((reason) => tokens.has(reason)),
      basis,
    };
  });
}
