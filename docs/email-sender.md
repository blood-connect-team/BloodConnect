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
minute for missed wakeups and eligible retries. The staged dispatcher also runs
each minute. Apply migrations and deploy the current worker before setup.

The current migrations keep a generated signing token in the private worker
table. The Edge runtime reads it through a service-only RPC. No separate
`BLOOD_WORKER_TOKEN`, project-ref or enabled Vault setting is needed.

Configure `blood_email_gateway_jwt` through the protected runtime:

```powershell
./scripts/configure-email-gateway.ps1 -ProjectRef <project-reference>
```

Run from an authorized Supabase CLI session. The script captures keys in memory,
sends the public legacy anon JWT on Authorization and the modern private server
key on apikey, and calls the service-only setup route. It prints no credentials.
The database validates the public JWT's role and project before storing it.
Gateway JWT verification remains enabled; scheduled requests additionally need
a fresh signed wakeup. Public and signed-in-user keys cannot configure it.

After key migration, deprecated runtime variables may contain modern keys.
Using a legacy service JWT against a runtime modern secret causes worker 401.
Using a publishable key where the setup RPC needs a legacy public JWT causes
configuration failure. Deploy the current source and rerun the setup script.

Use `docs/email-gateway-diagnostics.sql` with a read-only CLI database query to
check job and HTTP status without retrieving Vault values, request headers or
recipient details. A successful cron run alone does not prove email delivery:
verify the private queue outcome and the approved recipient's inbox separately.

The queue rechecks matching, expiry, email preference and the rolling
three-new-alert cap. An ambiguous SMTP outcome is never retried automatically.

Push and email are independent channels. If the push worker fails, the response
records `push.status = worker_failed` and still attempts the email queue. This
marker is a channel failure, not a per-message acceptance count. Provider errors
and private device endpoints are not returned. Leased push jobs retain their
existing timeout/reconciliation behavior; emails keep their own recorded results.

## Verification record for the initial Gmail pilot (#31)

Gmail SMTP is the approved initial provider; the older provider-deferred ticket
text is superseded for this pilot. The automatic synthetic test under #135
recorded provider acceptance without manually invoking the worker, and the
approved inbox owner separately confirmed receipt. This is evidence for the
initial route, not a guarantee of future delivery or public-beta readiness.

The integrated policy is covered by database tests for email reservations,
concurrent quota claims, quiet hours, retry identity, dispatch timing/targets,
inbox isolation, request updates and deletion delivery. JavaScript tests cover
the SMTP adapter outcomes, safe templates and push-failure independence.
The browser calls only user-scoped app services; sending credentials, recipient
addresses and privileged outbox claims remain on the backend.

Gmail applies its own account sending allowance and can reject or delay mail.
Explicit temporary SMTP rejection may be retried once; ambiguous delivery is
not retried. Review a domain-backed sender and provider retention before a
larger launch. Gmail cannot recall mail already accepted or delivered.

Account deletion keeps generic cancellation/expiry/withdrawal deliveries for
remaining recipients. These notices contain only the status and a dashboard
link, without the deleted request's hospital, group, contact or patient reference.
Donor email opt-out and quiet hours still apply; status notices do not consume
the new-request cap. Push still requires a surviving device subscription.
Account deletion and contact revocation commit independently of delivery results.

Deployment order for migration `20261227010000_deletion_status_delivery`:
deploy the updated `send-blood-email` function first (the renderer accepts both
existing events and generic deletion events), then apply the migration.
This avoids old workers rejecting the new generic event format.
