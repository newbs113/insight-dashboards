// Insight YT Animasi — monitoring-only dashboard for Joe's animalo YouTube
// channel (@animaloss). Public insight numbers are fetched from YouTube's
// public channel/about/watch pages, stored as snapshots + per-video history,
// and refreshed every 15 minutes by schedule, manually from the page, and automatically
// when the page opens with stale data. No generation features anywhere.

import {
defineAction,
refreshData,
refreshStatus,
refreshStatusSchema,
z,
type ActionsModule,
type Ctx,
} from "@hatch/space-sdk";
import { and, asc, desc, eq, lt, notInArray } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";

const CHANNEL_HANDLE = "@animaloss";
const CHANNEL_NAME = "animalo";
const CHANNEL_URL = "https://www.youtube.com/@animaloss";
const REFRESH_KEY = "yt-insight";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const MAX_WATCH_PAGES = 30;
let lastRefreshCause: string | null = null;

interface FetchedVideo {
  videoId: string;
  title: string;
  views: number;
  likes: number | null;
  publishedText: string | null;
  thumbnail: Uint8Array | null;
  // True when this refresh could not read the video but the channel header
  // says it still exists: last-known numbers are retained, not dropped.
  retained?: boolean;
}

interface FetchedInsight {
  fetchedAt: Date;
  totalViews: number;
  videoCount: number;
  subscribers: number | null;
  subscribersText: string | null;
  joinedText: string | null;
  videos: FetchedVideo[];
  partial: boolean;
}

export const Actions = {
  getDashboard: defineAction({
    description:
      "Returns the latest stored animalo channel insight: totals, per-video views/likes with thumbnails, growth history, and refresh status.",
    request: z.object({}),
    response: z.object({
      channel: z
        .object({
          name: z.string(),
          handle: z.string(),
          url: z.string(),
          totalViews: z.number(),
          videoCount: z.number(),
          subscribers: z.number().nullable(),
          subscribersText: z.string().nullable(),
          joinedText: z.string().nullable(),
          fetchedAt: z.string(),
          prevTotalViews: z.number().nullable(),
          prevFetchedAt: z.string().nullable(),
        })
        .nullable(),
      videos: z.array(
        z.object({
          videoId: z.string(),
          title: z.string(),
          url: z.string(),
          views: z.number(),
          likes: z.number().nullable(),
          publishedText: z.string().nullable(),
          thumbnailUrl: z.string().nullable(),
          deltaViews: z.number().nullable(),
          missing: z.boolean(),
        }),
      ),
      history: z.array(
        z.object({
          fetchedAt: z.string(),
          totalViews: z.number(),
          videoCount: z.number(),
          partial: z.boolean(),
        }),
      ),
      studio: z.object({
        checkedLabel: z.string().nullable(),
        checkedAt: z.string().nullable(),
        entries: z.array(
          z.object({
            videoId: z.string(),
            title: z.string(),
            checkedAt: z.string(),
            views: z.number(),
            engagedViews: z.number().nullable(),
            stayedPct: z.number().nullable(),
            swipedPct: z.number().nullable(),
            avgDurationText: z.string().nullable(),
            avgViewPct: z.number().nullable(),
            sourcesText: z.string().nullable(),
            likes: z.number().nullable(),
            subsGained: z.number().nullable(),
            retentionNote: z.string().nullable(),
            note: z.string().nullable(),
          }),
        ),
      }),
      status: refreshStatusSchema,
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const snapshots = await db
        .select()
        .from(schema.channelSnapshots)
        .orderBy(desc(schema.channelSnapshots.fetchedAt))
        .limit(120);
      const latest = snapshots[0];
      const previous = snapshots.find(
        (s) => latest && s.fetchedAt.getTime() < latest.fetchedAt.getTime(),
      );
      const videoRows = await db
        .select()
        .from(schema.videos)
        .orderBy(desc(schema.videos.views));
      const historyRows = await db
        .select()
        .from(schema.videoHistory)
        .orderBy(asc(schema.videoHistory.fetchedAt));
      const studioRows = await db
        .select()
        .from(schema.studioSnapshots)
        .orderBy(desc(schema.studioSnapshots.checkedAt));
      // Latest Studio snapshot per video.
      const titleById = new Map(videoRows.map((row) => [row.videoId, row.title]));
      const latestStudioByVideo = new Map<string, (typeof studioRows)[number]>();
      for (const row of studioRows) {
        if (!latestStudioByVideo.has(row.videoId)) latestStudioByVideo.set(row.videoId, row);
      }
      const studioEntries = [...latestStudioByVideo.values()]
        .sort((a, b) => b.views - a.views)
        .map((row) => ({
          videoId: row.videoId,
          title: titleById.get(row.videoId) ?? row.videoId,
          checkedAt: row.checkedAt.toISOString(),
          views: row.views,
          engagedViews: row.engagedViews,
          stayedPct: row.stayedPct,
          swipedPct: row.swipedPct,
          avgDurationText: row.avgDurationText,
          avgViewPct: row.avgViewPct,
          sourcesText: row.sourcesText,
          likes: row.likes,
          subsGained: row.subsGained,
          retentionNote: row.retentionNote,
          note: row.note,
        }));
      const newestStudio = studioRows[0];

      // Delta per video: latest views minus the previous history point.
      const pointsByVideo = new Map<string, number[]>();
      for (const row of historyRows) {
        const list = pointsByVideo.get(row.videoId) ?? [];
        list.push(row.views);
        pointsByVideo.set(row.videoId, list);
      }

      const videos = await Promise.all(
        videoRows.map(async (row) => {
          const points = pointsByVideo.get(row.videoId) ?? [];
          const prevViews = points.length >= 2 ? points[points.length - 2] : undefined;
          return {
            videoId: row.videoId,
            title: row.title,
            url: `https://www.youtube.com/shorts/${row.videoId}`,
            views: row.views,
            likes: row.likes,
            publishedText: row.publishedText,
            thumbnailUrl: row.thumbnailBlobKey
              ? await ctx.blobs.getUrl(row.thumbnailBlobKey)
              : null,
            deltaViews: prevViews === undefined ? null : row.views - prevViews,
            missing: row.missing === 1,
          };
        }),
      );

      return {
        channel: latest
          ? {
              name: CHANNEL_NAME,
              handle: CHANNEL_HANDLE,
              url: CHANNEL_URL,
              totalViews: latest.totalViews,
              videoCount: latest.videoCount,
              subscribers: latest.subscribers,
              subscribersText: latest.subscribersText,
              joinedText: latest.joinedText,
              fetchedAt: latest.fetchedAt.toISOString(),
              prevTotalViews: previous?.totalViews ?? null,
              prevFetchedAt: previous?.fetchedAt.toISOString() ?? null,
            }
          : null,
        videos,
        history: markPartialHistory(
          [...snapshots].reverse().map((s) => ({
            fetchedAt: s.fetchedAt.toISOString(),
            totalViews: s.totalViews,
            videoCount: s.videoCount,
            partial: s.partial === 1,
          })),
        ),
        studio: {
          checkedLabel: newestStudio?.checkedLabel ?? null,
          checkedAt: newestStudio?.checkedAt.toISOString() ?? null,
          entries: studioEntries,
        },
        status: await refreshStatus(ctx, REFRESH_KEY),
      };
    },
  }),

  refreshInsights: defineAction({
    description:
      "Fetches the animalo channel's current public insight numbers from YouTube and stores a new snapshot; runs every 15 minutes by schedule and from the dashboard's refresh button.",
    request: z.object({}),
    response: z.object({
      status: refreshStatusSchema,
      error: z.string().nullable(),
    }),
    async handler(ctx) {
      try {
        const status = await refreshData(ctx, REFRESH_KEY, {
          label: "insight YouTube",
          isEmpty: (data: FetchedInsight) => data.videos.length === 0,
          fetch: async (signal) => {
            try {
              return await fetchInsight(ctx, signal);
            } catch (err) {
              lastRefreshCause = `fetch: ${err instanceof Error ? err.message : String(err)}`;
              throw err;
            }
          },
          save: async (data) => {
            try {
              await saveInsight(ctx, data);
            } catch (err) {
              lastRefreshCause = `save: ${err instanceof Error ? err.message : String(err)}`;
              throw err;
            }
          },
        });
        ctx.invalidateQueries();
        return { status, error: null };
      } catch (err) {
        ctx.invalidateQueries();
        return {
          status: await refreshStatus(ctx, REFRESH_KEY),
          error: lastRefreshCause ?? (err instanceof Error ? err.message : String(err)),
        };
      }
    },
  }),
  recordStudioSnapshot: defineAction({
    description:
      "Records a manual YouTube Studio insight snapshot (engaged views, stayed-vs-swiped, average view duration, sources) exactly as read in Studio; re-recording the same video at the same checked time replaces that entry.",
    request: z.object({
      entries: z
        .array(
          z.object({
            videoId: z.string().trim().min(1).max(64),
            checkedAt: z.string().trim().min(1).max(64),
            checkedLabel: z.string().trim().max(120).nullable().optional(),
            views: z.number().int().min(0).max(1_000_000_000),
            engagedViews: z.number().int().min(0).max(1_000_000_000).nullable().optional(),
            stayedPct: z.number().min(0).max(100).nullable().optional(),
            swipedPct: z.number().min(0).max(100).nullable().optional(),
            avgDurationText: z.string().trim().max(60).nullable().optional(),
            avgViewPct: z.number().min(0).max(1000).nullable().optional(),
            sourcesText: z.string().trim().max(300).nullable().optional(),
            likes: z.number().int().min(0).max(1_000_000_000).nullable().optional(),
            subsGained: z.number().int().min(-1_000_000).max(1_000_000).nullable().optional(),
            retentionNote: z.string().trim().max(200).nullable().optional(),
            note: z.string().trim().max(500).nullable().optional(),
          }),
        )
        .min(1)
        .max(50),
    }),
    response: z.object({ recorded: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const statements: BatchItem<"sqlite">[] = [];
      for (const entry of args.entries) {
        const checkedAt = new Date(entry.checkedAt);
        if (Number.isNaN(checkedAt.getTime())) {
          throw new Error("Waktu snapshot tidak terbaca. Periksa tanggal dan jamnya.");
        }
        statements.push(
          db
            .delete(schema.studioSnapshots)
            .where(
              and(
                eq(schema.studioSnapshots.videoId, entry.videoId),
                eq(schema.studioSnapshots.checkedAt, checkedAt),
              ),
            ),
          db.insert(schema.studioSnapshots).values({
            videoId: entry.videoId,
            checkedAt,
            checkedLabel: entry.checkedLabel ?? null,
            views: entry.views,
            engagedViews: entry.engagedViews ?? null,
            stayedPct: entry.stayedPct ?? null,
            swipedPct: entry.swipedPct ?? null,
            avgDurationText: entry.avgDurationText ?? null,
            avgViewPct: entry.avgViewPct ?? null,
            sourcesText: entry.sourcesText ?? null,
            likes: entry.likes ?? null,
            subsGained: entry.subsGained ?? null,
            retentionNote: entry.retentionNote ?? null,
            note: entry.note ?? null,
          }),
        );
      }
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      return { recorded: args.entries.length };
    },
  }),
} satisfies ActionsModule;

// ---------- fetching ----------

async function fetchText(url: string, signal: AbortSignal): Promise<string> {
  const res = await fetch(url, {
    signal,
    headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.9" },
  });
  if (!res.ok) throw new Error(`YouTube menjawab ${res.status} untuk ${url}`);
  return res.text();
}

async function fetchInsight(ctx: Ctx, signal: AbortSignal): Promise<FetchedInsight> {
  const [channelHtml, shortsHtml, aboutHtml] = await Promise.all([
    fetchText(CHANNEL_URL, signal),
    fetchText(`${CHANNEL_URL}/shorts`, signal).catch(() => ""),
    fetchText(`${CHANNEL_URL}/about`, signal).catch(() => ""),
  ]);

  const channelData = extractInitialData(channelHtml);
  if (!channelData) throw new Error("Data channel YouTube tidak terbaca");
  // Merge the home shelf and the Shorts tab by video ID: either surface can
  // omit a video the other shows, and a partial read must not drop it.
  const byId = new Map<string, FoundVideo>();
  for (const page of [channelData, shortsHtml ? extractInitialData(shortsHtml) : null]) {
    if (!page) continue;
    for (const video of collectVideos(page)) {
      const prev = byId.get(video.videoId);
      if (!prev || video.views > prev.views) byId.set(video.videoId, video);
    }
  }
  const found = [...byId.values()];
  if (found.length === 0) throw new Error("Tidak ada video terbaca dari halaman channel");

  const meta = collectChannelMeta(channelData);
  const shortsMeta = shortsHtml ? collectChannelMeta(extractInitialData(shortsHtml)) : null;
  const about = aboutHtml ? collectAbout(extractInitialData(aboutHtml)) : null;
  const headerVideoCount = meta.videoCount ?? shortsMeta?.videoCount ?? about?.videoCount ?? null;

  // Per-video likes + publish date live on the watch page.
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.videos);
  const existingById = new Map(existing.map((row) => [row.videoId, row]));

  const videos: FetchedVideo[] = [];
  const queue = [...found];
  const workers = Array.from({ length: 4 }, async () => {
    for (;;) {
      const item = queue.shift();
      if (!item) return;
      const prev = existingById.get(item.videoId);
      let likes: number | null = prev?.likes ?? null;
      let publishedText: string | null = prev?.publishedText ?? null;
      // Views never move backwards: the watch page can lag the channel shelf
      // (seen live: watch 423 vs shelf 531 for the same Short).
      let views = Math.max(item.views, prev?.views ?? 0);
      if (videos.length + queue.length <= MAX_WATCH_PAGES + 4) {
        try {
          const watch = parseWatchPage(
            await fetchText(`https://www.youtube.com/watch?v=${item.videoId}`, signal),
          );
          if (watch.views !== null) views = Math.max(views, watch.views);
          if (watch.likes !== null) likes = watch.likes;
          if (watch.publishedText) publishedText = watch.publishedText;
        } catch {
          // Keep channel-page numbers; a single watch page must not sink the refresh.
        }
      }
      let thumbnail: Uint8Array | null = null;
      if (!prev?.thumbnailBlobKey) {
        thumbnail = await fetchThumbnail(item.videoId, signal).catch(() => null);
      }
      videos.push({ videoId: item.videoId, title: item.title, views, likes, publishedText, thumbnail });
    }
  });
  await Promise.all(workers);

  // Partial-read protection: previously active videos this refresh did not
  // see. If the channel header still counts more videos than we read (or the
  // count is unreadable), retain their last-known numbers and flag the
  // snapshot partial instead of dropping the total. If the header count
  // matches what we read, the missing ones were genuinely removed/private.
  const seenIds = new Set(found.map((v) => v.videoId));
  const unseenActive = existing.filter((row) => row.missing === 0 && !seenIds.has(row.videoId));
  const partial =
    unseenActive.length > 0 && (headerVideoCount === null || headerVideoCount > found.length);
  if (partial) {
    for (const row of unseenActive) {
      videos.push({
        videoId: row.videoId,
        title: row.title,
        views: row.views,
        likes: row.likes,
        publishedText: row.publishedText,
        thumbnail: null,
        retained: true,
      });
    }
  }
  videos.sort((a, b) => b.views - a.views);

  return {
    fetchedAt: new Date(),
    // Total is always the sum of the same active set (read + retained), so a
    // partial read can never make the chart plunge. YouTube's own about-page
    // total lags badly (858 while the two Shorts already summed ~1.776).
    totalViews: videos.reduce((sum, v) => sum + v.views, 0),
    videoCount: headerVideoCount ?? videos.length,
    subscribers: about?.subscribers ?? meta.subscribers ?? shortsMeta?.subscribers ?? null,
    subscribersText:
      about?.subscribersText ?? meta.subscribersText ?? shortsMeta?.subscribersText ?? null,
    joinedText: about?.joinedText ?? null,
    videos,
    partial,
  };
}

async function fetchThumbnail(videoId: string, signal: AbortSignal): Promise<Uint8Array | null> {
  for (const name of ["frame0.jpg", "hqdefault.jpg"]) {
    const res = await fetch(`https://i.ytimg.com/vi/${videoId}/${name}`, {
      signal,
      headers: { "user-agent": UA },
    });
    if (res.ok) return new Uint8Array(await res.arrayBuffer());
  }
  return null;
}

async function saveInsight(ctx: Ctx, data: FetchedInsight): Promise<void> {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.videos);
  const existingById = new Map(existing.map((row) => [row.videoId, row]));

  const statements: BatchItem<"sqlite">[] = [
    db.insert(schema.channelSnapshots).values({
      fetchedAt: data.fetchedAt,
      totalViews: data.totalViews,
      videoCount: data.videoCount,
      subscribers: data.subscribers,
      subscribersText: data.subscribersText,
      joinedText: data.joinedText,
      partial: data.partial ? 1 : 0,
    }),
  ];

  for (const video of data.videos) {
    let thumbnailBlobKey = existingById.get(video.videoId)?.thumbnailBlobKey ?? null;
    if (video.thumbnail && !thumbnailBlobKey) {
      thumbnailBlobKey = `thumb-${video.videoId}.jpg`;
      try {
        await ctx.blobs.put(thumbnailBlobKey, video.thumbnail, {
          contentType: "image/jpeg",
        });
      } catch {
        thumbnailBlobKey = null;
      }
    }
    statements.push(
      db
        .insert(schema.videos)
        .values({
          videoId: video.videoId,
          title: video.title,
          views: video.views,
          likes: video.likes,
          publishedText: video.publishedText,
          thumbnailBlobKey,
          firstSeenAt: existingById.get(video.videoId)?.firstSeenAt ?? data.fetchedAt,
          lastSeenAt: data.fetchedAt,
          missing: 0,
        })
        .onConflictDoUpdate({
          target: schema.videos.videoId,
          set: {
            title: video.title,
            views: video.views,
            likes: video.likes,
            publishedText: video.publishedText,
            thumbnailBlobKey,
            lastSeenAt: data.fetchedAt,
            missing: 0,
          },
        }),
    );
    // Retained (unread) videos keep their row untouched apart from the
    // upsert above; no history point, so deltas stay honest.
    if (!video.retained) {
      statements.push(
        db.insert(schema.videoHistory).values({
          videoId: video.videoId,
          fetchedAt: data.fetchedAt,
          views: video.views,
          likes: video.likes,
        }),
      );
    }
  }

  const seenIds = data.videos.map((v) => v.videoId);
  if (seenIds.length > 0) {
    statements.push(
      db
        .update(schema.videos)
        .set({ missing: 1 })
        .where(notInArray(schema.videos.videoId, seenIds)),
    );
  }

  const cutoff = new Date(data.fetchedAt.getTime() - 400 * 24 * 60 * 60 * 1000);
  statements.push(
    db.delete(schema.channelSnapshots).where(lt(schema.channelSnapshots.fetchedAt, cutoff)),
    db.delete(schema.videoHistory).where(lt(schema.videoHistory.fetchedAt, cutoff)),
  );

  const [first, ...rest] = statements;
  if (first) await db.batch([first, ...rest]);
}

/**
 * Flags legacy partial reads (stored before the partial column existed): a
 * point that read fewer videos than both an earlier higher-total point and a
 * later point was a partial scrape, not a real drop. Genuine removals (no
 * later point with more videos) stay visible.
 */
function markPartialHistory(
  points: { fetchedAt: string; totalViews: number; videoCount: number; partial: boolean }[],
): { fetchedAt: string; totalViews: number; videoCount: number; partial: boolean }[] {
  return points.map((point, i) => {
    if (point.partial) return point;
    const earlierBigger = points
      .slice(0, i)
      .some((p) => p.videoCount > point.videoCount && p.totalViews > point.totalViews);
    const laterMore = points.slice(i + 1).some((p) => p.videoCount > point.videoCount);
    return earlierBigger && laterMore ? { ...point, partial: true } : point;
  });
}

// ---------- parsing YouTube's embedded JSON ----------

function extractInitialData(html: string): unknown {
  const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!match?.[1]) return null;
  try {
    return JSON.parse(match[1]) as unknown;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function walk(value: unknown, visit: (node: Record<string, unknown>) => void): void {
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit);
  } else if (isRecord(value)) {
    visit(value);
    for (const item of Object.values(value)) walk(item, visit);
  }
}

/**
 * "7 views" -> 7, "1.2K subscribers" -> 1200, "1.2 thousand views" -> 1200,
 * "3,456" -> 3456. YouTube's Shorts accessibility text switched from the
 * K/M form to spelled-out "thousand" at 1.000+ views, which silently
 * dropped exactly the biggest video from every refresh.
 */
function parseCount(text: string): number | null {
  const match = text
    .replace(/,/g, "")
    .match(/([\d.]+)\s*(thousand|million|billion|[KMB])?/i);
  if (!match?.[1]) return null;
  const base = Number.parseFloat(match[1]);
  if (Number.isNaN(base)) return null;
  const unit = match[2]?.toLowerCase();
  const mult =
    unit === "k" || unit === "thousand"
      ? 1_000
      : unit === "m" || unit === "million"
        ? 1_000_000
        : unit === "b" || unit === "billion"
          ? 1_000_000_000
          : 1;
  return Math.round(base * mult);
}

interface FoundVideo {
  videoId: string;
  title: string;
  views: number;
}

function collectVideos(data: unknown): FoundVideo[] {
  const byId = new Map<string, FoundVideo>();
  walk(data, (node) => {
    const lockup = node["shortsLockupViewModel"];
    if (isRecord(lockup) && typeof lockup["accessibilityText"] === "string") {
      const entityId = typeof lockup["entityId"] === "string" ? lockup["entityId"] : "";
      const videoId = entityId.replace(/^shorts-shelf-item-/, "");
      const text = lockup["accessibilityText"];
      const viewsMatch = text.match(
        /,\s*([\d.,]+(?:\s*(?:thousand|million|billion))?[KMB]?)\s*views?\s*-\s*play Short$/i,
      );
      if (videoId && viewsMatch?.[1]) {
        byId.set(videoId, {
          videoId,
          title: text.slice(0, viewsMatch.index).trim(),
          views: parseCount(viewsMatch[1]) ?? 0,
        });
      }
    }
    const renderer = node["videoRenderer"];
    if (isRecord(renderer) && typeof renderer["videoId"] === "string") {
      const titleNode = renderer["title"];
      let title = "";
      if (isRecord(titleNode)) {
        if (typeof titleNode["simpleText"] === "string") title = titleNode["simpleText"];
        else if (Array.isArray(titleNode["runs"])) {
          title = titleNode["runs"]
            .map((run) => (isRecord(run) && typeof run["text"] === "string" ? run["text"] : ""))
            .join("");
        }
      }
      const viewNode = renderer["viewCountText"];
      const viewText =
        isRecord(viewNode) && typeof viewNode["simpleText"] === "string"
          ? viewNode["simpleText"]
          : "";
      if (title && !byId.has(renderer["videoId"])) {
        byId.set(renderer["videoId"], {
          videoId: renderer["videoId"],
          title,
          views: parseCount(viewText) ?? 0,
        });
      }
    }
  });
  return [...byId.values()];
}

interface ChannelMeta {
  videoCount: number | null;
  subscribers: number | null;
  subscribersText: string | null;
}

function collectChannelMeta(data: unknown): ChannelMeta {
  const meta: ChannelMeta = { videoCount: null, subscribers: null, subscribersText: null };
  const noteSubscribers = (text: string) => {
    if (meta.subscribersText === null && /^[\d.,]+[KMB]?\s+subscribers?$/i.test(text.trim())) {
      meta.subscribersText = text.trim();
      meta.subscribers = parseCount(text);
    }
  };
  walk(data, (node) => {
    // Header badge: accessibilityLabel "1 subscriber, 2 videos" (singular
    // "subscriber" is why the count used to come back empty).
    const label = node["accessibilityLabel"];
    if (typeof label === "string") {
      const header = label.match(/^([\d.,]+[KMB]?)\s+subscribers?,\s*(\d[\d.,]*)\s+videos?$/i);
      if (header?.[1] && header[2]) {
        noteSubscribers(`${header[1]} subscribers`);
        if (meta.videoCount === null) meta.videoCount = parseCount(header[2]);
      }
    }
    const subText = node["subscriberCountText"];
    if (typeof subText === "string") noteSubscribers(subText);
    const content = node["content"];
    if (typeof content !== "string") return;
    if (meta.videoCount === null && /^\d[\d.,]*\s+videos?$/.test(content)) {
      meta.videoCount = parseCount(content);
    }
    noteSubscribers(content);
  });
  return meta;
}

function collectAbout(
  data: unknown,
): (ChannelMeta & { totalViews: number | null; joinedText: string | null }) | null {
  if (!data) return null;
  let vm: Record<string, unknown> | null = null;
  walk(data, (node) => {
    const candidate = node["aboutChannelViewModel"];
    if (!vm && isRecord(candidate)) vm = candidate;
  });
  if (!vm) return null;
  const about: Record<string, unknown> = vm;
  const joined = about["joinedDateText"];
  const result: ChannelMeta & { totalViews: number | null; joinedText: string | null } = {
    totalViews:
      typeof about["viewCountText"] === "string" ? parseCount(about["viewCountText"]) : null,
    videoCount: null,
    subscribers: null,
    subscribersText: null,
    joinedText:
      isRecord(joined) && typeof joined["content"] === "string" ? joined["content"] : null,
  };
  if (typeof about["subscriberCountText"] === "string") {
    result.subscribersText = about["subscriberCountText"];
    result.subscribers = parseCount(about["subscriberCountText"]);
  }
  for (const value of Object.values(about)) {
    const text =
      typeof value === "string"
        ? value
        : isRecord(value) && typeof value["content"] === "string"
          ? value["content"]
          : null;
    if (text && !result.subscribersText && /subscribers?$/i.test(text)) {
      result.subscribersText = text;
      result.subscribers = parseCount(text);
    }
  }
  const meta = collectChannelMeta(data);
  result.videoCount = meta.videoCount;
  if (!result.subscribersText) {
    result.subscribersText = meta.subscribersText;
    result.subscribers = meta.subscribers;
  }
  return result;
}

function parseWatchPage(html: string): {
  views: number | null;
  likes: number | null;
  publishedText: string | null;
} {
  const viewsMatch = html.match(
    /"views":\{"simpleText":"([^"]+)"\},"publishDate":\{"simpleText":"([^"]+)"\}/,
  );
  const likesMatch = html.match(
    /"factoidRenderer":\{"value":\{"simpleText":"([\d.,]+[KMB]?)"\},"label":\{"simpleText":"Likes"\}/,
  );
  return {
    views: viewsMatch?.[1] ? parseCount(viewsMatch[1]) : null,
    likes: likesMatch?.[1] ? parseCount(likesMatch[1]) : null,
    publishedText: viewsMatch?.[2] ?? null,
  };
}
