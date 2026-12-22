// Writes (or with --check, verifies) the golden phrase files (DATA_MODEL §5; API_SPEC 2.7).
// Columns, no header: en "H:MM<TAB>phrase"; he "H:MM<TAB>plain<TAB>vowelled<TAB>status".
// A diff in these files is what the Hebrew reviewer signs off (T-6).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatTimeWords, phraseStatus } from '../src/domain/phrases/index.ts';
import type { EnPhraseRules, HePhraseRules } from '../src/domain/phrases/index.ts';
import { allTimes, formatDigital } from '../src/domain/time/index.ts';

const root = join(import.meta.dirname, '..');
const read = <T>(path: string): T => JSON.parse(readFileSync(join(root, path), 'utf8')) as T;

export function goldenFiles(): Record<string, string> {
  const en = read<EnPhraseRules>('src/content/data/phrases/en.json');
  const he = read<HePhraseRules>('src/content/data/phrases/he.json');
  const enLines: string[] = [];
  const heLines: string[] = [];
  for (const t of allTimes()) {
    const at = formatDigital(t);
    enLines.push(`${at}\t${formatTimeWords(t, en)}`);
    const plain = formatTimeWords(t, he);
    const vowelled = formatTimeWords(t, he, { niqqud: true });
    heLines.push(`${at}\t${plain}\t${vowelled}\t${phraseStatus(he, t)}`);
  }
  return {
    'content-review/en-time-phrases.golden.tsv': `${enLines.join('\n')}\n`,
    'content-review/he-time-phrases.golden.tsv': `${heLines.join('\n')}\n`,
  };
}

if (import.meta.main) {
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const [path, text] of Object.entries(goldenFiles())) {
    const full = join(root, path);
    let current = '';
    try {
      current = readFileSync(full, 'utf8');
    } catch {
      current = '';
    }
    if (current === text) {
      continue;
    }
    if (check) {
      stale += 1;
      console.error(`${path} is out of date: run npm run golden and review the diff`);
    } else {
      writeFileSync(full, text);
      console.log(`wrote ${path}`);
    }
  }
  process.exitCode = stale === 0 ? 0 : 1;
}
