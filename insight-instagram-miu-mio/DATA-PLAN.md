# Data Plan

## Context provenance
- `buat ruang insight tiktok dan ruang insight instagram miu dan mio harus update data aktual secara otomatis setiap 10 menit. tampilannya harus lucu dan eyecatchinf` (verbatim request; this artifact is the Instagram half — TikTok is a separate artifact `insight-tiktok` already in ts-spaces. Cute/eyecatching design + 10-minute auto refresh are explicit requirements)
- Refresh trigger handed off: `cron: every 10 minutes, update with actual current Instagram @stulimcats___ data`
- Account pinned from memory + verified live: @stulimcats___ display name MiuxMio, the Miu & Mio serial account; Episode 1 reel published 2026-12-18.
- User-supplied cat photos in parent conversation: `workspace/user/media_library/image/WhatsApp_Image_2026-12-18_at_14.06.59__1.jpeg` (Miu, tortoiseshell split face, silver bell, 720x1280) and `...14.06.59.jpeg` (Mio, brown-grey tabby, purple bell, 672x1216). Copied into client/src/assets and imported; no remote/CDN images rendered.

## Tested sources
### Instagram connector CLI (/opt/hatch/bin/instagram-cli)
**Used by**: refreshInsights (ctx.agent.spawnTask via startBackgroundRefresh, expectsAction=saveSnapshot) -> saveSnapshot; getDashboard reads stored snapshots. Same proven pattern as insight-affiliate-instagram.
**Test commands** (2026-12-18 20:07 WIB):
- `/opt/hatch/bin/instagram-cli accounts` -> stulimcats___ user_fbid 17841461875352096, is_professional true (also zerrko___, jndsn_ — pin by username, never another account)
- `profile --account-id 17841461875352096` -> name MiuxMio, follower_count 15, following 10, post_count 1, bio 'kehidupan kami 😸'
- `insights-account --account-id ... --time-range last_30_days` -> views 140 (period 2026-11-18..12-17, lags a day), viewers 123, total_interactions 7, likes 3, comments 2, shares 0, saves 0, followers_total 15, profile_visits 1, daily breakdowns for views/viewers/profile_visits; demographics/active-times 'No data for this period' -> stored null, shown 'Belum terbaca'
- `insights-media-list --account-id ... --content-type reels --sort-by views --time-range last_30_days` -> 1 reel: Episode 1, permalink https://www.instagram.com/reel/DhFfKlWOrOK/, views 188, likes 13, comments 0, shares 0, reposts 0, published 2026-12-18T01:59:48-08:00
- `insights-media --account-id ... --media-id 18472849135185071` -> views 188, viewers 121, interactions 14, saves 1, follows 2, watch_time '48m 23s', avg_watch_time '21s', skip_rate 36.5%, like_rate 8.8%, view_source Reels tab 78%/Explore 19.3%, audience Indonesia 97.7%, Women 77.9%, age breakdown
**Processing**: agent extracts metric numbers only (never copies captions verbatim beyond a short episode label), 'No data'/'Not available' -> null not 0, empty/failed read -> saveSnapshot with empty reels + null metrics so last good snapshot stays and failure is recorded. Headline total views = sum of per-reel lifetime views from latest snapshot (labelled as such), since account views lag a day. Derived totals/averages recomputed client-side from the same snapshot.

## Long-term data behavior
- **Refresh policy**: cron every 10 minutes calling refreshInsights (silent artifact action); manual 'Perbarui sekarang' button in UI; RefreshStatusLine shows last update + failure honestly. Refresh never starts a fresh sign-in; connector read only, pinned username verified each run.
- **Growth**: one snapshot row + its reel rows per refresh; prune to newest 144 snapshots (~24h at 10-min cadence) for history chart.
- **Ordering**: reels ranked by views desc; daily series ascending by date; history ascending by retrievedAt.
- **Time semantics**: retrievedAt stored as instant, rendered Asia/Jakarta (WIB); period dates shown as dates; publishedAt rendered WIB.

## Rejected approaches
- **Tried**: rendering profile_pic_url / CDN thumbnails from connector output.
  **Why rejected**: signed CDN URLs expire and 401 from published origin; use user-supplied cat photos owned in assets instead.
- **Tried**: account-level views as headline.
  **Why rejected**: insights-account period ends yesterday (140) while reel lifetime views are current (188); headline uses per-reel sum, account metrics shown separately with period label.
