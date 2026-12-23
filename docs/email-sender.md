# BloodConnect email sender

Supabase Auth SMTP sends login codes. Donor alerts use a separate server-only
Edge Function and private queue. Configuring one does not configure the other.

## Staging setup

1. Apply the reviewed database migration through the repository's staging pipeline.
2. In Supabase Edge Function Secrets, add `BLOOD_GMAIL_USER` with the Gmail
   sender address and `BLOOD_GMAIL_APP_PASSWORD` with its Google App Password.
   Enter these directly in the dashboard. Never put them in the repository or chat.
3. Deploy `send-blood-email` to the intended Supabase project. It requires
   a server service-role bearer key or a fresh signed scheduler wakeup.
4. Connect the trusted staged dispatcher to `queue_new_request_email`.
   Request/response status changes already write queue entries.
5. Test with consenting test accounts, then check queue outcomes. Provider
   acceptance does not guarantee inbox delivery.

The worker uses Nodemailer over TLS on port 465. Supabase Edge Functions
block outgoing connections to port 587. Gmail may block unusual server
sign-ins and has sending limits. Use a dedicated transactional sender and
verified domain before a public launch.

## Automatic wakeups

Queue inserts wake the worker through `pg_net`. Supabase Cron checks once per
minute for missed wakeups and eligible retries. Both remain inactive until
the following Vault values are configured after the staged dispatcher and
quiet hours are integrated.

- `blood_email_project_ref` is the intended Supabase project reference.
- `blood_email_gateway_jwt` is that project's public legacy anon JWT.
- `blood_email_worker_token` is a random 32-byte hex token. Set the identical
  value in Edge Function Secrets as `BLOOD_WORKER_TOKEN`.
- `blood_email_enabled` must be `true` to enable wakeups. Set it last.

Enter secret values through the respective secure dashboards. The dedicated
token may be briefly visible to database administrators in the `pg_net` queue.
The migration removes public queue access. Rotate the token if exposed.

The queue rechecks matching, expiry, email preference and the rolling
three-new-alert cap. An ambiguous SMTP outcome is never retried automatically.
