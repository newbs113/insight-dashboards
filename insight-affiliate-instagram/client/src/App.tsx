import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshStatusLine, SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  Bookmark,
  Clapperboard,
  Crown,
  Eye,
  Flame,
  Gauge,
  Heart,
  MessageCircle,
  MousePointerClick,
  RefreshCw,
  Repeat2,
  Share2,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
  UserRound,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { api, type ApiResponse } from "./api";

type Dashboard = ApiResponse<typeof api, "getDashboard">;
type Reel = Dashboard["reels"][number];
type SortMode = "views" | "newest" | "engagement";

const fmt = new Intl.NumberFormat("id-ID");
const num = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : fmt.format(v);
const pct1 = (v: number) =>
  `${v.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}
function fmtDateShort(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}
function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
function fmtSpan(fromIso: string, toIso: string): string {
  const mins = Math.max(0, Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60000));
  if (mins < 60) return `${mins} menit`;
  const hours = mins / 60;
  if (hours < 48) return `${hours.toLocaleString("id-ID", { maximumFractionDigits: 1 })} jam`;
  return `${(hours / 24).toLocaleString("id-ID", { maximumFractionDigits: 1 })} hari`;
}

const engagement = (r: Reel) => r.likes + r.comments + r.shares + r.reposts;
const engagementRate = (r: Reel) => (r.views > 0 ? (engagement(r) / r.views) * 100 : 0);

function DeltaPill({ pct }: { pct: number | null }) {
  if (pct === null) return null;
  const flat = pct === 0;
  const up = pct > 0;
  const Icon = flat ? Activity : up ? TrendingUp : TrendingDown;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold"
      style={{
        color: flat ? "var(--dim)" : up ? "var(--good)" : "var(--bad)",
        background: `color-mix(in srgb, ${flat ? "var(--dim)" : up ? "var(--good)" : "var(--bad)"} 13%, transparent)`,
      }}
    >
      <Icon size={13} strokeWidth={2.6} />
      {flat ? "tetap" : `${up ? "+" : "−"}${fmt.format(Math.abs(Math.round(pct)))}%`}
      <span className="font-semibold opacity-75">vs periode sebelumnya</span>
    </span>
  );
}

function Kpi({
  icon: Icon,
  label,
  value,
  sub,
  color,
  pct,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  sub?: string;
  color: string;
  pct?: number | null;
}) {
  return (
    <div className="rounded-3xl bg-[var(--surface)] p-4 shadow-[0_1px_0_var(--border)]">
      <div className="flex items-center gap-2">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
          style={{ color, background: `color-mix(in srgb, ${color} 15%, transparent)` }}
        >
          <Icon size={17} strokeWidth={2.4} />
        </span>
        <p className="text-xs font-bold tracking-wide text-[var(--dim)] uppercase">{label}</p>
      </div>
      <p className="mt-2 text-3xl font-extrabold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-[var(--dim)]">{sub}</p>}
      {pct !== undefined && pct !== null && (
        <p className="mt-2">
          <DeltaPill pct={pct} />
        </p>
      )}
    </div>
  );
}

function SectionTitle({ icon: Icon, title, sub }: { icon: LucideIcon; title: string; sub?: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span
        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[var(--on-accent)]"
        style={{ background: "var(--hero-grad)" }}
      >
        <Icon size={17} strokeWidth={2.4} />
      </span>
      <div>
        <h2 className="text-lg leading-tight font-extrabold">{title}</h2>
        {sub && <p className="text-sm text-[var(--dim)]">{sub}</p>}
      </div>
    </div>
  );
}

const tooltipStyle = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  color: "var(--text)",
  fontSize: 13,
} as const;

export function App() {
  const queryClient = useQueryClient();
  const [sort, setSort] = useState<SortMode>("views");
  const dash = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.getDashboard({}),
    refetchInterval: (q) => (q.state.data?.status.running ? 8000 : false),
  });
  const refresh = useMutation({
    mutationFn: () => api.refreshInsights({}),
    onError: () => {},
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
  });

  const data = dash.data;
  const snap = data?.snapshot ?? null;
  const allReels = useMemo(() => data?.reels ?? [], [data]);
  const reels = useMemo(() => {
    const list = [...allReels];
    if (sort === "newest") list.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
    else if (sort === "engagement") list.sort((a, b) => engagementRate(b) - engagementRate(a));
    else list.sort((a, b) => b.views - a.views);
    return list;
  }, [allReels, sort]);

  const byViews = useMemo(() => [...allReels].sort((a, b) => b.views - a.views), [allReels]);
  const rankOf = useMemo(() => {
    const m = new Map<string, number>();
    byViews.forEach((r, i) => m.set(r.permalink, i + 1));
    return m;
  }, [byViews]);

  const totalViews = allReels.reduce((s, r) => s + r.views, 0);
  const totalLikes = allReels.reduce((s, r) => s + r.likes, 0);
  const totalComments = allReels.reduce((s, r) => s + r.comments, 0);
  const totalShares = allReels.reduce((s, r) => s + r.shares, 0);
  const totalReposts = allReels.reduce((s, r) => s + r.reposts, 0);
  const totalEngagement = totalLikes + totalComments + totalShares + totalReposts;
  const avgViews = allReels.length ? Math.round(totalViews / allReels.length) : 0;
  const overallRate = totalViews > 0 ? (totalEngagement / totalViews) * 100 : 0;
  const top: Reel | undefined = byViews[0];
  const mostEngaging: Reel | undefined = [...allReels]
    .filter((r) => r.views >= 10)
    .sort((a, b) => engagementRate(b) - engagementRate(a))[0];
  const newest: Reel | undefined = [...allReels].sort((a, b) =>
    (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""),
  )[0];

  const history = data?.history ?? [];
  const prevSnap = history.length >= 2 ? history[history.length - 2] : undefined;
  const firstSnap = history.length >= 2 ? history[0] : undefined;
  const lastSnap = history[history.length - 1];
  const deltaSincePrev = prevSnap ? totalViews - prevSnap.totalReelViews : null;
  const deltaSinceFirst =
    firstSnap && lastSnap ? lastSnap.totalReelViews - firstSnap.totalReelViews : null;
  const followersDelta =
    firstSnap && lastSnap && firstSnap.followers !== null && lastSnap.followers !== null
      ? lastSnap.followers - firstSnap.followers
      : null;

  const daily = snap?.daily ?? [];
  const dailyPeak = daily.reduce((m, d) => Math.max(m, d.views), 0);

  const highlights: { icon: LucideIcon; node: ReactNode }[] = [];
  if (top && totalViews > 0) {
    highlights.push({
      icon: Crown,
      node: (
        <>
          <strong>{top.label}</strong> jadi mesin views utama: {fmt.format(top.views)} views,{" "}
          {pct1((top.views / totalViews) * 100)} dari total semua reel.
        </>
      ),
    });
  }
  if (allReels.length > 0) {
    highlights.push({
      icon: Gauge,
      node: (
        <>
          Rata-rata <strong>{fmt.format(avgViews)} views per reel</strong> dari {allReels.length}{" "}
          reel, dengan engagement rate keseluruhan <strong>{pct1(overallRate)}</strong> (
          {fmt.format(totalEngagement)} interaksi dari {fmt.format(totalViews)} views).
        </>
      ),
    });
  }
  if (mostEngaging && top && mostEngaging.permalink !== top.permalink) {
    highlights.push({
      icon: Flame,
      node: (
        <>
          Paling memancing interaksi: <strong>{mostEngaging.label}</strong> — engagement rate{" "}
          {pct1(engagementRate(mostEngaging))} dari {fmt.format(mostEngaging.views)} views.
        </>
      ),
    });
  }
  if (newest && avgViews > 0 && newest.permalink !== top?.permalink) {
    highlights.push({
      icon: Sparkles,
      node: (
        <>
          Reel terbaru <strong>{newest.label}</strong> ({fmtDate(newest.publishedAt)}) sudah{" "}
          {fmt.format(newest.views)} views —{" "}
          {newest.views >= avgViews
            ? "di atas rata-rata reel lain."
            : `${pct1((newest.views / avgViews) * 100)} dari rata-rata, masih punya waktu naik.`}
        </>
      ),
    });
  }
  if (snap?.accountViewsChangePct !== null && snap?.accountViewsChangePct !== undefined) {
    const p = snap.accountViewsChangePct;
    highlights.push({
      icon: p >= 0 ? TrendingUp : TrendingDown,
      node: (
        <>
          Views akun 30 hari {p >= 0 ? "naik" : "turun"}{" "}
          <strong>{pct1(Math.abs(p))}</strong> dibanding periode sebelumnya
          {snap.profileVisitsChangePct !== null &&
            `, kunjungan profil ${snap.profileVisitsChangePct >= 0 ? "naik" : "turun"} ${pct1(Math.abs(snap.profileVisitsChangePct))}`}
          .
        </>
      ),
    });
  }
  if (deltaSinceFirst !== null && firstSnap && lastSnap && deltaSinceFirst !== 0) {
    highlights.push({
      icon: Zap,
      node: (
        <>
          Dalam {fmtSpan(firstSnap.retrievedAt, lastSnap.retrievedAt)} terakhir yang terpantau,
          total views reel {deltaSinceFirst > 0 ? "bertambah" : "berkurang"}{" "}
          <strong>{fmt.format(Math.abs(deltaSinceFirst))}</strong>
          {followersDelta !== null && followersDelta !== 0 &&
            ` dan followers ${followersDelta > 0 ? "naik" : "turun"} ${fmt.format(Math.abs(followersDelta))}`}
          .
        </>
      ),
    });
  }

  const refreshing = refresh.isPending || data?.status.running;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-12">
        {/* Header */}
        <header className="flex flex-wrap items-start justify-between gap-3 pt-6">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-2.5 py-1 text-xs font-bold text-[var(--accent)]">
              <Clapperboard size={13} strokeWidth={2.6} /> Affiliate Shopee · Instagram
            </p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight">
              @{snap?.username ?? "zerrko___"}
            </h1>
            <RefreshStatusLine
              status={data?.status}
              mutation={refresh}
              locale="id-ID"
              text={{
                updated: "Terakhir diperbarui {time} · update otomatis tiap 15 menit",
                lastUpdated: "Terakhir diperbarui {time} · update otomatis tiap 15 menit",
                refreshing: "Lagi memperbarui insight…",
                failed: "Update terakhir gagal — angka di bawah dari {time}.",
                slow: "Update lagi jalan, agak lama…",
              }}
              className="mt-1 text-sm text-[var(--dim)]"
            />
            {data && !data.status.asOf && !data.status.running && (
              <p className="mt-1 text-sm text-[var(--dim)]">
                Belum pernah diperbarui · update otomatis tiap 15 menit
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => refresh.mutate()}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold text-white shadow-lg disabled:opacity-50"
            style={{ background: "var(--hero-grad)" }}
          >
            <RefreshCw size={16} strokeWidth={2.6} className={refreshing ? "animate-spin" : ""} />
            {refreshing ? "Memperbarui…" : "Perbarui sekarang"}
          </button>
        </header>

        {dash.isPending && <p className="py-16 text-center text-[var(--dim)]">Memuat insight…</p>}
        {dash.error && (
          <p className="py-16 text-center text-[var(--bad)]">
            Gagal memuat data. Tekan “Perbarui sekarang” untuk coba lagi.
          </p>
        )}

        {data && !snap && (
          <section className="mt-10 rounded-3xl bg-[var(--surface)] p-6 text-center">
            <p className="text-lg font-bold">Belum ada data insight</p>
            <p className="mt-2 text-sm text-[var(--dim)]">
              Tekan “Perbarui sekarang” untuk mengambil insight @zerrko___ pertama kali. Setelah itu
              dashboard memperbarui dirinya sendiri tiap 15 menit.
            </p>
          </section>
        )}

        {snap && (
          <>
            {/* Hero */}
            <section
              className="relative mt-6 overflow-hidden rounded-[2rem] p-6 text-[var(--hero-text)] shadow-xl"
              style={{ background: "var(--hero-grad)" }}
            >
              <div
                aria-hidden
                className="pointer-events-none absolute -top-16 -right-16 h-56 w-56 rounded-full bg-white/15 blur-2xl"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-black/15 blur-2xl"
              />
              <div className="relative">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-widest text-[var(--hero-dim)] uppercase">
                  <Eye size={14} strokeWidth={2.6} /> Total views reel affiliate
                </p>
                <p
                  className="mt-1 leading-none font-extrabold tabular-nums"
                  style={{ fontSize: "clamp(3rem, 15vw, 4.75rem)" }}
                >
                  {fmt.format(totalViews)}
                </p>
                {deltaSincePrev !== null && (
                  <p className="mt-3 inline-flex w-fit max-w-full flex-wrap items-center gap-1.5 rounded-full bg-[var(--hero-chip)] px-3 py-1 text-sm font-bold">
                    {deltaSincePrev > 0 ? (
                      <TrendingUp size={15} strokeWidth={2.6} />
                    ) : deltaSincePrev < 0 ? (
                      <TrendingDown size={15} strokeWidth={2.6} />
                    ) : (
                      <Activity size={15} strokeWidth={2.6} />
                    )}
                    {deltaSincePrev === 0
                      ? "Belum berubah sejak update sebelumnya"
                      : `${deltaSincePrev > 0 ? "+" : "−"}${fmt.format(Math.abs(deltaSincePrev))} views sejak update sebelumnya`}
                  </p>
                )}

                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { icon: Users, label: "Followers", value: num(snap.followers) },
                    { icon: Clapperboard, label: "Reel terpantau", value: fmt.format(allReels.length) },
                    { icon: Gauge, label: "Rata-rata / reel", value: fmt.format(avgViews) },
                    { icon: Flame, label: "Engagement rate", value: pct1(overallRate) },
                  ].map(({ icon: Icon, label, value }) => (
                    <div key={label} className="rounded-2xl bg-[var(--hero-chip)] p-3">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--hero-dim)]">
                        <Icon size={14} strokeWidth={2.6} /> {label}
                      </p>
                      <p className="mt-1 text-2xl font-extrabold tabular-nums">{value}</p>
                    </div>
                  ))}
                </div>

                {top && totalViews > 0 && (
                  <p className="mt-5 flex items-start gap-2 text-sm text-[var(--hero-dim)]">
                    <Trophy size={16} strokeWidth={2.6} className="mt-0.5 shrink-0" />
                    <span>
                      Reel teratas:{" "}
                      <a
                        href={top.permalink}
                        target="_blank"
                        rel="noreferrer"
                        className="font-extrabold text-white underline decoration-white/50 underline-offset-2"
                      >
                        {top.label}
                      </a>{" "}
                      — {fmt.format(top.views)} views ({pct1((top.views / totalViews) * 100)} dari
                      total)
                    </span>
                  </p>
                )}
              </div>
            </section>

            {/* Reel engagement KPIs */}
            <section className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Total interaksi reel">
              <Kpi icon={Heart} label="Likes reel" value={fmt.format(totalLikes)} color="#e11d48" sub="total semua reel" />
              <Kpi icon={MessageCircle} label="Komentar" value={fmt.format(totalComments)} color="#7c3aed" sub="total semua reel" />
              <Kpi icon={Share2} label="Shares" value={fmt.format(totalShares)} color="#f97316" sub="total semua reel" />
              <Kpi icon={Repeat2} label="Reposts" value={fmt.format(totalReposts)} color="#0e7c6b" sub="total semua reel" />
            </section>

            {/* Highlights */}
            {highlights.length > 0 && (
              <section className="mt-8">
                <SectionTitle icon={Sparkles} title="Sorotan" sub="Yang paling penting dari angka-angka ini." />
                <ul className="mt-3 space-y-2.5">
                  {highlights.map(({ icon: Icon, node }, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-3 rounded-2xl bg-[var(--surface)] p-4 text-sm leading-relaxed shadow-[0_1px_0_var(--border)]"
                    >
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[var(--accent)]"
                        style={{ background: "color-mix(in srgb, var(--accent) 13%, transparent)" }}
                      >
                        <Icon size={16} strokeWidth={2.5} />
                      </span>
                      <span>{node}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Views per reel bars */}
            {byViews.length > 0 && (
              <section className="mt-8 rounded-3xl bg-[var(--surface)] p-5 shadow-[0_1px_0_var(--border)]">
                <SectionTitle
                  icon={Clapperboard}
                  title="Views per reel"
                  sub="Dibanding reel teratas; persen = porsi dari total views."
                />
                <ul className="mt-4 space-y-3.5">
                  {byViews.map((r, i) => (
                    <li key={r.permalink}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate font-bold">
                          <span className="mr-1.5 text-[var(--dim)] tabular-nums">#{i + 1}</span>
                          {r.label}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          <strong>{fmt.format(r.views)}</strong>{" "}
                          <span className="text-[var(--dim)]">
                            · {totalViews > 0 ? pct1((r.views / totalViews) * 100) : "—"}
                          </span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-[var(--surface-alt)]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${top && top.views > 0 ? Math.max(2, (r.views / top.views) * 100) : 0}%`,
                            background:
                              i === 0
                                ? "var(--hero-grad)"
                                : `color-mix(in srgb, var(--accent) ${Math.max(30, 75 - i * 12)}%, var(--accent-2))`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Daily trend */}
            {daily.length >= 2 && (
              <section className="mt-5 rounded-3xl bg-[var(--surface)] p-5 shadow-[0_1px_0_var(--border)]">
                <SectionTitle
                  icon={Activity}
                  title="Tren harian akun"
                  sub={`Views akun & kunjungan profil per hari, ${fmtDate(snap.periodSince)} – ${fmtDate(snap.periodUntil)}. Puncak views harian: ${fmt.format(dailyPeak)}.`}
                />
                <div className="mt-3 flex flex-wrap gap-4 text-xs font-bold">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" /> Views akun
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-2)]" /> Kunjungan profil
                  </span>
                </div>
                <div style={{ height: 190 }} className="mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={daily.map((d) => ({
                        when: fmtDateShort(d.date),
                        views: d.views,
                        profileVisits: d.profileVisits,
                      }))}
                      margin={{ left: 0, right: 8, top: 10, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="dailyViews" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.45} />
                          <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.03} />
                        </linearGradient>
                        <linearGradient id="dailyVisits" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--accent-2)" stopOpacity={0.45} />
                          <stop offset="100%" stopColor="var(--accent-2)" stopOpacity={0.03} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="var(--border)" vertical={false} />
                      <XAxis dataKey="when" tick={{ fontSize: 11, fill: "var(--dim)" }} minTickGap={28} />
                      <YAxis domain={[0, "dataMax"]} tick={{ fontSize: 12, fill: "var(--dim)" }} width={36} allowDecimals={false} />
                      <Tooltip
                        formatter={(v: number, name: string) => [
                          fmt.format(v),
                          name === "views" ? "Views akun" : "Kunjungan profil",
                        ]}
                        contentStyle={tooltipStyle}
                      />
                      <Area type="monotone" dataKey="views" stroke="var(--accent)" strokeWidth={2.5} fill="url(#dailyViews)" />
                      <Area type="monotone" dataKey="profileVisits" stroke="var(--accent-2)" strokeWidth={2.5} fill="url(#dailyVisits)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 text-xs text-[var(--dim)]">
                  Jendela insight Instagram bisa tertinggal beberapa hari dari reel terbaru, jadi hari
                  terakhir belum tentu final.
                </p>
              </section>
            )}

            {/* Snapshot trend */}
            {history.length >= 2 && firstSnap && lastSnap && (
              <section className="mt-5 rounded-3xl bg-[var(--surface)] p-5 shadow-[0_1px_0_var(--border)]">
                <SectionTitle
                  icon={TrendingUp}
                  title="Perkembangan total views reel"
                  sub={`${history.length} snapshot terpantau selama ${fmtSpan(firstSnap.retrievedAt, lastSnap.retrievedAt)} terakhir${deltaSinceFirst !== null ? ` · ${deltaSinceFirst >= 0 ? "+" : "−"}${fmt.format(Math.abs(deltaSinceFirst))} views` : ""}${followersDelta !== null && followersDelta !== 0 ? ` · followers ${followersDelta > 0 ? "+" : "−"}${fmt.format(Math.abs(followersDelta))}` : ""}.`}
                />
                <div style={{ height: 190 }} className="mt-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={history.map((h) => ({
                        when: fmtDateTime(h.retrievedAt),
                        views: h.totalReelViews,
                      }))}
                      margin={{ left: 0, right: 8, top: 10, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="snapViews" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--accent-3)" stopOpacity={0.45} />
                          <stop offset="100%" stopColor="var(--accent-3)" stopOpacity={0.03} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="var(--border)" vertical={false} />
                      <XAxis dataKey="when" tick={{ fontSize: 11, fill: "var(--dim)" }} minTickGap={40} />
                      <YAxis domain={["dataMin", "dataMax"]} tick={{ fontSize: 12, fill: "var(--dim)" }} width={44} allowDecimals={false} />
                      <Tooltip
                        formatter={(v: number) => [`${fmt.format(v)} views`, "Total views reel"]}
                        contentStyle={tooltipStyle}
                      />
                      <Area type="monotone" dataKey="views" stroke="var(--accent-3)" strokeWidth={3} fill="url(#snapViews)" dot={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </section>
            )}

            {/* Account metrics */}
            <section className="mt-8">
              <SectionTitle
                icon={UserRound}
                title="Insight akun · 30 hari"
                sub={`Periode ${fmtDate(snap.periodSince)} – ${fmtDate(snap.periodUntil)}. Angka “—” artinya tidak tersedia dari Instagram, bukan nol.`}
              />
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Kpi icon={Eye} label="Views akun" value={num(snap.accountViews)} color="#d81b60" pct={snap.accountViewsChangePct} sub={snap.accountViews === null ? "tidak tersedia" : undefined} />
                <Kpi icon={Users} label="Viewers" value={num(snap.viewers)} color="#7c3aed" sub={snap.viewers === null ? "tidak tersedia" : "akun unik yang melihat"} />
                <Kpi icon={Activity} label="Interaksi konten" value={num(snap.interactions)} color="#f97316" sub={snap.interactions === null ? "tidak tersedia" : undefined} />
                <Kpi icon={UserRound} label="Kunjungan profil" value={num(snap.profileVisits)} color="#0e7c6b" pct={snap.profileVisitsChangePct} sub={snap.profileVisits === null ? "tidak tersedia" : undefined} />
                <Kpi icon={MousePointerClick} label="Klik link bio" value={num(snap.bioLinkTaps)} color="#2563eb" sub={snap.bioLinkTaps === null ? "tidak tersedia" : "ke koleksi Shopee"} />
                <Kpi icon={Bookmark} label="Saves" value={num(snap.saves)} color="#b45309" sub={snap.saves === null ? "tidak tersedia" : undefined} />
                <Kpi icon={Heart} label="Likes akun" value={num(snap.likes)} color="#e11d48" sub={snap.likes === null ? "tidak tersedia" : undefined} />
                <Kpi icon={MessageCircle} label="Komentar akun" value={num(snap.comments)} color="#7c3aed" sub={snap.comments === null ? "tidak tersedia" : undefined} />
                <Kpi icon={Share2} label="Shares akun" value={num(snap.shares)} color="#f97316" sub={snap.shares === null ? "tidak tersedia" : undefined} />
              </div>
            </section>

            {/* Reel list */}
            <section className="mt-8">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <SectionTitle
                  icon={Trophy}
                  title="Reel affiliate"
                  sub="Views adalah total sejak diposting; reel lama punya waktu lebih panjang."
                />
                <div className="flex gap-1.5" role="group" aria-label="Urutkan reel">
                  {(
                    [
                      ["views", "Views terbanyak"],
                      ["newest", "Terbaru"],
                      ["engagement", "Engagement"],
                    ] as [SortMode, string][]
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={sort === mode}
                      onClick={() => setSort(mode)}
                      className={`rounded-full px-3 py-1.5 text-sm font-bold ${sort === mode ? "text-white" : "bg-[var(--surface-alt)]"}`}
                      style={sort === mode ? { background: "var(--hero-grad)" } : undefined}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <ul className="mt-4 space-y-3">
                {reels.map((r) => {
                  const rank = rankOf.get(r.permalink) ?? 0;
                  const published = r.publishedAt ? new Date(r.publishedAt.length === 10 ? `${r.publishedAt}T00:00:00` : r.publishedAt) : null;
                  const ageDays =
                    published && !Number.isNaN(published.getTime())
                      ? Math.max(0, Math.floor((new Date(snap.retrievedAt).getTime() - published.getTime()) / 86400000))
                      : null;
                  const viewsPerDay = ageDays !== null ? Math.round(r.views / Math.max(1, ageDays)) : null;
                  return (
                    <li key={r.permalink} className="rounded-3xl bg-[var(--surface)] p-4 shadow-[0_1px_0_var(--border)]">
                      <div className="flex items-start gap-3">
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-sm font-extrabold tabular-nums"
                          style={
                            rank === 1
                              ? { background: "var(--hero-grad)", color: "#fff" }
                              : { background: "var(--surface-alt)", color: "var(--dim)" }
                          }
                          aria-label={`Peringkat ${rank} views`}
                        >
                          {rank === 1 ? <Crown size={18} strokeWidth={2.5} /> : `#${rank}`}
                        </span>
                        <div className="min-w-0 flex-1">
                          <a
                            href={r.permalink}
                            target="_blank"
                            rel="noreferrer"
                            className="font-extrabold break-words text-[var(--accent)] underline decoration-[var(--border)] underline-offset-2"
                          >
                            {r.label}
                          </a>
                          <p className="mt-0.5 text-xs text-[var(--dim)]">
                            Diposting {fmtDate(r.publishedAt)}
                            {ageDays !== null && ` · ${ageDays === 0 ? "hari ini" : `${fmt.format(ageDays)} hari lalu`}`}
                          </p>
                        </div>
                        <p className="shrink-0 text-right">
                          <span className="text-2xl leading-none font-extrabold tabular-nums">{fmt.format(r.views)}</span>
                          <span className="block text-xs font-bold text-[var(--dim)]">
                            views{totalViews > 0 && ` · ${pct1((r.views / totalViews) * 100)}`}
                          </span>
                        </p>
                      </div>

                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface-alt)]" aria-hidden>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${top && top.views > 0 ? Math.max(2, (r.views / top.views) * 100) : 0}%`,
                            background: rank === 1 ? "var(--hero-grad)" : "var(--accent)",
                            opacity: rank === 1 ? 1 : 0.55,
                          }}
                        />
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm tabular-nums">
                        <span className="inline-flex items-center gap-1.5"><Heart size={15} className="text-[#e11d48]" /> {fmt.format(r.likes)}</span>
                        <span className="inline-flex items-center gap-1.5"><MessageCircle size={15} className="text-[var(--accent-3)]" /> {fmt.format(r.comments)}</span>
                        <span className="inline-flex items-center gap-1.5"><Share2 size={15} className="text-[#f97316]" /> {fmt.format(r.shares)}</span>
                        <span className="inline-flex items-center gap-1.5"><Repeat2 size={15} className="text-[var(--good)]" /> {fmt.format(r.reposts)}</span>
                        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-2.5 py-1 text-xs font-bold">
                          <Flame size={13} strokeWidth={2.6} /> {pct1(engagementRate(r))} engagement
                        </span>
                        {viewsPerDay !== null && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-2.5 py-1 text-xs font-bold">
                            <Gauge size={13} strokeWidth={2.6} /> ±{fmt.format(viewsPerDay)} views/hari
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {reels.length === 0 && (
                <p className="mt-3 text-sm text-[var(--dim)]">Belum ada reel dalam 90 hari terakhir.</p>
              )}
            </section>

            <p className="mt-8 rounded-2xl bg-[var(--surface-alt)] p-4 text-xs leading-relaxed text-[var(--dim)]">
              Sumber: insight Instagram @{snap.username}, diambil {fmtDateTime(snap.retrievedAt)} ·
              update otomatis tiap 15 menit. Engagement rate = (likes + komentar + shares + reposts)
              ÷ views. Views/hari dihitung dari tanggal posting sampai pengambilan data terakhir.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
