const supabaseUrl = import.meta.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export class NewsletterApiError extends Error {
  constructor(message: string, public code = "newsletter_error") {
    super(message);
  }
}

async function newsletterRequest<T>(path: string, body: Record<string, unknown>): Promise<T> {
  if (!supabaseUrl || !publishableKey) {
    throw new NewsletterApiError("Newsletter verification is not configured.", "not_configured");
  }

  const response = await fetch(`${supabaseUrl}/functions/v1/dashboard-newsletter${path}`, {
    method: "POST",
    headers: {
      apikey: publishableKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({})) as { error?: string; code?: string } & T;
  if (!response.ok) {
    throw new NewsletterApiError(payload.error || "Unable to complete this request.", payload.code || "newsletter_error");
  }
  return payload;
}

export function requestNewsletterOtp(email: string) {
  return newsletterRequest<{ success: true; status: "verification_required" | "already_subscribed"; expiresAt?: string }>("/request", { email });
}

export function verifyNewsletterOtp(email: string, code: string) {
  return newsletterRequest<{ success: true; status: "subscribed"; confirmationEmailSent: boolean; message: string }>("/verify", { email, code });
}

export function unsubscribeNewsletter(token: string) {
  return newsletterRequest<{ success: true; status: "unsubscribed" }>("/unsubscribe", { token });
}
