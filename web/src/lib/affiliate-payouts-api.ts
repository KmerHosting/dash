import { currentSupabaseAccessToken } from "@/lib/supabase-browser";

// Payout calls of a signed-in affiliate (edge function `affiliate-program`, account_* actions).

// New methods: Mobile Money and Stripe. "bank" and "paypal" can still appear on older saved methods.
export type PayoutMethodKind = "mobile_money" | "stripe" | "bank" | "paypal";
export type PayoutStatus = "requested" | "processing" | "paid" | "rejected";

export type PayoutRequest = {
  id: string;
  reference: string;
  amount_usd_micros: number;
  status: PayoutStatus;
  method_kind: string;
  method_label: string;
  payout_reference: string | null;
  requested_at: string;
  processed_at: string | null;
};

export type PayoutOverview = {
  method: { kind: PayoutMethodKind; label: string; details: string; updated_at: string } | null;
  minimumMicros: number;
  requestableMicros: number;
  openRequest: PayoutRequest | null;
  requests: PayoutRequest[];
};

export class PayoutRequestError extends Error {
  constructor(message: string, public code: string) {
    super(message);
  }
}

const impersonationSessionKey = "kmerhosting_dash_impersonation";

export async function affiliatePayoutCall(body: Record<string, unknown>): Promise<PayoutOverview> {
  const apiUrl = import.meta.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!apiUrl || !publishableKey) throw new PayoutRequestError("Payouts are not configured.", "configuration_missing");
  const accessToken = await currentSupabaseAccessToken();
  const impersonation = typeof window !== "undefined" ? window.sessionStorage.getItem(impersonationSessionKey) : null;
  const response = await fetch(`${apiUrl}/functions/v1/affiliate-program`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: publishableKey,
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(impersonation ? { "x-kmerhosting-impersonation": impersonation } : {}),
    },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!response) throw new PayoutRequestError("You appear to be offline. Check your connection and try again.", "network_error");
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new PayoutRequestError(payload?.error?.message || "Unable to complete this request.", payload?.error?.code || "request_failed");
  return payload as PayoutOverview;
}
