"use client";

import { useSearchParams } from "next/navigation";
import { CategoryResult, LeaderboardEntryResult } from "@/sanity/lib/data";
import { filterEntries } from "@/lib/filters";
import { parsePageParam } from "@/lib/pagination";
import { Scope, viewToggleHref } from "@/lib/scope";
import { CategoryTabs } from "./CategoryTabs";
import { ClaimBand } from "./ClaimBand";
import { LeaderboardList } from "./LeaderboardList";

// The home page reads ?q and ?page here, on the client, instead of through the
// page's `searchParams` prop. That prop would force a dynamic server render on
// every request; reading the URL client-side keeps `/` statically prerendered
// and served from the CDN. app/page.tsx wraps both components in <Suspense>
// with a no-search, page-1 fallback, so the prerendered HTML still contains
// the full board.

const scope: Scope = {};

function useSearchQuery() {
  return useSearchParams().get("q") ?? undefined;
}

export function HomeControls({
  categories,
  scopeTopAmount,
  minimumIncrement,
}: {
  categories: CategoryResult[];
  scopeTopAmount: number;
  minimumIncrement: number;
}) {
  const q = useSearchQuery();

  return (
    <>
      <CategoryTabs categories={categories} scope={scope} q={q} />
      <ClaimBand
        key="all-all-time"
        scope={scope}
        scopeTopAmount={scopeTopAmount}
        minimumIncrement={minimumIncrement}
        categories={categories}
        q={q}
      />
    </>
  );
}

export function HomeLeaderboard({
  scoped,
  todayEntries,
}: {
  /** The scope-filtered board — fixes every donor's true rank. */
  scoped: LeaderboardEntryResult[];
  todayEntries: LeaderboardEntryResult[];
}) {
  const q = useSearchQuery();
  const page = parsePageParam(useSearchParams().getAll("page"));

  // Searching narrows what is displayed, never what a donor's rank is, so
  // rankById is taken from `scoped` and the search filter is applied on top.
  const filtered = q ? filterEntries(scoped, { q }) : scoped;
  const rankById = q
    ? new Map(scoped.map((entry, index) => [entry._id, index + 1]))
    : undefined;

  return (
    <LeaderboardList
      entries={filtered}
      page={page}
      scope={scope}
      q={q}
      rankById={rankById}
      todayEntries={todayEntries}
      todayHref={viewToggleHref("today", scope, q)}
    />
  );
}
