import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshStatusLine, setFailureNoticeText } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, type ApiResponse } from "./api";
import type { Actions } from "../../server/src/actions";

setFailureNoticeText(() => "Gagal menyimpan. Coba lagi sebentar lagi ya.");
const FIELDS = actionFields<typeof Actions>();
type Dashboard = ApiResponse<typeof api, "getDashboard">;
type Video = Dashboard["videos"][number];
const nf = new Intl.NumberFormat("id-ID");
const nfCompact = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });
const pf = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1 });
const fmt = (n: number | null | undefined) => (n == null ? "Belum terbaca" : nf.format(n));
const fmtDelta = (n: number | null | undefined) =>
  n == null ? null : n === 0 ? "±0" : `${n > 0 ? "+" : "−"}${nf.format(Math.abs(n))}`;
const fmtDateTime = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" }).format(new Date(iso));
function fmtDate(value: string | null) {
  if (!value) return null;
  const d = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? value : new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(d);
}

function Icon({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      {children}
    </svg>
  );
}
const RefreshIcon = ({ spinning }: { spinning?: boolean }) => (
  <span className={spinning ? "inline-flex animate-spin" : "inline-flex"}><Icon size={16}><path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" /></Icon></span>
);
const EyeIcon = ({ size = 16 }: { size?: number }) => (
  <Icon size={size}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></Icon>
);
const UsersIcon = () => (
  <Icon size={18}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5" /><path d="M16 5.2a3.5 3.5 0 0 1 0 5.9M18.5 15.4c1.6.7 2.7 2.2 3.1 4.6" /></Icon>
);
const PlayIcon = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}><rect x="2.5" y="5" width="19" height="14" rx="3" /><path d="m10 9.5 5 2.5-5 2.5Z" fill="currentColor" stroke="none" /></Icon>
);
const LikeIcon = ({ size = 15 }: { size?: number }) => (
  <Icon size={size}><path d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3Zm0 0 4.2-7.2c1.6 0 2.8 1.2 2.8 2.8L13.4 11H20a2 2 0 0 1 2 2.4l-1.2 5A2 2 0 0 1 18.8 20H7" /></Icon>
);
const CommentIcon = () => (
  <Icon size={15}><path d="M21 12a8 8 0 0 1-8 8H4l-1 1V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8Z" /></Icon>
);
const TrophyIcon = ({ size = 20 }: { size?: number }) => (
  <Icon size={size}><path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" /><path d="M7 5H4a1 1 0 0 0-1 1c0 2.2 1.8 4 4 4M17 5h3a1 1 0 0 1 1 1c0 2.2-1.8 4-4 4" /><path d="M12 14v3M8.5 21h7M10 17h4l.7 4H9.3Z" /></Icon>
);
const FlameIcon = () => (
  <Icon size={18}><path d="M12 3c1 3-2 4.5-2 7a2 2 0 0 0 4 0c0-1-.5-1.8-.5-1.8S16 10 16 13a4.5 4.5 0 0 1-9 0c0-4 4-6 5-10Z" /></Icon>
);
const ChartIcon = () => (<Icon size={18}><path d="M4 20V10M10 20V4M16 20v-8M22 20H2" /></Icon>);
const BoltIcon = () => (<Icon size={15}><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" /></Icon>);

function DeltaPill({ value, suffix }: { value: number | null; suffix?: string }) {
  const text = fmtDelta(value);
  if (!text) return null;
  const cls = value != null && value > 0 ? "bg-(--up-bg) text-(--up)" : value != null && value < 0 ? "bg-(--down-bg) text-(--down)" : "bg-(--surface-alt) text-(--dim)";
  const arrow = value != null && value > 0 ? "▲ " : value != null && value < 0 ? "▼ " : "";
  return (
    <span className={`num inline-flex items-center rounded-full px-2 py-0.5 text-xs font-extrabold ${cls}`}>
      {arrow}{text}{suffix ? <span className="ml-1 font-semibold opacity-80">{suffix}</span> : null}
    </span>
  );
}

function StatTile({ icon, chipClass, label, value, delta, context }: {
  icon: ReactNode; chipClass: string; label: string; value: number | null; delta?: number | null; context?: string;
}) {
  return (
    <div className="rounded-(--radius) bg-(--surface) p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
      <div className="flex items-center gap-2">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${chipClass}`}>{icon}</span>
        <span className="text-xs font-bold tracking-wide text-(--dim) uppercase">{label}</span>
      </div>
      <div className={`num mt-2 font-black ${value == null ? "text-base text-(--dim)" : "text-[28px] leading-8 text-(--text)"}`}>
        {fmt(value)}
      </div>
      <div className="mt-1.5 flex min-h-5 flex-wrap items-center gap-1.5">
        {delta !== undefined ? <DeltaPill value={delta} /> : null}
        {context ? <span className="text-xs font-medium text-(--dim)">{context}</span> : null}
        {delta !== undefined && delta == null && !context ? <span className="text-xs text-(--dim)">belum ada pembanding</span> : null}
      </div>
    </div>
  );
}

function HeroSparkline({ data }: { data: Dashboard }) {
  const points = data.history.filter((h) => h.videoViewsTotal != null).map((h) => ({ v: h.videoViewsTotal as number }));
  if (points.length < 2) return null;
  return (
    <div className="h-20 w-full sm:h-24" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="heroFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff2e4d" stopOpacity={0.55} />
              <stop offset="100%" stopColor="#ff2e4d" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <YAxis hide domain={[0, "auto"]} />
          <Area type="monotone" dataKey="v" stroke="#ff5c74" strokeWidth={2.5} fill="url(#heroFill)" isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function TrendChart({ data }: { data: Dashboard }) {
  const [metric, setMetric] = useState<"videoViewsTotal" | "subscribers">("videoViewsTotal");
  const points = data.history.filter((h) => h[metric] != null).map((h) => ({
    t: new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(h.capturedAt)),
    v: h[metric] as number,
  }));
  const label = metric === "videoViewsTotal" ? "Total views video tercatat" : "Subscriber";
  const first = points[0]?.v;
  const last = points[points.length - 1]?.v;
  const change = first != null && last != null && points.length >= 2 ? last - first : null;
  return (
    <section className="rounded-(--radius) bg-(--surface) p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-extrabold text-(--text)">
            <span className="text-(--accent)"><ChartIcon /></span> Tren {label.toLowerCase()}
          </h2>
          <p className="num mt-0.5 text-xs font-medium text-(--dim)">
            {points.length >= 2 ? `${nf.format(first ?? 0)} → ${nf.format(last ?? 0)} dari ${points.length} snapshot` : "Grafik muncul setelah ada minimal 2 snapshot."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <DeltaPill value={change} suffix="total" />
          <div className="flex rounded-full bg-(--surface-alt) p-1" role="group" aria-label="Pilih metrik tren">
            {([["videoViewsTotal", "Views"], ["subscribers", "Subscriber"]] as const).map(([key, text]) => (
              <button key={key} type="button" aria-pressed={metric === key} onClick={() => setMetric(key)}
                className={`rounded-full px-3 py-1 text-xs font-bold ${metric === key ? "bg-(--accent) text-(--on-accent)" : "text-(--dim)"}`}>{text}</button>
            ))}
          </div>
        </div>
      </div>
      {points.length >= 2 ? (
        <div className="mt-3 h-48">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="t" tick={{ fill: "var(--dim)", fontSize: 11 }} axisLine={{ stroke: "var(--border)" }} tickLine={false} minTickGap={36} />
              <YAxis domain={[0, "auto"]} tick={{ fill: "var(--dim)", fontSize: 11 }} axisLine={false} tickLine={false} width={44} tickFormatter={(v: number) => nfCompact.format(v)} />
              <Tooltip formatter={(v) => [nf.format(Number(v)), label]} contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, color: "var(--text)", fontSize: 12 }} />
              <Area type="monotone" dataKey="v" stroke="var(--accent)" strokeWidth={2.5} fill="url(#trendFill)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : null}
    </section>
  );
}

function PodiumCard({ video, rank, share }: { video: Video; rank: number; share: number | null }) {
  const isFirst = rank === 1;
  const dim = isFirst ? "text-(--hero-dim)" : "text-(--dim)";
  return (
    <article className={`rounded-(--radius) p-4 ${isFirst ? "bg-[linear-gradient(135deg,var(--hero-a),var(--hero-b))] text-(--hero-text) shadow-[0_10px_24px_rgba(74,4,16,0.3)]" : "bg-(--surface) shadow-[0_1px_3px_rgba(0,0,0,0.06)]"}`}>
      <div className="flex items-start justify-between gap-2">
        <span aria-label={`Peringkat ${rank}`} className={`num flex h-10 w-10 items-center justify-center rounded-xl text-lg font-black ${isFirst ? "bg-(--gold-bg) text-(--gold)" : rank === 2 ? "bg-(--surface-alt) text-(--text)" : "bg-(--accent-soft) text-(--accent)"}`}>{rank}</span>
        {isFirst ? <span className="text-(--gold)"><TrophyIcon size={22} /></span> : null}
      </div>
      <a href={video.url} target="_blank" rel="noreferrer" className={`mt-3 block leading-snug font-extrabold underline-offset-2 hover:underline ${isFirst ? "text-lg text-(--hero-text)" : "text-[15px] text-(--text)"}`}>{video.title}</a>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className={`num font-black ${isFirst ? "text-3xl" : "text-2xl text-(--text)"}`}>{fmt(video.views)}</span>
        <span className={`text-xs font-bold ${dim}`}>views{share != null ? ` · ${pf.format(share)} dari views video tercatat` : ""}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <DeltaPill value={video.viewsDelta} suffix="sejak snapshot lalu" />
        <span className={`num inline-flex items-center gap-1 text-xs font-semibold ${dim}`}><LikeIcon size={13} /> {video.likes == null ? "belum terbaca" : nf.format(video.likes)}</span>
        <span className={`num inline-flex items-center gap-1 text-xs font-semibold ${dim}`}><CommentIcon /> {video.comments == null ? "belum terbaca" : nf.format(video.comments)}</span>
      </div>
    </article>
  );
}

function VideoRow({ video, rank, maxViews, share }: { video: Video; rank: number; maxViews: number; share: number | null }) {
  const published = fmtDate(video.publishedAt);
  const barPct = video.views != null && maxViews > 0 ? Math.max(2, (video.views / maxViews) * 100) : 0;
  return (
    <li className="py-3.5">
      <div className="flex gap-3">
        <span aria-label={`Peringkat ${rank}`} className={`num flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-base font-black ${rank === 1 ? "bg-(--gold-bg) text-(--gold)" : "bg-(--surface-alt) text-(--dim)"}`}>{rank}</span>
        <div className="min-w-0 flex-1">
          <a href={video.url} target="_blank" rel="noreferrer" className="block leading-snug font-bold text-(--text) underline-offset-2 hover:underline">{video.title}</a>
          <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-(--dim)">
            {published ? <span>Tayang {published}</span> : null}
            {share != null ? <span className="num font-semibold">{pf.format(share)} views</span> : null}
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-(--surface-alt)" role="img"
            aria-label={video.views == null ? "Views belum terbaca" : `${nf.format(video.views)} views${share != null ? `, ${pf.format(share)} dari total` : ""}`}>
            <div className={`h-full rounded-full ${rank === 1 ? "bg-(--gold)" : "bg-(--accent)"}`} style={{ width: `${barPct}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-(--dim)">
            <span className="num inline-flex items-center gap-1.5 font-extrabold text-(--text)"><EyeIcon /> {fmt(video.views)}</span>
            <DeltaPill value={video.viewsDelta} />
            <span className="num inline-flex items-center gap-1.5">
              <LikeIcon /> {video.likes == null ? "belum terbaca" : nf.format(video.likes)}
              {video.likes != null && video.views ? <span className="text-xs">({pf.format(video.likes / video.views)})</span> : null}
            </span>
            <span className="num inline-flex items-center gap-1.5"><CommentIcon /> {video.comments == null ? "belum terbaca" : nf.format(video.comments)}</span>
          </div>
        </div>
      </div>
    </li>
  );
}

function ChannelForm({ data }: { data: Dashboard }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [handle, setHandle] = useState<string | null>(null);
  const [channelUrl, setChannelUrl] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => api.setChannel({ handle: handle ?? data.config.handle ?? "", channelUrl: channelUrl ?? data.config.channelUrl ?? "", note: note ?? data.config.note ?? "" }),
    onSuccess: () => { setError(null); setOpen(false); void queryClient.invalidateQueries({ queryKey: ["dashboard"] }); },
    onError: (e) => setError(e instanceof Error ? e.message : "Gagal menyimpan."),
  });
  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className="text-sm font-bold text-(--accent) underline-offset-2 hover:underline">Atur channel yang dimonitor</button>;
  }
  const inputClass = "w-full rounded-xl border border-(--border) bg-(--bg) px-3 py-2.5 text-sm text-(--text) outline-none focus:border-(--accent)";
  const onSubmit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };
  return (
    <form onSubmit={onSubmit} className="mt-3 space-y-3">
      <div>
        <label htmlFor="channel-handle" className="mb-1 block text-xs font-bold text-(--dim)">Handle channel</label>
        <input id="channel-handle" {...FIELDS.setChannel.handle} className={inputClass} placeholder="@handlechannel" value={handle ?? data.config.handle ?? ""} onChange={(e) => setHandle(e.target.value)} />
      </div>
      <div>
        <label htmlFor="channel-url" className="mb-1 block text-xs font-bold text-(--dim)">URL channel</label>
        <input id="channel-url" {...FIELDS.setChannel.channelUrl} className={inputClass} placeholder="https://www.youtube.com/@handlechannel" value={channelUrl ?? data.config.channelUrl ?? ""} onChange={(e) => setChannelUrl(e.target.value)} />
      </div>
      <div>
        <label htmlFor="channel-note" className="mb-1 block text-xs font-bold text-(--dim)">Catatan status</label>
        <input id="channel-note" {...FIELDS.setChannel.note} className={inputClass} placeholder="Mis. episode 1 tayang, lanjut episode 2" value={note ?? data.config.note ?? ""} onChange={(e) => setNote(e.target.value)} />
      </div>
      {error ? <p className="text-sm font-semibold text-(--down)">{error}</p> : null}
      <div className="flex gap-2">
        <button type="submit" disabled={save.isPending} className="rounded-full bg-(--accent) px-4 py-2 text-sm font-bold text-(--on-accent) disabled:opacity-60">{save.isPending ? "Menyimpan…" : "Simpan"}</button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-(--surface-alt) px-4 py-2 text-sm font-bold text-(--text)">Batal</button>
      </div>
    </form>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const [sort, setSort] = useState<"views" | "terbaru" | "likes">("views");
  const dashboard = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.getDashboard({}),
    refetchInterval: (query) => (query.state.data?.status.running ? 5000 : false),
  });
  const refresh = useMutation({
    mutationFn: () => api.refreshInsights({}),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    onError: () => {},
  });

  const data = dashboard.data;
  const latest = data?.latest ?? null;
  const previous = data?.previous ?? null;
  const running = Boolean(data?.status.running) || refresh.isPending;
  const channelName = latest?.channelName ?? data?.config.channelName ?? "YT Klipping Core";
  const handle = latest?.handle ?? data?.config.handle ?? null;
  const lastUpdated = latest?.capturedAt ?? data?.status.asOf ?? null;
  const sourceIsStudio = latest?.source ? /studio/i.test(latest.source) && !/publik/i.test(latest.source) : null;

  const byViews = data ? [...data.videos] : [];
  const videos = [...byViews];
  if (sort === "terbaru") videos.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  else if (sort === "likes") videos.sort((a, b) => (b.likes ?? -1) - (a.likes ?? -1));

  // Actual numbers only: every figure below comes from the latest read.
  // The hero total is the sum of that read's exact per-video views, so it
  // always matches the per-video numbers; the channel total read from the
  // source is only a labelled fallback when that sum is incomplete.
  const recordedViews = data?.videoViewsTotal ?? null;
  const heroIsRecorded = recordedViews != null;
  const totalViews = recordedViews ?? latest?.totalViews ?? null;
  const heroDelta = heroIsRecorded
    ? data?.videoViewsDelta ?? null
    : totalViews != null && previous?.totalViews != null
      ? totalViews - previous.totalViews
      : null;
  const shareOf = (v: Video) => (v.views != null && recordedViews != null && recordedViews > 0 ? v.views / recordedViews : null);
  const maxViews = byViews.reduce((m, v) => Math.max(m, v.views ?? 0), 0);
  const topVideo = byViews[0] ?? null;
  const avgViews = recordedViews != null && byViews.length > 0
    ? Math.round(recordedViews / byViews.length) : null;
  // Totals only when every listed video was read exactly; a partial sum
  // is never presented as a total.
  const totalLikes = byViews.length > 0 && byViews.every((v) => v.likes != null)
    ? byViews.reduce((s, v) => s + (v.likes ?? 0), 0) : null;
  const totalComments = byViews.length > 0 && byViews.every((v) => v.comments != null)
    ? byViews.reduce((s, v) => s + (v.comments ?? 0), 0) : null;
  const likeRate = totalLikes != null && recordedViews != null && recordedViews > 0 ? totalLikes / recordedViews : null;
  const fastest = byViews.filter((v) => v.viewsDelta != null).sort((a, b) => Math.abs(b.viewsDelta ?? 0) - Math.abs(a.viewsDelta ?? 0))[0];
  const topMultiple = topVideo?.views != null && avgViews != null && avgViews > 0 ? topVideo.views / avgViews : null;
  const dec1 = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 1 });

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pt-5 pb-10">
      <header>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-(--accent) text-(--on-accent) shadow-[0_6px_16px_rgba(230,0,35,0.35)]"><PlayIcon size={24} /></span>
            <div className="min-w-0">
              <div className="text-[11px] font-black tracking-[0.14em] text-(--accent) uppercase">Top 5 Core · YouTube Shorts</div>
              <h1 className="truncate text-[26px] leading-8 font-black text-(--text)">{channelName}</h1>
              {handle ? <div className="text-sm font-bold text-(--dim)">{handle}</div> : null}
            </div>
          </div>
          <button type="button" onClick={() => refresh.mutate()} disabled={running} aria-label="Perbarui insight sekarang"
            className="flex shrink-0 items-center gap-2 rounded-full bg-(--accent) px-4 py-2.5 text-sm font-extrabold text-(--on-accent) shadow-[0_6px_16px_rgba(230,0,35,0.3)] disabled:opacity-60">
            <RefreshIcon spinning={running} />{running ? "Memperbarui…" : "Perbarui"}
          </button>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="inline-flex items-center gap-2 rounded-full bg-(--surface) px-3 py-1.5 font-semibold text-(--text) shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
            <span className={`h-2 w-2 rounded-full bg-(--up) ${running ? "motion-safe:animate-pulse" : ""}`} aria-hidden="true" />
            {lastUpdated ? `Update terakhir ${fmtDateTime(lastUpdated)}` : "Belum pernah terupdate"}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-(--accent-soft) px-3 py-1.5 font-extrabold text-(--accent)"><BoltIcon /> Auto-update tiap 15 menit</span>
          {latest?.source ? (
            <span className="rounded-full bg-(--surface) px-3 py-1.5 font-bold text-(--dim) shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
              Sumber: {sourceIsStudio ? "YouTube Studio" : "Halaman publik"}
            </span>
          ) : null}
        </div>
        {data ? (
          <RefreshStatusLine status={data.status} mutation={refresh} locale="id-ID" className="mt-2 text-sm text-(--dim)"
            text={{
              refreshing: "Sedang mengambil insight terbaru…",
              updated: "Insight terupdate {time}.",
              lastUpdated: "Insight terakhir terupdate {time}.",
              failed: "Refresh terakhir gagal; angka yang tampil dari update sebelumnya.",
              slow: "Refresh berjalan lebih lama dari biasanya; hasilnya tetap akan masuk.",
            }} />
        ) : null}
      </header>

      {dashboard.isPending ? (
        <p className="mt-10 text-center text-sm font-semibold text-(--dim)">Memuat insight…</p>
      ) : dashboard.isError ? (
        <div className="mt-10 rounded-(--radius) bg-(--surface) p-5 text-center">
          <p className="font-bold text-(--text)">Dashboard gagal dimuat.</p>
          <button type="button" onClick={() => void dashboard.refetch()} className="mt-3 rounded-full bg-(--accent) px-4 py-2 text-sm font-bold text-(--on-accent)">Coba lagi</button>
        </div>
      ) : data && !latest ? (
        <section className="mt-6 rounded-[20px] bg-[linear-gradient(135deg,var(--hero-a),var(--hero-b))] p-5 text-(--hero-text) sm:p-6">
          <span className="inline-block rounded-full bg-(--gold-bg) px-3 py-1 text-xs font-black tracking-wide text-(--gold) uppercase">Channel belum terhubung</span>
          <h2 className="mt-3 text-2xl font-black">Belum ada angka insight</h2>
          <p className="mt-2 max-w-xl leading-relaxed text-(--hero-dim)">
            Begitu channel mokomok terbaca dan video pertama tayang, dashboard ini terisi otomatis:
            total views, subscriber, dan performa per video diperbarui tiap 15 menit.
            Hanya angka yang terbaca persis yang ditampilkan; yang belum terbaca tidak ditampilkan sebagai nol atau perkiraan.
          </p>
          {data.config.note ? <p className="mt-3 rounded-xl bg-white/10 px-3 py-2.5 text-sm font-semibold">{data.config.note}</p> : null}
          <p className="mt-3 text-sm text-(--hero-dim)">
            {data.lastCheck
              ? `Terakhir dicek ${fmtDateTime(data.lastCheck.checkedAt)}${data.lastCheck.message ? ` — ${data.lastCheck.message}` : ""}`
              : "Tekan Perbarui untuk mengecek sekarang, atau tunggu jadwal 15 menit berikutnya."}
          </p>
          <div className="mt-4 rounded-xl bg-(--surface) p-4"><ChannelForm data={data} /></div>
        </section>
      ) : data && latest ? (
        <>
          <section className="mt-5 overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,var(--hero-a)_0%,var(--hero-b)_100%)] p-5 text-(--hero-text) shadow-[0_12px_32px_rgba(74,4,16,0.35)] sm:p-6">
            <div className="grid items-end gap-4 sm:grid-cols-[1fr_240px]">
              <div>
                <div className="flex items-center gap-1.5 text-(--hero-dim)">
                  <EyeIcon size={18} />
                  <span className="text-xs font-black tracking-[0.14em] uppercase">
                    {heroIsRecorded ? "Total views video tercatat" : "Total views channel"}
                  </span>
                </div>
                <div className={`num mt-1 font-black tracking-tight ${totalViews == null ? "text-3xl" : "text-[56px] leading-none sm:text-[64px]"}`}>{fmt(totalViews)}</div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <DeltaPill
                    value={heroDelta}
                    suffix={previous ? `sejak ${fmtDateTime(previous.capturedAt)}` : undefined}
                  />
                  <span className="num text-sm font-semibold text-(--hero-dim)">
                    {heroIsRecorded
                      ? `jumlah views ${nf.format(byViews.length)} video pada bacaan terakhir${latest.videoCount != null && latest.videoCount > byViews.length ? `, dari ${nf.format(latest.videoCount)} video tayang` : ""}`
                      : totalViews != null
                        ? "total channel yang terbaca dari sumber pada bacaan terakhir"
                        : "views belum terbaca persis pada bacaan terakhir"}
                    {avgViews != null ? ` · rata-rata ${nf.format(avgViews)} views/video tercatat` : ""}
                  </span>
                </div>
                <p className="mt-2 text-xs text-(--hero-dim)">
                  Hanya angka persis dari bacaan terakhir yang ditampilkan — singkatan seperti “2,5 rb” tidak dikonversi jadi angka pasti, dan angka lama tidak dibawa ke update baru.
                </p>
              </div>
              <HeroSparkline data={data} />
            </div>
            {data.config.note ? <p className="mt-4 rounded-xl bg-white/10 px-3 py-2.5 text-sm font-semibold">{data.config.note}</p> : null}
          </section>

          <section className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3" aria-label="Angka utama channel">
            <StatTile icon={<UsersIcon />} chipClass="bg-(--violet-bg) text-(--violet)" label="Subscriber" value={latest.subscribers}
              delta={latest.subscribers != null && previous?.subscribers != null ? latest.subscribers - previous.subscribers : null} context="sejak snapshot lalu" />
            <StatTile icon={<PlayIcon />} chipClass="bg-(--accent-soft) text-(--accent)" label="Video tayang" value={latest.videoCount}
              delta={latest.videoCount != null && previous?.videoCount != null ? latest.videoCount - previous.videoCount : null} context="sejak snapshot lalu" />
            <StatTile icon={<EyeIcon size={18} />} chipClass="bg-(--blue-bg) text-(--blue)" label="Rata-rata views/video tercatat" value={avgViews}
              context={topMultiple != null ? `video teratas ${dec1(topMultiple)}× rata-rata` : avgViews == null ? "views per video belum lengkap terbaca" : undefined} />
            <StatTile icon={<LikeIcon size={18} />} chipClass="bg-(--gold-bg) text-(--gold)" label="Total likes video tercatat" value={totalLikes}
              context={likeRate != null ? `like rate ${pf.format(likeRate)} dari views tercatat` : totalLikes == null ? "belum semua likes terbaca persis" : undefined} />
            <StatTile icon={<CommentIcon />} chipClass="bg-(--teal-bg) text-(--teal)" label="Total komentar video tercatat" value={totalComments}
              context={totalComments != null && byViews.length > 0 ? `rata-rata ${dec1(totalComments / byViews.length)}/video tercatat` : "belum semua komentar terbaca persis"} />
            <StatTile icon={<FlameIcon />} chipClass="bg-(--accent-soft) text-(--accent)" label="Views video teratas" value={topVideo?.views ?? null}
              context={topVideo && shareOf(topVideo) != null ? `${pf.format(shareOf(topVideo) ?? 0)} dari views video tercatat` : undefined} />
          </section>

          {(topVideo || fastest) && (
            <section className="mt-3 rounded-(--radius) bg-(--surface) p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)] sm:p-5" aria-label="Sorotan performa">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-(--text)"><span className="text-(--accent)"><FlameIcon /></span> Sorotan</h2>
              <ul className="mt-2 space-y-2 text-[15px] leading-relaxed text-(--dim)">
                {topVideo ? (
                  <li>
                    <strong className="text-(--text)">Video teratas:</strong>{" "}
                    <a href={topVideo.url} target="_blank" rel="noreferrer" className="font-bold text-(--text) underline-offset-2 hover:underline">{topVideo.title}</a>{" "}
                    <span className="num">({topVideo.views == null ? "views belum terbaca" : `${nf.format(topVideo.views)} views`}{shareOf(topVideo) != null ? `, ${pf.format(shareOf(topVideo) ?? 0)} dari views video tercatat` : ""}).</span>
                  </li>
                ) : null}
                {fastest && fastest.viewsDelta != null && fastest.viewsDelta !== 0 ? (
                  <li>
                    <strong className="text-(--text)">Paling bergerak</strong> sejak snapshot lalu:{" "}
                    <a href={fastest.url} target="_blank" rel="noreferrer" className="font-bold text-(--text) underline-offset-2 hover:underline">{fastest.title}</a>{" "}
                    <DeltaPill value={fastest.viewsDelta} suffix="views" />
                  </li>
                ) : byViews.length > 0 ? (
                  <li>Perubahan per video sejak snapshot lalu belum terbaca — akan muncul setelah refresh berikutnya membandingkan dua snapshot.</li>
                ) : null}
                {likeRate != null ? (
                  <li><strong className="text-(--text)">Like rate {pf.format(likeRate)}</strong>{" "}
                    <span className="num">({nf.format(totalLikes ?? 0)} likes dari {nf.format(recordedViews ?? 0)} views video tercatat).</span></li>
                ) : null}
              </ul>
            </section>
          )}

          {byViews.length > 0 ? (
            <section className="mt-5" aria-label="Tiga video teratas">
              <h2 className="flex items-center gap-2 text-lg font-black text-(--text)"><span className="text-(--gold)"><TrophyIcon /></span> Podium Top {Math.min(3, byViews.length)}</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {byViews.slice(0, 3).map((v, i) => (
                  <PodiumCard key={v.videoKey} video={v} rank={i + 1} share={shareOf(v)} />
                ))}
              </div>
            </section>
          ) : null}

          <div className="mt-3"><TrendChart data={data} /></div>

          <section className="mt-3 rounded-(--radius) bg-(--surface) p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-extrabold text-(--text)">
                Performa per video <span className="num text-sm font-bold text-(--dim)">({byViews.length} video)</span>
              </h2>
              <div className="flex rounded-full bg-(--surface-alt) p-1" role="group" aria-label="Urutkan video">
                {([["views", "Views"], ["likes", "Likes"], ["terbaru", "Terbaru"]] as const).map(([key, text]) => (
                  <button key={key} type="button" aria-pressed={sort === key} onClick={() => setSort(key)}
                    className={`rounded-full px-3 py-1 text-xs font-bold ${sort === key ? "bg-(--accent) text-(--on-accent)" : "text-(--dim)"}`}>{text}</button>
                ))}
              </div>
            </div>
            {videos.length === 0 ? (
              <p className="mt-3 text-sm text-(--dim)">Belum ada video yang terbaca pada bacaan terakhir.</p>
            ) : (
              <ul className="mt-1 divide-y divide-(--border)">
                {videos.map((v) => (
                  <VideoRow key={v.videoKey} video={v} rank={byViews.indexOf(v) + 1} maxViews={maxViews} share={shareOf(v)} />
                ))}
              </ul>
            )}
            <div className="mt-4 border-t border-(--border) pt-3"><ChannelForm data={data} /></div>
          </section>
        </>
      ) : null}

      <footer className="mt-6 text-center text-xs leading-relaxed text-(--dim)">
        Monitoring saja — insight diperbarui otomatis tiap 15 menit dari YouTube Studio
        (sesi login yang sudah ada) atau halaman publik channel, tanpa login baru.
        Angka yang tampil hanya yang terbaca persis pada bacaan terakhir.
      </footer>
    </main>
  );
}
