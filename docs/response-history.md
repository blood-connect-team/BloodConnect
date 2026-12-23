# Donor response history (#37)

`/dashboard/history` shows the signed-in donor's own response/request summary. The screen calls `getMyResponseHistory()` in `src/services/requests.js`, which calls the `get_my_response_history()` SQL function. The database derives the donor from `auth.uid()`; no client-supplied user ID is accepted. Only `authenticated` can execute the function, and it never returns another donor's rows.

## Returned fields

- `response_id`
- `request_id` (null when the request was removed)
- `responded_at` (when the donor first answered)
- `response_status` (current response state: `accepted` or `withdrawn`; `donated` exists in the enum but donors cannot set it)
- `request_status` (`active`, `fulfilled`, `cancelled`, `expired` or `removed`; elapsed active requests are reported as `expired`)
- `hospital_name`, `city`, `blood_group` (null when the request was removed)

Never returned: contacts or phone numbers, requester name, notes, patient reference, hospital address/coordinates, notification text or request snapshots.

## Removed requests and deletion

`request_responses.request_id` is nullable with `ON DELETE SET NULL`. Deleting a request (admin deletion, requester account deletion or future cleanup) keeps the donor's own response row but clears its link to the request; the UI shows the **Request removed** fallback with "No longer available" for city and group, and no per-row dashboard/contact link. The response guard permits only this foreign-key clearing step; donors still cannot write `request_id`, assert `donated`, or bypass acceptance checks.

Deleting a donor account still cascades to their responses. Notifications reference requests with `ON DELETE SET NULL` and contain no request text or requester identity.

## Contacts and donation confirmation

The history page never displays phone numbers or contact controls for withdrawn, final, expired or removed requests. An active accepted response can link to `/dashboard`, where the existing `get_request_contacts()` rules still require an active, unexpired request and an accepted pair.

`response_status` is the donor's own response. The history makes no claim that acceptance equals a confirmed donation or medical eligibility; the separate requester-confirmation feature (#55) can add its own fields and controls without changing matching or eligibility here.
