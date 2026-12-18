import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshStatusLine, SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
  Activity,
  BarChart3,
  CalendarClock,
  Clapperboard,
  Clock3,
  Crown,
  Database,
  ExternalLink,
  Eye,
  Heart,
  MessageCircle,
  MousePointerClick,
  PlayCircle,
  RefreshCw,
  Share2,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import type { ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, type ApiResponse } from "./api";

type Dashboard = ApiResponse<typeof api, "getDashboard">;
type Reel = Dashboard["reels"][number];

const num = new Intl.NumberFormat("id-ID");
const avgFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });
const fmt = (v: number | null | undefined) => (v == null ? "—" : num.format(v));
const fmtDateTime = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));
const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );

function relativeTime(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return `${Math.floor(hours / 24)} hari lalu`;
}

const reelScore = (r: Reel) => r.views ?? (r.reactions ?? 0) + (r.comments ?? 0) + (r.shares ?? 0);

export function App() {
  const queryClient = useQueryClient();
  const dashboard = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.getDashboard({}),
    refetchInterval: 60_000,
  });
  const refresh = useMutation({
    mutationFn: () => api.refreshInsights({}),
    onError: () => {},
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
  });

  const data = dashboard.data;
  const snap = data?.snapshot ?? null;
  const reels = data?.reels ?? [];
  const running = refresh.isPending || (data?.status.running ?? false);

  // Totals: snapshot first, else computed from the Reels shown. Unknown stays
  // unknown (null) — never shown as zero.
  const sumKnown = (pick: (r: Reel) => number | null) =>
    reels.length > 0 && reels.every((r) => pick(r) != null)
      ? reels.reduce((acc, r) => acc + (pick(r) ?? 0), 0)
      : null;
  const totalReactions = snap?.totalReactions ?? sumKnown((r) => r.reactions);
  const totalComments = snap?.totalComments ?? sumKnown((r) => r.comments);
  const totalShares = snap?.totalShares ?? sumKnown((r) => r.shares);
  const reelsTracked = snap?.reelsTracked ?? (reels.length > 0 ? reels.length : null);
  const totalInteractions =
    totalReactions == null && totalComments == null && totalShares == null
      ? null
      : (totalReactions ?? 0) + (totalComments ?? 0) + (totalShares ?? 0);
  const avgPerReel =
    totalInteractions != null && reelsTracked != null && reelsTracked > 0
      ? totalInteractions / reelsTracked
      : null;
  const reelsWithInteraction = reels.filter(
    (r) => (r.reactions ?? 0) + (r.comments ?? 0) + (r.shares ?? 0) > 0,
  ).length;
  const interactionPct = reels.length > 0 ? Math.round((reelsWithInteraction / reels.length) * 100) : null;

  const ranked = [...reels].sort((a, b) => {
    const diff = reelScore(b) - reelScore(a);
    return diff !== 0 ? diff : b.publishedAt.localeCompare(a.publishedAt);
  });
  const topReel = ranked[0] ?? null;
  const topScore = topReel ? reelScore(topReel) : 0;
  const tieCount = topScore > 0 ? ranked.filter((r) => reelScore(r) === topScore).length : 0;
  const newestReel = reels.length
    ? ([...reels].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0] ?? null)
    : null;

  const history = data?.history ?? [];
  const chartData = history
    .map((h) => ({
      waktu: fmtDate(h.capturedAt),
      reaksi: h.totalReactions,
      komentar: h.totalComments,
    }))
    .filter((h) => h.reaksi != null || h.komentar != null);
  const showChart = chartData.length >= 2;
  const reactionPoints = history.filter((h) => h.totalReactions != null);
  const reactionDelta =
    reactionPoints.length >= 2
      ? (reactionPoints[reactionPoints.length - 1]?.totalReactions ?? 0) - (reactionPoints[0]?.totalReactions ?? 0)
      : null;
  const firstSnapshot = history[0] ?? null;

  const sourceLabel =
    snap?.consentStatus === "ok"
      ? "Insight profesional Facebook + timeline akun sendiri"
      : "Timeline akun sendiri — reaksi & komentar Reels";
  const proMissing =
    snap != null && (snap.views28d == null || snap.followerCount == null || snap.earningsText == null);
  const proReason =
    snap?.consentStatus === "consent_required"
      ? "Facebook butuh persetujuan akses profesional dulu. Setujui kartu persetujuan Meta yang muncul di chat, lalu angka-angkanya terisi otomatis pada pembaruan berikutnya."
      : "Server Facebook menolak membaca insight profesional profil ini (perintah pro-tools tidak tersedia di server), jadi tayangan, pengikut, dan penghasilan belum bisa ditampilkan. Ini bukan nol — angkanya memang belum terbaca, dan akan terisi otomatis begitu Facebook mengizinkannya.";

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-10">
        {/* Account + cadence + refresh */}
        <div className="flex flex-wrap items-center gap-2 pt-4">
          <span className="inline-flex items-center gap-2 rounded-full bg-[var(--surface)] py-1.5 pl-1.5 pr-3 text-sm font-semibold ring-1 ring-[var(--border)]">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent)] font-display text-base font-extrabold text-white">
              f
            </span>
            {snap?.accountName ?? "Jo Nanda Sept"}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold ring-1 ring-[var(--border)]">
            <span className="live-dot h-2 w-2 rounded-full bg-[var(--green)]" aria-hidden />
            <CalendarClock size={14} aria-hidden /> Auto-update tiap 15 menit
          </span>
          <button
            type="button"
            onClick={() => refresh.mutate()}
            disabled={running}
            className="ml-auto inline-flex min-h-10 items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] shadow-sm disabled:opacity-60"
          >
            <RefreshCw size={16} aria-hidden className={running ? "animate-spin" : ""} />
            {running ? "Memperbarui…" : "Perbarui sekarang"}
          </button>
        </div>

        <div className="mt-3 space-y-1 text-sm text-[var(--dim)]" role="status">
          {snap ? (
            <>
              <p>
                Terakhir diperbarui:{" "}
                <strong className="font-semibold text-[var(--text)]">{fmtDateTime(snap.capturedAt)}</strong>{" "}
                <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-xs font-semibold ring-1 ring-[var(--border)]">
                  {relativeTime(snap.capturedAt)}
                </span>
              </p>
              <p className="flex items-center gap-1.5">
                <Database size={14} aria-hidden /> Sumber: {sourceLabel}
              </p>
            </>
          ) : (
            <p>Belum ada data insight tersimpan.</p>
          )}
        </div>
        <RefreshStatusLine
          status={data?.status}
          mutation={refresh}
          locale="id-ID"
          text={{
            refreshing: "Sedang mengambil insight terbaru dari Facebook…",
            updated: "Insight diperbarui {time}.",
            lastUpdated: "Pembaruan terakhir {time}.",
            failed: "Pembaruan terakhir gagal; angka di bawah adalah data tersimpan terakhir.",
            slow: "Pembaruan berjalan lebih lama dari biasanya; angka bisa berubah sebentar lagi.",
          }}
          className="mt-1 text-sm text-[var(--dim)]"
        />

        {dashboard.isPending && <p className="py-16 text-center text-[var(--dim)]">Memuat insight…</p>}
        {dashboard.error && (
          <p className="py-16 text-center text-[var(--dim)]">
            Gagal memuat dashboard. Tarik untuk memuat ulang atau coba lagi sebentar.
          </p>
        )}

        {data && !snap && (
          <section className="mt-8 rounded-[var(--radius)] bg-[var(--surface)] p-6 text-center ring-1 ring-[var(--border)]">
            <Clapperboard className="mx-auto text-[var(--accent)]" size={36} aria-hidden />
            <h2 className="font-display mt-3 text-xl font-bold">Insight pertama lagi diambil</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--dim)]">
              Dashboard ini terisi otomatis dari akun Facebook Jo Nanda Sept dan diperbarui tiap 15 menit. Tekan
              “Perbarui sekarang” untuk mengambil angka terbaru saat ini juga.
            </p>
          </section>
        )}

        {snap && (
          <>
            {/* Hero: total interactions */}
            <section className="hero-gradient relative mt-5 overflow-hidden rounded-3xl p-5 text-white shadow-lg sm:p-6">
              <div className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full bg-white/10" aria-hidden />
              <div className="pointer-events-none absolute -bottom-20 right-24 h-40 w-40 rounded-full bg-white/10" aria-hidden />
              <div className="relative">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-white/85">
                  <Activity size={16} aria-hidden />{" "}
                  {totalShares == null
                    ? "Total reaksi + komentar Reels terpantau"
                    : "Total interaksi Reels terpantau"}
                </p>
                <div className="mt-1 flex flex-wrap items-end gap-x-4 gap-y-1">
                  <p className="font-display text-6xl font-extrabold leading-none tabular-nums tracking-tight sm:text-7xl">
                    {fmt(totalInteractions)}
                  </p>
                  <p className="pb-1.5 text-sm font-medium text-white/85">
                    dari {fmt(reelsTracked)} Reel
                    {avgPerReel != null && (
                      <>
                        {" · "}rata-rata{" "}
                        <strong className="font-bold text-white">{avgFmt.format(avgPerReel)}</strong> {totalShares == null ? "reaksi+komentar/Reel" : "interaksi/Reel"}
                      </>
                    )}
                  </p>
                </div>

                <dl className="mt-5 grid grid-cols-3 gap-2.5">
                  <HeroStat icon={<Heart size={16} aria-hidden />} label="Reaksi" value={fmt(totalReactions)} />
                  <HeroStat icon={<MessageCircle size={16} aria-hidden />} label="Komentar" value={fmt(totalComments)} />
                  <HeroStat
                    icon={<Share2 size={16} aria-hidden />}
                    label="Dibagikan"
                    value={totalShares == null ? "Belum terbaca" : fmt(totalShares)}
                    small={totalShares == null}
                  />
                </dl>

                <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1">
                    <Clapperboard size={13} aria-hidden /> {fmt(reelsTracked)} Reel terpantau
                  </span>
                  {interactionPct != null && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1">
                      <Sparkles size={13} aria-hidden /> {reelsWithInteraction} Reel dapat interaksi ({interactionPct}%)
                    </span>
                  )}
                  {newestReel && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1">
                      <Clock3 size={13} aria-hidden /> Reel terbaru {relativeTime(newestReel.publishedAt)}
                    </span>
                  )}
                  {totalShares == null && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1">
                      <Share2 size={13} aria-hidden /> Dibagikan belum termasuk — belum terbaca
                    </span>
                  )}
                </div>
              </div>
            </section>

            {/* KPI strip */}
            <section aria-label="Ringkasan cepat" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Kpi
                icon={<Clapperboard size={18} aria-hidden />}
                color="var(--accent)"
                label="Reel terpantau"
                value={fmt(reelsTracked)}
                sub={newestReel ? `Terbaru ${fmtDate(newestReel.publishedAt)}` : undefined}
              />
              <Kpi
                icon={<BarChart3 size={18} aria-hidden />}
                color="var(--violet)"
                label="Rata-rata per Reel"
                value={avgPerReel == null ? "—" : avgFmt.format(avgPerReel)}
                sub={totalShares == null ? "reaksi+komentar / Reel" : "interaksi / Reel"}
              />
              <Kpi
                icon={<Heart size={18} aria-hidden />}
                color="var(--pink)"
                label="Reel berinteraksi"
                value={reels.length ? `${reelsWithInteraction} dari ${reels.length}` : "—"}
                sub={interactionPct != null ? `${interactionPct}% Reel terpantau` : undefined}
              />
              <Kpi
                icon={<TrendingUp size={18} aria-hidden />}
                color="var(--green)"
                label="Perubahan reaksi"
                value={reactionDelta == null ? "—" : `${reactionDelta > 0 ? "+" : ""}${num.format(reactionDelta)}`}
                sub={firstSnapshot ? `sejak ${fmtDate(firstSnapshot.capturedAt)}` : undefined}
              />
            </section>

            {/* Top Reel spotlight */}
            {topReel && topScore > 0 && (
              <section className="mt-4 overflow-hidden rounded-[var(--radius)] bg-[var(--amber-bg)] ring-1 ring-[var(--amber)]/40">
                <div className="flex items-start gap-3 p-5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--amber)] text-white">
                    <Crown size={22} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[var(--amber)]">
                      Reel teratas{tieCount > 1 ? ` · seri ${tieCount} Reel di angka yang sama` : ""}
                    </p>
                    <h2 className="font-display mt-0.5 text-xl font-extrabold leading-snug">{topReel.title}</h2>
                    <p className="mt-1 text-sm text-[var(--dim)]">
                      Terbit {fmtDate(topReel.publishedAt)} · {relativeTime(topReel.publishedAt)}
                    </p>
                    <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Heart size={15} className="text-[var(--pink)]" aria-hidden /> {fmt(topReel.reactions)} reaksi
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle size={15} className="text-[var(--accent)]" aria-hidden /> {fmt(topReel.comments)}{" "}
                        komentar
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Share2 size={15} className="text-[var(--violet)]" aria-hidden />{" "}
                        {topReel.shares == null ? "dibagikan belum terbaca" : `${fmt(topReel.shares)} dibagikan`}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Eye size={15} className="text-[var(--dim)]" aria-hidden />{" "}
                        {topReel.views == null ? "tayangan belum terbaca" : `${fmt(topReel.views)} tayangan`}
                      </span>
                    </p>
                  </div>
                  <a
                    href={topReel.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Buka Reel teratas ${topReel.title} di Facebook`}
                    className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--amber)] px-3.5 py-2 text-sm font-bold text-white"
                  >
                    Buka <ExternalLink size={15} aria-hidden />
                  </a>
                </div>
              </section>
            )}

            {/* Trend */}
            {showChart && (
              <section className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] p-5 ring-1 ring-[var(--border)]">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-lg font-bold">Tren antar-pembaruan</h2>
                  {reactionDelta != null && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-bold ring-1 ring-[var(--border)]">
                      <TrendingUp size={13} aria-hidden />
                      Reaksi {reactionDelta > 0 ? "+" : ""}
                      {num.format(reactionDelta)} sejak snapshot pertama
                    </span>
                  )}
                </div>
                <p className="mb-3 text-sm text-[var(--dim)]">
                  Total reaksi &amp; komentar Reels terpantau pada {chartData.length} snapshot terakhir.
                </p>
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                      <defs>
                        <linearGradient id="reaksiFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
                          <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="komentarFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--pink)" stopOpacity={0.3} />
                          <stop offset="100%" stopColor="var(--pink)" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                      <XAxis
                        dataKey="waktu"
                        tick={{ fill: "var(--dim)", fontSize: 11 }}
                        interval="preserveStartEnd"
                        minTickGap={40}
                      />
                      <YAxis tick={{ fill: "var(--dim)", fontSize: 12 }} width={36} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          background: "var(--surface)",
                          border: "1px solid var(--border)",
                          borderRadius: 12,
                          color: "var(--text)",
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="reaksi"
                        name="Total reaksi"
                        stroke="var(--accent)"
                        strokeWidth={2.5}
                        fill="url(#reaksiFill)"
                        connectNulls={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="komentar"
                        name="Total komentar"
                        stroke="var(--pink)"
                        strokeWidth={2.5}
                        fill="url(#komentarFill)"
                        connectNulls={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </section>
            )}

            {/* Professional insights */}
            <section className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] p-5 ring-1 ring-[var(--border)]">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold">Insight profesional · 28 hari</h2>
                {proMissing && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--amber-bg)] px-2.5 py-1 text-xs font-bold text-[var(--amber)]">
                    <ShieldAlert size={13} aria-hidden /> Sebagian belum terbaca
                  </span>
                )}
              </div>
              {proMissing && <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{proReason}</p>}
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <ProMetric icon={<Eye size={16} aria-hidden />} label="Tayangan 28 hari" value={snap.views28d} />
                <ProMetric icon={<Eye size={16} aria-hidden />} label="Tayangan 7 hari" value={snap.views7d} />
                <ProMetric icon={<Users size={16} aria-hidden />} label="Pengikut" value={snap.followerCount} />
                <ProMetric icon={<Wallet size={16} aria-hidden />} label="Penghasilan" text={snap.earningsText} />
                <ProMetric icon={<Activity size={16} aria-hidden />} label="Interaksi 28 hari" value={snap.engagement28d} />
                <ProMetric icon={<MousePointerClick size={16} aria-hidden />} label="Kunjungan profil" value={snap.profileVisits28d} />
                <ProMetric icon={<Users size={16} aria-hidden />} label="Penonton unik" value={snap.uniqueViewers28d} />
                <ProMetric icon={<PlayCircle size={16} aria-hidden />} label="Tayangan 1 menit" value={snap.oneMinuteViews28d} />
                <ProMetric icon={<Clapperboard size={16} aria-hidden />} label="Konten terbit" value={snap.publishedContent28d} />
                <ProMetric
                  icon={<UserPlus size={16} aria-hidden />}
                  label="Pengikut bersih"
                  text={
                    snap.netFollowers28d == null
                      ? null
                      : `${snap.netFollowers28d > 0 ? "+" : ""}${num.format(snap.netFollowers28d)}`
                  }
                />
                <ProMetric
                  icon={<UserPlus size={16} aria-hidden />}
                  label="Pengikut baru / berhenti"
                  text={
                    snap.newFollowers28d == null && snap.unfollowers28d == null
                      ? null
                      : `${fmt(snap.newFollowers28d)} / ${fmt(snap.unfollowers28d)}`
                  }
                />
              </dl>
            </section>

            {/* Reels leaderboard */}
            <section className="mt-6">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-display text-lg font-bold">Peringkat Reels terpantau</h2>
                <p className="text-sm text-[var(--dim)] tabular-nums">{reels.length} Reel</p>
              </div>
              <p className="mt-1 text-sm text-[var(--dim)]">
                Diurutkan dari reaksi + komentar terbanyak (dibagikan & tayangan ikut dihitung bila terbaca); batang menunjukkan perbandingan antar-Reel.
              </p>
              {reels.length === 0 ? (
                <p className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-5 text-sm text-[var(--dim)] ring-1 ring-[var(--border)]">
                  Belum ada Reel yang terbaca. Pembaruan berikutnya akan mengambil Reels terbarumu.
                </p>
              ) : (
                <ol className="mt-3 space-y-3">
                  {ranked.map((reel, i) => (
                    <ReelRow
                      key={reel.postId}
                      reel={reel}
                      rank={i + 1}
                      isTop={topScore > 0 && reelScore(reel) === topScore}
                      barPct={topScore > 0 ? Math.max(4, Math.round((reelScore(reel) / topScore) * 100)) : 0}
                    />
                  ))}
                </ol>
              )}
            </section>

            {snap.note && (
              <p className="mt-6 flex gap-2 text-sm leading-relaxed text-[var(--dim)]">
                <Database size={16} className="mt-0.5 shrink-0" aria-hidden />
                <span>{snap.note}</span>
              </p>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function HeroStat({
  icon,
  label,
  value,
  small = false,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  small?: boolean;
}) {
  return (
    <div className="rounded-2xl bg-white/15 px-2.5 py-3 ring-1 ring-white/20">
      <dt className="flex items-center gap-1 text-[11px] font-semibold leading-tight text-white/85 sm:text-xs">
        {icon}
        {label}
      </dt>
      <dd className={`font-display mt-1 font-extrabold tabular-nums ${small ? "text-sm leading-7" : "text-3xl leading-7"}`}>
        {value}
      </dd>
    </div>
  );
}

function Kpi({
  icon,
  color,
  label,
  value,
  sub,
}: {
  icon: ReactNode;
  color: string;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-[var(--radius)] bg-[var(--surface)] p-4 ring-1 ring-[var(--border)]">
      <p className="flex items-center gap-2 text-xs font-semibold text-[var(--dim)]">
        <span
          className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
          style={{ backgroundColor: color }}
          aria-hidden
        >
          {icon}
        </span>
        {label}
      </p>
      <p className="font-display mt-2 text-2xl font-extrabold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-[var(--dim)]">{sub}</p>}
    </div>
  );
}

function ProMetric({
  icon,
  label,
  value,
  text,
}: {
  icon: ReactNode;
  label: string;
  value?: number | null;
  text?: string | null;
}) {
  const display = text !== undefined ? text : value == null ? null : num.format(value);
  return (
    <div className="rounded-2xl bg-[var(--surface-2)] p-3.5 ring-1 ring-[var(--border)]">
      <dt className="flex items-center gap-1.5 text-xs font-semibold text-[var(--dim)]">
        <span className="text-[var(--accent)]">{icon}</span>
        {label}
      </dt>
      {display == null ? (
        <dd className="mt-1.5">
          <span className="inline-flex rounded-full bg-[var(--amber-bg)] px-2 py-0.5 text-xs font-bold text-[var(--amber)]">
            Belum terbaca
          </span>
        </dd>
      ) : (
        <dd className="font-display mt-1 truncate text-xl font-extrabold tabular-nums" title={display}>
          {display}
        </dd>
      )}
    </div>
  );
}

function ReelRow({ reel, rank, isTop, barPct }: { reel: Reel; rank: number; isTop: boolean; barPct: number }) {
  const medal =
    rank === 1
      ? "bg-[var(--amber)] text-white"
      : rank === 2
        ? "bg-[var(--dim)] text-white"
        : rank === 3
          ? "bg-[#b0763a] text-white"
          : "bg-[var(--surface-2)] text-[var(--dim)]";
  return (
    <li className="rounded-[var(--radius)] bg-[var(--surface)] p-4 ring-1 ring-[var(--border)]">
      <div className="flex items-start gap-3">
        <span
          className={`font-display flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold tabular-nums ${medal}`}
          aria-hidden
        >
          {rank}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-semibold leading-snug">
            <span className="min-w-0">{reel.title}</span>
            {isTop && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--amber-bg)] px-2 py-0.5 text-xs font-bold text-[var(--amber)]">
                <Crown size={12} aria-hidden /> Teratas
              </span>
            )}
          </p>
          <p className="mt-0.5 text-xs text-[var(--dim)]">
            Terbit {fmtDate(reel.publishedAt)} · {relativeTime(reel.publishedAt)}
          </p>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface-2)]"
            role="img"
            aria-label={`Interaksi Reel ini ${reelScore(reel)}, ${barPct}% dari Reel tertinggi`}
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${barPct}%`,
                background: isTop
                  ? "linear-gradient(90deg, var(--amber), var(--pink))"
                  : "linear-gradient(90deg, var(--accent), var(--violet))",
              }}
            />
          </div>
          <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
            <ReelStat icon={<Heart size={14} aria-hidden />} label="Reaksi" value={fmt(reel.reactions)} />
            <ReelStat icon={<MessageCircle size={14} aria-hidden />} label="Komentar" value={fmt(reel.comments)} />
            <ReelStat
              icon={<Share2 size={14} aria-hidden />}
              label="Dibagikan"
              value={reel.shares == null ? "Belum terbaca" : fmt(reel.shares)}
              small={reel.shares == null}
            />
            <ReelStat
              icon={<Eye size={14} aria-hidden />}
              label="Tayangan"
              value={reel.views == null ? "Belum terbaca" : fmt(reel.views)}
              small={reel.views == null}
            />
          </dl>
        </div>
        <a
          href={reel.url}
          target="_blank"
          rel="noreferrer"
          aria-label={`Buka Reel ${reel.title} di Facebook`}
          className="flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--accent)] ring-1 ring-[var(--border)]"
        >
          <ExternalLink size={16} aria-hidden />
        </a>
      </div>
    </li>
  );
}

function ReelStat({
  icon,
  label,
  value,
  small = false,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  small?: boolean;
}) {
  return (
    <div className="rounded-xl bg-[var(--surface-2)] px-1 py-2">
      <dd
        className={`font-display font-bold tabular-nums ${
          small ? "text-[11px] leading-5 text-[var(--amber)]" : "text-base"
        }`}
      >
        {value}
      </dd>
      <dt className="mt-0.5 flex items-center justify-center gap-1 text-[10px] leading-tight text-[var(--dim)]">
        <span className="hidden sm:inline-flex">{icon}</span>
        {label}
      </dt>
    </div>
  );
}
