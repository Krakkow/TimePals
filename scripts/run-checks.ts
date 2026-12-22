// CLI for the release checks: node scripts/run-checks.ts catalogs|dist|budgets|storage
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import { phraseStatus, type HePhraseRules } from '../src/domain/phrases/index.ts';
import { allTimes } from '../src/domain/time/index.ts';
import { en } from '../src/i18n/messages/en.ts';
import { he } from '../src/i18n/messages/he.ts';
import {
  checkBudgets,
  checkCatalogs,
  checkCompositorOnly,
  checkStorageSize,
  checkThemeContrast,
  maxSizeState,
  scanDist,
  type AssetSize,
} from './checks/checks.ts';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');

function distFiles(): string[] {
  return readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && /\.(js|css|html|json|svg|webmanifest)$/u.test(d.name))
    .map((d) => join(d.parentPath, d.name));
}

function assets(): AssetSize[] {
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  return distFiles()
    .filter((f) => /\.(js|css)$/u.test(f))
    .map((f) => {
      const path = relative(dist, f).replaceAll('\\', '/');
      return { path, gzip: gzipSync(readFileSync(f)).length, initial: html.includes(`/${path}`) };
    });
}

const which = process.argv[2];
let problems: string[];
switch (which) {
  case 'catalogs':
    problems = checkCatalogs({ en, he });
    break;
  case 'dist':
    problems = scanDist(
      distFiles().map((f) => ({ path: relative(root, f), text: readFileSync(f, 'utf8') })),
    );
    break;
  case 'budgets': {
    const list = assets();
    problems = checkBudgets(list);
    for (const a of list) {
      console.log(
        `${a.initial ? 'initial' : 'lazy   '} ${String(a.gzip).padStart(7)} B gzip  ${a.path}`,
      );
    }
    break;
  }
  case 'contrast':
    problems = checkThemeContrast(
      readFileSync(join(root, 'src', 'ui', 'theme', 'global.css'), 'utf8'),
    );
    break;
  case 'animation': {
    const ui = join(root, 'src', 'ui');
    const css = readdirSync(ui, { recursive: true, withFileTypes: true })
      .filter((d) => d.isFile() && d.name.endsWith('.css'))
      .map((d) => join(d.parentPath, d.name));
    problems = checkCompositorOnly(
      css.map((f) => ({ path: relative(root, f), text: readFileSync(f, 'utf8') })),
    );
    break;
  }
  case 'phrase-status': {
    const rules = JSON.parse(
      readFileSync(join(root, 'src', 'content', 'data', 'phrases', 'he.json'), 'utf8'),
    ) as HePhraseRules;
    const provisional = allTimes().filter((x) => phraseStatus(rules, x) === 'provisional');
    console.log(
      `he: ${720 - provisional.length} confirmed, ${provisional.length} provisional (review sheet: docs/review/R1-hebrew-golden.md)`,
    );
    problems =
      process.argv.includes('--release') && provisional.length > 0
        ? [`${provisional.length} provisional Hebrew rows (R-22)`]
        : [];
    break;
  }
  case 'storage':
    problems = checkStorageSize(maxSizeState());
    break;
  default:
    problems = [`unknown check "${which ?? ''}"`];
}
for (const p of problems) {
  console.error(p);
}
console.log(`${which ?? '?'}: ${problems.length === 0 ? 'pass' : `${problems.length} problem(s)`}`);
process.exit(problems.length === 0 ? 0 : 1);
