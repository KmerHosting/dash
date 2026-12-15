import { onMount } from "solid-js";


// Keep this key in sync with auth-screen.tsx and oauth-callback.tsx: they read it after sign-up
// and send it to /account/referral/attach.
const pendingReferralKey = "kmerhosting_dash_referral_code";
// Optional link name of an affiliate link (?sub=cameroon-telegram), kept next to the code.
export const pendingReferralSubKey = "kmerhosting_dash_referral_sub";

// Stores ?sub= with the code: a new code without a sub clears an older sub.
export function rememberReferralSub(params: URLSearchParams) {
  const sub = params.get("sub")?.trim().toLowerCase() || "";
  try {
    if (/^[a-z0-9][a-z0-9_-]{0,39}$/.test(sub)) window.sessionStorage.setItem(pendingReferralSubKey, sub);
    else window.sessionStorage.removeItem(pendingReferralSubKey);
  } catch {
    // Storage can be blocked.
  }
}

// A referral or affiliate link may land on any dash address (kmerhosting.com forwards ?ref=CODE on
// every link it sends here), and the sign-in redirect can drop the query string. Reading it once
// at the root keeps the code until the account exists. Referral codes have 8-20 characters,
// affiliate codes 4-20.
export function ReferralCapture() {
  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref")?.trim().toUpperCase();
    if (!ref || !/^[A-Z0-9]{4,20}$/.test(ref)) return;
    rememberReferralSub(params);
    try {
      window.sessionStorage.setItem(pendingReferralKey, ref);
    } catch {
      // Storage can be blocked; the register page still reads the query itself.
    }
  });
  return null;
}
