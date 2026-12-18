// Insight YT Klipping Core — monitoring-only dashboard actions.
//
// Data flow: `refreshInsights` (cron tiap 15 menit + tombol manual) starts a
// background agent task that reads the mokomok (@mokomokx) channel, then
// writes back through `saveInsights`. Each successful read becomes a
// snapshot so the dashboard can show deltas and trends.
//
// Hard rule (2026-12-16, after a scheduled refresh triggered a Google
// verification prompt on Joe's phone): a refresh NEVER starts a fresh
// Google sign-in, never fills credentials, and never triggers a
// verification/approval prompt. YouTube Studio is read only when the
// existing browser session is already logged in as mokomok; if Studio asks
// for login/verification, the refresh silently falls back to public
// channel/video data.
//
// Actual numbers only (2026-12-18, Joe: "tampilin angka sesuai aktual aja
// didashboard"): a snapshot stores exactly what that one refresh read —
// no numbers carried forward from older snapshots, no videos retained
// from a previous read, no synthesized totals, and abbreviated public
// counts ("2,5 rb") are never converted into exact-looking integers.
// Anything not read exactly in that refresh is null and shows as
// "Belum terbaca". The hero total is the sum of the per-video views in
// the latest read (only when every listed video has an exact count), so
// it can never disagree with the per-video numbers beside it; the
// channel total read from the source is only a labelled fallback when
// that sum cannot be computed.

import {
defineAction,
finishBackgroundRefresh,
refreshStatus,
refreshStatusSchema,
startBackgroundRefresh,
z,
type ActionsModule,
type Ctx,
} from "@hatch/space-sdk";
import { desc, eq, inArray } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";

const REFRESH_KEY = "insight";

const videoOut = z.object({
  videoKey: z.string(),
  title: z.string(),
  url: z.string(),
  publishedAt: z.string().nullable(),
  views: z.number().nullable(),
  likes: z.number().nullable(),
  comments: z.number().nullable(),
  viewsDelta: z.number().nullable(),
});

const snapshotOut = z.object({
  id: z.number(),
  capturedAt: z.string(),
  channelName: z.string().nullable(),
  handle: z.string().nullable(),
  subscribers: z.number().nullable(),
  totalViews: z.number().nullable(),
  videoCount: z.number().nullable(),
  source: z.string().nullable(),
});

async function readConfig(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.channelConfig)
    .where(eq(schema.channelConfig.id, 1))
    .limit(1);
  return rows[0] ?? null;
}

// Sum of per-video views for one snapshot, only when every listed video
// has an exact count. A partial sum is never presented as a total.
function sumExactViews(rows: { views: number | null }[]): number | null {
  if (rows.length === 0 || rows.some((r) => r.views == null)) return null;
  return rows.reduce((sum, r) => sum + (r.views ?? 0), 0);
}

export const Actions = {
  getDashboard: defineAction({
    description:
      "Returns the monitored channel config, the latest and previous insight snapshots, per-video numbers with view deltas, snapshot history for the trend chart, the last refresh check, and refresh status.",
    request: z.object({}),
    response: z.object({
      config: z.object({
        handle: z.string().nullable(),
        channelUrl: z.string().nullable(),
        channelName: z.string().nullable(),
        note: z.string().nullable(),
      }),
      latest: snapshotOut.nullable(),
      previous: snapshotOut.nullable(),
      videos: z.array(videoOut),
      // Sum of the exact per-video views in the latest read; null when any
      // listed video's views were not read exactly. This is the hero
      // total, so it always matches the per-video numbers shown.
      videoViewsTotal: z.number().nullable(),
      // Change in that sum since the previous snapshot, only when both
      // sums are complete and no previously listed video disappeared
      // from the latest read (a partial read must not fake a drop).
      videoViewsDelta: z.number().nullable(),
      history: z.array(
        z.object({
          capturedAt: z.string(),
          subscribers: z.number().nullable(),
          videoViewsTotal: z.number().nullable(),
        }),
      ),
      lastCheck: z
        .object({
          checkedAt: z.string(),
          state: z.enum(["ok", "belum_ada_channel", "gagal"]),
          message: z.string().nullable(),
        })
        .nullable(),
      status: refreshStatusSchema,
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const config = await readConfig(ctx);
      const snaps = await db
        .select()
        .from(schema.snapshots)
        .orderBy(desc(schema.snapshots.id))
        .limit(2);
      const latest = snaps[0] ?? null;
      const previous = snaps[1] ?? null;

      let videos: z.infer<typeof videoOut>[] = [];
      let videoViewsTotal: number | null = null;
      let videoViewsDelta: number | null = null;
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
        videoViewsTotal = sumExactViews(rows);
        const prevTotal = sumExactViews(prevRows);
        const latestKeys = new Set(rows.map((r) => r.videoKey));
        if (
          videoViewsTotal != null &&
          prevTotal != null &&
          prevRows.every((r) => latestKeys.has(r.videoKey))
        ) {
          videoViewsDelta = videoViewsTotal - prevTotal;
        }
        videos = rows
          .map((r) => {
            const before = prevViews.get(r.videoKey);
            return {
              videoKey: r.videoKey,
              title: r.title,
              url: r.url,
              publishedAt: r.publishedAt,
              views: r.views,
              likes: r.likes,
              comments: r.comments,
              viewsDelta:
                r.views != null && before != null ? r.views - before : null,
            };
          })
          .sort((a, b) => (b.views ?? -1) - (a.views ?? -1));
      }

      // Newest 180 snapshots, presented oldest-first for the trend chart.
      const historyRows = (
        await db
          .select()
          .from(schema.snapshots)
          .orderBy(desc(schema.snapshots.id))
          .limit(180)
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
      const historyViewsBySnapshot = new Map<number, { views: number | null }[]>();
      for (const r of historyVideoRows) {
        const list = historyViewsBySnapshot.get(r.snapshotId) ?? [];
        list.push(r);
        historyViewsBySnapshot.set(r.snapshotId, list);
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
              channelName: s.channelName,
              handle: s.handle,
              subscribers: s.subscribers,
              totalViews: s.totalViews,
              videoCount: s.videoCount,
              source: s.source,
            }
          : null;

      return {
        config: {
          handle: config?.handle ?? null,
          channelUrl: config?.channelUrl ?? null,
          channelName: config?.channelName ?? null,
          note: config?.note ?? null,
        },
        latest: toOut(latest),
        previous: toOut(previous),
        videos,
        videoViewsTotal,
        videoViewsDelta,
        history: historyRows.map((s) => ({
          capturedAt: s.capturedAt.toISOString(),
          subscribers: s.subscribers,
          videoViewsTotal: sumExactViews(
            historyViewsBySnapshot.get(s.id) ?? [],
          ),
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

  setChannel: defineAction({
    description:
      "Sets which YouTube channel this dashboard monitors (handle or channel URL) and an optional status note shown on the dashboard.",
    request: z.object({
      handle: z.string().trim().max(120).default(""),
      channelUrl: z.string().trim().max(300).default(""),
      note: z.string().trim().max(500).default(""),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const values = {
        id: 1,
        handle: args.handle || null,
        channelUrl: args.channelUrl || null,
        note: args.note || null,
        updatedAt: new Date(),
      };
      await db
        .insert(schema.channelConfig)
        .values(values)
        .onConflictDoUpdate({
          target: schema.channelConfig.id,
          set: {
            handle: values.handle,
            channelUrl: values.channelUrl,
            note: values.note,
            updatedAt: values.updatedAt,
          },
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  refreshInsights: defineAction({
    description:
      "Starts a background refresh of the mokomok channel and per-video insight numbers; runs every 15 minutes on a schedule and from the dashboard's refresh button. Never starts a Google sign-in or verification: YouTube Studio is read only from an already-logged-in session, otherwise public data is used. Only exact numbers read in that refresh are stored; abbreviated counts and unread fields stay null instead of being converted or carried over from older snapshots.",
    request: z.object({}),
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx) {
      const config = await readConfig(ctx);
      const known = [
        config?.channelName ? `Nama channel tercatat: ${config.channelName}` : null,
        config?.handle ? `Handle tercatat: ${config.handle}` : null,
        config?.channelUrl ? `URL channel tercatat: ${config.channelUrl}` : null,
      ]
        .filter(Boolean)
        .join("\n");
      const message = [
        "Perbarui insight dashboard \"Insight YT Klipping Core\" (slug: insight-yt-klipping-core), dashboard monitoring channel YouTube Shorts klipping \"Top 5 Core\" milik Joe: channel mokomok (@mokomokx). Channel ini BERBEDA dari channel animasi animalo (@animaloss) — jangan pakai angka animalo.",
        known
          ? `Identitas channel yang sudah tercatat di dashboard:\n${known}`
          : "Identitas channel: mokomok, handle @mokomokx, URL https://youtube.com/@mokomokx.",
        [
          "ATURAN KERAS — JANGAN PERNAH MEMICU LOGIN/VERIFIKASI GOOGLE:",
          "- Refresh ini TIDAK BOLEH memulai sign-in Google baru dalam keadaan apa pun, baik refresh terjadwal maupun refresh manual dari dashboard.",
          "- JANGAN mengisi email/password, JANGAN mengetuk tombol \"Sign in\"/\"Masuk\" yang mengarah ke form kredensial, dan JANGAN memicu prompt verifikasi/approval apa pun ke HP Joe (cocokkan angka, notifikasi HP, kode verifikasi).",
          "- YouTube Studio HANYA boleh dibaca bila sesi browser yang sudah ada masih login sebagai channel mokomok @mokomokx. Cara ceknya: buka studio.youtube.com — bila langsung masuk dashboard Studio channel mokomok tanpa diminta login atau verifikasi, baca angkanya dari sana dan isi sourceKind \"studio\".",
          "- Bila Studio mengarahkan ke halaman sign-in Google, pemilih akun, atau meminta verifikasi apa pun: BERHENTI di situ, jangan berinteraksi dengan halaman itu sama sekali, lewati Studio diam-diam, lalu pakai data publik channel/video mokomok saja dan isi sourceKind \"publik\". Jangan meminta kode atau approval ke Joe.",
          "- Halaman publik YouTube dibaca tanpa login; jangan mengetuk tombol Sign in di sana.",
        ].join("\n"),
        "Data yang dibaca (dari Studio bila sesi sudah login, selain itu dari halaman publik): nama channel, handle, URL channel, jumlah subscriber, total views channel, jumlah video, lalu daftar video yang sudah tayang (maksimal 50 terbaru/terlaris): judul, URL video, tanggal tayang (YYYY-MM-DD bila terbaca), views, likes, dan jumlah komentar per video.",
        [
          "ANGKA AKTUAL SAJA — dashboard hanya menampilkan angka persis dari bacaan kali ini:",
          "- Semua angka harus benar-benar terbaca pada refresh ini. JANGAN menyalin angka dari dashboard, snapshot lama, memory, atau chat, dan jangan mengisi angka dari ingatan. Server TIDAK lagi membawa angka lama ke snapshot baru: field yang kamu isi null akan tampil \"Belum terbaca\", jadi null hanya untuk yang memang tidak terbaca persis.",
          "- Angka singkatan BUKAN angka persis: \"2,5 rb\", \"2.5K\", \"1,9 rb x ditonton\" dan sejenisnya JANGAN dikonversi menjadi 2500/1900. Cari angka persisnya (mis. di deskripsi halaman video atau di Studio); kalau yang tampil hanya singkatan, isi field itu null.",
          "- Aturan yang sama untuk subscriber, likes, dan komentar: persis seperti tertulis, atau null.",
          "- totalViews hanya diisi bila total views channel seumur channel terbaca persis dari sumber; JANGAN menjumlahkan views per video untuk mengisinya (dashboard menghitung jumlah per video sendiri), JANGAN pakai angka periode 28 hari/7 hari, dan bila ragu definisinya isi null.",
          "- Daftar video hanya berisi video yang benar-benar terlihat pada bacaan kali ini; jangan menambahkan video dari bacaan sebelumnya.",
        ].join("\n"),
        "Isi sourceKind \"studio\" hanya bila angka benar-benar dibaca dari YouTube Studio dengan sesi yang sudah login; selain itu \"publik\". Bila Studio dilewati karena sesi tidak aktif atau meminta verifikasi, sebutkan itu singkat di field message. videoKey pakai ID video YouTube bila ada, selain itu URL videonya.",
        "Kalau halaman publik channel mokomok sama sekali tidak ditemukan, laporkan state \"belum_ada_channel\" dengan pesan singkat berbahasa Indonesia; kalau pembacaan gagal total, laporkan state \"gagal\". Jangan mengarang angka apa pun.",
        "Simpan hasilnya lewat action yang diminta. Ini tugas monitoring saja: jangan upload, edit, atau generate apa pun, dan jangan menghubungi Joe untuk approval apa pun.",
      ].join("\n\n");
      const status = await startBackgroundRefresh(ctx, REFRESH_KEY, {
        message,
        expectsAction: "saveInsights",
        label: "insight channel",
        timeoutMs: 5 * 60 * 1000,
      });
      ctx.invalidateQueries();
      return { status };
    },
  }),

  saveInsights: defineAction({
    description:
      "Saves one insight refresh result exactly as read: a channel snapshot with per-video numbers where unread fields stay null (never filled from older snapshots, never synthesized), or a note that the channel does not exist yet.",
    request: z.object({
      state: z.enum(["ok", "belum_ada_channel", "gagal"]),
      message: z.string().trim().max(500).nullable().default(null),
      channelName: z.string().trim().max(200).nullable().default(null),
      handle: z.string().trim().max(120).nullable().default(null),
      channelUrl: z.string().trim().max(300).nullable().default(null),
      subscribers: z.number().int().nonnegative().nullable().default(null),
      totalViews: z.number().int().nonnegative().nullable().default(null),
      videoCount: z.number().int().nonnegative().nullable().default(null),
      source: z.string().trim().max(200).nullable().default(null),
      // "studio" only when numbers were read from YouTube Studio through an
      // already-logged-in session; "publik" for public-page reads. Inferred
      // from `source` when omitted.
      sourceKind: z.enum(["studio", "publik"]).nullable().default(null),
      videos: z
        .array(
          z.object({
            videoKey: z.string().trim().min(1).max(300),
            title: z.string().trim().min(1).max(300),
            url: z.string().trim().min(1).max(500),
            publishedAt: z.string().trim().max(40).nullable().default(null),
            views: z.number().int().nonnegative().nullable().default(null),
            likes: z.number().int().nonnegative().nullable().default(null),
            comments: z.number().int().nonnegative().nullable().default(null),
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
        // "Belum ada channel" is a real, saveable answer, not an empty fetch.
        isEmpty: () => false,
        label: "insight channel",
        save: async (data) => {
          const hasIncomingData =
            data.subscribers != null ||
            data.totalViews != null ||
            data.videoCount != null ||
            data.videos.length > 0;
          const checkMessage =
            data.state === "ok" && !hasIncomingData
              ? [
                  data.message,
                  "Refresh tidak membaca angka apa pun; tidak ada snapshot baru, angka terakhir yang terbaca tetap tampil dengan waktu bacanya.",
                ]
                  .filter(Boolean)
                  .join(" ")
              : data.message;
          const statements: BatchItem<"sqlite">[] = [
            db.insert(schema.checks).values({
              state: data.state,
              message: checkMessage,
            }),
          ];
          if (data.state === "ok" && hasIncomingData) {
            // Actual numbers only: store this read exactly as reported.
            // No field is filled from an older snapshot, no video is
            // retained from a previous read, and totalViews is never
            // synthesized from the per-video sum or a previous total.
            // Unread fields stay null and display as "Belum terbaca".
            const kind =
              data.sourceKind ??
              (data.source &&
              /studio/i.test(data.source) &&
              !/publik/i.test(data.source)
                ? "studio"
                : "publik");
            const sourceLabel =
              data.source ??
              (kind === "studio"
                ? "YouTube Studio"
                : "Halaman publik YouTube");

            // Dedupe by videoKey within this read (last report wins) so a
            // video listed twice cannot double-count in the hero sum.
            const readVideos = [
              ...new Map(
                data.videos.map((v) => [
                  v.videoKey,
                  {
                    videoKey: v.videoKey,
                    title: v.title,
                    url: v.url,
                    publishedAt: v.publishedAt,
                    views: v.views,
                    likes: v.likes,
                    comments: v.comments,
                  },
                ]),
              ).values(),
            ];

            const [snap] = await db
              .insert(schema.snapshots)
              .values({
                channelName: data.channelName,
                handle: data.handle,
                subscribers: data.subscribers,
                totalViews: data.totalViews,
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
          if (data.state === "ok") {
            if (data.handle || data.channelUrl || data.channelName) {
              const existing = await readConfig(ctx);
              statements.push(
                db
                  .insert(schema.channelConfig)
                  .values({
                    id: 1,
                    handle: data.handle ?? existing?.handle ?? null,
                    channelUrl: data.channelUrl ?? existing?.channelUrl ?? null,
                    channelName: data.channelName ?? existing?.channelName ?? null,
                    note: existing?.note ?? null,
                    updatedAt: new Date(),
                  })
                  .onConflictDoUpdate({
                    target: schema.channelConfig.id,
                    set: {
                      handle: data.handle ?? existing?.handle ?? null,
                      channelUrl: data.channelUrl ?? existing?.channelUrl ?? null,
                      channelName:
                        data.channelName ?? existing?.channelName ?? null,
                      updatedAt: new Date(),
                    },
                  }),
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
