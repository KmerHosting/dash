type Doc = { kind: string; number: string; product?: string; description: string; issued_at: string; amount_usd_micros: number };

/** Money added to the balance: a receipt without an invoice. */
export const isTopup = (document: Doc) =>
  document.kind === "receipt" && (["dashboard", "dash"].includes(String(document.product).toLowerCase()) || document.number.includes("TOPUP"));

/** One entry per operation: the invoice and the receipt of the same purchase go together. */
export function groupDocuments<T extends Doc>(documents: T[]): T[][] {
  const open = new Map<string, T[]>();
  const groups: T[][] = [];
  for (const document of documents) {
    const key = [document.product, document.issued_at, document.amount_usd_micros, document.description].join("|");
    const group = open.get(key);
    const pairs = group?.length === 1 && [group[0].kind, document.kind].sort().join() === "invoice,receipt";
    if (group && pairs) {
      group.push(document);
      group.sort((left, right) => left.kind.localeCompare(right.kind));
      open.delete(key);
    } else {
      const entry = [document];
      open.set(key, entry);
      groups.push(entry);
    }
  }
  return groups;
}

/** A top-up and the purchase it pays for are the same money, so they are never added together. */
export function billingTotals(groups: Doc[][]) {
  let purchases = 0;
  let added = 0;
  for (const [document] of groups) {
    const amount = Number(document.amount_usd_micros || 0);
    if (isTopup(document)) added += amount;
    else if (document.kind !== "credit_note") purchases += amount;
  }
  return { purchases, added };
}
