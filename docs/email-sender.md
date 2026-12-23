# BloodConnect email sender

Supabase Auth SMTP sends login codes. Donor alerts use a separate server-only
Edge Function and private queue. Configuring one does not configure the other.

## Staging setup

1. Apply the reviewed database migration through the repository's staging pipeline.
2. In Supabase Edge Function Secrets, add `BLOOD_GMAIL_USER` with the Gmail
   sender address and `BLOOD_GMAIL_APP_PASSWORD` with its Google App Password.
   Enter these directly in the dashboard. Never put them in the repository or chat.
3. Deploy `send-blood-email` to the intended Supabase project. It requires
   the server service-role bearer key and refuses requests without it.
4. Connect the trusted staged dispatcher to `queue_new_request_email` and invoke
   the worker from a trusted scheduler. Request/response status changes already
   write queue entries. No scheduler is enabled by this change.
5. Test with consenting test accounts, then check queue outcomes. Provider
   acceptance does not guarantee inbox delivery.

The worker uses Nodemailer over TLS on port 465. Supabase Edge Functions
block outgoing connections to port 587. Gmail may block unusual server
sign-ins and has sending limits. Use a dedicated transactional sender and
verified domain before a public launch.

The queue rechecks matching, expiry, email preference and the rolling
three-new-alert cap. Quiet-hour preferences and staged dispatch integration
must be connected before enabling automated new-request emails. An ambiguous
SMTP outcome is never retried automatically.
