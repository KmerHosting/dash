-- Dashboard language source (KmerHosting/dash-rust#12).
--
-- NOT APPLIED. The Supabase backend lives in KmerHosting/kmerhosting-supabase: copy this file to
-- supabase/migrations/<timestamp>_dashboard_language_source.sql there and apply it with the
-- usual release steps. The dashboard works before and after it: it sends and reads
-- `preferred_language_source` only once the backend reports `preferredLanguageSource`.
--
-- Existing rows are NOT changed (language stays as it is); they only get the default marker
-- `default`, so the rule "keep the website language while it was never chosen" applies at their
-- next visit. The column default is added without rewriting any value (nullable text with a
-- constant default is a metadata-only change).

alter table public.dashboard_users
  add column if not exists preferred_language_source text not null default 'default'
  check (preferred_language_source in ('default', 'detected', 'user'));

comment on column public.dashboard_users.preferred_language_source is
  'Where preferred_language came from: default (column default), detected (kh_locale cookie or browser) or user (account settings or the language suggestion card).';

-- Backend follow-up (kmerhosting-supabase, supabase/functions/dashboard-auth):
--  * profileForUser(): return preferredLanguageSource.
--  * /auth/profile/ensure: when creating the profile, set preferred_language from
--    user_metadata.preferred_language or body.preferredLanguage when it is a supported language
--    (else 'en'), and preferred_language_source from the matching *_source value ('detected' or
--    'default'; never 'user').
--  * /account/profile/update: accept preferred_language_source ('user' | 'detected'), validated;
--    a request that sets preferred_language without a source keeps the current source.
