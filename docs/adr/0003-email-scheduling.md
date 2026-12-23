# ADR 0003 — Email worker scheduling

| | |
|---|---|
| **Status** | Accepted |
| **Date** | 2026-12-23 |
| **Issue** | #31, coordinates with #89 |

## Context

The Gmail worker is deployed to blood-connect-staging. The private queue
migration has not been applied. The protected staging pipeline accepts main
only, and a main push also deploys the production frontend.

## Options

| Option | Trade-off |
|---|---|
| Immediate webhook and Supabase Cron | Fast wakeups with a durable periodic backup. Uses pg_net, pg_cron and Vault. |
| External scheduler | Adds another service and credential. |
| Browser timer | Stops when the app closes. |

## Decision

Wake the worker after queue insertion. Run Supabase Cron once per minute to
recover missed wakeups and retry eligible failures. Both invoke the Edge
Function with a short-lived HMAC signature. Store the signing token in Vault
and Edge Function Secrets. Use the public project JWT for gateway verification
and verify the signature inside the function. Keep the service-role key inside
the Edge runtime.

The pg_net queue contains a short-lived signature, never the reusable token.
Vault supplies
blood_email_project_ref, blood_email_gateway_jwt, blood_email_worker_token
and the explicit blood_email_enabled flag. The worker token is a random
32-byte hex value also stored as BLOOD_WORKER_TOKEN in Edge Function Secrets.
The gateway JWT is the project's public legacy anon JWT. Missing values leave
sending disabled.

## Consequences

The worker must recheck consent, current request state and quotas. Connect
quiet hours and the staged dispatcher before enabling new-request delivery.
Verify permissions in CI and release through the protected staging pipeline.
Test with consenting accounts before enabling sending. Stop the job and rotate
the dedicated token if exposed.
