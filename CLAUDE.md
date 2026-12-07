# Alpha FC CIMS — frontend

React 18 + Vite 5 SPA (JS-style TSX, most files `// @ts-nocheck`), TanStack Query, axios, Phosphor icons. No test runner.

## Commands
- `npm run dev` — Vite dev server; `/api/*` is proxied to `https://api.alpha.cognilabs.org` (production!). For local checks mock the API (Playwright `page.route`) instead of hitting prod.
- `npm run build` — production build (use `npx vite build --outDir /tmp/x` to check without touching `dist/`).

## Deploy
- Vercel (team `abdurahmons-projects-dc63e451`, GitHub integration — the local `vercel` CLI account has no access). Push to `master` → Production at https://alpha.cognilabs.org; any other branch → Preview only. Ship = PR into `master` + merge (e.g. PR #7). Check: `gh api repos/cognilabs-company/Alfa-FCUI/deployments`.
- Prod OpenAPI: `https://api.alpha.cognilabs.org/openapi.json` (public, GET) — check request schemas there before sending new fields.

## Structure (feature-sliced)
- `src/app` shell/config · `src/pages/<page>` screens · `src/features`, `src/entities` (types + API calls) · `src/shared` (api client, i18n, ui kit, styles) · `src/widgets` layout.
- API helpers: `src/shared/api/*.ts` (`apiFetch`), entity fetchers in `src/entities/*/api`.
- i18n: `useT()` from `@/shared/i18n/lang` (uz | ru). Data (student/group names) is never translated.
- Icons: `Icon.<Name>` from `@/shared/ui/icons`. Selects: `SearchableSelect` from `@/shared/ui/controls`. Dates: `DateInput`.

## Natijalar (`src/pages/performance/`)
- `index.tsx` shell + tabs, `jadval.tsx` list, `detail.tsx` match + timeline + live desk, `form.tsx` create/edit, `players.tsx`, `stats.tsx`, `filters.tsx` (client-side period/group filter), `ui.tsx` shared bits (`CardHead`, `Count`, `Choice`…), `lib.ts` pure helpers, `i18n.ts` (`tr('uz text')` → RU map; add every new string there).
- Match length = `duration_minutes` (1..300, nullable → 90). `lib.matchDuration/storedDuration`; timeline axis = duration (stretched only by later events).
- Live desk (`useLiveSync`): optimistic local state, one request in flight, consecutive state PATCHes merged — never block a click on a request.

## Conventions
- Commit messages: conventional (`fix(performance): …`), end with Co-Authored-By line.
- Every UI value must come from the API; no invented data.

## Open assumptions
- `duration_minutes` exists only in the local backend (not yet in prod, as of 2026-12-07). Prod's pydantic models ignore unknown fields (no 4xx). Compat shim in `lib.storedDuration`: if the key is absent, a finished match's `live_minute` is its length (how 6cf6a97 stored it); the form also writes the length into `live_minute` for finished matches; the live-desk duration control is hidden. Remove the shim once the backend is deployed and data migrated.
