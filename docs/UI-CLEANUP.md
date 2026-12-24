# Shared UI cleanup

Track the page-by-page work for #40 here. A checked page has had its
existing styles reviewed and its applicable shared components reused.

- [x] Dashboard section cards
- [x] My requests section
- [x] Request success screen
- [x] Shared logo: replaced inline styles with Tailwind classes
- [ ] Request form: review shared field and button patterns
- [ ] Registration: review shared field and button patterns
- [x] Login: shared form card and submit button
- [x] Request details: shared cards and buttons
- [x] Landing: shared cards
- [ ] Review remaining components and dependencies after each conversion

The unused Input component and framer-motion dependency were removed.
The city selector remains shared because it loads supported cities and
handles retry and empty states.
