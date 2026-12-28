import { tr } from "@/lib/ui-i18n";
import { createSignal, createEffect, on, onCleanup, type JSX } from "solid-js";
import { useRouter } from "@/lib/router";
import { DashStatusScreen } from "@/components/platform-gate";
import { DashAuthError, dashAuth, hasDashImpersonationSession, hasDashSession } from "@/lib/dash-auth-api";
import { needsMfaChallenge, saveMfaContinuation } from "@/lib/mfa-auth";

export function ProtectedDash(props: { children: JSX.Element }) {
  const router = useRouter();
  const [authorized, setAuthorized] = createSignal(false);
  const [checking, setChecking] = createSignal(true);
  // A refused access or a failed check gets its own screen instead of a silent bounce to the
  // sign-in page: the session is still valid, signing in again would not help.
  const [failure, setFailure] = createSignal<"forbidden" | "error" | null>(null);
  const [attempt, setAttempt] = createSignal(0);

  createEffect(on([() => router, attempt], () => {
    let active = true;
    const verify = async () => {
      const returnTo = `${window.location.pathname}${window.location.search}`;
      try {
        if (!(await hasDashSession())) {
          router.replace(`/login/?return_to=${encodeURIComponent(returnTo)}`);
          return;
        }
        if (!hasDashImpersonationSession() && await needsMfaChallenge()) {
          saveMfaContinuation({ kind: "dash", returnTo });
          router.replace("/mfa/");
          return;
        }
        await dashAuth("/account/summary", {});
        if (active) setAuthorized(true);
      } catch (error) {
        if (!active) return;
        const status = error instanceof DashAuthError ? error.status : undefined;
        // The page is going back to the person's own account.
        if (error instanceof DashAuthError && error.code === "member_access_ended") return;
        if (status === 403) setFailure("forbidden");
        // Anything that is not an API answer means the request never reached the server
        // (offline, network failure).
        else if (!(error instanceof DashAuthError) || error.code === "network_error" || (status !== undefined && status >= 500)) setFailure("error");
        else router.replace(`/login/?return_to=${encodeURIComponent(returnTo)}`);
      } finally {
        if (active) setChecking(false);
      }
    };
    void verify();

    onCleanup(() => { active = false; });
  }));

  

  return <>{(failure()) ? ((
      <DashStatusScreen
        kind={failure()!}
        onRetry={() => {
          setFailure(null);
          setChecking(true);
          setAttempt((value) => value + 1);
        }}
      />
    )) : ((
    <div class="protected-dash">
      <div aria-hidden={!authorized() || undefined} inert={!authorized() || undefined}>
        {props.children}
      </div>
      {/* The page skeletons already show the loading state; no spinner on top of them. */}
      {checking() ? <span class="cds--visually-hidden" role="status">{tr("Verifying your session")}</span> : null}
    </div>
  ))}</>;
}
