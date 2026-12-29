// Signup email guard (client side). The authoritative rule is the Supabase Auth
// "before user created" hook (public.hook_before_user_created + blocked_email_domains);
// this only shows the same message before the form is sent.

export const DISPOSABLE_EMAIL_MESSAGE =
  "We can't accept temporary or disposable email addresses. Please sign up with a permanent email address (for example Gmail, Outlook or your company email).";
export const NOT_ACCEPTED_EMAIL_MESSAGE =
  "Sign-ups with this email provider aren't accepted. Please use another address (for example Gmail, Outlook or your company email), or contact support.";
export const INVALID_EMAIL_MESSAGE = "This email address doesn't look valid. Please check it and try again.";
export const DELETED_ACCOUNT_EMAIL_MESSAGE =
  "This email address belonged to a deleted account and can't be used yet. Please use another address.";

// Permanent providers refused by hand (blocked_email_domains rows with reason 'manual').
const NOT_ACCEPTED = new Set([
  "proton.me", "protonmail.com", "protonmail.ch", "pm.me", "tutamail.com", "mailfence.com", "atomicmail.io",
  "boxentra.com", "euploading.com", "fastmeo.eu.org",
]);

// The most common throwaway services; the server holds the full list (about 12,000 domains).
const COMMON_DISPOSABLE = new Set([
  "mailinator.com", "yopmail.com", "yopmail.fr", "yopmail.net", "10minutemail.com", "10minutemail.net", "guerrillamail.com",
  "guerrillamail.net", "guerrillamail.org", "guerrillamailblock.com", "sharklasers.com", "grr.la", "temp-mail.org", "temp-mail.io",
  "tempmail.com", "tempmail.net", "tempmailo.com", "throwawaymail.com", "trashmail.com", "trashmail.de", "getnada.com", "nada.email",
  "dispostable.com", "maildrop.cc", "mailnesia.com", "mintemail.com", "mohmal.com", "emailondeck.com", "fakeinbox.com",
  "tempinbox.com", "spamgourmet.com", "mailcatch.com", "moakt.com", "tempr.email", "discard.email", "mail.tm", "mailpoof.com",
  "burnermail.io", "33mail.com", "mytemp.email", "emailfake.com", "inboxkitten.com", "byom.de", "spam4.me", "cock.li",
]);

/** null when the address may be sent, otherwise the English message to show (translate it with tr()). */
export function signupEmailProblem(input: string): string | null {
  const email = input.trim().toLowerCase();
  if (!email) return null;
  const at = email.lastIndexOf("@");
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (
    at < 1 || email.length > 254 || local.length > 64 || local.includes("@") ||
    !/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local) || /(^\.|\.$|\.\.)/.test(local) ||
    !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(domain) ||
    /^[0-9]{21,}$/.test(local)
  ) {
    return INVALID_EMAIL_MESSAGE;
  }
  const labels = domain.split(".");
  for (let i = 0; i < labels.length - 1; i += 1) {
    const suffix = labels.slice(i).join(".");
    if (NOT_ACCEPTED.has(suffix)) return NOT_ACCEPTED_EMAIL_MESSAGE;
    if (COMMON_DISPOSABLE.has(suffix)) return DISPOSABLE_EMAIL_MESSAGE;
  }
  return null;
}

/** The guard's message when an Auth error came from the signup hook, else null. */
export function signupEmailErrorFromServer(message: string): string | null {
  if (/temporary or disposable email/i.test(message)) return DISPOSABLE_EMAIL_MESSAGE;
  if (/email provider aren.t accepted/i.test(message)) return NOT_ACCEPTED_EMAIL_MESSAGE;
  if (/email address doesn.t look valid/i.test(message)) return INVALID_EMAIL_MESSAGE;
  if (/can.t be used to create a new account until/i.test(message)) return DELETED_ACCOUNT_EMAIL_MESSAGE;
  return null;
}
