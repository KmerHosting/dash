import { afterEach, expect, it, vi } from "vitest";
import { render } from "solid-js/web";
import { App } from "@/app/app";
import { supportPrefill, withoutSupportPrefill } from "@/lib/support-prefill";
import { accountSummary } from "./fixtures";

afterEach(() => {
  document.body.innerHTML = "";
  window.sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("reads the address and nothing else", () => {
  const at = (query: string) => supportPrefill(`?view=support-requests&new=1&${query}`);
  expect(at("subject=My+invoice&department=billing")).toEqual({ subject: "My invoice", recipient: "billing@kmerhosting.com" });
  expect(at("subject=a%0Ab%00%E2%80%AE++c")).toEqual({ subject: "a b c", recipient: "support@kmerhosting.com" });
  expect(at(`subject=${"é".repeat(300)}`)?.subject).toHaveLength(120);
  for (const department of ["constructor", "someone@evil.example", "Billing"]) expect(at(`department=${department}`)?.recipient).toBe("support@kmerhosting.com");
  for (const search of ["", "?view=support-requests", "?view=credit&new=1", "?new=1"]) expect(supportPrefill(search)).toBeNull();
  expect(withoutSupportPrefill("https://dash.kmerhosting.com/?view=support-requests&new=1&subject=x&department=billing")).toBe("/?view=support-requests");
});

it("opens the form filled in and sends nothing", async () => {
  const calls: string[] = [];
  window.sessionStorage.setItem("kmerhosting_dash_impersonation", "test-impersonation-token");
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    calls.push(url);
    const summary = url.endsWith("/account/summary") || url.endsWith("?path=%2Faccount%2Fsummary");
    return new Response(JSON.stringify(summary ? accountSummary : { error: { message: "offline" } }), { status: summary ? 200 : 503, headers: { "content-type": "application/json" } });
  }));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  window.history.replaceState(null, "", "/?view=support-requests&new=1&subject=My%20invoice&department=billing");
  const root = document.createElement("div");
  document.body.append(root);
  const dispose = render(() => <App />, root);
  await vi.waitFor(() => {
    expect(document.querySelector(".cds--modal.is-visible #support-subject")).toBeTruthy();
  }, { timeout: 10_000 });
  expect((document.querySelector("#support-subject") as HTMLInputElement).value).toBe("My invoice");
  expect((document.querySelector("#support-recipient") as HTMLSelectElement).value).toBe("billing@kmerhosting.com");
  expect((document.querySelector("#support-message") as HTMLTextAreaElement).value).toBe("");
  expect(window.location.search).toBe("?view=support-requests");
  expect(calls.filter((url) => url.includes("/support/tickets"))).toEqual([]);
  dispose();
});
