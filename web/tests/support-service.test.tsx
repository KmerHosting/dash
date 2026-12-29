import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render } from "solid-js/web";
import { App } from "@/app/app";
import { serviceNames } from "@/components/my-services";
import { accountSummary } from "./fixtures";

const id = (n: number) => `10000000-0000-4000-8000-00000000000${n}`;
const service = (n: number, name: string, category: string, status = "active") => ({ id: `service:${id(n)}`, name, category, status, plan: null, features: [], renewsAt: null, detailView: "services" });
const services = [service(1, "LXC VPS · vps-douala-01", "LXC VPS"), service(2, "boutique.example", "Domain"), service(3, "boutique.example", "Email Hosting"), service(4, "old.example", "Domain", "cancelled")];
const ticket = { id: id(9), reference: "KH-10000000", department: "support@kmerhosting.com", subject: "Site down", status: "open", createdAt: "2026-12-29T08:00:00Z", updatedAt: "2026-12-29T08:00:00Z", lastReplyAt: null, lastReplyBy: null };

let sent: Record<string, unknown>[] = [];
let dispose = () => {};

/** Opens an address of the dashboard on an account with these services and this request. */
function open(search: string, owned: unknown[], details: { serviceId?: string; priority?: string } = {}) {
  window.sessionStorage.setItem("kmerhosting_dash_impersonation", "test-impersonation-token");
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = decodeURIComponent(String(input instanceof Request ? input.url : input));
    const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (url.endsWith("/account/summary")) return answer({ ...accountSummary, services: owned });
    if (url.endsWith("/account/support/view")) return answer({ ticket: { ...ticket, ...details }, messages: [] });
    if (url.endsWith("/account/support/list")) return answer({ tickets: [{ ...ticket, ...details }] });
    if (url.endsWith("/account/support/tickets")) {
      sent.push(JSON.parse(String(init?.body)));
      return answer({ ticketId: ticket.id, reference: ticket.reference });
    }
    return answer({ error: { message: "offline" } }, 503);
  }));
  window.history.replaceState(null, "", search);
  const root = document.createElement("div");
  document.body.append(root);
  dispose = render(() => <App />, root);
}

const field = <T extends HTMLElement>(name: string) => document.querySelector<T>(`#support-${name}`)!;
const details = () => [...document.querySelectorAll(".support-thread__detail")].map((item) => item.textContent);
const form = () => vi.waitFor(() => expect(document.querySelector(".cds--modal.is-visible #support-subject")).toBeTruthy(), { timeout: 10_000 });
function fill(name: string, value: string, event = "input") {
  const input = field<HTMLInputElement>(name);
  input.value = value;
  input.dispatchEvent(new Event(event, { bubbles: true }));
}
async function submit() {
  fill("message", "My site shows an error since this morning.");
  const before = sent.length;
  [...document.querySelectorAll<HTMLButtonElement>(".cds--modal.is-visible .cds--modal-footer button")].at(-1)!.click();
  await vi.waitFor(() => expect(sent).toHaveLength(before + 1));
}

beforeEach(() => {
  sent = [];
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  dispose();
  document.body.innerHTML = "";
  window.sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("tells two services of the same name apart", () => {
  expect([...serviceNames(services).values()]).toEqual(["vps-douala-01", "boutique.example (Domain)", "boutique.example (Email Hosting)", "old.example"]);
});

it("offers the services in use and sends the chosen one", async () => {
  open("/?view=support-requests&new=1&subject=Site%20down", services);
  await form();
  const options = [...field<HTMLSelectElement>("service").options];
  expect(options.map((option) => option.text)).toEqual(["No service in particular", "vps-douala-01", "boutique.example (Domain)", "boutique.example (Email Hosting)"]);
  expect(field<HTMLSelectElement>("service").value).toBe("");
  fill("service", id(1), "change");
  await submit();
  expect(sent[0]).toMatchObject({ serviceId: id(1), subject: "Site down" });
  // The next request starts from an empty form.
  await vi.waitFor(() => expect(field<HTMLSelectElement>("service").value).toBe(""));
  expect(field<HTMLInputElement>("subject").value).toBe("");
});

it("never requires a service", async () => {
  open("/?view=support-requests&new=1&subject=Site%20down", services);
  await form();
  await submit();
  expect(sent[0]).not.toHaveProperty("serviceId");
  expect(sent[0]).toMatchObject({ priority: "medium" });
});

it("sends the chosen priority, then starts again from medium", async () => {
  open("/?view=support-requests&new=1&subject=Site%20down", []);
  await form();
  expect([...field<HTMLSelectElement>("priority").options].map((option) => option.text)).toEqual(["Low", "Medium", "High"]);
  expect(field<HTMLSelectElement>("priority").value).toBe("medium");
  fill("priority", "high", "change");
  // The choice is still the one shown after a look at the live chat.
  fill("channel", "chat", "change");
  fill("channel", "email", "change");
  expect(field<HTMLSelectElement>("priority").value).toBe("high");
  fill("subject", "Site down");
  await submit();
  expect(sent[0]).toMatchObject({ priority: "high" });
  await vi.waitFor(() => expect(field<HTMLSelectElement>("priority").value).toBe("medium"));
});

it("shows the priority in the list and in the request", async () => {
  open("/?view=support-requests", services, { priority: "high" });
  await vi.waitFor(() => expect(document.querySelector("tbody tr td:nth-child(3)")?.textContent).toBe("High"), { timeout: 10_000 });
  document.querySelector<HTMLButtonElement>("tbody tr td:last-child button")!.click();
  await vi.waitFor(() => expect(details()).toEqual(["Priority High"]));
});

it("shows no choice on an account without services", async () => {
  open("/?view=support-requests&new=1", []);
  await form();
  expect(field("service")).toBeNull();
});

it("names the service in the request, also once it has ended", async () => {
  open(`/?view=support-requests&ticket=${ticket.id}`, services, { serviceId: id(4) });
  await vi.waitFor(() => expect(details()).toEqual(["About old.example", "Priority Medium"]), { timeout: 10_000 });
});

it("says nothing for a request without a service", async () => {
  open(`/?view=support-requests&ticket=${ticket.id}`, services);
  await vi.waitFor(() => expect(document.querySelector(".support-thread__title")?.textContent).toBe("Site down"), { timeout: 10_000 });
  expect(details()).toEqual(["Priority Medium"]);
});
