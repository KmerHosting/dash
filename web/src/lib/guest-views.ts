// Order pages that open without an account. Every other page of the dashboard asks to sign in.
const GUEST_VIEWS = [
  "shared-hosting", "shared-cpanel", "shared-directadmin", "php-hosting", "wordpress-hosting", "nodejs-hosting",
  "python-hosting", "laravel-hosting", "free-hosting", "domains", "email-hosting", "reseller-hosting",
] as const;
export type GuestOrderView = typeof GUEST_VIEWS[number];

/** The order page of an address, or null. `fixed`: the page of /domains/ and the like; "/" reads ?view=. */
export function guestOrderView(fixed: GuestOrderView | undefined, search: string): GuestOrderView | null {
  if (fixed) return fixed;
  const requested = new URLSearchParams(search).get("view");
  return GUEST_VIEWS.find((view) => view === requested) ?? null;
}
