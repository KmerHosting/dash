// /?view=support-requests&new=1&subject=…&department=…: opens the "new support request" form with the
// subject and the team already chosen. The customer still writes the message and sends it.

const departments = {
  support: "support@kmerhosting.com",
  billing: "billing@kmerhosting.com",
  sales: "sales@kmerhosting.com",
  migrations: "migrations@kmerhosting.com",
} as const;

export type SupportPrefill = { subject: string; recipient: string };

/** The form asked for by the address, or null. Unknown departments go to support. */
export function supportPrefill(search: string): SupportPrefill | null {
  const params = new URLSearchParams(search);
  if (params.get("view") !== "support-requests" || params.get("new") !== "1") return null;
  const department = params.get("department") || "";
  const subject = (params.get("subject") || "").replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim();
  return {
    subject: [...subject].slice(0, 120).join("").trim(),
    recipient: Object.hasOwn(departments, department) ? departments[department as keyof typeof departments] : departments.support,
  };
}

/** The same address without the form, so that a reload does not open it again. */
export function withoutSupportPrefill(href: string) {
  const url = new URL(href);
  for (const name of ["new", "subject", "department"]) url.searchParams.delete(name);
  return `${url.pathname}${url.search}${url.hash}`;
}
