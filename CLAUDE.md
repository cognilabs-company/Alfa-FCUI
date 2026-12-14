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
- Match model (owner-confirmed 2026-12-09): an external match is always ONE of our groups vs an outside opponent — two groups never combine into one side; an internal match is exactly two of our groups against each other. No other match type is needed.
- Match-type filter ("O‘yin turi", index.tsx `matchType`: ext default | int | all) applies to the header, Jadval, O‘yinchilar and Statistika. `lib.typedSummary`: group picked → its record (internal oriented to it); internal + all groups → no W/D/L / win % / clean sheets (`noRecord`, shows matches + total goals); all types + all groups → record from external only (`internalLeftOut`). Lineup roster = `GET /coach/groups/{id}/roster` (id + name only, may include inactive / ended-contract students) narrowed in `getGroupRoster` by `GET /groups/{id}/students` (status 'active' — the group card's count); no access / empty / unrelated answer → roster unchanged. A new match form preselects a group only from the Guruh filter or when the user has exactly one group. O‘yinchilar ranking hides players with no games, goals or assists.
- Match length = `duration_minutes` (1..300, nullable → 90). `lib.matchDuration/storedDuration`; timeline axis = duration (stretched only by later events).
- Goal rules (form `goalProblem` + live desk): scorer/assist never "O‘ynamadi"; a bench ("Zaxira") player only after a substitution row (picking one asks and adds the row; sub minute ≤ goal minute; a starter subbed off can't score later); assist = same team, not the scorer; a side's credited goals ≤ its score (always blocks, as the backend does; live "−" stops there). Own goals: goal `kind` = goal | own_goal | opponent_own_goal (`lib.creditGroup/goalLabel`, never a player's goal in stats); UI enabled only when the API supports it (`getOwnGoalSupport` reads /openapi.json `MatchGoalInput.kind`). Unmarked players (no lineup status) are greyed out in scorer/assist selects (`SearchableSelect` option `{disabled, hint}`); a goal row whose scorer/assist becomes unmarked or "O‘ynamadi" turns red and blocks the save.
- Substitution rules (form `subProblems()`, replayed by minute; rows without a minute keep their place): out must be on the pitch, in must be "Zaxira" and not on it, same team, no re-entry (open question), incomplete rows block; bad rows red at once; select options are time-aware (`pitchBefore(uid)` replays the other rows in minute order): "Chiqdi" only players on the pitch at that moment, "Kirdi" only bench players not on it and not brought on in another row — others greyed with the reason ("allaqachon 10’ da kirgan", "Hali maydonga kirmagan", "10’ da chiqqan"). Live desk: `pendingSubs` keeps pick lists right before the refetch; bringing on an "O‘ynamadi"/unmarked player sets them to 'sub'. Backend enforces the same rules since 2026-12-09 (S1–S10 in coach.py: same team, out on pitch, in from bench, no re-entry, minute 0–300, minute order; external = one group, internal = exactly two); its `Substitution N: …` / `Player N is not in this match's group` texts are mapped in api-errors.ts. Open: how the backend orders subs with a null minute (frontend keeps them after the previous row).
- Lineup accordion (form `SostavBlock` + `accProps`): one collapsible block per group (summary chips incl. unmarked count, chevron, aria-expanded, grid-rows animation, `inert` when closed); default open for a new match, for a saved one only where someone has no saved status; state in localStorage `nt-sost-open:<season>:<id|new>`; a group with a player-status problem is forced open; error dialog "Tarkibda" → `revealPlayer` opens the group and flashes the card; "Hammasini yig‘ish/yoyish" in the Tarkib card head.
- Form rosters = group roster + players the saved match already has for that group (`withSaved`, so students who left stay editable); `sideOf` gives a student on both rosters one side only; payload `participations` only for the current group(s); save waits for rosters to load. Internal-match sub options carry the team name.
- `shared/lib/version-check.tsx` (`NewVersionBar` in App.tsx): prod only — polls `/` (no-store) every 3 min + on focus, compares the `assets/index-*.js` entry, shows a reload bar.
- Save-blocking problems (`saveProblems()` in form.tsx → `{msg, at, fix}`) open a centred "Saqlab bo‘lmadi" dialog (also for server 4xx) with "Hisobni N ga moslash" / "Gollarni ko‘rish"; `reveal(at)` scrolls (block start + scroll-margin) and flashes `.nt-flash`. After the first failed save the bottom bar shows "⚠ N ta xato — ko‘rish" and a count on the save button.
- Form drafts: localStorage `nt-match-draft:<season>:<id|new>` (+ `base` = server snapshot); a reload with a draft reopens the form; saved/"Bekor" drops it; a draft older than the server data (`updated_at`, else snapshot compare) asks before restoring.
- Local UI checks: mock-API Playwright harness in `~/.cache/alfa-nt-harness/` (`harness.py`, `cards.py`, `flows.py`; vite on :5191).
- Live desk (`useLiveSync`): optimistic local state, one request in flight, consecutive state PATCHes merged — never block a click on a request.

## O‘quvchini muzlatish (freeze)
- `src/pages/students/freeze.tsx` (`FreezeBadge`, `FreezeModal`, `FreezePanel`, end modal), `src/shared/lib/freeze.ts` (`useFreezeSupport` = OpenAPI has `/students/{student_id}/freezes`, `isFrozenOn(student, date)`), API in `shared/api/students.ts`. Whole UI hidden until the backend ships it. Contract + billing rules: `docs/BACKEND_TALABLAR.md` (one spec for all pending backend work).
- End = `resume_date` (first active day; backend stores end_date = resume − 1). Frozen students are left out of attendance (session date; already-marked stay), Natijalar lineups (`useGroupRosterQuery(..., onDate)` → `rosterNotFrozen` by match date; saved players stay) and the group card's fallback active count. Frontend never computes money.
- Harness: `freeze.py` (FREEZE=0 → hidden), `frozen_roster.py`.

## Conventions
- Commit messages: conventional (`fix(performance): …`), end with Co-Authored-By line.
- Every UI value must come from the API; no invented data.

## Open assumptions
- Freeze backend is NOT in prod (2026-12-14): spec in `docs/BACKEND_TALABLAR.md` §1; partial months billed per day (proposal, awaiting backend/owner).
- Own goals + goal validation are live in the backend since 2026-12-09 (migration 20261209_01): `MatchGoalInput.kind` ('goal' default|'own_goal'|'opponent_own_goal'), nullable `student_id`, `group_id` for opponent_own_goal; GoalRead always returns `kind`; `MatchRead.updated_at`. Backend rejects the same goal rules as the form (incl. goals > score, always) with English `detail` strings mapped in `src/shared/i18n/api-errors.ts` ("Goal N: …", "Score home/away …", "Substitution N: …"). Exact backend wording was not visible to us — patterns follow the handoff proposal; unknown "Goal N: …" texts fall back to a generic prefix.
- `duration_minutes` is live in prod since 2026-12-07 (backend confirmed: always returned, `null` on PUT = clear, accepted by PATCH /state, finished matches backfilled from `live_minute`). The legacy shim (key absent → `live_minute` is the length; form copies the length into `live_minute`; live ±5 hidden) stays only as a fallback for an older backend — safe to delete later.
