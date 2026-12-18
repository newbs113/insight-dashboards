import {
defineAction,
finishBackgroundRefresh,
refreshStatus,
refreshStatusSchema,
startBackgroundRefresh,
z,
type ActionsModule,
} from "@hatch/space-sdk";
import { asc, desc, lt } from "drizzle-orm";
import * as schema from "./schema";

const REFRESH_KEY = "facebook-insights";

const nullableInt = z.number().int().nullable().default(null);

const reelInput = z.object({
  postId: z.string().min(1),
  title: z.string().min(1).max(200),
  url: z.string().url(),
  publishedAt: z.string().min(1),
  views: nullableInt,
  uniqueViewers: nullableInt,
  engagements: nullableInt,
  reactions: nullableInt,
  comments: nullableInt,
  shares: nullableInt,
  saves: nullableInt,
  netFollows: nullableInt,
  avgWatchSeconds: z.number().nullable().default(null),
});

const snapshotShape = z.object({
  capturedAt: z.string(),
  accountName: z.string(),
  consentStatus: z.enum(["ok", "consent_required", "partial"]),
  followerCount: z.number().nullable(),
  views28d: z.number().nullable(),
  views7d: z.number().nullable(),
  uniqueViewers28d: z.number().nullable(),
  engagement28d: z.number().nullable(),
  profileVisits28d: z.number().nullable(),
  newFollowers28d: z.number().nullable(),
  unfollowers28d: z.number().nullable(),
  netFollowers28d: z.number().nullable(),
  publishedContent28d: z.number().nullable(),
  oneMinuteViews28d: z.number().nullable(),
  earningsText: z.string().nullable(),
  totalReactions: z.number().nullable(),
  totalComments: z.number().nullable(),
  totalShares: z.number().nullable(),
  reelsTracked: z.number().nullable(),
  note: z.string().nullable(),
});

const reelShape = z.object({
  postId: z.string(),
  title: z.string(),
  url: z.string(),
  publishedAt: z.string(),
  views: z.number().nullable(),
  uniqueViewers: z.number().nullable(),
  engagements: z.number().nullable(),
  reactions: z.number().nullable(),
  comments: z.number().nullable(),
  shares: z.number().nullable(),
  saves: z.number().nullable(),
  netFollows: z.number().nullable(),
  avgWatchSeconds: z.number().nullable(),
  updatedAt: z.string(),
});

const REFRESH_MESSAGE = [
  "Perbarui insight Facebook untuk dashboard monitoring Insight Facebook (slug: insight-facebook). Ini tugas baca-saja: jangan posting, jangan komentar, jangan generate apa pun.",
  "",
  "Langkah:",
  "1. Baca panduan konektor Facebook: /opt/hatch/connectors/facebook_cli/CONNECTOR.md dan references/pro-tools.md di folder yang sama.",
  "2. Jalankan `/opt/hatch/bin/facebook-cli me` dan pastikan akunnya Jo Nanda Sept (akun terpantau dashboard ini, bukan Page NOLEP Gaming). Bila akun aktif berbeda, jangan simpan angka akun lain.",
  "3. Coba insight profesional: `pro-tools profile-get --time-range last_28d --fields follower_count,views,unique_viewers,engagement,profile_visits,new_followers,unfollowers,net_followers,published_content,one_minute_video_views,earnings`, lalu `pro-tools profile-get --time-range last_7d --fields views`, dan `pro-tools post-list --time-range last_28d --limit 10 --fields views,unique_viewers,engagements,saves,net_follows,video_average_watch_time`.",
  "4. Kalau hasilnya PROFESSIONAL_CONSENT_REQUIRED, consentStatus='consent_required' dan semua metrik profesional (views, follower, earnings, dll) diisi null — JANGAN mengarang angka. Lanjut ke langkah 5 untuk data yang tetap bisa dibaca.",
  "5. Ambil Reels terbaru dari timeline akun sendiri: `timeline fetch --profile-id <fb_user_id dari me> --limit 10`, pilih post video/Reel (url mengandung /reel/), maksimal 10 terbaru. Untuk tiap Reel jalankan `post reactions read --post-id <id>` dan `post comments read --post-id <id> --limit 20` untuk total reaksi dan jumlah komentar (ikuti paging komentar bila ada; kalau tidak bisa memastikan total, isi null). Catat juga jumlah dibagikan (shares) per Reel bila timeline/post mengembalikannya; bila tidak tersedia isi shares null, jangan mengarang.",
  "6. Gabungkan: kalau pro-tools post-list berhasil, pakai views/engagements/saves/netFollows/avgWatchSeconds per post dari sana (cocokkan object_id dengan post_id timeline bila sama; kalau tidak cocok, tetap simpan baris pro-tools dengan title singkat dari caption bila tersedia, atau 'Reel Facebook').",
  "7. Simpan lewat action saveInsights: accountName, consentStatus ('ok' bila pro-tools berhasil penuh, 'partial' bila sebagian, 'consent_required' bila ditolak consent), metrik akun 28 hari + views7d, earningsText apa adanya dari Facebook (null bila tidak ada), totalReactions, totalComments & totalShares dari Reels yang dilacak (totalShares null bila shares per Reel tidak terbaca), reelsTracked = jumlah Reels, note singkat bahasa Indonesia tentang sumber/keterbatasan, dan reels[] berisi postId, title singkat (frasa pertama caption, maks ~60 karakter, tanpa hashtag), url, publishedAt ISO, dan metrik per Reel (null bila tidak tersedia).",
  "Hanya laporkan angka yang benar-benar dikembalikan Facebook. Jangan menyalin transkrip video.",
].join("\n");

export const Actions = {
  getDashboard: defineAction({
    description:
      "Returns the latest Facebook insight snapshot, tracked Reels, snapshot history for the trend chart, and refresh status.",
    request: z.object({}),
    response: z.object({
      snapshot: snapshotShape.nullable(),
      reels: z.array(reelShape),
      history: z.array(
        z.object({
          capturedAt: z.string(),
          views28d: z.number().nullable(),
          followerCount: z.number().nullable(),
          totalReactions: z.number().nullable(),
          totalComments: z.number().nullable(),
          totalShares: z.number().nullable(),
        }),
      ),
      status: refreshStatusSchema,
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [latest] = await db
        .select()
        .from(schema.snapshots)
        .orderBy(desc(schema.snapshots.capturedAt))
        .limit(1);
      const reelRows = await db.select().from(schema.reels).orderBy(desc(schema.reels.publishedAt)).limit(30);
      const historyRows = await db
        .select()
        .from(schema.snapshots)
        .orderBy(asc(schema.snapshots.capturedAt))
        .limit(90);
      const reels = reelRows
        .map((r) => ({
          postId: r.postId,
          title: r.title,
          url: r.url,
          publishedAt: r.publishedAt.toISOString(),
          views: r.views,
          uniqueViewers: r.uniqueViewers,
          engagements: r.engagements,
          reactions: r.reactions,
          comments: r.comments,
          shares: r.shares,
          saves: r.saves,
          netFollows: r.netFollows,
          avgWatchSeconds: r.avgWatchSeconds,
          updatedAt: r.updatedAt.toISOString(),
        }))
        .sort((a, b) => {
          if (a.views != null && b.views != null) return b.views - a.views;
          if (a.views != null) return -1;
          if (b.views != null) return 1;
          return b.publishedAt.localeCompare(a.publishedAt);
        });
      return {
        snapshot: latest
          ? {
              capturedAt: latest.capturedAt.toISOString(),
              accountName: latest.accountName,
              consentStatus: latest.consentStatus,
              followerCount: latest.followerCount,
              views28d: latest.views28d,
              views7d: latest.views7d,
              uniqueViewers28d: latest.uniqueViewers28d,
              engagement28d: latest.engagement28d,
              profileVisits28d: latest.profileVisits28d,
              newFollowers28d: latest.newFollowers28d,
              unfollowers28d: latest.unfollowers28d,
              netFollowers28d: latest.netFollowers28d,
              publishedContent28d: latest.publishedContent28d,
              oneMinuteViews28d: latest.oneMinuteViews28d,
              earningsText: latest.earningsText,
              totalReactions: latest.totalReactions,
              totalComments: latest.totalComments,
              totalShares: latest.totalShares,
              reelsTracked: latest.reelsTracked,
              note: latest.note,
            }
          : null,
        reels,
        history: historyRows.map((s) => ({
          capturedAt: s.capturedAt.toISOString(),
          views28d: s.views28d,
          followerCount: s.followerCount,
          totalReactions: s.totalReactions,
          totalComments: s.totalComments,
          totalShares: s.totalShares,
        })),
        status: await refreshStatus(ctx, REFRESH_KEY),
      };
    },
  }),

  refreshInsights: defineAction({
    description:
      "Starts a background refresh of Facebook Reels insights (scheduled daily and from the dashboard button); results are saved through saveInsights.",
    request: z.object({}),
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx) {
      const status = await startBackgroundRefresh(ctx, REFRESH_KEY, {
        message: REFRESH_MESSAGE,
        expectsAction: "saveInsights",
        label: "insight Facebook",
        timeoutMs: 5 * 60 * 1000,
      });
      return { status };
    },
  }),

  saveInsights: defineAction({
    description:
      "Saves a Facebook insight snapshot and per-Reel metrics gathered by the refresh task; unavailable metrics stay null.",
    request: z.object({
      accountName: z.string().min(1).max(120),
      consentStatus: z.enum(["ok", "consent_required", "partial"]),
      followerCount: nullableInt,
      views28d: nullableInt,
      views7d: nullableInt,
      uniqueViewers28d: nullableInt,
      engagement28d: nullableInt,
      profileVisits28d: nullableInt,
      newFollowers28d: nullableInt,
      unfollowers28d: nullableInt,
      netFollowers28d: nullableInt,
      publishedContent28d: nullableInt,
      oneMinuteViews28d: nullableInt,
      earningsText: z.string().max(120).nullable().default(null),
      totalReactions: nullableInt,
      totalComments: nullableInt,
      totalShares: nullableInt,
      reelsTracked: nullableInt,
      note: z.string().max(500).nullable().default(null),
      reels: z.array(reelInput).max(30).default([]),
    }),
    response: z.object({ ok: z.boolean(), status: refreshStatusSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const status = await finishBackgroundRefresh(ctx, REFRESH_KEY, {
        label: "insight Facebook",
        data: args,
        isEmpty: () => false,
        save: async (data) => {
          await db.insert(schema.snapshots).values({
            capturedAt: now,
            accountName: data.accountName,
            consentStatus: data.consentStatus,
            followerCount: data.followerCount,
            views28d: data.views28d,
            views7d: data.views7d,
            uniqueViewers28d: data.uniqueViewers28d,
            engagement28d: data.engagement28d,
            profileVisits28d: data.profileVisits28d,
            newFollowers28d: data.newFollowers28d,
            unfollowers28d: data.unfollowers28d,
            netFollowers28d: data.netFollowers28d,
            publishedContent28d: data.publishedContent28d,
            oneMinuteViews28d: data.oneMinuteViews28d,
            earningsText: data.earningsText,
            totalReactions: data.totalReactions,
            totalComments: data.totalComments,
            totalShares: data.totalShares,
            reelsTracked: data.reelsTracked ?? data.reels.length,
            note: data.note,
          });
          for (const reel of data.reels) {
            const published = new Date(reel.publishedAt);
            const values = {
              postId: reel.postId,
              title: reel.title,
              url: reel.url,
              publishedAt: Number.isNaN(published.getTime()) ? now : published,
              views: reel.views,
              uniqueViewers: reel.uniqueViewers,
              engagements: reel.engagements,
              reactions: reel.reactions,
              comments: reel.comments,
              shares: reel.shares,
              saves: reel.saves,
              netFollows: reel.netFollows,
              avgWatchSeconds: reel.avgWatchSeconds,
              updatedAt: now,
            };
            await db
              .insert(schema.reels)
              .values(values)
              .onConflictDoUpdate({ target: schema.reels.postId, set: values });
          }
          // Keep history bounded: drop snapshots older than 90 days.
          await db
            .delete(schema.snapshots)
            .where(lt(schema.snapshots.capturedAt, new Date(now.getTime() - 90 * 24 * 3600 * 1000)));
        },
      });
      ctx.invalidateQueries();
      return { ok: true, status };
    },
  }),
} satisfies ActionsModule;
