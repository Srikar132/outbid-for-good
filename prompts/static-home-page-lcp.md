# Implementation prompt: Static home page (fix slow first paint)

## 1. Goal
Make `/` statically prerendered (ISR) instead of server-rendered on every request, so the first visit after idle time does not wait for a cold serverless render before first paint.

## 2. Evidence and root cause
- Production LCP on `/` is bimodal: the first load in a session after a gap takes 2.5–4.9 s, and reloads in the same session take 0.6–0.9 s. LCP equals FCP, so the delay is at or before the HTML response.
- Production `/` responds with `cache-control: private, no-store` and `x-vercel-cache: MISS`. `/about` and `/faq` use the same root layout and the same `getLeaderboardData()`, but they are static (`x-vercel-cache: STALE`, TTFB about 0.1 s).
- `/` is dynamic only because `app/page.tsx` reads the `searchParams` prop (`q`, `page`).
- The duplicate `getLeaderboardData()` call (layout plus page) is not the cause. `@sanity/client` sends no abort signal by default, so Next.js request memoization already deduplicates the identical GET requests. Wrapping the function in React `cache()` does not change the observed LCP, so this change does not do that.

## 3. Skills / docs read
- AGENTS.md sections 2, 3, 5, 7, 13.
- `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-search-params.md`: on a prerendered route, `useSearchParams` client-renders the tree up to the nearest `<Suspense>`. The build fails without the boundary.
- `next-sanity` `defineLive` server source: `sanityFetch` tags the result fetch (`revalidate: false`) and `SanityLive` revalidates those tags. The route revalidate is the lowest fetch revalidate (60 s from `getActiveCycle`).

## 4. Code inspected
- `app/page.tsx`, `app/layout.tsx`, `sanity/lib/data.ts`, `sanity/lib/client.ts`, `sanity/lib/live.ts`
- `components/leaderboard/{CategoryTabs,ClaimBand,LeaderboardList}.tsx`, `lib/{filters,pagination,scope}.ts`

## 5. Decisions
- New client module `components/leaderboard/HomeBoard.tsx` with `HomeControls` (CategoryTabs + ClaimBand) and `HomeLeaderboard` (search filter, true ranks, LeaderboardList). Both read `?q` / `?page` with `useSearchParams()`.
- `app/page.tsx` no longer reads `searchParams`. It wraps each client part in `<Suspense>`, and each fallback is the same components with no search and page 1. The prerendered HTML therefore still contains the claim band and the board. `CauseHero` and the cause card stay server-rendered outside the boundaries.
- Rank and claim-floor logic is unchanged: `scoped`, `topAmount` and `todayEntries` are still computed on the server. The client code only applies the display search filter and paging, with the same functions as before.
- Freshness: the page is ISR with a 60 s revalidate, the same as `/about` today, plus `SanityLive` tag revalidation while a visitor has the site open. AGENTS.md section 5 allows "statically revalidated". The server still checks the outbid floor at claim time (`app/donate/actions.ts`, not changed).
- `/today` and `/category/[slug]` keep the same dynamic `searchParams` pattern. They are out of scope.

## 6. Files
- `app/page.tsx` (changed)
- `components/leaderboard/HomeBoard.tsx` (new)
- `components/leaderboard/LeaderboardList.tsx` (comment reference only)

## 7. Security
- No change to payment, webhook, Sanity write, or token code. No new data reaches the browser that was not already in the RSC payload or a public Sanity read.

## 8. Acceptance criteria
- `next build` lists `/` as `○ (Static)` with `Revalidate 1m`.
- `/` HTML contains the claim band and the board. `/?q=<name>` shows only matching donors with their true board rank. `/?page=2` shows page 2. Category tabs keep `?q`.
- No hydration errors in the console.

## 9. Checks and manual test steps
1. `npx tsc --noEmit` and `npm run lint`.
2. `npm run build`, then confirm `/` is static in the route table.
3. `npm run start`, open `/` on a mobile viewport, and confirm the board renders.
4. Open `/?q=<donor name>` and confirm that only that donor shows, with the true rank.
5. With `NEXT_PUBLIC_MOCK_LEADERBOARD=1 npm run dev`, open `/?page=2` and `/?page=3&q=a` and confirm the paging.
6. After deploy, compare home LCP in PostHog web vitals for first loads in a session.
