const compromisedPasswordMessage = "This password appears in known breach data. Choose a different, unique password.";

function passwordPolicyMessage(password: string) {
  if (password.length < 10) return "Use at least 10 characters.";
  if (!/[a-z]/.test(password)) return "Add at least one lowercase letter.";
  if (!/[A-Z]/.test(password)) return "Add at least one uppercase letter.";
  if (!/[0-9]/.test(password)) return "Add at least one number.";
  if (!/[^A-Za-z0-9]/.test(password)) return "Add at least one symbol.";
  return "";
}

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
export async function assertSafePassword(password: string) {
  const policyError = passwordPolicyMessage(password);
  if (policyError) throw new Error(policyError);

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
