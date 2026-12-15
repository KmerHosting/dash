# Email templates (paste-ready)

Square container, solid brand-blue top bar (`#1A73E8`), no gradient. Buttons keep their 6px corners.

These files are **not deployed from this repo**. Supabase Auth templates and the Edge Function layout still live in the original `dash` repo and in the Supabase project.

| File | Where it goes |
| --- | --- |
| `supabase-auth/confirmation.html` | Supabase → Authentication → Emails → Confirm signup |
| `supabase-auth/invite.html` | Invite user |
| `supabase-auth/magic_link.html` | Magic link |
| `supabase-auth/email_change.html` | Change email address |
| `supabase-auth/recovery.html` | Reset password |
| `supabase-auth/reauthentication.html` | Reauthentication |
| `supabase-auth/notification-shell.html` | Security notifications (shared shell) |
| `email-layout.patch` | `supabase/functions/_shared/email-layout.ts` (Edge Function emails) |

The year in the footer is set to 2026 (the original workflow replaces `@@YEAR@@`).
Subjects are unchanged (`supabase-auth/subjects.json`).
