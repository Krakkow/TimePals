// lint-as: src/infrastructure/content/StaticContentRepository.ts
// expect: none
// Negative control: the content adapter is the one place allowed to read content files (AC-160).
import levels from '../../content/data/levels.json';

export const bundled = levels;
