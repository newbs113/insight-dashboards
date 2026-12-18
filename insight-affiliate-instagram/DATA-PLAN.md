# Data Plan

## Context provenance
- `bikin masing2 ruang untuk monitoring insight YT Animasi, Affiliate Instagram, Affiliate Shopee Video, Wefluence, YT Klipping core, Facebook. Dashboard untuk monitor insightnya aja, gausah ada untuk generate apapun. Bikin diruang terpisah yaa.` (verbatim request; this artifact is only the Affiliate Instagram room, monitoring-only, no generate features)
- `Joe menegaskan: dashboard harus auto update. Insight diperbarui otomatis berkala (jadwal refresh) dan tampilkan waktu update terakhir di dashboard.` (follow-up; daily scheduled refresh + visible last-updated time + manual refresh button)
- Shopee affiliate account is `@zerrko___` (standing context in MEMORY.md; collection collshp.com/joecol in bio) — the monitored account.
- Refresh trigger supplied: `cron: daily, refresh Instagram affiliate insight numbers`.

## Tested sources
### Instagram connector CLI (connected account)
**Used by**: `refreshInsights` (spawns agent task) -> `saveSnapshot`; initial real snapshot saved from probe below
**Test command**: `/opt/hatch/bin/instagram-cli accounts`
**Sample output**: 3 linked accounts incl. `{"username":"zerrko___","is_professional":true,"user_fbid":"17841460886758488"}` (also clippoooo___ and jndsn_ — not this dashboard)
**Test command**: `/opt/hatch/bin/instagram-cli insights-account --account-id 17841460886758488 --time-range last_30_days`
**Sample output**: period 2026-11-15..2026-12-14; Views 1 (-80% vs prev 5), Viewers 0, Content interactions 0, Likes/Comments/Shares/Saves 0, Followers total 8, Profile Visits 2 (-50%), Bio link taps 0; daily breakdowns for views/profile visits; retrieved_at 2026-12-16T13:41+07:00. Note account window lags ~2 days, so Dec 15 reels are not yet in account totals — UI labels the period explicitly.
**Test command**: `/opt/hatch/bin/instagram-cli insights-media-list --account-id 17841460886758488 --content-type reels --sort-by views --time-range last_90_days`
**Sample output**: 4 reels, lifetime metrics: dompet slim 122 views/1 like (2026-12-15, permalink /reel/Dg-e1zuyeS6/), holder HP motor 12/1, jas hujan setelan 8/1, gas spontan 0/0; comments/shares/reposts 0 on all.
**Processing**: Agent refresh re-runs both commands for @zerrko___ only, extracts metrics (never raw captions verbatim — short product label per reel), saves one snapshot row + reel rows via `saveSnapshot` using finishBackgroundRefresh; failed/empty refresh keeps stored data. Account metrics shown with their period and previous-period change; unavailable metrics shown as unavailable, not zero. Reel totals computed from reel rows shown.

## Long-term data behavior
- **Refresh policy**: cron schedule on `refreshInsights` every 15 minutes (staggered vs the other five dashboards; agent task reads Instagram connector, saves via `saveSnapshot`); manual "Perbarui sekarang" button does the same; last-updated time (RefreshStatusLine, id locale) always visible, UI labels the 15-minute cadence.
- **Redesign 2026-12-18**: more informative/eye-catching UI from the same stored data — gradient hero (total reel views, delta vs previous snapshot, followers, reel count, avg views/reel, engagement rate, top reel), reel engagement KPI cards, auto-derived highlights, views-per-reel share bars, daily account trend chart (stored `daily` series), snapshot trend with span/follower delta, icon KPI grid for 30-day account metrics (null = unavailable, never zero), reel cards with rank, share bar, engagement rate, views/day, and sort by views/newest/engagement. Monitoring-only; no generate/post features.
- **Growth**: one snapshot per refresh (account metrics + daily series JSON), reel rows replaced per snapshot; keep latest ~60 snapshots, prune older.
- **Ordering**: reels by views desc; snapshots newest first; trend from snapshot history (followers / total reel views over time) once ≥2 snapshots exist.
- **Time semantics**: snapshot as_of = retrieval instant rendered viewer-local (Asia/Jakarta for Joe); account metric period dates shown as returned; reel publish times as returned.

## Rejected approaches
- **Tried**: direct fetch from server action to Instagram
  **Why rejected**: no public API/credentials in artifact; connected-account data must come through the user's agent (ctx.agent.spawnTask) using the Instagram connector, per live-data guidance.
- **Tried**: showing account Views as headline alone
  **Why rejected**: account window lags and excludes newest reels (Views=1 while reels total 142); headline uses reel views + followers, account metrics labeled with period.
