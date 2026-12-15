import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NOT_FOUND, pageFor } from '@/app/routes';
import { developerTools, services } from '@/lib/portal-data';

// The server (server/src/pages.rs) decides which addresses get the app with a 200 status; the
// web route table (src/app/routes.tsx) decides what they show. Both must list the same pages.
const pagesRs = readFileSync(join(process.cwd(), '..', 'server', 'src', 'pages.rs'), 'utf8');

function rustList(name: string) {
  const body = new RegExp(`pub const ${name}: &\\[&str\\] = &\\[([^\\]]*)\\]`).exec(pagesRs)?.[1];
  if (body === undefined) throw new Error(`${name} not found in pages.rs`);
  return [...body.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
}

describe('server and web routes', () => {
  it('list the same services and developer tools', () => {
    expect(rustList('SERVICE_IDS')).toEqual(services.map((item) => item.id));
    expect(rustList('DEVELOPER_TOOL_IDS')).toEqual(developerTools.map((item) => item.id));
  });

  it('give a page for every address the server serves', () => {
    const paths = [
      ...rustList('STATIC_PAGES'),
      ...rustList('SERVICE_IDS').map((id) => `/services/${id}`),
      ...rustList('DEVELOPER_TOOL_IDS').map((id) => `/developer/${id}`),
      ...rustList('CUSTOM_SERVICE_IDS').map((id) => `/custom-services/${id}`),
    ];
    for (const path of paths) {
      expect(pageFor(path), path).not.toBe(NOT_FOUND);
      expect(pageFor(`${path}/`.replace('//', '/')), path).not.toBe(NOT_FOUND);
    }
  });

  it('give the 404 page for unknown addresses', () => {
    for (const path of ['/nope', '/services/nope/', '/developer/', '/login/extra', '/pricing/nope']) expect(pageFor(path), path).toBe(NOT_FOUND);
  });
});
