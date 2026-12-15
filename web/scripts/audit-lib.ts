// Shared helpers of the audit scripts (ported from scripts/audit-*.mjs of KmerHosting/dash).
// Run them from web/: `bun run audit`.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Reads a file of web/ (relative to the folder the audit runs in). */
export function read(path: string) {
  return readFileSync(path, 'utf8');
}

/** Every file under a folder, recursively. */
export function collect(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? collect(path) : [path];
  });
}

/**
 * The Supabase schema and Edge Functions are in the private KmerHosting/kmerhosting-supabase. The
 * checks that compare the dashboard with them read its supabase/ folder from DASH_SUPABASE_DIR, or
 * from a kmerhosting-supabase checkout next to this repository; otherwise they are skipped.
 */
export function supabaseDir() {
  const dir = process.env.DASH_SUPABASE_DIR || fileURLToPath(new URL('../../../kmerhosting-supabase/supabase', import.meta.url));
  const path = resolve(dir);
  if (!existsSync(join(path, 'functions'))) {
    if (!process.env.DASH_SUPABASE_DIR) return null;
    console.error(`DASH_SUPABASE_DIR=${dir} has no functions/ folder.`);
    process.exit(1);
  }
  return path;
}

export function readSupabase(dir: string, path: string) {
  return readFileSync(join(dir, path), 'utf8');
}

export function skippedBackendNote(name: string) {
  console.log(`${name}: backend checks skipped (set DASH_SUPABASE_DIR to the supabase/ folder of KmerHosting/kmerhosting-supabase to run them).`);
}

export class Violations {
  readonly items: string[] = [];

  requireText(source: string, expected: string, message?: string) {
    if (!source.includes(expected)) this.items.push(message || `Missing requirement: ${expected}`);
  }

  forbidText(source: string, unexpected: string, message: string) {
    if (source.includes(unexpected)) this.items.push(message);
  }

  requirePattern(source: string, pattern: RegExp, message?: string) {
    if (!pattern.test(source)) this.items.push(message || `Missing requirement: ${pattern}`);
  }

  push(message: string) {
    this.items.push(message);
  }

  /** Prints the result and exits with a failure when anything is missing. */
  finish(failure: string, success: string) {
    if (this.items.length) {
      console.error(`${failure}:\n${this.items.map((item) => `- ${item}`).join('\n')}`);
      process.exit(1);
    }
    console.log(success);
  }
}
