// VQ-5: validateContent over the shipped content bundle (build mode; --release adds R-22).
import { validateContent } from '../src/application/content/validate.ts';
import { buildBundle } from '../src/infrastructure/content/repository.ts';

const release = process.argv.includes('--release');
let errors: string[];
try {
  errors = validateContent(buildBundle(), release);
} catch (error) {
  errors = [String(error)];
}
if (errors.length > 0) {
  for (const e of errors) {
    console.error(`content: ${e}`);
  }
  process.exit(1);
}
console.log(`content: valid (${release ? 'release' : 'build'} mode)`);
