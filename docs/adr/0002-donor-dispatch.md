# ADR 0002 — Staged donor alert dispatch

| | |
|---|---|
| **Status** | Proposed |
| **Issue** | #89 |

## Context

The agreed rules expand from 5 km to 10 km, 20 km and the rest of Karachi. Within each area, never-donated donors come first, followed by known donation dates from oldest to newest, then unknown history. A contacted group waits 60 seconds after the first provider acceptance. Active acceptances pause new alerts at the requested unit count. Withdrawal can resume the search while the request remains active.

The app currently has confirmed hospital coordinates and donor area text. It does not yet store confirmed approximate donor coordinates or run a durable alert sender.

## Options

| Option | Trade-off |
|---|---|
| Browser timers | Simple, but stop when the browser closes and can duplicate sends. |
| Durable Supabase state and a scheduled server worker | Can resume after restarts and coordinate concurrent workers. Requires private tables, access tests and a worker deployment decision. |

## Proposed decision

Use a pure planning engine with an injected clock and delivery results. Persist the cursor, first provider acceptance time and per-request/donor job identity in private server-controlled storage. A worker must atomically reserve jobs and recheck request status, consent, quotas and active acceptances before sending. Use a unique request/donor/channel key and bounded retries. Provider acceptance does not prove delivery.

Store only approximate, donor-confirmed area coordinates, never live or home location. Use a free manual pin entry first and confirm feasibility with synthetic data. Unknown donor distances may enter only the final Karachi stage. A missing hospital pin blocks proactive dispatch and leaves the request visible in the app.

New tables must deny browser access by default with RLS and explicit grants. Add pgTAP tests and security review before deployment. The email provider and scheduler deployment mechanism remain open until verified within free limits. No live sends are enabled by this proposal.

## Consequences

The engine can be tested with synthetic candidates before a provider exists. The worker, private storage, location capture, quota checks and real delivery still require separate reviewed implementation slices. Existing dashboard visibility remains independent of dispatch priority.
