import { expect, it } from "vitest";
import { billingTotals, groupDocuments, isTopup } from "@/lib/billing-groups";

const doc = (kind: string, number: string, product: string, description: string, issued_at: string, amount_usd_micros = 6_000_000) => ({ kind, number, product, description, issued_at, amount_usd_micros });
const purchase = [doc("receipt", "RCT-1-B", "lxc", "Server", "2026-12-30T22:37:06Z"), doc("invoice", "INV-1-B", "lxc", "Server", "2026-12-30T22:37:06Z")];
const topup = doc("receipt", "RCT-1-A", "dashboard", "Top-up", "2026-12-30T22:36:42Z");

it("shows one purchase and one top-up for one $6 payment, never $18", () => {
  const groups = groupDocuments([...purchase, topup]);
  expect(groups.map((group) => group.map((item) => item.kind))).toEqual([["invoice", "receipt"], ["receipt"]]);
  expect(groups.map(([item]) => isTopup(item))).toEqual([false, true]);
  expect(billingTotals(groups)).toEqual({ purchases: 6_000_000, added: 6_000_000 });
});

it("keeps two equal purchases and a credit note apart", () => {
  const groups = groupDocuments([...purchase, ...purchase, doc("credit_note", "CRN-1", "lxc", "Server", "2026-12-30T22:37:06Z")]);
  expect(groups).toHaveLength(3);
  expect(billingTotals(groups)).toEqual({ purchases: 12_000_000, added: 0 });
});

it("still counts a purchase when only its receipts are listed", () => {
  expect(billingTotals(groupDocuments([purchase[0], topup]))).toEqual({ purchases: 6_000_000, added: 6_000_000 });
});
