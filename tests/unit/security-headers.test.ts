// TASK-034 / TASK-040: config/security-headers.json is the single source of the headers.
// - The production profile is pinned to the ARCHITECTURE §20 text: editing either one alone
//   fails here, so a policy change needs both files and a review (TEST_STRATEGY §6.16, R-21).
// - The local profile may differ from production ONLY by removing upgrade-insecure-requests.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applyProfileHeaders,
  cacheControlFor,
  DEFAULT_PREVIEW_PROFILE,
  directiveName,
  parseSecurityHeaders,
  profileNameFromEnv,
  readSecurityHeaders,
  resolveProfile,
  toPagesHeadersFile,
  type SecurityHeadersConfig,
} from '../../config/security-headers.ts';

const root = resolve(import.meta.dirname, '..', '..');
const config = readSecurityHeaders(root);
const rawConfig = JSON.parse(
  readFileSync(join(root, 'config', 'security-headers.json'), 'utf8'),
) as Record<string, unknown>;

/** The `text` block under "### HTTP headers" in ARCHITECTURE §20, as header name to value. */
function architectureHeaders(): Map<string, string> {
  const doc = readFileSync(join(root, 'docs', 'ARCHITECTURE.md'), 'utf8').replace(/\r\n/g, '\n');
  const section = doc.slice(doc.indexOf('### HTTP headers'));
  const block = /```text\n([\s\S]*?)\n```/.exec(section)?.[1];
  if (block === undefined) {
    throw new Error('ARCHITECTURE §20: the ```text header block was not found');
  }
  const headers = new Map<string, string>();
  let last: string | null = null;
  for (const line of block.split('\n')) {
    if (/^\s/.test(line) && last !== null) {
      headers.set(last, `${headers.get(last) ?? ''} ${line.trim()}`);
      continue;
    }
    const colon = line.indexOf(':');
    last = line.slice(0, colon).trim();
    headers.set(last, line.slice(colon + 1).trim());
  }
  return headers;
}

const clone = (): Record<string, unknown> => structuredClone(rawConfig);

describe('production profile is pinned to ARCHITECTURE §20', () => {
  const arch = architectureHeaders();
  const production = resolveProfile(config, 'production');

  it('has exactly the ARCH §20 header names (Cache-Control is per path)', () => {
    const archNames = [...arch.keys()].filter((name) => name !== 'Cache-Control').sort();
    expect(Object.keys(production.headers).sort()).toEqual(archNames);
  });

  it.each([...architectureHeaders().keys()].filter((name) => name !== 'Cache-Control'))(
    '%s equals the ARCH §20 value exactly',
    (name) => {
      expect(production.headers[name]).toBe(arch.get(name));
    },
  );

  it('Cache-Control rules match the ARCH §20 line', () => {
    expect(arch.get('Cache-Control')).toBe(
      '/index.html and /sw.js no-cache; hashed assets, /audio/*, /sfx/* public, max-age=31536000, immutable',
    );
    const policy = production.cacheControl;
    const immutable = 'public, max-age=31536000, immutable';
    expect(cacheControlFor('/index.html', policy)).toBe('no-cache');
    expect(cacheControlFor('/', policy)).toBe('no-cache');
    expect(cacheControlFor('/sw.js', policy)).toBe('no-cache');
    // Vite writes hashed assets to /assets/.
    expect(cacheControlFor('/assets/index-abc123.js', policy)).toBe(immutable);
    expect(cacheControlFor('/audio/he/l1-03-00.mp3', policy)).toBe(immutable);
    expect(cacheControlFor('/sfx/ding.mp3', policy)).toBe(immutable);
  });
});

describe('local profile (TASK-040 decision (b))', () => {
  const production = resolveProfile(config, 'production');
  const local = resolveProfile(config, 'local');

  it('removes only upgrade-insecure-requests', () => {
    expect(config.local.removeCspDirectives).toEqual(['upgrade-insecure-requests']);
    const csp = 'Content-Security-Policy';
    const prodDirectives = (production.headers[csp] ?? '').split('; ');
    const localDirectives = (local.headers[csp] ?? '').split('; ');
    expect(localDirectives).toEqual(
      prodDirectives.filter((directive) => directive !== 'upgrade-insecure-requests'),
    );
    expect(localDirectives).toHaveLength(prodDirectives.length - 1);
  });

  it('keeps every other header, including HSTS, identical to production', () => {
    const others = (headers: Readonly<Record<string, string>>) =>
      Object.entries(headers).filter(([name]) => name !== 'Content-Security-Policy');
    expect(others(local.headers)).toEqual(others(production.headers));
    expect(local.headers['Strict-Transport-Security']).toBe('max-age=31536000; includeSubDomains');
    expect(local.cacheControl).toEqual(production.cacheControl);
  });

  it('is the default profile for vite preview', () => {
    expect(DEFAULT_PREVIEW_PROFILE).toBe('local');
  });
});

describe('parseSecurityHeaders', () => {
  it('accepts the committed file', () => {
    expect(() => parseSecurityHeaders(rawConfig)).not.toThrow();
  });

  // Each case mutates a copy of the committed file and returns what to parse.
  it.each<[string, (raw: Record<string, unknown>) => unknown, RegExp]>([
    ['a non-object root', () => 'not an object', /root must be an object/],
    [
      'a missing CSP',
      (raw) => {
        const prod = raw['production'] as { headers: Record<string, unknown> };
        delete prod.headers['Content-Security-Policy'];
        return raw;
      },
      /must include Content-Security-Policy/,
    ],
    [
      'a CSP given as one string',
      (raw) => {
        const prod = raw['production'] as { headers: Record<string, unknown> };
        prod.headers['Content-Security-Policy'] = "default-src 'self'";
        return raw;
      },
      /non-empty list of directives/,
    ],
    [
      'an empty header value',
      (raw) => {
        const prod = raw['production'] as { headers: Record<string, unknown> };
        prod.headers['Referrer-Policy'] = '';
        return raw;
      },
      /Referrer-Policy"\] must be a non-empty string/,
    ],
    [
      'Cache-Control among the plain headers',
      (raw) => {
        const prod = raw['production'] as { headers: Record<string, unknown> };
        prod.headers['Cache-Control'] = 'no-store';
        return raw;
      },
      /Cache-Control belongs in production.cacheControl/,
    ],
    [
      'a bad cache path pattern',
      (raw) => {
        const prod = raw['production'] as { cacheControl: { rules: unknown[] } };
        prod.cacheControl.rules.push({ paths: ['assets/*.js'], value: 'no-cache' });
        return raw;
      },
      /must be "\/exact" or "\/prefix\/\*"/,
    ],
    [
      'a local profile that removes an unknown directive',
      (raw) => {
        (raw['local'] as Record<string, unknown>)['removeCspDirectives'] = ['script-src-elem'];
        return raw;
      },
      /"script-src-elem" is not in the production CSP/,
    ],
    [
      'a local profile without a reason',
      (raw) => {
        (raw['local'] as Record<string, unknown>)['reason'] = ' ';
        return raw;
      },
      /local.reason/,
    ],
    [
      'an unknown top-level key',
      (raw) => {
        raw['staging'] = {};
        return raw;
      },
      /unknown top-level keys: staging/,
    ],
  ])('rejects %s', (_label, mutate, message) => {
    expect(() => parseSecurityHeaders(mutate(clone()))).toThrow(message);
  });

  it('detects a manual edit of the production policy (the pin fails)', () => {
    const raw = clone();
    const prod = raw['production'] as { headers: Record<string, string[]> };
    prod.headers['Content-Security-Policy']?.push('script-src-attr https://cdn.example');
    const edited = resolveProfile(parseSecurityHeaders(raw) as SecurityHeadersConfig, 'production');
    expect(edited.headers['Content-Security-Policy']).not.toBe(
      architectureHeaders().get('Content-Security-Policy'),
    );
  });
});

describe('helpers', () => {
  it('directiveName takes the first token', () => {
    expect(directiveName("img-src 'self' data:")).toBe('img-src');
    expect(directiveName('  upgrade-insecure-requests ')).toBe('upgrade-insecure-requests');
  });

  it('cacheControlFor ignores the query and hash and falls back to the default', () => {
    const policy = config.production.cacheControl;
    expect(cacheControlFor('/assets/a.js?v=1', policy)).toBe('public, max-age=31536000, immutable');
    expect(cacheControlFor('/index.html#x', policy)).toBe('no-cache');
    expect(cacheControlFor('/manifest.webmanifest', policy)).toBe(policy.default);
    expect(cacheControlFor('/assetsfoo.js', policy)).toBe(policy.default);
  });

  it('profileNameFromEnv defaults to local and rejects unknown names', () => {
    expect(profileNameFromEnv(undefined)).toBe('local');
    expect(profileNameFromEnv('')).toBe('local');
    expect(profileNameFromEnv('production')).toBe('production');
    expect(() => profileNameFromEnv('staging')).toThrow(/unknown/);
  });

  it('applyProfileHeaders sets every header and the per-path Cache-Control', () => {
    const set = new Map<string, unknown>();
    const local = resolveProfile(config, 'local');
    applyProfileHeaders(
      { setHeader: (name, value) => set.set(name, value) as never },
      '/sw.js',
      local,
    );
    expect(Object.fromEntries(set)).toEqual({ ...local.headers, 'Cache-Control': 'no-cache' });
  });

  it('toPagesHeadersFile writes the production policy and detaches Cache-Control per rule', () => {
    const production = resolveProfile(config, 'production');
    const text = toPagesHeadersFile(production);
    const lines = text.split('\n');
    expect(lines[1]).toBe('/*');
    for (const [name, value] of Object.entries(production.headers)) {
      expect(lines).toContain(`  ${name}: ${value}`);
    }
    expect(text).toContain('upgrade-insecure-requests');
    expect(lines).toContain('  Cache-Control: no-cache');
    // Rules equal to the default add nothing; the others detach it first.
    expect(text).not.toMatch(/^\/sw\.js$/m);
    expect(text).toContain(
      '/assets/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n',
    );
    expect(text.endsWith('\n')).toBe(true);
  });
});
