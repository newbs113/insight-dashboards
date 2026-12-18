// Insight TikTok — monitoring-only dashboard actions.
//
// Account pinned: TikTok @miubukanmio_ (Miu & Mio serial).
//
// Data flow: `refreshInsights` (cron tiap 10 menit + tombol manual) starts
// a background agent task that reads the account, then writes back through
// `saveInsights`. Each successful read becomes a snapshot so the dashboard
// can show deltas and trends.
//
// Why an agent task: the anonymous public profile page does not return
// this account's stats (probed 2026-12-18: statusCode 10221, no userInfo,
// while control accounts returned full stats). The signed-in browser
// session is the read path that actually has the numbers.
//
// Hard rules (same as Joe's other insight dashboards):
// - A refresh NEVER starts a fresh TikTok sign-in, never fills
//   credentials, and never triggers a verification prompt on Joe's phone.
//   Authenticated reads only from a session already signed in as
//   @miubukanmio_; otherwise silent public fallback.
// - Actual numbers only: a snapshot stores exactly what that one refresh
//   read. Abbreviated counts ("2,5 rb", "1.2K") are never converted into
//   exact-looking integers; unread fields stay null and show as
//   "Belum terbaca". Nothing is carried over from older snapshots.
// - Totals shown beside per-video numbers are sums of those exact
//   per-video numbers, null when any listed video lacks that number.

import {
defineAction,
finishBackgroundRefresh,
refreshStatus,
refreshStatusSchema,
startBackgroundRefresh,
z,
type ActionsModule,
} from "@hatch/space-sdk";
import { desc, eq, inArray } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";

const REFRESH_KEY = "insight";
const HANDLE = "miubukanmio_";
const PROFILE_URL = "https://www.tiktok.com/@miubukanmio_";

const videoOut = z.object({
  videoKey: z.string(),
  caption: z.string(),
  url: z.string(),
  publishedAt: z.string().nullable(),
  views: z.number().nullable(),
  likes: z.number().nullable(),
  comments: z.number().nullable(),
  shares: z.number().nullable(),
  viewsDelta: z.number().nullable(),
});

const snapshotOut = z.object({
  id: z.number(),
  capturedAt: z.string(),
  displayName: z.string().nullable(),
  handle: z.string().nullable(),
  followers: z.number().nullable(),
  following: z.number().nullable(),
  totalLikes: z.number().nullable(),
  videoCount: z.number().nullable(),
  source: z.string().nullable(),
});

type Metric = "views" | "likes" | "comments" | "shares";

// Sum of one metric across listed videos, only when every listed video
// has an exact count. A partial sum is never presented as a total.
function sumExact(
  rows: Record<Metric, number | null>[],
  metric: Metric,
): number | null {
  if (rows.length === 0 || rows.some((r) => r[metric] == null)) return null;
  return rows.reduce((sum, r) => sum + (r[metric] ?? 0), 0);
}

export const Actions = {
  getDashboard: defineAction({
    description:
      "Returns the latest and previous TikTok @miubukanmio_ insight snapshots, per-video numbers with view deltas, computed totals, snapshot history for the trend chart, the last refresh check, and refresh status.",
    request: z.object({}),
    response: z.object({
      handle: z.string(),
      profileUrl: z.string(),
      latest: snapshotOut.nullable(),
      previous: snapshotOut.nullable(),
      videos: z.array(videoOut),
      totals: z.object({
        views: z.number().nullable(),
        likes: z.number().nullable(),
        comments: z.number().nullable(),
        shares: z.number().nullable(),
      }),
      totalViewsDelta: z.number().nullable(),
      followersDelta: z.number().nullable(),
      history: z.array(
        z.object({
          capturedAt: z.string(),
          followers: z.number().nullable(),
          totalViews: z.number().nullable(),
        }),
      ),
      lastCheck: z
        .object({
          checkedAt: z.string(),
          state: z.enum(["ok", "gagal"]),
          message: z.string().nullable(),
        })
        .nullable(),
      status: refreshStatusSchema,
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const snaps = await db
        .select()
        .from(schema.snapshots)
        .orderBy(desc(schema.snapshots.id))
        .limit(2);
      const latest = snaps[0] ?? null;
      const previous = snaps[1] ?? null;

      let videos: z.infer<typeof videoOut>[] = [];
      let totals: {
        views: number | null;
        likes: number | null;
        comments: number | null;
        shares: number | null;
      } = { views: null, likes: null, comments: null, shares: null };
      let totalViewsDelta: number | null = null;
      if (latest) {
        const rows = await db
          .select()
          .from(schema.videoSnapshots)
          .where(eq(schema.videoSnapshots.snapshotId, latest.id));
        const prevViews = new Map<string, number | null>();
        let prevRows: typeof rows = [];
        if (previous) {
          prevRows = await db
            .select()
            .from(schema.videoSnapshots)
            .where(eq(schema.videoSnapshots.snapshotId, previous.id));
          for (const r of prevRows) prevViews.set(r.videoKey, r.views);
        }
        totals = {
          views: sumExact(rows, "views"),
          likes: sumExact(rows, "likes"),
          comments: sumExact(rows, "comments"),
          shares: sumExact(rows, "shares"),
        };
        const prevTotal = sumExact(prevRows, "views");
        const latestKeys = new Set(rows.map((r) => r.videoKey));
        if (
          totals.views != null &&
          prevTotal != null &&
          prevRows.every((r) => latestKeys.has(r.videoKey))
        ) {
          totalViewsDelta = totals.views - prevTotal;
        }
        videos = rows
          .map((r) => {
            const before = prevViews.get(r.videoKey);
            return {
              videoKey: r.videoKey,
              caption: r.caption,
              url: r.url,
              publishedAt: r.publishedAt,
              views: r.views,
              likes: r.likes,
              comments: r.comments,
              shares: r.shares,
              viewsDelta:
                r.views != null && before != null ? r.views - before : null,
            };
          })
          .sort((a, b) => (b.views ?? -1) - (a.views ?? -1));
      }

      const historyRows = (
        await db
          .select()
          .from(schema.snapshots)
          .orderBy(desc(schema.snapshots.id))
          .limit(288)
      ).reverse();
      const historyVideoRows =
        historyRows.length > 0
          ? await db
              .select()
              .from(schema.videoSnapshots)
              .where(
                inArray(
                  schema.videoSnapshots.snapshotId,
                  historyRows.map((s) => s.id),
                ),
              )
          : [];
      const historyBySnapshot = new Map<
        number,
        Record<Metric, number | null>[]
      >();
      for (const r of historyVideoRows) {
        const list = historyBySnapshot.get(r.snapshotId) ?? [];
        list.push(r);
        historyBySnapshot.set(r.snapshotId, list);
      }
      const checkRows = await db
        .select()
        .from(schema.checks)
        .orderBy(desc(schema.checks.id))
        .limit(1);
      const lastCheck = checkRows[0] ?? null;

      const toOut = (s: typeof latest) =>
        s
          ? {
              id: s.id,
              capturedAt: s.capturedAt.toISOString(),
              displayName: s.displayName,
              handle: s.handle,
              followers: s.followers,
              following: s.following,
              totalLikes: s.totalLikes,
              videoCount: s.videoCount,
              source: s.source,
            }
          : null;

      return {
        handle: HANDLE,
        profileUrl: PROFILE_URL,
        latest: toOut(latest),
        previous: toOut(previous),
        videos,
        totals,
        totalViewsDelta,
        followersDelta:
          latest?.followers != null && previous?.followers != null
            ? latest.followers - previous.followers
            : null,
        history: historyRows.map((s) => ({
          capturedAt: s.capturedAt.toISOString(),
          followers: s.followers,
          totalViews: sumExact(historyBySnapshot.get(s.id) ?? [], "views"),
        })),
        lastCheck: lastCheck
          ? {
              checkedAt: lastCheck.checkedAt.toISOString(),
              state: lastCheck.state,
              message: lastCheck.message,
            }
          : null,
        status: await refreshStatus(ctx, REFRESH_KEY),
      };
    },
  }),

  refreshInsights: defineAction({
    description:
      "Starts a background refresh of the TikTok @miubukanmio_ profile and per-video numbers; runs every 10 minutes on a schedule and from the dashboard's refresh button. Never starts a TikTok sign-in or verification: authenticated numbers are read only from an already-signed-in session, otherwise public data is used. Only exact numbers read in that refresh are stored.",
    request: z.object({}),
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx) {
      const message = [
        `Perbarui insight dashboard "Insight TikTok" (slug: insight-tiktok), dashboard monitoring akun TikTok milik Joe: @${HANDLE} (${PROFILE_URL}), nama tampilan "Kamikucing", rumah serial cerita orisinal kucing Miu & Mio. Akun ini sebelumnya bernama @tahusegiempat_ lalu diganti Joe menjadi @${HANDLE}; handle lama sudah tidak ada, jangan cari handle lama. Ini akun TikTok-nya; jangan pakai angka Instagram @stulimcats___ atau akun lain.`,
        [
          "ATURAN KERAS — JANGAN PERNAH MEMICU LOGIN/VERIFIKASI:",
          "- Refresh ini TIDAK BOLEH memulai sign-in TikTok baru dalam keadaan apa pun, baik refresh terjadwal tiap 10 menit maupun refresh manual dari dashboard.",
          "- JANGAN mengisi email/password/kode apa pun, JANGAN mengetuk tombol \"Log in\"/\"Masuk\" yang mengarah ke form kredensial, dan JANGAN memicu prompt verifikasi/approval apa pun ke HP Joe.",
          `- Angka akun HANYA boleh dibaca dari sesi browser yang sudah login sebagai @${HANDLE}. Verifikasi dulu akun aktifnya persis @${HANDLE} sebelum membaca angka apa pun; bila akun aktifnya berbeda, JANGAN baca angkanya — laporkan state "gagal" dengan pesan singkat.`,
          `- Bila sesi tidak login atau TikTok meminta login/verifikasi: BERHENTI di situ, jangan berinteraksi dengan halaman itu, lalu coba baca halaman publik ${PROFILE_URL} tanpa login dan isi sourceKind "publik". Bila halaman publik juga tidak menampilkan angka (akun ini memang tidak terbaca anonim), laporkan state "gagal" dengan pesan singkat berbahasa Indonesia. Jangan meminta kode atau approval ke Joe.`,
        ].join("\n"),
        [
          "Data yang dibaca:",
          `- Profil @${HANDLE}: nama tampilan (display name), handle, jumlah Pengikut (followers), jumlah Mengikuti (following), total Suka (likes) di profil, dan jumlah video publik yang tampil di grid profil.`,
          "- Daftar video PUBLIK yang tampil di grid profil (maksimal 50): caption/judul, URL video, tanggal tayang (YYYY-MM-DD bila terbaca), dan per video: views (ditonton), likes (suka), comments (komentar), shares (dibagikan). Buka halaman videonya bila angka per video tidak tampil persis di grid.",
          "- Video privat \"Only me\" TIDAK dimasukkan ke daftar dan tidak dihitung; yang dimonitor hanya video publik. Bila grid publik kosong (0 video publik), itu keadaan yang sah: isi videoCount 0 dan videos kosong, tetap laporkan angka profilnya.",
        ].join("\n"),
        [
          "ANGKA AKTUAL SAJA — dashboard hanya menampilkan angka persis dari bacaan kali ini:",
          "- Semua angka harus benar-benar terbaca pada refresh ini. JANGAN menyalin angka dari dashboard, snapshot lama, memory, atau chat. Field yang kamu isi null akan tampil \"Belum terbaca\", jadi null hanya untuk yang memang tidak terbaca persis.",
          "- Angka singkatan BUKAN angka persis: \"2,5 rb\", \"1.2K\", \"12,3 rb\" dan sejenisnya JANGAN dikonversi menjadi 2500/1200/12300. Cari angka persisnya (mis. di halaman video atau tooltip/hover); kalau yang tampil hanya singkatan, isi field itu null.",
          "- videoKey pakai ID video TikTok dari URL bila ada, selain itu URL videonya.",
          "- Isi sourceKind \"login\" hanya bila angka benar-benar dibaca dari sesi yang sudah login sebagai akun ini; selain itu \"publik\". Sebutkan singkat di message bila sesi login tidak aktif.",
        ].join("\n"),
        "Kalau pembacaan gagal total, laporkan state \"gagal\" dengan pesan singkat berbahasa Indonesia. Jangan mengarang angka apa pun. Simpan hasilnya lewat action yang diminta. Ini tugas monitoring saja: jangan upload, edit, hapus, like, follow, atau generate apa pun, dan jangan menghubungi Joe untuk approval apa pun.",
      ].join("\n\n");
      const status = await startBackgroundRefresh(ctx, REFRESH_KEY, {
        message,
        expectsAction: "saveInsights",
        label: "insight TikTok",
        timeoutMs: 5 * 60 * 1000,
      });
      ctx.invalidateQueries();
      return { status };
    },
  }),

  saveInsights: defineAction({
    description:
      "Saves one TikTok insight refresh result exactly as read: a profile snapshot with per-video numbers where unread fields stay null (never filled from older snapshots, never synthesized), or a failure note.",
    request: z.object({
      state: z.enum(["ok", "gagal"]),
      message: z.string().trim().max(500).nullable().default(null),
      displayName: z.string().trim().max(200).nullable().default(null),
      handle: z.string().trim().max(120).nullable().default(null),
      followers: z.number().int().nonnegative().nullable().default(null),
      following: z.number().int().nonnegative().nullable().default(null),
      totalLikes: z.number().int().nonnegative().nullable().default(null),
      videoCount: z.number().int().nonnegative().nullable().default(null),
      source: z.string().trim().max(200).nullable().default(null),
      sourceKind: z.enum(["login", "publik"]).nullable().default(null),
      videos: z
        .array(
          z.object({
            videoKey: z.string().trim().min(1).max(300),
            caption: z.string().trim().min(1).max(500),
            url: z.string().trim().min(1).max(500),
            publishedAt: z.string().trim().max(40).nullable().default(null),
            views: z.number().int().nonnegative().nullable().default(null),
            likes: z.number().int().nonnegative().nullable().default(null),
            comments: z.number().int().nonnegative().nullable().default(null),
            shares: z.number().int().nonnegative().nullable().default(null),
          }),
        )
        .max(100)
        .default([]),
    }),
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const status = await finishBackgroundRefresh(ctx, REFRESH_KEY, {
        data: args,
        isEmpty: () => false,
        label: "insight TikTok",
        save: async (data) => {
          const hasIncomingData =
            data.followers != null ||
            data.following != null ||
            data.totalLikes != null ||
            data.videoCount != null ||
            data.videos.length > 0;
          const handleOk =
            data.handle == null ||
            data.handle.replace(/^@/, "").toLowerCase() === HANDLE;
          const effectiveState =
            data.state === "ok" && hasIncomingData && handleOk
              ? "ok"
              : "gagal";
          const checkMessage =
            data.state === "ok" && !handleOk
              ? `Refresh membaca akun lain (${data.handle}), bukan @${HANDLE}; angka tidak disimpan.`
              : data.state === "ok" && !hasIncomingData
                ? [
                    data.message,
                    "Refresh tidak membaca angka apa pun; tidak ada snapshot baru, angka terakhir yang terbaca tetap tampil dengan waktu bacanya.",
                  ]
                    .filter(Boolean)
                    .join(" ")
                : data.message;
          const statements: BatchItem<"sqlite">[] = [
            db.insert(schema.checks).values({
              state: effectiveState,
              message: checkMessage,
            }),
          ];
          if (effectiveState === "ok") {
            const kind = data.sourceKind ?? "publik";
            const sourceLabel =
              data.source && !/^https?:\/\//i.test(data.source)
                ? data.source
                : kind === "login"
                  ? "Sesi TikTok yang sudah login"
                  : "Halaman publik TikTok";
            const readVideos = [
              ...new Map(
                data.videos.map((v) => [
                  v.videoKey,
                  {
                    videoKey: v.videoKey,
                    caption: v.caption,
                    url: v.url,
                    publishedAt: v.publishedAt,
                    views: v.views,
                    likes: v.likes,
                    comments: v.comments,
                    shares: v.shares,
                  },
                ]),
              ).values(),
            ];
            const [snap] = await db
              .insert(schema.snapshots)
              .values({
                displayName: data.displayName,
                handle: data.handle?.replace(/^@/, "") ?? HANDLE,
                followers: data.followers,
                following: data.following,
                totalLikes: data.totalLikes,
                videoCount: data.videoCount,
                source: sourceLabel,
              })
              .returning({ id: schema.snapshots.id });
            if (snap && readVideos.length > 0) {
              statements.push(
                db.insert(schema.videoSnapshots).values(
                  readVideos.map((v) => ({ snapshotId: snap.id, ...v })),
                ),
              );
            }
          }
          const [first, ...rest] = statements;
          if (first) await db.batch([first, ...rest]);
        },
      });
      ctx.invalidateQueries();
      return { status };
    },
  }),
} satisfies ActionsModule;
