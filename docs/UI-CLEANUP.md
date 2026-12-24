# Shared UI cleanup

Track the page-by-page work for #40 here. A checked page has had its
existing styles reviewed and its applicable shared components reused.

- [x] Dashboard section cards
- [x] My requests section
- [x] Request success screen
- [x] Shared logo: replaced inline styles with Tailwind classes
- [x] Request form: shared fields, form card and submit button
- [x] Registration: shared fields, form card and submit button
- [x] Login: shared form card and submit button
- [x] Request details: shared cards and buttons
- [x] Landing: shared cards
- [x] Review shared components and dependencies for converted pages

The unused Input component and framer-motion dependency were removed.
The city selector remains shared because it loads supported cities and
handles retry and empty states.
