// The single content access point (FR-101, ADR-016). Content ships as files in the bundle; a
// future backend would replace only this adapter.
import bandPresets from '../../content/data/bandPresets.json' with { type: 'json' };
import games from '../../content/data/games.json' with { type: 'json' };
import lessons from '../../content/data/lessons.json' with { type: 'json' };
import levels from '../../content/data/levels.json' with { type: 'json' };
import en from '../../content/data/phrases/en.json' with { type: 'json' };
import he from '../../content/data/phrases/he.json' with { type: 'json' };
import tutor from '../../content/data/tutor.json' with { type: 'json' };
import type { ContentBundle, ContentRepository } from '../../application/ports.ts';
import { validateContent } from '../../application/content/validate.ts';
import { en as enMessages } from '../../i18n/messages/en.ts';
import { he as heMessages } from '../../i18n/messages/he.ts';

function hash(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function buildBundle(): ContentBundle {
  const raw = { levels, bandPresets, lessons, games, tutor, phraseRules: { en, he } };
  const bundle = {
    ...raw,
    contentVersion: hash(JSON.stringify(raw)),
    messages: { en: enMessages, he: heMessages },
  } as unknown as ContentBundle;
  const problems = validateContent(bundle);
  if (problems.length > 0) {
    throw new Error(`content is invalid:\n${problems.join('\n')}`);
  }
  return bundle;
}

export function createContentRepository(): ContentRepository {
  let cached: ContentBundle | null = null;
  return {
    load() {
      cached ??= buildBundle();
      return cached;
    },
  };
}
