export type LastAuthMethod = "email" | "google" | "github";

export type LastAuthHint = {
  method: LastAuthMethod;
  emailHint: string | null;
};

const lastAuthHintKey = "kmerhosting_dash_last_auth_hint";
const maxHintAgeMs = 180 * 24 * 60 * 60 * 1000;

function isMethod(value: unknown): value is LastAuthMethod {
  return value === "email" || value === "google" || value === "github";
}

export function maskAuthEmail(email: unknown) {
  const normalized = String(email || "").trim().toLowerCase();
  const separator = normalized.indexOf("@");
  if (separator <= 0 || separator === normalized.length - 1) return null;
  const local = normalized.slice(0, separator);
  const domain = normalized.slice(separator + 1);
  return `${local.slice(0, 1)}•••@${domain}`;
}

export function saveLastAuthHint(method: LastAuthMethod, email?: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(lastAuthHintKey, JSON.stringify({
      method,
      emailHint: maskAuthEmail(email),
      savedAt: Date.now(),
    }));
  } catch {
    // Private browsing and blocked storage should not interrupt sign-in.
  }
}

export function readLastAuthHint(): LastAuthHint | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(lastAuthHintKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { method?: unknown; emailHint?: unknown; savedAt?: unknown };
    const savedAt = Number(parsed.savedAt);
    if (!isMethod(parsed.method) || !Number.isFinite(savedAt) || Date.now() - savedAt > maxHintAgeMs) return null;
    return {
      method: parsed.method,
      emailHint: typeof parsed.emailHint === "string" ? parsed.emailHint : null,
    };
  } catch {
    return null;
  }
}

