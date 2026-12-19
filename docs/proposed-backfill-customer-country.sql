-- PROPOSED backfill for KmerHosting/dash-rust#11. NOT applied. Review, then run by hand against
-- the Supabase project (it belongs in the supabase repo's migrations once approved).
--
-- Target definition (matches the web code in this PR):
--   dashboard_users.country       ISO 3166-1 alpha-2 code, upper case (CM)
--   dashboard_users.country_code  phone calling code, digits only, no "+" or leading zeros (237)
--
-- Step 1 is read-only: it shows what step 2 would change and which rows need manual review.
-- Step 2 writes, inside a transaction, and only touches rows it can resolve with certainty.
-- Existing values are never overwritten with a guess: contradictions are listed, not changed.

-- ---------------------------------------------------------------------------------------------
-- Lookup used by both steps. Labels seen in production (English and French) map to ISO codes.
-- Extend this list from the step 1 output before running step 2: any label it cannot map
-- appears in the "unmapped" report.
-- ---------------------------------------------------------------------------------------------
create temporary table _country_labels (label text primary key, iso text not null);
insert into _country_labels (label, iso) values
  ('cameroon', 'CM'), ('cameroun', 'CM'), ('china', 'CN'), ('chine', 'CN'),
  ('vietnam', 'VN'), ('viet nam', 'VN'), ('yemen', 'YE'), ('yémen', 'YE'),
  ('bangladesh', 'BD'), ('pakistan', 'PK'), ('united states', 'US'), ('états-unis', 'US'),
  ('india', 'IN'), ('inde', 'IN'), ('nigeria', 'NG'), ('france', 'FR'), ('germany', 'DE'),
  ('allemagne', 'DE'), ('netherlands', 'NL'), ('pays-bas', 'NL'), ('turkey', 'TR'),
  ('indonesia', 'ID'), ('iran', 'IR');

-- Calling codes that identify exactly one country (shared codes such as 1, 7, 44 are left out
-- on purpose: they cannot decide a country).
create temporary table _unique_calling_codes (code text primary key, iso text not null);
insert into _unique_calling_codes (code, iso) values
  ('237', 'CM'), ('880', 'BD'), ('92', 'PK'), ('91', 'IN'), ('234', 'NG'), ('33', 'FR'),
  ('49', 'DE'), ('31', 'NL'), ('90', 'TR'), ('62', 'ID'), ('98', 'IR'), ('86', 'CN'),
  ('84', 'VN'), ('967', 'YE');

-- Normalised view of every account (digits-only code, resolved ISO country).
create temporary view _country_review as
select
  u.id,
  u.country                                   as country_before,
  u.country_code                              as code_before,
  nullif(regexp_replace(coalesce(u.country_code, ''), '\D', '', 'g'), '')  as digits,
  case
    when u.country ~ '^[A-Za-z]{2}$' then upper(u.country)
    else (select l.iso from _country_labels l where l.label = lower(btrim(u.country)))
  end                                         as iso_from_country
from public.dashboard_users u;

-- ---------------------------------------------------------------------------------------------
-- STEP 1 (read only): reports
-- ---------------------------------------------------------------------------------------------
-- a) country values that cannot be mapped yet (add them to _country_labels)
select country_before, count(*) from _country_review
 where country_before is not null and btrim(country_before) <> '' and iso_from_country is null
 group by 1 order by 2 desc;

-- b) calling codes that are not a known code after normalisation (invalid, e.g. 607) or that are
--    ISO values typed in the calling code field (CM, CN)
select code_before, count(*) from _country_review
 where code_before is not null and btrim(code_before) <> ''
   and (digits is null or code_before ~ '[A-Za-z]')
 group by 1 order by 2 desc;

-- c) contradictions: the calling code points to one country, the country field says another.
--    These are NOT changed by step 2. Review them by hand.
select r.id, r.country_before, r.code_before, c.iso as country_implied_by_code
  from _country_review r
  join _unique_calling_codes c on c.code = ltrim(r.digits, '0')
 where r.iso_from_country is not null and r.iso_from_country <> c.iso;

-- ---------------------------------------------------------------------------------------------
-- STEP 2 (writes). Run only after reviewing step 1.
-- ---------------------------------------------------------------------------------------------
begin;

-- 2a) country: label or ISO text -> upper-case ISO code
update public.dashboard_users u
   set country = r.iso_from_country
  from _country_review r
 where r.id = u.id
   and r.iso_from_country is not null
   and u.country is distinct from r.iso_from_country;

-- 2b) country_code that was typed as an ISO code (CM, CN): move it to country when country is
--     empty, and clear the calling code (the phone prefix can then be derived from the country)
update public.dashboard_users u
   set country = coalesce(nullif(btrim(u.country), ''), upper(u.country_code)),
       country_code = null
 where u.country_code ~ '^[A-Za-z]{2}$';

-- 2c) country_code: digits only, no leading zeros ("+237", "0237", "092" -> "237", "92")
update public.dashboard_users u
   set country_code = ltrim(regexp_replace(u.country_code, '\D', '', 'g'), '0')
 where u.country_code ~ '[^0-9]' or u.country_code ~ '^0';

-- 2d) accounts with a calling code that identifies exactly one country but no country at all
update public.dashboard_users u
   set country = c.iso
  from _unique_calling_codes c
 where c.code = u.country_code
   and (u.country is null or btrim(u.country) = '');

commit;

-- After the web release is live for a while, and step 1 (a) and (c) are clean, add the guard:
--   alter table public.dashboard_users
--     add constraint dashboard_users_country_iso_check
--     check (country is null or country ~ '^[A-Z]{2}$') not valid;
--   alter table public.dashboard_users validate constraint dashboard_users_country_iso_check;
--
-- Out of scope here, but they depend on the same definition:
--  * dashboard_sync_domain_profile copies country_code to public.domain_users and registrar
--    contacts use it as the phone prefix. Digits-only is what registrars expect; check the trigger
--    still reads country (ISO) correctly before running step 2c.
--  * KmerHosting/lxc-hosting-rust server/src/routes/auth.rs:120 must stop using countryCode as a
--    fallback for yts_users.country, then yts_users.country gets the same cleanup.
