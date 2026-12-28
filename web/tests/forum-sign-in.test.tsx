import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "solid-js/web";
import { CarbonThemeProvider } from "@/components/carbon-theme-provider";
import { ForumSignIn } from "@/components/forum-sign-in";
import { forumRequest, safeCallback } from "@/lib/forum-sign-in";
import { supabaseBrowser } from "@/lib/supabase-browser";

const replace = vi.hoisted(() => vi.fn());
vi.mock("@/lib/router", () => ({ useRouter: () => ({ replace, push: replace }) }));

const STATE = "s".repeat(43);
const CHALLENGE = "c".repeat(43);
const PAGE = `/forum/sign-in/?state=${STATE}&code_challenge=${CHALLENGE}`;
const CALLBACK = `https://forum.kmerhosting.com/auth/callback?code=abc&state=${STATE}`;
const session = { access_token: "token", expires_at: Date.now() / 1000 + 3600, user: { id: "person-1", email: "awa@example.com", user_metadata: { full_name: "Awa N." } } };

const settle = async () => {
  for (let index = 0; index < 10; index += 1) await new Promise((resolve) => setTimeout(resolve, 5));
};

describe("forum sign-in", () => {
  let dispose: (() => void) | undefined;
  let answer: { status: number; body: unknown };
  const open = vi.fn();
  const fetched = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(answer.body), { status: answer.status }));

  beforeEach(() => {
    answer = { status: 200, body: { code: "abc", callbackUrl: CALLBACK } };
    vi.stubGlobal("fetch", fetched);
    vi.spyOn(supabaseBrowser.auth, "getSession").mockResolvedValue({ data: { session }, error: null } as never);
    vi.spyOn(supabaseBrowser.auth.mfa, "getAuthenticatorAssuranceLevel").mockResolvedValue({ data: { currentLevel: "aal1", nextLevel: "aal1" }, error: null } as never);
  });
  afterEach(() => {
    dispose?.();
    document.body.innerHTML = "";
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    open.mockClear();
    fetched.mockClear();
  });

  const show = async (address = PAGE) => {
    window.history.replaceState(null, "", address);
    const root = document.createElement("div");
    document.body.append(root);
    dispose = render(() => <CarbonThemeProvider><ForumSignIn open={open} /></CarbonThemeProvider>, root);
    await settle();
    return root;
  };
  const button = (root: HTMLElement, text: string) => [...root.querySelectorAll<HTMLElement>("button, a")].find((item) => item.textContent?.trim() === text);

  it("asks the first time, then goes straight through", async () => {
    const root = await show();
    expect(root.querySelector("h1")?.textContent).toBe("Continue to KmerHosting Community");
    expect(root.querySelector(".forum-gate__account")?.textContent).toBe("AAwa N.awa@example.com");
    expect(fetched).not.toHaveBeenCalled();
    button(root, "Continue")!.click();
    await settle();
    expect(open).toHaveBeenCalledWith(CALLBACK);
    const [url, init] = fetched.mock.calls[0];
    expect(url).toBe("https://project.supabase.example/functions/v1/forum-auth/issue");
    expect(JSON.parse(String(init.body))).toEqual({ state: STATE, codeChallenge: CHALLENGE });

    dispose?.();
    await show();
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("asks again for another account", async () => {
    window.localStorage.setItem("kmerhosting_dash_forum_account", "person-2");
    const root = await show();
    expect(button(root, "Continue")).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
  });

  it("never signs in from a customer view", async () => {
    window.sessionStorage.setItem("kmerhosting_dash_impersonation", "view");
    window.localStorage.setItem("kmerhosting_dash_forum_account", "person-1");
    const root = await show();
    expect(root.textContent).toContain("Sign in with your own KmerHosting account");
    expect(fetched).not.toHaveBeenCalled();
  });

  it("sends the person's own session and no other account", async () => {
    window.localStorage.setItem("kmerhosting_dash_forum_account", "person-1");
    await show();
    const headers = Object.keys(fetched.mock.calls[0][1].headers as Record<string, string>).map((name) => name.toLowerCase());
    expect(headers.sort()).toEqual(["apikey", "authorization", "content-type"]);
  });

  it("explains a refusal and an incomplete link", async () => {
    answer = { status: 403, body: { error: { code: "email_not_verified", message: "x" } } };
    let root = await show();
    button(root, "Continue")!.click();
    await settle();
    expect(root.textContent).toContain("Verify your email address");
    expect(open).not.toHaveBeenCalled();
    dispose?.();
    root = await show("/forum/sign-in/?state=short");
    expect(root.textContent).toContain("This sign-in link is not complete");
    expect(button(root, "Back to the community")!.getAttribute("href")).toBe("https://forum.kmerhosting.com");
  });

  it("goes to the sign-in page when the session is over", async () => {
    answer = { status: 401, body: { error: { code: "session_expired" } } };
    const root = await show();
    button(root, "Continue")!.click();
    await settle();
    expect(replace).toHaveBeenCalledWith(`/login/?return_to=${encodeURIComponent(PAGE)}`);
  });

  it("lets the person try again", async () => {
    answer = { status: 500, body: {} };
    const root = await show();
    button(root, "Continue")!.click();
    await settle();
    expect(window.localStorage.getItem("kmerhosting_dash_forum_account")).toBeNull();
    answer = { status: 200, body: { callbackUrl: CALLBACK } };
    button(root, "Try again")!.click();
    await settle();
    expect(open).toHaveBeenCalledWith(CALLBACK);
  });

  it("waits for the second step", async () => {
    vi.spyOn(supabaseBrowser.auth.mfa, "getAuthenticatorAssuranceLevel").mockResolvedValue({ data: { currentLevel: "aal1", nextLevel: "aal2" }, error: null } as never);
    window.localStorage.setItem("kmerhosting_dash_forum_account", "person-1");
    await show();
    expect(fetched).not.toHaveBeenCalled();
  });
});

describe("addresses", () => {
  it("follows only the forum's callback", () => {
    expect(safeCallback(CALLBACK, STATE)).toBe(CALLBACK);
    for (const bad of [
      null,
      "",
      "/auth/callback",
      CALLBACK.replace("https:", "http:"),
      CALLBACK.replace("forum.kmerhosting.com", "forum.kmerhosting.com.evil.example"),
      CALLBACK.replace("https://", "https://a@"),
      CALLBACK.replace("/auth/callback", "/auth/callback/x"),
      CALLBACK.replace("code=abc", "code="),
      CALLBACK.replace(STATE, "x"),
      "javascript:alert(1)",
    ]) expect(safeCallback(bad, STATE)).toBeNull();
  });

  it("needs a whole request", () => {
    expect(forumRequest(`?state=${STATE}&code_challenge=${CHALLENGE}`)).toEqual({ state: STATE, codeChallenge: CHALLENGE });
    for (const bad of ["", `?state=${STATE}`, `?state=${STATE}x&code_challenge=${CHALLENGE}`, `?state=${STATE}&code_challenge=${"é".repeat(43)}`]) expect(forumRequest(bad)).toBeNull();
  });
});
