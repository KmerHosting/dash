// Addresses of the other KmerHosting apps. A build for test domains (DEPLOY-TEST.md) sets
// NEXT_PUBLIC_LXC_URL, NEXT_PUBLIC_ADMIN_URL and NEXT_PUBLIC_FORUM_URL, so links and sign-in hand-offs go to the test
// copies (lxc-test.kmerhosting.com, admin-test.kmerhosting.com) instead of production.
const PRODUCTION: Array<[string, string | undefined]> = [
  ["https://lxc.kmerhosting.com", import.meta.env.NEXT_PUBLIC_LXC_URL],
  ["https://admin.dash.kmerhosting.com", import.meta.env.NEXT_PUBLIC_ADMIN_URL],
  ["https://forum.kmerhosting.com", import.meta.env.NEXT_PUBLIC_FORUM_URL],
];

/** Rewrites a production address of another app to its configured test address, if any. */
export function appUrl(url: string, overrides = PRODUCTION): string {
  for (const [production, replacement] of overrides) {
    const target = replacement?.trim().replace(/\/+$/, "");
    if (!target) continue;
    const rest = url.slice(production.length);
    if (url.startsWith(production) && (rest === "" || /^[/?#]/.test(rest))) return `${target}${rest}`;
  }
  return url;
}

export const lxcUrl = appUrl("https://lxc.kmerhosting.com");
export const adminUrl = appUrl("https://admin.dash.kmerhosting.com/");
export const forumUrl = appUrl("https://forum.kmerhosting.com");
