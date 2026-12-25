import { PASSWORD_SYMBOLS, passwordRule } from "@/lib/password-copy";

const compromisedPasswordMessage = "This password appears in known breach data. Choose a different, unique password.";

/** The same rule as the server, so a password accepted here is not refused there. */
export function meetsPasswordRule(password: string) {
  return password.length >= 10 && /[a-z]/.test(password) && /[A-Z]/.test(password) && /[0-9]/.test(password)
    && [...password].some((character) => PASSWORD_SYMBOLS.includes(character));
}

/** The server refused the password itself, whatever the reason. */
export const isWeakPassword = (error: unknown) =>
  (error as { code?: string } | null)?.code === "weak_password" || (error instanceof Error && /^Password should /i.test(error.message));

async function sha1Hex(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/**
 * Applies KmerHosting's local password policy and the HIBP Pwned Passwords
 * k-anonymity range check. The password and complete SHA-1 hash never leave
 * the browser; only the first five hash characters are sent to HIBP.
 *
 * Supabase's hosted leaked-password protection remains the authoritative
 * control when available. This client-side check keeps the same protection
 * available while the project is on a plan where that hosted feature is not.
 */
export async function assertSafePassword(password: string, locale: string) {
  if (!meetsPasswordRule(password)) throw Object.assign(new Error(passwordRule(locale)), { code: "weak_password" });

  const hash = await sha1Hex(password);
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  let response: Response;
  try {
    response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      method: "GET",
      headers: { "Add-Padding": "true" },
      cache: "no-store",
    });
  } catch {
    throw new Error("Password safety verification is temporarily unavailable. Try again in a moment.");
  }

  if (!response.ok) {
    throw new Error("Password safety verification is temporarily unavailable. Try again in a moment.");
  }

  const matches = (await response.text()).split(/\r?\n/);
  const compromised = matches.some((line) => {
    const [candidate, rawCount] = line.trim().split(":");
    return candidate === suffix && Number(rawCount || 0) > 0;
  });
  if (compromised) throw new Error(compromisedPasswordMessage);
}
