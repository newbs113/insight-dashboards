# Data Plan

## Context provenance
- `bikin masing2 ruang untuk monitoring insight YT Animasi, Affiliate Instagram, Affiliate Shopee Video, Wefluence, YT Klipping core, Facebook. Dashboard untuk monitor insightnya aja, gausah ada untuk generate apapun. Bikin diruang terpisah yaa.` (verbatim request; this artifact is ONLY the YT Animasi room, monitoring-only, no generation features)
- `dashboard harus auto update. Insight diperbarui otomatis berkala (jadwal refresh) dan tampilkan waktu update terakhir di dashboard. Dashboard monitoring saja, tanpa fitur generate apa pun.` (follow-up from Joe; daily scheduled refresh + visible last-updated time + manual refresh button)
- Channel identity from standing memory: animalo (@animaloss, channel ID UCfLDjOkmGxwaZgMKVXbMDqQ), animated prehistoric-animal Shorts for kids; first video "Tria Meluncur di Perosotan Pelangi" https://youtube.com/shorts/LOoFWewuTzc. Verified live by probes below (a second Short also exists now).

## Tested sources
### YouTube public channel + watch pages (plain fetch in server action)
**Used by**: `refreshInsights` (scheduled daily + manual + stale-on-open), seeded once via post_submit_action
**Test commands**:
- `curl -sL -A 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' 'https://www.youtube.com/@animaloss'` -> 200, 927KB. Contains `"accessibilityText":"Tria Main Perosotan, Ayunan, dan Bola! 🦕 #Shorts, 1 view - play Short"` and `"Tria Meluncur di Perosotan Pelangi 🦕 #Shorts, 7 views - play Short"`, videoIds LOoFWewuTzc + rfnMCicwt1s, thumbnails at i.ytimg.com/vi/<id>/frame0.jpg.
- `curl ... 'https://www.youtube.com/@animaloss/about'` -> 200; `aboutChannelViewModel` carries `"viewCountText":"7 views"`, `"content":"2 videos"`, `"Joined Dec 15, 2026"`, channelId UCfLDjOkmGxwaZgMKVXbMDqQ. No subscriberCount anywhere (publicly hidden for this tiny channel) -> UI shows subscribers as not-yet-public, never invented; parser picks it up automatically if it appears.
- `curl ... 'https://www.youtube.com/watch?v=LOoFWewuTzc'` -> 200; `"views":{"simpleText":"7 views"},"publishDate":{"simpleText":"Dec 15, 2026"}` and factoid Likes value "0". Same shape verified for rfnMCicwt1s (1 view, Dec 15 2026).
- `curl -s -o thumb 'https://i.ytimg.com/vi/LOoFWewuTzc/hqdefault.jpg'` -> 200 image/jpeg 480x360. Thumbnails are downloaded into ctx.blobs at refresh and rendered from owned copies.
**Processing**: parse ytInitialData JSON embedded in HTML (regex-anchored extraction with JSON.parse of the blob, tolerant fallbacks); counts like "1.2K views" parsed to numbers with a display string kept. Per refresh: upsert channel snapshot + per-video rows, append a dated history point (channel totals + per-video views) for growth chart/deltas. Save only through refreshData helper so a failed fetch keeps stored rows and records the error. Retention/watch-time/traffic-source are Studio-only (login) and are NOT shown or fabricated; dashboard covers public insight: total views, video count, subscribers (when public), per-video views/likes/publish date, growth since last snapshot and over history.

## Rejected approaches
- **Tried**: YouTube RSS feed `https://www.youtube.com/feeds/videos.xml?channel_id=UCfLDjOkmGxwaZgMKVXbMDqQ` -> HTTP 503 from this egress. **Why rejected**: unreliable here; channel page parse covers the same data.
- **Tried**: `https://yt.lemnoslife.com/noKey/channels?handle=@animaloss` -> empty/slow response. **Why rejected**: third-party mirror, no useful payload.
- **Tried**: ctx.tool.web_search probe for channel stats -> unrelated vidIQ compare pages for other channels. **Why rejected**: no grounded numbers for this channel; direct fetch is authoritative.
- **Tried**: vidIQ connector (exists in catalog, not connected). **Why rejected**: needs Joe to connect an account; public fetch already satisfies monitoring. Noted as future option only.

## Long-term data behavior
- **Refresh policy**: cron via cron.add_artifact_action -> `refreshInsights` every 15 minutes (staggered, set 2026-12-18); manual "Perbarui" button; page triggers a refresh on open when data is older than ~16 minutes. Last-updated time always rendered (Asia/Jakarta) with RefreshStatusLine for failures.
- **Growth**: one history row per refresh (channel) + per-video view points; prune history older than 400 days. Videos upserted by video_id; removed/private videos flagged missing, not deleted.
- **Ordering**: videos by views desc; history chronological.
- **Time semantics**: fetched_at stored as instant, rendered viewer-local with WIB label; publish dates stored as date strings from YouTube.

## Studio metrics snapshot (added 2026-12-16)
- Joe approved adding YouTube Studio-only metrics beside the public numbers. Source of truth: `~/workspace/goals/channel-youtube-hewan-purbakala-untuk-anak/hidden_files/studio-insight-2026-12-16.md`, checked 2026-12-16 14.12–14.16 WIB in YouTube Studio (subscriber channel 0).
- Exact values seeded once via post_submit_action `recordStudioSnapshot`: video LOoFWewuTzc — 7 views, 2 engaged, stayed/swiped 100,0%/0,0%, sources Feed Shorts 71,4% + halaman channel 28,6%, likes 0, subs +0, retention insufficient; its 36.55 / 20.141,4% average-duration anomaly is stored only as an unreliable-sample note, never as an achievement. Video rfnMCicwt1s — 1 view, 1 engaged, avg duration 0.06 (6 detik), avg view percentage 21,5%, stayed/swiped 100,0%/0,0%, likes 0, subs +0, retention + discovery source insufficient.
- Future snapshots are recorded manually through the dashboard form / `recordStudioSnapshot` action with numbers read in Studio; nothing is fetched or invented for these login-only metrics. Latest snapshot per video is shown, with its checked time and a small-sample learning note.

## Redesign 2026-12-18
- Monitoring-only visual refresh: hero total views with ±24h growth and recorded peak, stat tiles (avg views per live video, live likes + like-rate, subscribers honest-unread, live video count vs missing), top-live-video spotlight, snapshot trend chart, Studio retention/engaged-rate cards, per-video share-of-recorded-views bars with like-rate and live/missing chips. Unread numbers render as "—", never zero. No new data sources; same actions and stored rows.

## Bugfix 2026-12-18 (video pertama tidak terbaca)
- Root causes verified live against public pages: Shorts accessibility text now reads "1.2 thousand views" (parser only knew K/M, so the 1.2rb-view Home, Almost recap was dropped every refresh while the 531-view Jalan Pulang parsed); header badge is "1 subscriber, 2 videos" (singular, parser required "subscribers"); watch page lagged the shelf (423 vs 531 views); about-page total lagged (858 vs ~1.776 summed).
- Fix: parseCount/collectVideos accept thousand/million/billion; collectChannelMeta reads the header accessibilityLabel + subscriberCountText (singular ok); refresh merges home + /shorts tab by video ID, per-video views are monotonic (max of shelf/watch/stored), total = sum of active set only.
- Partial reads: previously active videos not seen while the header still counts more videos than were read are retained at last-known numbers, snapshot flagged `partial` (migration 0004), excluded from the trend chart; legacy partial points are detected in getDashboard (fewer videos than both an earlier higher-total point and a later point). Genuinely removed videos stay as archive rows, excluded from total/average/chart.
