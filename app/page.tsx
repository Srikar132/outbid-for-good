import { Suspense } from "react";
import { CategoryTabs } from "@/components/leaderboard/CategoryTabs";
import { CauseHero } from "@/components/leaderboard/CauseHero";
import { ClaimBand } from "@/components/leaderboard/ClaimBand";
import { HomeControls, HomeLeaderboard } from "@/components/leaderboard/HomeBoard";
import { LeaderboardList } from "@/components/leaderboard/LeaderboardList";
import { CauseCard } from "@/components/ui/Card";
import { getLeaderboardData } from "@/sanity/lib/data";
import { filterEntries, scopeTopAmount } from "@/lib/filters";
import { mockEntries, isMockLeaderboardEnabled } from "@/lib/mock-entries";
import { Scope, viewToggleHref } from "@/lib/scope";

const FALLBACK_CAUSE_TITLE = "This cause is being set up";
const FALLBACK_CAUSE_BLURB =
  "Site configuration hasn't been published in Sanity Studio yet.";
const FALLBACK_MIN_INCREMENT = 0;

// No `searchParams` here on purpose: reading it makes `/` render dynamically
// on every request, and a cold serverless render is what delayed the first
// paint. ?q and ?page are read client-side in HomeBoard.tsx instead.
export default async function Home() {
  const { siteConfig, categories, entries: liveEntries } = await getLeaderboardData();

  // Dev-only fixture swap — see lib/mock-entries.ts. Never active in a
  // production build, and never written back to Sanity.
  const entries = isMockLeaderboardEnabled() ? mockEntries(categories) : liveEntries;

  const scope: Scope = {};
  const minimumIncrement = siteConfig?.minimumIncrement ?? FALLBACK_MIN_INCREMENT;

  // The scope-filtered list is the board itself — it fixes both the claim
  // floor and every donor's true rank.
  const scoped = filterEntries(entries, scope);
  const topAmount = scopeTopAmount(scoped);

  // Last 24h, ranked by amount — an independent list from the podium above it.
  const todayEntries = filterEntries(entries, { today: true });

  // The fallbacks are the board with no search and page 1, which is what the
  // prerendered HTML shows before HomeBoard reads the URL.
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 pb-16 pt-6 sm:px-8">
      <Suspense
        fallback={
          <>
            <CategoryTabs categories={categories} scope={scope} />
            <ClaimBand
              key="all-all-time"
              scope={scope}
              scopeTopAmount={topAmount}
              minimumIncrement={minimumIncrement}
              categories={categories}
            />
          </>
        }
      >
        <HomeControls
          categories={categories}
          scopeTopAmount={topAmount}
          minimumIncrement={minimumIncrement}
        />
      </Suspense>

      <CauseHero siteConfig={siteConfig} />

      <Suspense
        fallback={
          <LeaderboardList
            entries={scoped}
            page={1}
            scope={scope}
            todayEntries={todayEntries}
            todayHref={viewToggleHref("today", scope)}
          />
        }
      >
        <HomeLeaderboard scoped={scoped} todayEntries={todayEntries} />
      </Suspense>

      <section id="cause" className="scroll-mt-20 pt-6">
        <CauseCard
          title={siteConfig?.causeTitle ?? FALLBACK_CAUSE_TITLE}
          description={siteConfig?.causeBlurb ?? FALLBACK_CAUSE_BLURB}
        />
        {siteConfig?.fundMessage && (
          <p className="text-small mt-4 text-center text-neutral-500">
            {siteConfig.fundMessage}
          </p>
        )}
      </section>
    </main>
  );
}
