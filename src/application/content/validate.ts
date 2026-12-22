// Content validation (FR-103, NFR-024): schema basics, cross references and both languages.
import { drawMyDayTimes } from '../../domain/games/games.ts';
import { createRng } from '../../domain/practice/rng.ts';
import { minuteSetHas, timeSetFrom } from '../../domain/practice/timeset.ts';
import { validatePhraseRules } from '../../domain/phrases/index.ts';
import type { Band, LevelConfig } from '../../domain/types.ts';
import type { ContentBundle } from '../ports.ts';

const BANDS: readonly Band[] = ['A', 'B', 'C'];

function checkLevel(level: LevelConfig, problems: string[]): void {
  if (level.timeSet.kind !== 'minutes' || level.tiers === null) {
    return;
  }
  for (const m of level.timeSet.minutes) {
    const core = minuteSetHas(level.tiers.core, m);
    const lower = level.tiers.lower !== null && minuteSetHas(level.tiers.lower, m);
    if (core === lower) {
      problems.push(`level ${level.id}: minute ${m} must be in exactly one tier`);
    }
  }
  for (const band of BANDS) {
    const mix = level.mix[band];
    const total = mix === null ? 0 : Object.values(mix).reduce((s, n) => s + n, 0);
    if (![5, 6, 10].includes(total)) {
      problems.push(`level ${level.id}: band ${band} mix has ${total} questions`);
    }
  }
}

export function validateContent(c: ContentBundle, release = false): string[] {
  const problems: string[] = [];
  c.levels.forEach((l) => checkLevel(l, problems));
  const ids = new Set(c.levels.map((l) => l.id));
  for (const l of c.levels) {
    for (const u of l.unlocksOnMastery) {
      if (!ids.has(u) && u <= 5) {
        problems.push(`level ${l.id} unlocks unknown level ${u}`);
      }
    }
  }
  for (const band of BANDS) {
    const preset = c.bandPresets[band];
    if (preset.band !== band) {
      problems.push(`preset ${band} has band ${preset.band}`);
    }
  }
  const enKeys = Object.keys(c.messages.en);
  for (const key of enKeys) {
    const v = (c.messages.he as Record<string, string | undefined>)[key];
    if (v === undefined || v.trim() === '') {
      problems.push(`message ${key} has no Hebrew text`);
    }
  }
  for (const [lvl, steps] of Object.entries(c.lessons)) {
    for (const step of steps) {
      if (!(step.textKey in c.messages.en)) {
        problems.push(`lesson ${lvl}: unknown text key ${step.textKey}`);
      }
    }
  }
  for (const lang of ['en', 'he'] as const) {
    for (const p of validatePhraseRules(c.phraseRules[lang], release).slice(0, 20)) {
      problems.push(`phrases ${lang}: ${p}`);
    }
  }
  // My Day feasibility for every band and every reachable game time set (BR-21 build check).
  for (const band of BANDS) {
    for (const level of c.levels) {
      if (level.timeSet.kind !== 'minutes' || (band === 'A' && level.id > 2)) {
        continue;
      }
      const set = timeSetFrom(level.timeSet).filter((t) => band === 'A' || t.m % 5 === 0);
      try {
        drawMyDayTimes(c.games.myDay.scenes, band, set, createRng(1));
      } catch (error) {
        problems.push(`my day ${band} L${level.id}: ${(error as Error).message}`);
      }
    }
  }
  return problems;
}
