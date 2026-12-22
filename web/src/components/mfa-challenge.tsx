import { SectionSkeleton } from "@/components/loading-skeletons";
import { createSignal, createEffect, on, onCleanup } from "solid-js";
import { Button, Column, Grid,  Layer, Link, TextInput } from "@/carbon";
import { createToastOnChange } from "@/lib/notifications";
import Image from "@/components/next-image";
import { useRouter } from "@/lib/router";
import { clearMfaContinuation, needsMfaChallenge, readMfaContinuation } from "@/lib/mfa-auth";
import { supabaseBrowser } from "@/lib/supabase-browser";

type TotpFactor = { id: string; friendly_name?: string | null };

function continueAfterMfa(replace: (href: string) => void) {
  const continuation = readMfaContinuation();
  if (continuation?.kind === "oauth") {
    replace("/auth/callback/?mfa_resume=1");
    return;
  }
  if (continuation?.kind === "password") {
    replace("/login/?mfa_resume=1");
    return;
  }
  if (continuation?.kind === "dash") {
    clearMfaContinuation();
    replace(continuation.returnTo || "/");
    return;
  }
  clearMfaContinuation();
  replace("/");
}

export function MfaChallenge() {
  const router = useRouter();
  const [factors, setFactors] = createSignal<TotpFactor[]>([]);
  const [factorId, setFactorId] = createSignal<string | null>(null);
  const [challengeId, setChallengeId] = createSignal<string | null>(null);
  const [code, setCode] = createSignal("");
  const [loading, setLoading] = createSignal(true);
  const [verifying, setVerifying] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  createToastOnChange(error, (message) => ({ kind: "error", title: message }));

  createEffect(on([() => router], () => {
    let active = true;
    const start = async () => {
      try {
        if (!(await needsMfaChallenge())) {
          if (active) continueAfterMfa(router.replace);
          return;
        }
        const { data: factorData, error: factorsError } = await supabaseBrowser.auth.mfa.listFactors();
        if (factorsError) throw factorsError;
        const verified = (factorData?.totp || [])
          .filter((item) => item.status === "verified")
          .map((item) => ({ id: item.id, friendly_name: item.friendly_name }));
        const factor = verified[0];
        if (!factor) throw new Error("No verified authenticator factor is available for this account.");

        const { data: challenge, error: challengeError } = await supabaseBrowser.auth.mfa.challenge({ factorId: factor.id });
        if (challengeError || !challenge?.id) throw challengeError || new Error("Unable to start two-factor verification.");
        if (!active) return;

        setFactors(verified);
        setFactorId(factor.id);
        setChallengeId(challenge.id);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to start two-factor verification.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void start();
    onCleanup(() => { active = false; });
  }));

  const selectFactor = async (id: string) => {
    if (id === factorId()) return;
    setVerifying(true);
    setError(null);
    try {
      const { data, error: challengeError } = await supabaseBrowser.auth.mfa.challenge({ factorId: id });
      if (challengeError || !data?.id) throw challengeError || new Error("Unable to use this authenticator.");
      setFactorId(id);
      setChallengeId(data.id);
      setCode("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to use this authenticator.");
    } finally {
      setVerifying(false);
    }
  };

  const verify = async () => {
    if (!factorId() || !challengeId() || !/^\d{6}$/.test(code())) return;
    setVerifying(true);
    setError(null);
    try {
      const { error: verifyError } = await supabaseBrowser.auth.mfa.verify({
        factorId: factorId()!,
        challengeId: challengeId()!,
        code: code(),
      });
      if (verifyError) throw verifyError;
      continueAfterMfa(router.replace);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The verification code could not be accepted.");
      try {
        const { data, error: challengeError } = await supabaseBrowser.auth.mfa.challenge({ factorId: factorId()! });
        if (!challengeError && data?.id) setChallengeId(data.id);
      } catch {
        // Keep the current error visible.
      }
    } finally {
      setVerifying(false);
    }
  };

  const switchAccount = async () => {
    clearMfaContinuation();
    await supabaseBrowser.auth.signOut().catch(() => undefined);
    router.replace("/login/");
  };

  const selectedFactor = () => factors().find((factor) => factor.id === factorId());

  return (
    <div class="account-auth-shell">
      <main id="mfa-main" class="account-auth-main">
        <Grid fullWidth class="account-auth-grid">
          <Column sm={4} md={8} lg={{ span: 12, offset: 2 }}>
            <Layer withBackground class="account-auth-panel">
              <section class="account-auth-intro" aria-label="KmerHosting two-factor authentication">
                <a class="account-auth-brand" href="https://kmerhosting.com" target="_blank" rel="noreferrer" aria-label="KmerHosting website">
                  <Image src="/brand/logo_transparent_blue.png" alt="KmerHosting" width={40} height={40} priority />
                </a>
                <div class="account-auth-heading">
                  <h1>Two-factor authentication</h1>
                  <p>Enter the six-digit code from one of your registered authenticator apps to finish signing in.</p>
                </div>
                <div class="account-auth-footer">
                  <span>© {new Date().getFullYear()} KmerHosting</span>
                  <Link href="mailto:support@kmerhosting.com">Support</Link>
                </div>
              </section>

              <section class="account-auth-controls" aria-label="Two-factor authentication form">
                <div class="account-auth-mobile-heading">
                  <h1>Two-factor authentication</h1>
                  <p>Enter the six-digit code from your authenticator app.</p>
                </div>
                                {loading() ? <SectionSkeleton lines={3} /> : (
                  <>
                    {factors().length > 1 ? (
                      <div class="account-security-mfa-actions">
                        <span class="table-secondary">Using {selectedFactor()?.friendly_name || "authenticator app"}</span>
                        {factors().filter((factor) => factor.id !== factorId()).map((factor) => (
                          <Button kind="ghost" size="sm" disabled={verifying()} onClick={() => void selectFactor(factor.id)}>
                            Use {factor.friendly_name || "backup authenticator"}
                          </Button>
                        ))}
                      </div>
                    ) : null}
                    <TextInput
                      id="mfa-login-code"
                      labelText="Verification code"
                      value={code()}
                      onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                      inputMode="numeric"
                      autocomplete="one-time-code"
                      placeholder="000000"
                      disabled={verifying()}
                    />
                    <Button disabled={verifying() || !factorId() || !challengeId() || !/^\d{6}$/.test(code())} onClick={() => void verify()}>
                      {verifying() ? "Verifying…" : "Verify and continue"}
                    </Button>
                    <Button kind="ghost" disabled={verifying()} onClick={() => void switchAccount()}>Use another account</Button>
                  </>
                )}
              </section>
            </Layer>
          </Column>
        </Grid>
      </main>
    </div>
  );
}
