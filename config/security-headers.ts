// Loader, validator and `vite preview` plugin for config/security-headers.json
// (TASK-034, ADR-015, ARCHITECTURE §20). The JSON file is the single source of the policy.
//
// Profiles (decided by the TASK-040 spike, docs/spikes/TASK-040-csp-localhost.md):
// - `production`: the exact ARCH §20 policy. Pinned by tests/unit/security-headers.test.ts.
// - `local`: production minus the CSP directives in `local.removeCspDirectives`
//   (only `upgrade-insecure-requests`). Used by `vite preview` and the E2E suite, which
//   run on plain http://127.0.0.1. Nothing else may differ.
//
// `AWL_HEADER_PROFILE=production` serves the exact production policy for a manual check
// (WebKit then cannot load the page over http; that is the C-7 finding, not a bug).
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { Plugin } from 'vite';

export const HEADER_PROFILES = ['production', 'local'] as const;
export type HeaderProfileName = (typeof HEADER_PROFILES)[number];

/** The profile `vite preview` and the E2E suite use unless AWL_HEADER_PROFILE says otherwise. */
export const DEFAULT_PREVIEW_PROFILE: HeaderProfileName = 'local';

export const SECURITY_HEADERS_FILE = join('config', 'security-headers.json');

export interface CacheControlRule {
  /** Exact paths (`/sw.js`) or prefixes ending in `/*` (`/assets/*`). */
  readonly paths: readonly string[];
  readonly value: string;
}

export interface CacheControlPolicy {
  readonly default: string;
  readonly rules: readonly CacheControlRule[];
}

export interface SecurityHeadersConfig {
  readonly production: {
    /** Header name to value. The CSP is a list of directives, joined with `; `. */
    readonly headers: Readonly<Record<string, string | readonly string[]>>;
    readonly cacheControl: CacheControlPolicy;
  };
  readonly local: {
    readonly removeCspDirectives: readonly string[];
    readonly reason: string;
  };
}

export interface ResolvedHeaderProfile {
  readonly name: HeaderProfileName;
  /** Every header except Cache-Control, with the CSP joined into one string. */
  readonly headers: Readonly<Record<string, string>>;
  readonly cacheControl: CacheControlPolicy;
}

const CSP = 'Content-Security-Policy';

type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every(isNonEmptyString);

function validateCacheControl(value: unknown, issues: string[]): void {
  const where = 'production.cacheControl';
  if (!isRecord(value)) {
    issues.push(`${where} must be an object`);
    return;
  }
  if (!isNonEmptyString(value['default'])) {
    issues.push(`${where}.default must be a non-empty string`);
  }
  const rules = value['rules'];
  if (!Array.isArray(rules)) {
    issues.push(`${where}.rules must be an array`);
    return;
  }
  rules.forEach((rule: unknown, index) => {
    if (!isRecord(rule) || !isStringList(rule['paths']) || !isNonEmptyString(rule['value'])) {
      issues.push(`${where}.rules[${index}] must have non-empty "paths" and "value"`);
      return;
    }
    for (const path of rule['paths']) {
      if (!path.startsWith('/') || (path.includes('*') && !/^\/[^*]*\/\*$/.test(path))) {
        issues.push(`${where}.rules[${index}] path "${path}" must be "/exact" or "/prefix/*"`);
      }
    }
  });
}

/** Validates the parsed JSON. Throws one error that lists every problem. */
export function parseSecurityHeaders(raw: unknown): SecurityHeadersConfig {
  const issues: string[] = [];
  if (!isRecord(raw)) {
    throw new Error('security-headers.json: the root must be an object');
  }

  const production = raw['production'];
  if (!isRecord(production) || !isRecord(production['headers'])) {
    issues.push('production.headers must be an object');
  } else {
    for (const [name, value] of Object.entries(production['headers'])) {
      if (!/^[A-Za-z][A-Za-z-]*$/.test(name)) {
        issues.push(`production.headers: "${name}" is not a valid header name`);
      }
      if (name.toLowerCase() === 'cache-control') {
        issues.push('production.headers: Cache-Control belongs in production.cacheControl');
      }
      const valid = name === CSP ? isStringList(value) : isNonEmptyString(value);
      if (!valid) {
        issues.push(
          name === CSP
            ? `production.headers["${CSP}"] must be a non-empty list of directives`
            : `production.headers["${name}"] must be a non-empty string`,
        );
      }
    }
    if (!(CSP in production['headers'])) {
      issues.push(`production.headers must include ${CSP}`);
    }
    validateCacheControl(production['cacheControl'], issues);
  }

  const local = raw['local'];
  if (!isRecord(local)) {
    issues.push('local must be an object');
  } else {
    if (!isStringList(local['removeCspDirectives'])) {
      issues.push('local.removeCspDirectives must be a non-empty list of directive names');
    } else if (isRecord(production) && isRecord(production['headers'])) {
      const directives = production['headers'][CSP];
      const names = isStringList(directives) ? directives.map(directiveName) : [];
      for (const removed of local['removeCspDirectives']) {
        if (!names.includes(removed)) {
          issues.push(`local.removeCspDirectives: "${removed}" is not in the production CSP`);
        }
      }
    }
    if (!isNonEmptyString(local['reason'])) {
      issues.push('local.reason must say why the local profile differs (TASK-040)');
    }
  }

  const extraKeys = Object.keys(raw).filter(
    (key) => !['$comment', 'production', 'local'].includes(key),
  );
  if (extraKeys.length > 0) {
    issues.push(`unknown top-level keys: ${extraKeys.join(', ')}`);
  }

  if (issues.length > 0) {
    throw new Error(`security-headers.json is invalid:\n  ${issues.join('\n  ')}`);
  }
  return raw as unknown as SecurityHeadersConfig;
}

/** The directive name, e.g. `img-src` for `img-src 'self' data:`. */
export function directiveName(directive: string): string {
  return directive.trim().split(/\s+/)[0] ?? '';
}

/** Resolves a profile into plain header values. */
export function resolveProfile(
  config: SecurityHeadersConfig,
  name: HeaderProfileName,
): ResolvedHeaderProfile {
  const removed = name === 'local' ? config.local.removeCspDirectives : [];
  const headers: Record<string, string> = {};
  for (const [header, value] of Object.entries(config.production.headers)) {
    if (typeof value === 'string') {
      headers[header] = value;
    } else {
      headers[header] = value
        .filter((directive) => !removed.includes(directiveName(directive)))
        .join('; ');
    }
  }
  return { name, headers, cacheControl: config.production.cacheControl };
}

/** The Cache-Control value for a request path (query and hash ignored). */
export function cacheControlFor(url: string, policy: CacheControlPolicy): string {
  const pathname = url.split(/[?#]/)[0] ?? url;
  for (const rule of policy.rules) {
    for (const path of rule.paths) {
      const matches = path.endsWith('/*')
        ? pathname.startsWith(path.slice(0, -1))
        : pathname === path;
      if (matches) {
        return rule.value;
      }
    }
  }
  return policy.default;
}

/** Reads AWL_HEADER_PROFILE. Unset means the default; an unknown name is an error. */
export function profileNameFromEnv(value: string | undefined): HeaderProfileName {
  if (value === undefined || value === '') {
    return DEFAULT_PREVIEW_PROFILE;
  }
  const name = HEADER_PROFILES.find((candidate) => candidate === value);
  if (name === undefined) {
    throw new Error(
      `AWL_HEADER_PROFILE="${value}" is unknown; use one of: ${HEADER_PROFILES.join(', ')}`,
    );
  }
  return name;
}

export function readSecurityHeaders(root: string): SecurityHeadersConfig {
  const text = readFileSync(join(root, SECURITY_HEADERS_FILE), 'utf8');
  return parseSecurityHeaders(JSON.parse(text) as unknown);
}

/** Sets every profile header and the path's Cache-Control on a response. */
export function applyProfileHeaders(
  res: Pick<ServerResponse, 'setHeader'>,
  url: string,
  profile: ResolvedHeaderProfile,
): void {
  for (const [name, value] of Object.entries(profile.headers)) {
    res.setHeader(name, value);
  }
  res.setHeader('Cache-Control', cacheControlFor(url, profile.cacheControl));
}

/**
 * The profile as a Cloudflare Pages `_headers` file (TASK-611). Every path gets the security
 * headers and the default Cache-Control; a rule with another value first detaches the default
 * (`! Cache-Control`), because Pages joins repeated headers with a comma.
 */
export function toPagesHeadersFile(profile: ResolvedHeaderProfile): string {
  const policy = profile.cacheControl;
  const lines = ['# Generated from config/security-headers.json by vite build. Do not edit.', '/*'];
  for (const [name, value] of Object.entries(profile.headers)) {
    lines.push(`  ${name}: ${value}`);
  }
  lines.push(`  Cache-Control: ${policy.default}`);
  for (const rule of policy.rules) {
    if (rule.value === policy.default) {
      continue;
    }
    for (const path of rule.paths) {
      lines.push(path, '  ! Cache-Control', `  Cache-Control: ${rule.value}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

/** Writes `_headers` (production profile) into the build output for Cloudflare Pages. */
export function pagesHeadersFile(profile: ResolvedHeaderProfile): Plugin {
  return {
    name: 'awl:pages-headers',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: toPagesHeadersFile(profile) });
    },
  };
}

/**
 * Applies the profile to every `vite preview` response. The middleware runs before Vite's
 * static file server (sirv), which keeps headers that are already set, so the per-path
 * Cache-Control survives. `preview.headers` carries the same values as a second layer.
 * Not applied to the dev server: Vite's dev client and React Refresh need inline scripts.
 */
export function securityHeadersPreview(profile: ResolvedHeaderProfile): Plugin {
  return {
    name: 'awl:security-headers-preview',
    configurePreviewServer(server) {
      server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        applyProfileHeaders(res, req.url ?? '/', profile);
        next();
      });
    },
  };
}
