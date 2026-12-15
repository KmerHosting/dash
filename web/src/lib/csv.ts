// Shared CSV helpers for client-side exports (invoices, referral and affiliate commissions).

export function csvCell(value: string) {
  // Neutralise spreadsheet formulas in user-controlled text, then quote when needed.
  const safe = /^[=+@]/.test(value) || /^-[^0-9.]/.test(value) ? `'${value}` : value;
  return /[",\n\r;]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function buildCsv(header: string[], rows: Array<Array<string | number | null | undefined>>) {
  // BOM so spreadsheet apps read accents correctly.
  return "﻿" + [header, ...rows].map((row) => row.map((cell) => csvCell(String(cell ?? ""))).join(",")).join("\r\n");
}

export function downloadCsv(filename: string, header: string[], rows: Array<Array<string | number | null | undefined>>) {
  const url = URL.createObjectURL(new Blob([buildCsv(header, rows)], { type: "text/csv;charset=utf-8" }));
  const anchor = window.document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export const microsToDecimal = (micros: number) => (Number(micros || 0) / 1_000_000).toFixed(2);
