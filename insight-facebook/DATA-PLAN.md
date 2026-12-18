# Data Plan

## Context provenance
- `bikin masing2 ruang untuk monitoring insight YT Animasi, Affiliate Instagram, Affiliate Shopee Video, Wefluence, YT Klipping core, Facebook. Dashboard untuk monitor insightnya aja, gausah ada untuk generate apapun. Bikin diruang terpisah yaa.` (verbatim request; this room is Facebook only, monitoring-only, no generate features)
- `dashboard harus auto update. Insight diperbarui otomatis berkala (jadwal refresh) dan tampilkan waktu update terakhir di dashboard.` (follow-up; daily scheduled refresh + visible last-updated time + manual refresh button)
- Refresh trigger handed off: `cron: daily, refresh Facebook Reels insight numbers`
- Memory context: Facebook GTA 6 autoclip Reels posted 09:00/17:00 WIB slots, trial 15-17 Dec 2026 — dashboard tracks those Reels' performance.

## Tested sources
### Facebook connector (facebook-cli)
**Used by**: refreshInsights (agent task) -> saveInsights; initial seed via post_submit_action saveInsights with probed real data
**Test command**: `/opt/hatch/bin/facebook-cli me` -> name `Jo Nanda Sept`, fb_user_id present (account connected)
**Test command**: `/opt/hatch/bin/facebook-cli pages list --limit 20` and `pro-tools profile-get --time-range last_28d --fields follower_count,views,unique_viewers,engagement,profile_visits,new_followers,unfollowers,net_followers,published_content,earnings` and `pro-tools post-list --time-range last_28d --limit 10` -> all returned `PROFESSIONAL_CONSENT_REQUIRED` (professional consent not yet approved; views/followers/earnings unavailable until Joe approves the consent card)
**Test command**: `/opt/hatch/bin/facebook-cli timeline fetch --profile-id <own id> --limit 10` -> 5 recent GTA 6 Reels: 2026-12-16 `baru mulai udah dikejar` https://facebook.com/reel/1990536801934771/ ; 2026-12-15 `orang berjas itu siapa woy` https://facebook.com/reel/1540372537943338/ ; 2026-12-15 gurita/DeanKT https://facebook.com/reel/1715327263600753/ ; 2026-12-14 Bigfoot/mobil hantu https://facebook.com/reel/1167947662648219/ ; 2026-12-14 bintang empat pesawat https://facebook.com/reel/1143963871789812/
**Test command**: `post reactions read` + `post comments read` per reel -> reactions 0,0,1,0,1 (total 2 Like), comments 0 on all five (probed 2026-12-16 13:41 WIB)
**Processing**: Refresh agent re-reads pro-tools profile-get (28d + 7d) and post-list first; if consent still required, falls back to timeline + reactions/comments and saves consent_status=consent_required with views/followers null (never invented). Reels stored current-state keyed by post_id; daily account snapshot appended for trend history. Short reel titles only, no transcripts/raw captions reproduced.

## Agent-task sources
### Facebook insight refresh
**Delivered by**: refreshInsights (startBackgroundRefresh + ctx.agent.spawnTask) -> saveInsights (finishBackgroundRefresh)
**Checked with**: facebook-cli probes above; agent uses the Facebook connector docs (pro-tools.md, pages-insights.md) and reports only returned numbers, null for unavailable.

## Long-term data behavior
- **Refresh policy**: Every 15 minutes via cron.add_artifact_action on refreshInsights (cadence set 2026-12-18, staggered across the six dashboards); manual `Perbarui sekarang` button same path; dashboard labels the 15-minute cadence and shows last-updated time + relative age + snapshot source prominently.
- **Redesign 2026-12-18**: Hero total interactions with reactions/comments/shares tiles, KPI strip (Reels tracked, average per Reel, Reels with interaction, reaction delta since first snapshot), top-Reel spotlight (ties stated), area trend chart, professional-insights panel where server-rejected views/followers/earnings read `Belum terbaca` with the reason (never zero), and a ranked Reels leaderboard with comparison bars. Shares column added (migration 0003); refresh saves shares only when Facebook returns them, otherwise null/`Belum terbaca`. Account pinned to Jo Nanda Sept in the refresh message (not the NOLEP Gaming Page). Monitoring-only, no generate/post features.
- **Growth**: One snapshot row per refresh (prune to last 90); reels table upserts by post_id, stale reels kept but sorted by publish date.
- **Ordering**: Reels by views desc when available, else newest first; history chronological for trend chart.
- **Time semantics**: captured_at is an instant rendered viewer-local (WIB for Joe); published_at stored as ISO instant from Facebook user_local/utc.

## Rejected approaches
- **Tried**: pages list / pro-tools direct reads for views, followers, earnings
  **Why rejected**: PROFESSIONAL_CONSENT_REQUIRED at build time; dashboard shows honest consent-needed state for those metrics and fills them automatically once consent is approved and the next refresh runs. No invented numbers.
- **Tried**: generate/clip features
  **Why rejected**: Joe explicitly said monitoring only, no generate anything.
