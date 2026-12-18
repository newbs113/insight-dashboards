# Data Plan

## Context provenance
- `buat ruang insight tiktok dan ruang insight instagram miu dan mio harus update data aktual secara otomatis setiap 10 menit. tampilannya harus lucu dan eyecatchinf` (verbatim request; this artifact is the TikTok room, the Instagram Miu & Mio room is a separate artifact `insight-instagram-miu-mio`. Cadence pinned at 10 minutes, look must be cute and eye-catching.)
- Artifact description pins the account: TikTok `@tahusegiempat_`, home of the original Miu & Mio cat story serial; followers, video views, likes, comments, shares, per-video performance.
- Standing context (MEMORY.md, 2026-12-18): Joe cancelled Wefluence, directed deleting all public TikTok @tahusegiempat_ videos while preserving private ones; a signed-in check that afternoon found 0 public videos and 7 private "Only me" posts untouched; the account was pivoted to the original Miu & Mio story, same style/rules as Instagram @stulimcats___. So a correct first read may legitimately show 0 public videos — that is real state, not an error, and private videos stay out of the public totals.
- Standing dashboard rules from Joe's other insight dashboards: actual numbers only, never convert abbreviated counts ("2,5 rb") into exact integers, unread fields show "Belum terbaca" (null, never zero, never carried from an older snapshot), and a scheduled refresh NEVER starts a fresh sign-in or triggers a verification prompt — authenticated reads only from an already-signed-in session, silent public fallback otherwise.
- User-supplied cat photos in the parent conversation (Miu: tortoiseshell split black/orange face, silver bell, `workspace/user/media_library/image/WhatsApp_Image_2026-12-18_at_14.06.59__1.jpeg` 720x1280; Mio: brown-grey tabby, purple bell, `workspace/user/media_library/image/WhatsApp_Image_2026-12-18_at_14.06.59.jpeg` 672x1216) are copied into `client/src/assets/` as the cute hero imagery. These are Joe's own cats, so the real photos are used, not generated stand-ins.

## Tested sources
### TikTok public profile page (anonymous fetch)
**Used by**: `refreshInsights` agent-task instructions as the public fallback path; parser shape documented for the agent
**Test command**: `curl -sL -A 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36' 'https://www.tiktok.com/@tahusegiempat_'` then parse `__UNIVERSAL_DATA_FOR_REHYDRATION__` JSON, `__DEFAULT_SCOPE__["webapp.user-detail"]`
**Sample output**: HTTP 200, 406142 bytes, but `webapp.user-detail = {"statusCode": 10221, "statusMsg": "", "needFix": false}` — no userInfo for this account from the anonymous/US egress. Control test on `@tiktok` and `@khaby.lame` with the identical command returned full `userInfo` with `stats`/`statsV2` (exact string counts: followerCount, followingCount, heartCount, videoCount), proving the parser path works generally but this specific account is not readable anonymously (private/region-restricted). oEmbed for the profile returned `{"message":"Something went wrong","code":400}`. A deleted video page returned `statusCode 10204, status_deleted`, consistent with the public-video deletion.
**Processing**: Because the anonymous path cannot read this account, the primary read is the signed-in browser session via a background agent task (the proven pattern of Joe's six existing insight dashboards). The agent verifies the active account is exactly @tahusegiempat_ before reading, reads followers/following/total likes (Suka), public video grid (caption, URL, views, likes, comments, shares per video), and saves through `saveInsights`. If the session is signed out or asks for verification, it must not sign in; it falls back to the public page and reports unread numbers as null.

### No TikTok connector
**Used by**: decision record
**Test command**: `muse.connector_search` queries "TikTok analytics profile videos", "TikTok"
**Sample output**: Only third-party schedulers (WoopSocial, Mallary, Sentworth, vidIQ) requiring separate paid accounts; no connected TikTok connector exists.
**Processing**: Agent-task read is the channel; no new third-party account is introduced.

## Agent-task sources
### TikTok @tahusegiempat_ profile + public videos
**Delivered by**: `refreshInsights` (startBackgroundRefresh, expectsAction `saveInsights`) -> `saveInsights` writes one snapshot + per-video rows + a check row
**Checked with**: signed-in session existence is evidenced by the 2026-12-18 afternoon signed-in check in memory (0 public / 7 private read successfully); anonymous path probed above and recorded as blocked for this account, hence fallback-only.

## Long-term data behavior
- **Refresh policy**: cron `insight-tiktok-10-menit` every 10 minutes calling `refreshInsights`, plus a manual "Perbarui sekarang" button; first read kicked by post-submit action. Refresh never starts a sign-in or verification prompt.
- **Growth**: one snapshot per successful read (up to 144/day); history read capped at newest 288 snapshots for the trend chart; checks table one row per refresh attempt.
- **Ordering**: videos sorted by views desc (nulls last); history oldest-first for charting.
- **Time semantics**: `captured_at` is the read instant, rendered in Asia/Jakarta (WIB) with date+time; deltas computed only between the two latest snapshots and only when both sides are exact and no previously listed video vanished from the read.
- **Honesty rules**: exact numbers only; abbreviated counts stay null ("Belum terbaca"); totals (total views/likes/comments/shares) are sums of the per-video exact numbers shown beside them, null when any listed video lacks that number; a 0-public-video read is a valid snapshot with videoCount as read.

## Rejected approaches
- **Tried**: direct server `fetch()` of the public profile in the action every 10 minutes.
  **Why rejected**: probed live — returns statusCode 10221 with no stats for @tahusegiempat_, so it would never update; kept only as the agent's documented fallback shape.
- **Tried**: third-party TikTok analytics connectors (WoopSocial/Mallary).
  **Why rejected**: require new accounts/subscriptions Joe never asked for; the signed-in read already works.
