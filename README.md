# guyhoot

A live quiz for a room full of night owls. The host puts the quiz on a big screen; everyone else joins with a PIN and answers on their phone.

```sh
npm install
npm run dev     # http://localhost:3000
npm test        # game rules
```

## Data

Without configuration everything lives in the browser: open the host screen and `/play/<pin>` in two tabs of the same browser to try it.

With `NEXT_PUBLIC_CONVEX_URL` set, data lives in [Convex](https://convex.dev) and players can join from any device:

```sh
npx convex dev  # signs in, creates the project, writes .env.local
```

- `src/lib/engine.ts`: all game rules, as pure functions used by both backends
- `src/lib/backend/`: `local.ts` and `remote.ts`, with the same exports
- `convex/`: schema and server functions; the server keeps time and removes games after a week

There are no accounts yet. A secret key in the browser owns its quizzes, so clearing site data loses access to them.

On Vercel, set `CONVEX_DEPLOY_KEY` (a production deploy key from the Convex dashboard) for the Production environment. The build then publishes the Convex functions and connects the site to them; see `scripts/vercel-build.mjs`. Without the key, the site runs on browser storage only.
