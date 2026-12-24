# Development data & auth modes

BloodConnect supports three distinct modes for development and verification:

| Mode | How to enable | Backend / network | When to use |
|---|---|---|---|
| **Mock mode** | `VITE_DATA_SOURCE=mock` in `.env.local` with `npm run dev` | None (in-memory synthetic store, zero Supabase/email/network calls) | UI and form work across donor, requester, empty, and error states without Docker or Supabase |
| **Local Supabase + Mailpit** | `npx supabase start` + `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` in `.env.local` | Local Postgres, Auth, RLS, pgTAP, and Mailpit (`http://127.0.0.1:55324`) | Testing real RLS policies, migrations, email login links, and pgTAP tests |
| **Preview dev login** | `VITE_ENABLE_DEV_LOGIN=true` on Cloudflare Pages previews | Staging Supabase project | Smoke-testing PR previews without spending staging's email quota |

## Production safety & `AGENTS.md` exception

- `isMockModeEnabled()` in `src/lib/dataSource.js` requires **both** `import.meta.env.DEV === true` and `VITE_DATA_SOURCE === 'mock'`. Production builds (`vite build`) always ignore `VITE_DATA_SOURCE=mock` and never accept mock sessions.
- When mock mode is active, `MockModeBanner` displays a persistent **DEV MOCK MODE** banner with account (`Donor` / `Requester` / `Signed out`) and scenario (`Success` / `Empty` / `Error`) controls.
- This is the approved development-only exception to the `AGENTS.md` §5 *"No fake data in the UI"* rule. Production builds never render synthetic fixtures.
