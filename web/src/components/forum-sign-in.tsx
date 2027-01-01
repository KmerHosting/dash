import { Match, Show, Switch, createRenderEffect, createSignal, onCleanup, onMount } from "solid-js";
import { Button, InlineNotification, SkeletonText } from "@/carbon";
import { useDashTheme } from "@/components/carbon-theme-provider";
import { useRouter } from "@/lib/router";
import { forumUrl } from "@/lib/app-urls";
import { clearDashSession, hasDashImpersonationSession } from "@/lib/dash-auth-api";
import { currentDashCopy } from "@/lib/dash-i18n";
import { ForumSignInError, forumRemembered, forumRequest, issueForumCode, rememberForum, type ForumFailure } from "@/lib/forum-sign-in";
import { needsMfaChallenge } from "@/lib/mfa-auth";
import { currentSupabaseSession } from "@/lib/supabase-browser";
import { setUiLocale, tr } from "@/lib/ui-i18n";

// /forum/sign-in/?state=…&code_challenge=…: forum.kmerhosting.com asks who is signed in here. The
// first time the person confirms with one button; afterwards the page goes straight through.
// ProtectedDash, around this page, sends to the sign-in or the two-factor page and back.

type Person = { id: string; name: string; email: string };

export function ForumSignIn(props: { open?: (url: string) => void }) {
  const router = useRouter();
  const theme = useDashTheme();
  createRenderEffect(() => setUiLocale(currentDashCopy().locale));
  const request = forumRequest(window.location.search);
  const [person, setPerson] = createSignal<Person | null>(null);
  const [opening, setOpening] = createSignal(false);
  const [failure, setFailure] = createSignal<ForumFailure | null>(null);
  let active = true;
  onCleanup(() => { active = false; });

  const signIn = () => router.replace(`/login/?return_to=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`);

  const go = async () => {
    const current = person();
    if (!current || !request || opening()) return;
    setFailure(null);
    setOpening(true);
    try {
      const target = await issueForumCode(request);
      if (!active) return;
      rememberForum(current.id);
      (props.open ?? ((url: string) => window.location.replace(url)))(target);
    } catch (reason) {
      if (!active) return;
      const code = reason instanceof ForumSignInError ? reason.code : "failed";
      setOpening(false);
      if (code === "session_expired") signIn();
      else setFailure(code);
    }
  };

  onMount(async () => {
    if (hasDashImpersonationSession()) return void setFailure("own_account_required");
    if (!request) return void setFailure("invalid_request");
    const session = await currentSupabaseSession().catch(() => null);
    // ProtectedDash is already on its way to the sign-in or the two-factor page.
    if (!session || await needsMfaChallenge().catch(() => true) || !active) return;
    // The signed-in person, never the account of somebody else they may be working on.
    const name = session.user.user_metadata?.full_name;
    setPerson({ id: session.user.id, name: typeof name === "string" ? name.trim() : "", email: session.user.email || "" });
    if (forumRemembered(session.user.id)) void go();
  });

  const useAnotherAccount = async () => {
    await clearDashSession().catch(() => undefined);
    signIn();
  };

  const message = () => {
    switch (failure()) {
      case "own_account_required": return tr("Sign in with your own KmerHosting account to open the community.");
      case "email_not_verified": return tr("Verify your email address before you open the community.");
      case "invalid_request": return tr("This sign-in link is not complete. Start again from the community.");
      default: return tr("KmerHosting could not be reached.");
    }
  };

  return (
    <main class="forum-gate">
      <section class="forum-gate__card" aria-labelledby="forum-gate-title" aria-busy={!failure() && !person()}>
        <img class="forum-gate__logo" src={theme.isDark ? "/brand/logo-inline-white.png" : "/brand/logo-inline-blue.png"} alt="KmerHosting" width={539} height={100} />
        <Switch
          fallback={(
            <>
              <h1 id="forum-gate-title">{tr("Opening KmerHosting Community")}</h1>
              <div class="forum-gate__account" aria-hidden="true">
                <span class="forum-gate__avatar" />
                <span class="forum-gate__who"><SkeletonText width="55%" /><SkeletonText width="80%" /></span>
              </div>
            </>
          )}
        >
          <Match when={failure()}>
            <h1 id="forum-gate-title">{tr("KmerHosting Community could not be opened")}</h1>
            <InlineNotification kind="error" lowContrast hideCloseButton title={message()} />
            <div class="forum-gate__actions">
              <Show when={failure() === "failed"} fallback={<Button data-kh-track="forum_sign_in.back_community" href={forumUrl}>{tr("Back to the community")}</Button>}>
                <Button data-kh-track="forum_sign_in.try_again" onClick={() => void go()}>{tr("Try again")}</Button>
              </Show>
            </div>
          </Match>
          <Match when={person() && !forumRemembered(person()!.id)}>
            <h1 id="forum-gate-title">{tr("Continue to KmerHosting Community")}</h1>
            <div class="forum-gate__account">
              <span class="forum-gate__avatar" aria-hidden="true">{[...(person()!.name || person()!.email)][0]?.toUpperCase()}</span>
              <span class="forum-gate__who">
                <Show when={person()!.name}><strong>{person()!.name}</strong></Show>
                <span>{person()!.email}</span>
              </span>
            </div>
            <div class="forum-gate__actions">
              <Button data-kh-notrack onClick={() => void go()} disabled={opening()}>{tr("Continue")}</Button>
              <Button data-kh-notrack kind="ghost" onClick={() => void useAnotherAccount()} disabled={opening()}>{tr("Use another account")}</Button>
            </div>
            <p class="forum-gate__note">{tr("Other members never see your email address, your services or your invoices.")}</p>
          </Match>
        </Switch>
      </section>
    </main>
  );
}
