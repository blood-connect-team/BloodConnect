# ADR 0003 — Email worker scheduling

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-12-23 |
| **Issue** | #31, coordinates with #89 |

## Context

The Gmail worker is deployed to the Supabase project named
`blood-connect-staging`. The private queue migration has not been applied.
GitHub's staging environment permits deployment from the protected main
branch. The repository also deploys the frontend to production on a main push.
The worker needs a trusted scheduler to process queued events after release.

## Options

| Option | Trade-off |
|---|---|
| Supabase Cron with `pg_net` and Vault | Uses the existing platform. Requires restricted database access and a dedicated worker token. |
| External scheduler | Adds another service and another credential to manage. |
| Browser timer | Stops when the browser closes and cannot reliably process work. |

## Proposed decision

Run a Supabase Cron job once per minute. It invokes the Edge Function with a
dedicated random worker token stored in Vault and Edge Function Secrets.
Use the public project JWT for gateway verification and validate the dedicated
token inside the function. Keep the service-role key inside the Edge runtime.
Restrict the SQL scheduling function to the database owner. Never put token
values in migrations, logs, source control or the browser.

The worker must recheck consent, current request state and quotas. Connect
quiet hours and the staged dispatcher before enabling new-request delivery.
Verify the migration and permissions in CI and release through the protected
staging pipeline. Test with consenting accounts before enabling the schedule.

## Consequences

The schedule can run after the app closes. A one-minute schedule adds up to
roughly a minute of scheduling delay, plus provider delays. Stop the job and
rotate the dedicated token if it is exposed. No live schedule is enabled by
this proposal.
