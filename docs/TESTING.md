# Testing

Run `npm test` for the Node helper tests and the Vitest component suite once. Run `npm run test:components` for the component suite alone. `npm run check` also runs lint and the production build.

Component tests live under `test/components/` and use jsdom with synthetic data. Mock service modules when testing components that call Supabase. Pure helper tests remain next to their source and use `node:test`.

The test harness uses Vitest 4 with Vite 8, React Testing Library 16 with React 19, and jsdom 28 with Node 24. The separate test configuration keeps component discovery away from Node tests.
