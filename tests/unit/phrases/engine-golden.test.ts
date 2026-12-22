// The future src/domain phrase engine and the generated golden TSVs, checked against the
// hand-written tables and the independent reference models (QUALITY_GATES VQ-4; TASK-059,
// TASK-060; AC-045 to AC-048; DATA_MODEL §5 and §7).
//
// PENDING: each suite is skipped while the module or file it needs does not exist, and its
// title starts with "[PENDING TASK-0xx]". Nothing here imports src/ statically, so typecheck
// and lint stay green before the engine lands. Set AWL_REQUIRE_PHRASE_ENGINE=1 to turn a
// missing engine, rule file or golden TSV into a failure: that is how VQ-4 should run once
// TASK-059/060 replace its pending step in scripts/verify/steps.ts.
//
// Assumed locations (from API_SPEC 2.7, ARCHITECTURE §4 and TASKS): the engine exports
// `formatTimeWords(t, rules, style?)` and `stripNiqqud(s)` from one of ENGINE_CANDIDATES; the
// rules are content/data/phrases/{en,he}.json; the golden files live in content-review/.
// If TASK-059/060 choose other paths, update the constants below, not the assertions.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import * as en from '../../golden/en-time-phrases.ts';
import { ac047Violations } from '../../golden/he-ac047.ts';
import * as he from '../../golden/he-time-phrases.ts';
import { enReference } from '../../reference/en-reference.ts';
import { heReference } from '../../reference/he-reference.ts';
import { stripNiqqudRef } from '../../reference/text.ts';
import { allTimes, formatTime, INVALID_TIMES, nextHour } from '../../reference/time.ts';

const repoRoot = resolve(import.meta.dirname, '..', '..', '..');

const ENGINE_DIR = 'src/domain/phrases';
const ENGINE_CANDIDATES = [`${ENGINE_DIR}/index.ts`, `${ENGINE_DIR}/formatTimeWords.ts`];
const EN_RULES = 'src/content/data/phrases/en.json';
const HE_RULES = 'src/content/data/phrases/he.json';
const EN_GOLDEN_TSV = 'content-review/en-time-phrases.golden.tsv';
const HE_GOLDEN_TSV = 'content-review/he-time-phrases.golden.tsv';
const REQUIRED_FILES = [EN_RULES, HE_RULES, EN_GOLDEN_TSV, HE_GOLDEN_TSV];

const required = process.env['AWL_REQUIRE_PHRASE_ENGINE'] === '1';
const present = (path: string): boolean => existsSync(join(repoRoot, path));
const enginePath = ENGINE_CANDIDATES.find(present) ?? null;

interface PhraseStyle {
  form?: 'phrase' | 'sentence';
  niqqud?: boolean;
}

interface PhraseEngine {
  formatTimeWords(t: { h: number; m: number }, rules: unknown, style?: PhraseStyle): string;
  stripNiqqud(value: string): string;
}

function field(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  return (value as Record<string, unknown>)[key];
}

async function loadEngine(): Promise<PhraseEngine> {
  if (enginePath === null) {
    throw new Error(`no phrase engine at ${ENGINE_CANDIDATES.join(' or ')}`);
  }
  const url = pathToFileURL(join(repoRoot, enginePath)).href;
  const loaded: unknown = await import(/* @vite-ignore */ url);
  const format = field(loaded, 'formatTimeWords');
  const strip = field(loaded, 'stripNiqqud');
  if (typeof format !== 'function' || typeof strip !== 'function') {
    throw new Error(`${enginePath} must export formatTimeWords and stripNiqqud (API 2.7)`);
  }
  return {
    formatTimeWords: (t, rules, style) => String(format(t, rules, style)),
    stripNiqqud: (value) => String(strip(value)),
  };
}

function readText(path: string): string {
  return readFileSync(join(repoRoot, path), 'utf8');
}

/** The golden TSV as rows of cells, keyed by "H:MM" (DATA_MODEL §5: no header line). */
function readTsv(path: string, columns: number): Map<string, string[]> {
  const lines = readText(path).split('\n');
  const rows = new Map<string, string[]>();
  for (const line of lines.filter((l) => l !== '')) {
    const cells = line.split('\t');
    expect(cells, `${path}: ${line}`).toHaveLength(columns);
    rows.set(cells[0] ?? '', cells);
  }
  return rows;
}

/** DATA_MODEL §7 (C-12): provisional if the minute row or any hour word used is provisional. */
function statusFromRules(rules: unknown, h: number, m: number): string {
  let row: unknown;
  if (m === 0) {
    row = field(rules, 'oClock');
  } else if (m % 5 === 0) {
    row = field(field(rules, 'fixedMinutes'), String(m));
  } else {
    const ranges = field(rules, 'countUp');
    const list: unknown[] = Array.isArray(ranges) ? ranges : [];
    const range = list.find((r) => {
      return Number(field(r, 'from')) <= m && m <= Number(field(r, 'to'));
    });
    row = field(range, 'row');
  }
  const template = String(field(row, 'template'));
  const hoursUsed: number[] = [];
  if (template.includes('{hour}')) {
    hoursUsed.push(h);
  }
  if (template.includes('{toNextHour}')) {
    hoursUsed.push(nextHour(h));
  }
  const hourWords = field(rules, 'hours');
  const statuses = [field(row, 'status')];
  for (const hour of hoursUsed) {
    statuses.push(field(field(hourWords, String(hour)), 'status'));
  }
  return statuses.every((s) => s === 'confirmed') ? 'confirmed' : 'provisional';
}

describe('VQ-4 prerequisites', () => {
  it.runIf(required)('the engine, rule files and golden TSVs exist', () => {
    expect(enginePath, ENGINE_CANDIDATES.join(' or ')).not.toBeNull();
    expect(REQUIRED_FILES.filter((path) => !present(path))).toEqual([]);
  });
});

const EN_ENGINE = '[PENDING TASK-059] English engine vs G-E1..G-E6 and the reference';
const enReady = enginePath !== null && present(EN_RULES);

describe.skipIf(!enReady)(EN_ENGINE, () => {
  let engine: PhraseEngine;
  let rules: unknown;

  beforeAll(async () => {
    engine = await loadEngine();
    rules = JSON.parse(readText(EN_RULES)) as unknown;
  });

  it('matches every hand-written row (G-E1 to G-E6, AC-045)', () => {
    for (const row of [...en.EN_ROWS, ...en.AC045_ROWS]) {
      const phrase = engine.formatTimeWords({ h: row.h, m: row.m }, rules);
      expect(phrase, `${row.set} ${row.time}`).toBe(row.phrase);
    }
  });

  it('equals the reference model for all 720 times', () => {
    for (const { h, m } of allTimes()) {
      const phrase = engine.formatTimeWords({ h, m }, rules);
      expect(phrase, formatTime(h, m)).toBe(enReference(h, m));
    }
  });

  it('throws a RangeError for invalid times such as 0:00', () => {
    for (const t of INVALID_TIMES) {
      expect(() => engine.formatTimeWords(t, rules), `${t.h}:${t.m}`).toThrow(RangeError);
    }
  });
});

const HE_ENGINE = '[PENDING TASK-060] Hebrew engine vs G-H0..G-H7 and the reference';
const heReady = enginePath !== null && present(HE_RULES);

describe.skipIf(!heReady)(HE_ENGINE, () => {
  let engine: PhraseEngine;
  let rules: unknown;

  function plainOf(h: number, m: number): string {
    return engine.formatTimeWords({ h, m }, rules);
  }

  function vowelledOf(h: number, m: number, form: 'phrase' | 'sentence' = 'phrase'): string {
    return engine.formatTimeWords({ h, m }, rules, { form, niqqud: true });
  }

  beforeAll(async () => {
    engine = await loadEngine();
    rules = JSON.parse(readText(HE_RULES)) as unknown;
  });

  it('matches every phrase row of G-H0 to G-H6 (confirmed rows byte for byte)', () => {
    for (const row of he.HE_PHRASE_ROWS) {
      expect(plainOf(row.h, row.m), `${row.set} ${row.time}`).toBe(row.plain);
    }
  });

  it('matches the G-H7 sentence rows', () => {
    for (const row of he.HE_SENTENCE_ROWS) {
      const t = { h: row.h, m: row.m };
      const sentence = engine.formatTimeWords(t, rules, { form: 'sentence' });
      expect(sentence, row.time).toBe(row.plain);
    }
  });

  it('matches the vowelled cells the user has approved (none yet: all need review)', () => {
    for (const row of [...he.HE_PHRASE_ROWS, ...he.HE_SENTENCE_ROWS]) {
      if (row.vowelledReview === 'approved') {
        const form = row.set === 'G-H7' ? 'sentence' : 'phrase';
        expect(vowelledOf(row.h, row.m, form), `${row.set} ${row.time}`).toBe(row.vowelled);
      }
    }
  });

  it('equals the reference for all 720 times and passes the AC-047 scans', () => {
    const seen = new Set<string>();
    for (const { h, m } of allTimes()) {
      const plain = plainOf(h, m);
      seen.add(plain);
      expect(plain, formatTime(h, m)).toBe(heReference(h, m).plain);
      expect(ac047Violations(h, m, plain), formatTime(h, m)).toEqual([]);
    }
    expect(seen.size).toBe(720);
  });

  it('keeps plain = stripNiqqud(vowelled) for all 720 times, vowelled in NFC', () => {
    for (const { h, m } of allTimes()) {
      const time = formatTime(h, m);
      const plain = plainOf(h, m);
      const vowelled = vowelledOf(h, m);
      expect(engine.stripNiqqud(vowelled), time).toBe(plain);
      expect(stripNiqqudRef(vowelled), time).toBe(plain);
      expect(vowelled, time).toBe(vowelled.normalize('NFC'));
      expect(vowelled, time).not.toBe(plain);
    }
  });

  it('derives the reference status for all 720 times from the rule data (C-12)', () => {
    for (const { h, m } of allTimes()) {
      expect(statusFromRules(rules, h, m), formatTime(h, m)).toBe(heReference(h, m).status);
    }
  });
});

const EN_TSV = '[PENDING TASK-059] content-review/en-time-phrases.golden.tsv';

describe.skipIf(!present(EN_GOLDEN_TSV))(EN_TSV, () => {
  it('has 720 lines equal to the reference model', () => {
    const rows = readTsv(EN_GOLDEN_TSV, 2);
    expect(rows.size).toBe(720);
    for (const { h, m } of allTimes()) {
      const time = formatTime(h, m);
      expect(rows.get(time)?.[1], time).toBe(enReference(h, m));
    }
  });
});

const HE_TSV = '[PENDING TASK-060] content-review/he-time-phrases.golden.tsv';

describe.skipIf(!present(HE_GOLDEN_TSV))(HE_TSV, () => {
  it('has 720 lines with reference plain text and status, plain = strip(vowelled)', () => {
    const rows = readTsv(HE_GOLDEN_TSV, 4);
    expect(rows.size).toBe(720);
    for (const { h, m } of allTimes()) {
      const time = formatTime(h, m);
      const [, plain, vowelled, status] = rows.get(time) ?? [];
      const ref = heReference(h, m);
      expect(plain, time).toBe(ref.plain);
      expect(stripNiqqudRef(vowelled ?? ''), time).toBe(plain);
      expect(status, time).toBe(ref.status);
    }
  });

  it('agrees with every hand-written row; G-H0 and G-H3 lines are confirmed', () => {
    const rows = readTsv(HE_GOLDEN_TSV, 4);
    for (const row of he.HE_PHRASE_ROWS) {
      const [, plain, , status] = rows.get(row.time) ?? [];
      expect([plain, status], `${row.set} ${row.time}`).toEqual([row.plain, row.status]);
    }
    for (const row of [...he.G_H0, ...he.G_H3.filter((r) => r.status === 'confirmed')]) {
      expect(rows.get(row.time)?.[3], row.time).toBe('confirmed');
    }
  });
});
