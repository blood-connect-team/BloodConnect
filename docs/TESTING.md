# Testing

Run `npm test` for the Node helper tests and the Vitest component suite once. Run `npm run test:components` for the component suite alone. `npm run check` also runs lint and the production build.

Component tests live under `test/components/` and use jsdom with synthetic data. Mock service modules when testing components that call Supabase. Pure helper tests remain next to their source and use `node:test`.

The test harness uses Vitest 4 with Vite 8, React Testing Library 16 with React 19, and jsdom 28 with Node 24. The separate test configuration keeps component discovery away from Node tests.

# Request challenge setup

The request form needs a public Turnstile site key in `VITE_TURNSTILE_SITE_KEY`. The server-side `create-blood-request` Edge Function needs `TURNSTILE_SECRET_KEY`; keep that value in Supabase Edge Function secrets and never in a `VITE_*` variable. Requests fail closed until both are configured.

For local tests, use Cloudflare's documented Turnstile test sitekey and test secret in local-only environment settings. Do not use those keys in previews or production because they always pass. Configure a real widget and allowed hostnames before enabling the request flow in a deployed environment.
