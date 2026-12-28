# Blood Stories editorial workflow

Open Admin → Blood Stories. Pending headlines are collected from the configured WHO, Dawn and NHS England RSS feeds. Admins can review the source, edit the suggested headline and summary, reject a candidate, or feature it. When all six slots are occupied, choose the featured story to replace. Replaced stories are archived and can be featured again. Existing featured stories remain until an admin changes them.

Collection runs daily at 04:00 UTC (09:00 Pakistan time), with up to 20 new relevant URLs per run. Feed availability and relevant coverage determine the actual count. The worker stores headlines and source links, and never automatically publishes or copies article bodies. Image URLs can be added during review after confirming reuse rights. Existing image links are carried forward with unverified rights and should be reviewed.

## Deployment

Apply the reviewed migration through the repository's normal database workflow. Deploy the `collect-blood-stories` Edge Function using the normal Supabase release process. The scheduler reuses the existing `blood_email_gateway_jwt` Vault secret and reads the project reference from its public anon JWT claims. If that gateway has not been configured, follow `docs/email-sender.md` privately for the target environment. The job remains inactive if the gateway is missing or malformed. Never commit secret values. The worker authenticates scheduled requests with a short-lived HMAC using a database-generated private key.

Check the cron job and Edge Function logs after the first scheduled run. A successful run can insert zero stories when no new matching headlines are available. Disable the schedule with the normal reviewed database process if collection must be stopped.
