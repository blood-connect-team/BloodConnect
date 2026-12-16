# Blood request form and My Requests (#25)

A signed-in user with a verified email and a completed basic profile can request blood. A donor profile is optional.

Required fields: hospital (2–120 characters after trimming), supported city, explicit blood group and urgency, normalized contact phone, and 1–10 whole units (default 1). Urgency is Critical, High or Normal. There is no urgency default, in either the form or database.

Optional fields: hospital address/directions (250 characters), future needed-by time, owner-only reference (60 characters), and notes for donors (500 characters). Notes must not include patient medical details or contact numbers. The form converts the local needed-by input to an absolute timestamp. Initial expiry is the earlier of 48 hours and the supplied deadline.

## Hospital pin

The free initial input is a manually copied latitude/longitude pair. Both coordinates must be valid and the requester must explicitly confirm the destination. Editing either coordinate clears confirmation. Leaving the entire pin blank is valid; a partial or unconfirmed pin is rejected.

The Check hospital pin action opens a [Google Maps URL](https://developers.google.com/maps/documentation/urls/get-started), which requires no API key or billing account. It sends only the supplied hospital coordinates when clicked. No embedded map, geocoding API, donor position or live tracking is used.

Stored fields: hospital_latitude, hospital_longitude, hospital_pin_confirmed. The location is self-reported: the app checks coordinate ranges and confirmation, not that the point is a medically verified hospital or inside a city boundary. #88 can reuse these fields for accepted-donor directions; #89 still owns location matching and dispatch.

## Owner navigation and privacy

- /dashboard/requests lists only the current user's requests, without private reference/contact fields in list payloads.
- /dashboard/requests/:requestId loads one request with both owner and request-ID filters. Invalid, absent or other-owner IDs do not reveal request details.
- Private request rows are owner-only through RLS, including against unrelated admins. Future moderation (#33) needs a separate minimal view, without owner-only references.
- The matching-donor RPC retains its existing restricted projection. This change does not publish a donor directory or send alerts.

Response/contact hardening remains #26; fulfillment, extension and final-state enforcement remain #27; wider request editing remains #52. Acceptance is not a confirmed donation.
