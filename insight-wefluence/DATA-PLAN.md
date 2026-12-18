# Data Plan

## Context provenance
- `bikin masing2 ruang untuk monitoring insight YT Animasi, Affiliate Instagram, Affiliate Shopee Video, Wefluence, YT Klipping core, Facebook. Dashboard untuk monitor insightnya aja, gausah ada untuk generate apapun. Bikin diruang terpisah yaa.` (verbatim build request; this artifact is only the Wefluence room, monitoring-only, no generate features)
- `Joe menegaskan: dashboard harus auto update. Insight diperbarui otomatis berkala (jadwal refresh tiap 3 jam) dan tampilkan waktu update terakhir di dashboard. Dashboard monitoring saja, tanpa fitur generate apa pun.` (follow-up instruction; scheduled refresh (now every 15 minutes per Joe 2026-12-18) + visible last-updated time are core requirements)
- `PODCAST POJOK SUMATALK — Rp6.000/1.000 views, deadline 28 Des, bisa TikTok/IG/Shorts/Threads` (parent conversation; campaign rate/deadline seeded as exact supplied facts)
- Memory record: campaign joined 2026-12-16, clips posted to TikTok @tahusegiempat_ (https://www.tiktok.com/@tahusegiempat_/video/7719745281918553351) and Instagram @clippoooo___ (https://www.instagram.com/clippoooo___/reel/Dg_rU5hMvok/), both submitted to Wefluence same day, status "Diproses", 0 approved / 0 views at submission, withdrawal from Rp25.000 (exact supplied facts seeded once via post-submit import action; never rewritten from code on read)
- Existing cron `wefluence-sumatalk-monitoring` (interval 3h, viewed via cron.view): logs into Wefluence with Joe's saved login, opens https://wefluence.app/my-content, records per-content status, verified views, estimated earnings (views/1000 x Rp6.000). The artifact refresh mirrors this proven channel via ctx.agent.spawnTask so the dashboard itself stays updated; the chat-report cron is left untouched.

## Tested sources
### Wefluence creator dashboard (via agent task)
**Used by**: `refreshInsight` (startBackgroundRefresh + ctx.agent.spawnTask) -> `saveInsightSnapshot` (finishBackgroundRefresh)
**Test command**: `cron.view wefluence-sumatalk-monitoring` — confirmed the working channel: saved-login browser session opens https://wefluence.app/my-content and reads status/views/earnings every 3 hours. No public API/connector for Wefluence exists (declared capabilities: no connectors), so the user's own agent is the only honest channel; no direct fetch of wefluence.app is attempted from the action.
**Sample output**: status Diproses for both submissions, 0 verified views, Rp0 earnings at submission (2026-12-16)
**Processing**: agent returns typed snapshot (per-submission platform/url/status/verified_views/note, total verified views, earnings IDR, checked note); save action upserts submissions by URL, appends a history snapshot row, computes earnings check vs rate, never overwrites on empty/failed result (finishBackgroundRefresh records failure, stored data kept).

## Agent-task sources
### Wefluence campaign status, views and earnings
**Delivered by**: `refreshInsight` -> spawnTask -> `saveInsightSnapshot`
**Checked with**: existing 3-hourly monitoring cron proving saved-login access to wefluence.app/my-content; refresh message carries only the campaign name, submission URLs and rate (slugs/facts already in the artifact), instructs read-only checking (no posting/deleting/editing), and asks for exact numbers shown or an explicit failure note.

## Long-term data behavior
- **Refresh policy**: scheduled artifact action every 15 minutes (staggered from 00:32 WIB, set by Joe 2026-12-18 as the fastest safe interval) plus a manual "Perbarui sekarang" button; both call `refreshInsight`. Dashboard shows last-updated time (Asia/Jakarta), snapshot source, the 15-minute cadence label, and refresh running/error state via RefreshStatusLine. Read action serves stored rows only (no fetch on open, so opening is instant and never fabricates freshness).
- **Remaining campaign budget** (added 2026-12-18 redesign): snapshots carry nullable `budget_remaining_percent`/`budget_remaining_idr`, captured by the refresh agent only when Wefluence displays it; null renders as "Belum terbaca" (never 0), and the tile falls back to the last snapshot that reported it, labeled with its check time.
- **Growth**: one history snapshot per successful refresh; submissions upserted by URL so new campaign submissions appear automatically when the agent reports them. History list capped in read (latest 50) for the trend chart.
- **Ordering**: submissions by platform then created; history oldest->newest for chart, newest first for the log list.
- **Time semantics**: snapshot checked_at stored as instant, rendered in Asia/Jakarta (WIB) since Joe and the campaign operate on WIB; deadline stored as date 2026-12-28 and shown with days remaining computed in WIB.

## Rejected approaches
- **Tried**: direct fetch()/public API for Wefluence insight
  **Why rejected**: account data behind Joe's login; no connector or public API. Agent task with saved login is the proven channel (existing monitoring cron).
- **Tried**: seeding invented trend/history rows to fill the chart
  **Why rejected**: only the exact submission-day baseline (0 views, Diproses, 2026-12-16) is real; chart grows from real refreshes and shows an honest single-point state until then.
- **Tried**: generate/edit/posting controls
  **Why rejected**: Joe explicitly said monitoring only, no generate anything.
