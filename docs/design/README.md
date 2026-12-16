# Archived sample screens

The old Notifications, Confirmation and Admin screens were static design mockups, not working features. Their fake names, inventory and activity must not be presented as live data.

Their source is preserved on the [chore/38-design-mocks branch](https://github.com/blood-connect-team/BloodConnect/tree/chore/38-design-mocks/src/pages), based on commit `86ed3279ba9332a0ecb76439469746e84989f66c`.

The application no longer registers `/notifications`, `/confirmation` or `/admin`. The unused Sidebar with links to unfinished pages was also removed. The real request-success view stays inside EmergencyRequest and the real donor response flow stays on Dashboard.

Reintroduce a page only with its real data, current permissions, Blood Connect branding and the existing shared navigation. Follow-up work: #19/#33 for admin moderation, #51 for the private inbox, and #26/#88 for donor acceptance/directions. Friendly missing-page screens remain #11.
