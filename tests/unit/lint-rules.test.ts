// Proves the lint rules of TASK-031 / QUALITY_GATES VQ-2 actually fire.
//
// Each file in tests/fixtures/lint/ starts with two header lines:
//   // lint-as: <path the fixture is linted as, so the layer config applies>
//   // expect: <rule id that must report an error> | none
// `none` marks a negative control that must lint with zero errors.
// The fixtures folder is ignored by `npm run lint`, so the repo lint stays green.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const repoRoot = resolve(import.meta.dirname, '..', '..');
const fixturesDir = join(repoRoot, 'tests', 'fixtures', 'lint');

interface LintFixture {
  readonly file: string;
  readonly lintAs: string;
  readonly expectedRule: string | null;
  readonly code: string;
}

function readHeader(code: string, key: string, file: string): string {
  const match = new RegExp(`^// ${key}: (.+)$`, 'm').exec(code);
  const value = match?.[1]?.trim();
  if (value === undefined || value === '') {
    throw new Error(`Lint fixture ${file} is missing its "// ${key}:" header`);
  }
  return value;
}

function loadFixtures(): LintFixture[] {
  return readdirSync(fixturesDir)
    .filter((file) => /\.tsx?$/.test(file))
    .sort()
    .map((file) => {
      const code = readFileSync(join(fixturesDir, file), 'utf8');
      const expect = readHeader(code, 'expect', file);
      return {
        file,
        lintAs: readHeader(code, 'lint-as', file),
        expectedRule: expect === 'none' ? null : expect,
        code,
      };
    });
}

const fixtures = loadFixtures();
const eslint = new ESLint({ cwd: repoRoot });

async function lintFixture(fixture: LintFixture): Promise<ESLint.LintResult> {
  const [result] = await eslint.lintText(fixture.code, {
    filePath: join(repoRoot, fixture.lintAs),
  });
  if (result === undefined) {
    throw new Error(`ESLint returned no result for ${fixture.file}`);
  }
  return result;
}

describe('lint rule fixtures (VQ-2)', () => {
  it('has violating fixtures and negative controls', () => {
    expect(fixtures.filter((f) => f.expectedRule !== null).length).toBeGreaterThanOrEqual(20);
    expect(fixtures.filter((f) => f.expectedRule === null).length).toBeGreaterThanOrEqual(1);
  });

  it.each(fixtures.filter((f) => f.expectedRule !== null))(
    '$file fails lint with $expectedRule',
    async (fixture) => {
      const result = await lintFixture(fixture);
      const errorRules = result.messages.filter((m) => m.severity === 2).map((m) => m.ruleId);

      expect(errorRules).toContain(fixture.expectedRule);
    },
    30_000,
  );

  it.each(fixtures.filter((f) => f.expectedRule === null))(
    '$file (negative control) lints clean',
    async (fixture) => {
      const result = await lintFixture(fixture);
      const errors = result.messages.filter((m) => m.severity === 2);

      expect(errors).toEqual([]);
    },
    30_000,
  );
});
