# ADR 0004 — Donor alert preferences, quiet hours, and email unsubscribe

| | |
|---|---|
| **Status** | Accepted |
| **Date** | 2026-12-25 |
| **Issue** | #35, coordinates with #31, #51, #56, #57 |

## Context

`public.donors` has `notify_email` (boolean, default `true`) and `notify_whatsapp` (boolean, default `false`), and `blood_mail_private.alerts` queues and claims email alerts server-side. We need:

1. Optional donor quiet hours (default off, `Asia/Karachi` timezone) that pause non-critical alerts without affecting dashboard matching, private inbox entries, or accepted-request contact consent.
2. A clear v1 preference contract for requester-only accounts (users without a `public.donors` row).
3. A one-click email unsubscribe link that works without login and only affects its recipient.

## Decision

- **Donor quiet hours:** Add `quiet_hours_enabled` (boolean, default `false`), `quiet_hours_start` (time, default `'22:00'`), and `quiet_hours_end` (time, default `'07:00'`) to `public.donors`, with `quiet_hours_start <> quiet_hours_end`.
- **Quiet-hours enforcement:** `public.claim_blood_email(uuid)` evaluates the current time in `'Asia/Karachi'` (`(now() at time zone 'Asia/Karachi')::time`), supporting both same-day (`start < end`) and overnight (`start > end`) windows. Critical `new_request` alerts skip quiet hours (but never email opt-out or the 24-hour cap). Non-critical `new_request` alerts and status updates respect quiet hours and record `status = 'skipped'`, `reason = 'quiet_hours'`.
- **Requester-only accounts (v1):** No parallel requester preference columns are added. Requester-only accounts (no `public.donors` row) do not receive email alerts in v1 (`claim_blood_email` skips with `reason = 'preference'`); their status events remain available in the dashboard / private inbox.
- **Unsubscribe tokens:** Store a private random `uuid` token per `recipient_id` in `blood_mail_private.unsubscribe_tokens` (RLS enabled, no browser grants). `claim_blood_email` creates/fetches the token and passes `unsubscribeToken` to the trusted email worker, which includes `https://blood-connect-65z.pages.dev/unsubscribe?token=<uuid>`. `public.unsubscribe_from_email_alerts(p_token uuid)` (`security definer`, granted to `anon` and `authenticated`) sets `notify_email = false` only for the matching recipient and returns `true`, or returns `false` for unknown/tampered tokens.

## Consequences

- `notify_email` and quiet hours never alter `available`, `request_responses`, or dashboard matching visibility.
- Tampered, unknown, or other-user unsubscribe tokens cannot affect another account.
- Future requester email preferences (if added post-v1) will require a separate reviewed migration.
