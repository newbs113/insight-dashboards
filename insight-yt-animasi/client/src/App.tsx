import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshStatusLine } from "@hatch/space-sdk/client";
import {
  Activity,
  BarChart3,
  CalendarClock,
  Clapperboard,
  Clock,
  Eye,
  Gauge,
  Heart,
  Info,
  Play,
  RefreshCw,
  Timer,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Dashboard = ApiResponse<typeof api, "getDashboard">;
type Video = Dashboard["videos"][number];
type StudioEntry = Dashboard["studio"]["entries"][number];

// Scheduled refresh runs every 15 minutes; opening the page with older data
// than that triggers one immediate refresh too.
const STALE_MS = 16 * 60 * 1000;
const nf = new Intl.NumberFormat("id-ID");

function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function formatShort(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function relativeWhen(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return `${Math.floor(hours / 24)} hari lalu`;
}

function formatPct(value: number, digits = 1): string {
  return `${value.toLocaleString("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
}

function DeltaChip({ delta, suffix, dark }: { delta: number; suffix: string; dark?: boolean }) {
  const positive = delta > 0;
  const negative = delta < 0;
  const Icon = negative ? TrendingDown : TrendingUp;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold"
      style={{
        backgroundColor: dark
          ? positive
            ? "rgba(245,166,35,.25)"
            : "rgba(255,255,255,.14)"
          : positive
            ? "rgba(245,166,35,.18)"
            : "var(--bg)",
        color: dark ? (positive ? "var(--amber)" : "#ffffff") : "var(--text)",
      }}
    >
      <Icon size={13} aria-hidden />
      {delta > 0 ? `+${nf.format(delta)}` : nf.format(delta)} {suffix}
    </span>
  );
}

function StatTile({
  icon,
  label,
  value,
  note,
  tint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  note?: string;
  tint: string;
}) {
  return (
    <div className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <span
          className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
          style={{ backgroundColor: tint }}
        >
          {icon}
        </span>
        <span className="text-[11px] font-bold tracking-wide text-[var(--dim)] uppercase">
          {label}
        </span>
      </div>
      <div className="font-display mt-2 text-4xl leading-none font-extrabold text-[var(--text)]">
        {value}
      </div>
      {note ? <div className="mt-1.5 text-xs leading-snug text-[var(--dim)]">{note}</div> : null}
    </div>
  );
}

function SectionTitle({
  icon,
  title,
  aside,
}: {
  icon: React.ReactNode;
  title: string;
  aside?: string;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-1">
      <h2 className="font-display inline-flex items-center gap-1.5 text-xl font-extrabold text-[var(--text)]">
        <span className="text-[var(--coral)]">{icon}</span>
        {title}
      </h2>
      {aside ? <p className="text-xs text-[var(--dim)]">{aside}</p> : null}
    </div>
  );
}

function VideoCard({
  video,
  rank,
  sharePct,
}: {
  video: Video;
  rank: number;
  sharePct: number | null;
}) {
  const likeRate =
    video.likes !== null && video.views > 0 ? (video.likes / video.views) * 100 : null;
  return (
    <a
      href={video.url}
      target="_blank"
      rel="noreferrer"
      className="block rounded-3xl bg-[var(--surface)] p-3 shadow-sm transition-transform active:scale-[0.99]"
      aria-label={`Buka video ${video.title} di YouTube`}
    >
      <div className="flex gap-3">
        <div className="relative h-32 w-20 shrink-0 overflow-hidden rounded-2xl bg-[var(--accent)]">
          {video.thumbnailUrl ? (
            <img
              src={video.thumbnailUrl}
              alt={`Thumbnail ${video.title}`}
              className={`h-full w-full object-cover ${video.missing ? "opacity-60 saturate-50" : ""}`}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-white/70">
              <Play size={26} aria-hidden />
            </div>
          )}
          <span className="font-display absolute top-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-extrabold text-white">
            #{rank}
          </span>
          <span className="absolute right-1.5 bottom-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--coral)] text-white">
            <Play size={11} fill="currentColor" aria-hidden />
          </span>
        </div>
        <div className="min-w-0 flex-1 py-0.5">
          <p className="line-clamp-2 leading-snug font-semibold text-[var(--text)]">
            {video.title}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {video.missing ? (
              <span className="rounded-full bg-[var(--bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--coral)]">
                Arsip · tidak terlihat di channel
              </span>
            ) : (
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-bold text-[var(--accent)]"
                style={{ backgroundColor: "rgba(245,166,35,.22)" }}
              >
                Aktif di channel
              </span>
            )}
            {video.publishedText ? (
              <span className="text-[11px] text-[var(--dim)]">Terbit {video.publishedText}</span>
            ) : null}
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="inline-flex items-baseline gap-1.5 text-sm text-[var(--dim)]">
              <Eye size={15} className="translate-y-0.5" aria-hidden />
              <strong className="font-display text-2xl leading-none font-extrabold text-[var(--text)]">
                {nf.format(video.views)}
              </strong>
              views
            </span>
            <span className="inline-flex items-center gap-1.5 text-sm text-[var(--text)]">
              <Heart size={15} className="text-[var(--coral)]" aria-hidden />
              {video.likes === null ? "likes belum terbaca" : `${nf.format(video.likes)} likes`}
              {likeRate !== null ? (
                <span className="text-xs text-[var(--dim)]">({formatPct(likeRate)} dari views)</span>
              ) : null}
            </span>
          </div>
          {video.deltaViews !== null && video.deltaViews !== 0 ? (
            <p className="mt-1 text-xs font-bold text-[var(--dim)]">
              {video.deltaViews > 0 ? "+" : ""}
              {nf.format(video.deltaViews)} views sejak snapshot sebelumnya
            </p>
          ) : null}
        </div>
      </div>
      {sharePct !== null ? (
        <div className="mt-3">
          <div
            className="h-2 overflow-hidden rounded-full bg-[var(--bg)]"
            role="img"
            aria-label={`Kontribusi ${formatPct(sharePct)} dari total views video aktif`}
          >
            <div
              className="h-full rounded-full bg-[var(--amber)]"
              style={{
                width: `${Math.min(100, Math.max(sharePct, sharePct > 0 ? 2 : 0))}%`,
              }}
            />
          </div>
          <p className="mt-1 text-[11px] text-[var(--dim)]">
            {formatPct(sharePct)} dari total views video aktif
          </p>
        </div>
      ) : (
        <p className="mt-3 text-[11px] text-[var(--dim)]">
          Tidak ikut total channel — kemungkinan sudah dihapus atau diprivat.
        </p>
      )}
    </a>
  );
}

function StudioStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-[var(--bg)] px-2.5 py-2">
      <p className="text-[10px] font-bold tracking-wide text-[var(--dim)] uppercase">{label}</p>
      <p className="font-display text-xl leading-tight font-extrabold text-[var(--text)]">{value}</p>
    </div>
  );
}

function StudioCard({ entry }: { entry: StudioEntry }) {
  const engagedRate =
    entry.engagedViews !== null && entry.views > 0
      ? (entry.engagedViews / entry.views) * 100
      : null;
  return (
    <article className="rounded-3xl bg-[var(--surface)] p-4 shadow-sm">
      <p className="line-clamp-2 leading-snug font-semibold text-[var(--text)]">{entry.title}</p>
      <div className="mt-3 grid grid-cols-4 gap-2">
        <StudioStat label="Views" value={nf.format(entry.views)} />
        <StudioStat
          label="Engaged"
          value={entry.engagedViews === null ? "—" : nf.format(entry.engagedViews)}
        />
        <StudioStat label="Suka" value={entry.likes === null ? "—" : nf.format(entry.likes)} />
        <StudioStat
          label="Subs +"
          value={entry.subsGained === null ? "—" : nf.format(entry.subsGained)}
        />
      </div>
      {engagedRate !== null ? (
        <p className="mt-2 text-xs text-[var(--dim)]">
          Engaged rate <strong className="text-[var(--text)]">{formatPct(engagedRate)}</strong>{" "}
          dari views snapshot ini
        </p>
      ) : null}

      {entry.stayedPct !== null && entry.swipedPct !== null ? (
        <div className="mt-4">
          <div
            className="flex h-3.5 overflow-hidden rounded-full bg-[var(--border)]"
            role="img"
            aria-label={`Tetap menonton ${formatPct(entry.stayedPct)}, melewati ${formatPct(entry.swipedPct)}`}
          >
            <div
              className="h-full bg-[var(--amber)]"
              style={{ width: `${Math.min(100, Math.max(0, entry.stayedPct))}%` }}
            />
          </div>
          <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-[var(--dim)]">
            <span>
              Tetap menonton{" "}
              <strong className="text-[var(--text)]">{formatPct(entry.stayedPct)}</strong>
            </span>
            <span>
              Melewati <strong className="text-[var(--text)]">{formatPct(entry.swipedPct)}</strong>
            </span>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-xs text-[var(--dim)]">
          Tetap menonton vs melewati: belum tercatat di snapshot ini.
        </p>
      )}

      <dl className="mt-3 space-y-1.5 text-sm text-[var(--dim)]">
        {entry.avgDurationText || entry.avgViewPct !== null ? (
          <div className="flex items-start gap-1.5">
            <Timer size={15} className="mt-0.5 shrink-0" aria-hidden />
            <span>
              Durasi tonton rata-rata{" "}
              <strong className="text-[var(--text)]">{entry.avgDurationText ?? "—"}</strong>
              {entry.avgViewPct !== null ? (
                <>
                  {" "}
                  · persentase penayangan rata-rata{" "}
                  <strong className="text-[var(--text)]">{formatPct(entry.avgViewPct)}</strong>
                </>
              ) : null}
            </span>
          </div>
        ) : (
          <div className="flex items-start gap-1.5">
            <Timer size={15} className="mt-0.5 shrink-0" aria-hidden />
            <span>Durasi tonton rata-rata: belum terbaca andal di snapshot ini.</span>
          </div>
        )}
        {entry.sourcesText ? (
          <div>
            Sumber penayangan: <span className="text-[var(--text)]">{entry.sourcesText}</span>
          </div>
        ) : null}
      </dl>

      {entry.retentionNote ? (
        <p className="mt-3 inline-flex rounded-full bg-[var(--bg)] px-2.5 py-1 text-xs font-bold text-[var(--dim)]">
          {entry.retentionNote}
        </p>
      ) : null}
      {entry.note ? <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">{entry.note}</p> : null}
    </article>
  );
}

function numOrNull(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value.replace(",", "."));
  return Number.isNaN(parsed) ? null : parsed;
}

function StudioSnapshotForm({ videos }: { videos: Video[] }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [videoId, setVideoId] = useState("");
  const [checkedAt, setCheckedAt] = useState("");
  const [views, setViews] = useState("");
  const [engaged, setEngaged] = useState("");
  const [stayed, setStayed] = useState("");
  const [swiped, setSwiped] = useState("");
  const [avgDuration, setAvgDuration] = useState("");
  const [avgPct, setAvgPct] = useState("");
  const [sources, setSources] = useState("");
  const [likes, setLikes] = useState("");
  const [subsGained, setSubsGained] = useState("");
  const [retentionNote, setRetentionNote] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const record = useMutation({
    mutationFn: () =>
      api.recordStudioSnapshot({
        entries: [
          {
            videoId: videoId || videos[0]?.videoId || "",
            checkedAt: new Date(checkedAt).toISOString(),
            views: numOrNull(views) ?? 0,
            engagedViews: numOrNull(engaged),
            stayedPct: numOrNull(stayed),
            swipedPct: numOrNull(swiped),
            avgDurationText: avgDuration.trim() || null,
            avgViewPct: numOrNull(avgPct),
            sourcesText: sources.trim() || null,
            likes: numOrNull(likes),
            subsGained: numOrNull(subsGained),
            retentionNote: retentionNote.trim() || null,
            note: note.trim() || null,
          },
        ],
      }),
    onSuccess: () => {
      setError(null);
      setSaved(true);
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => {
      setSaved(false);
      setError(err instanceof Error ? err.message : "Snapshot gagal disimpan. Coba lagi.");
    },
  });

  const inputClass =
    "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)]";
  const labelClass = "block text-xs font-semibold text-[var(--dim)]";

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 inline-flex min-h-10 items-center rounded-full bg-[var(--surface)] px-4 py-2 text-sm font-bold text-[var(--text)] shadow-sm"
        aria-label="Catat snapshot Studio baru"
      >
        + Catat snapshot Studio baru
      </button>
    );
  }

  return (
    <form
      className="mt-3 rounded-3xl bg-[var(--surface)] p-4 shadow-sm"
      onSubmit={(event) => {
        event.preventDefault();
        if (!checkedAt || Number.isNaN(new Date(checkedAt).getTime())) {
          setError("Isi tanggal dan jam snapshot dicek di Studio dulu ya.");
          return;
        }
        if (!views.trim()) {
          setError("Isi jumlah penayangan dari Studio dulu ya.");
          return;
        }
        setError(null);
        setSaved(false);
        record.mutate();
      }}
    >
      <p className="font-display font-extrabold text-[var(--text)]">Catat snapshot Studio baru</p>
      <p className="mt-0.5 text-xs text-[var(--dim)]">
        Isi persis seperti yang terbaca di YouTube Studio. Kolom yang datanya belum cukup
        dikosongkan saja, lalu tulis alasannya di catatan retensi.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className={labelClass}>
          Video
          <select
            className={inputClass}
            value={videoId || videos[0]?.videoId || ""}
            onChange={(event) => setVideoId(event.target.value)}
            aria-label="Video untuk snapshot Studio"
          >
            {videos.map((video) => (
              <option key={video.videoId} value={video.videoId}>
                {video.title}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Dicek pada
          <input
            {...FIELDS.recordStudioSnapshot.entries.checkedAt}
            type="datetime-local"
            className={inputClass}
            value={checkedAt}
            onChange={(event) => setCheckedAt(event.target.value)}
            aria-label="Tanggal dan jam snapshot dicek"
          />
        </label>
        <label className={labelClass}>
          Penayangan
          <input
            {...FIELDS.recordStudioSnapshot.entries.views}
            className={inputClass}
            value={views}
            onChange={(event) => setViews(event.target.value)}
            aria-label="Penayangan menurut Studio"
          />
        </label>
        <label className={labelClass}>
          Engaged views
          <input
            {...FIELDS.recordStudioSnapshot.entries.engagedViews}
            className={inputClass}
            value={engaged}
            onChange={(event) => setEngaged(event.target.value)}
            aria-label="Engaged views menurut Studio"
          />
        </label>
        <label className={labelClass}>
          Tetap menonton (%)
          <input
            {...FIELDS.recordStudioSnapshot.entries.stayedPct}
            className={inputClass}
            value={stayed}
            onChange={(event) => setStayed(event.target.value)}
            aria-label="Persentase tetap menonton"
          />
        </label>
        <label className={labelClass}>
          Melewati / swipe (%)
          <input
            {...FIELDS.recordStudioSnapshot.entries.swipedPct}
            className={inputClass}
            value={swiped}
            onChange={(event) => setSwiped(event.target.value)}
            aria-label="Persentase melewati"
          />
        </label>
        <label className={labelClass}>
          Durasi tonton rata-rata (teks Studio)
          <input
            {...FIELDS.recordStudioSnapshot.entries.avgDurationText}
            className={inputClass}
            value={avgDuration}
            onChange={(event) => setAvgDuration(event.target.value)}
            placeholder="mis. 0.06 (6 detik)"
            aria-label="Durasi tonton rata-rata"
          />
        </label>
        <label className={labelClass}>
          Persentase penayangan rata-rata (%)
          <input
            {...FIELDS.recordStudioSnapshot.entries.avgViewPct}
            className={inputClass}
            value={avgPct}
            onChange={(event) => setAvgPct(event.target.value)}
            aria-label="Persentase penayangan rata-rata"
          />
        </label>
        <label className={labelClass}>
          Suka
          <input
            {...FIELDS.recordStudioSnapshot.entries.likes}
            className={inputClass}
            value={likes}
            onChange={(event) => setLikes(event.target.value)}
            aria-label="Suka menurut Studio"
          />
        </label>
        <label className={labelClass}>
          Subscriber bertambah
          <input
            {...FIELDS.recordStudioSnapshot.entries.subsGained}
            className={inputClass}
            value={subsGained}
            onChange={(event) => setSubsGained(event.target.value)}
            aria-label="Subscriber bertambah menurut Studio"
          />
        </label>
        <label className={`${labelClass} sm:col-span-2`}>
          Sumber penayangan
          <input
            {...FIELDS.recordStudioSnapshot.entries.sourcesText}
            className={inputClass}
            value={sources}
            onChange={(event) => setSources(event.target.value)}
            placeholder="mis. Feed Shorts 71,4% · Halaman channel 28,6%"
            aria-label="Sumber penayangan menurut Studio"
          />
        </label>
        <label className={`${labelClass} sm:col-span-2`}>
          Catatan retensi
          <input
            {...FIELDS.recordStudioSnapshot.entries.retentionNote}
            className={inputClass}
            value={retentionNote}
            onChange={(event) => setRetentionNote(event.target.value)}
            placeholder="mis. Retensi audiens: data belum cukup"
            aria-label="Catatan retensi"
          />
        </label>
        <label className={`${labelClass} sm:col-span-2`}>
          Catatan lain
          <input
            {...FIELDS.recordStudioSnapshot.entries.note}
            className={inputClass}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            aria-label="Catatan lain snapshot Studio"
          />
        </label>
      </div>
      {error ? (
        <p className="mt-3 text-sm font-medium text-[var(--coral)]" role="alert">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p className="mt-3 text-sm font-medium text-[var(--text)]">
          Snapshot Studio tersimpan. Dashboard sudah menampilkannya di atas.
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={record.isPending}
          className="inline-flex min-h-10 items-center rounded-full bg-[var(--accent)] px-4 py-2 font-bold text-[var(--on-accent)] disabled:opacity-60"
          aria-label="Simpan snapshot Studio"
        >
          {record.isPending ? "Menyimpan…" : "Simpan snapshot"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="inline-flex min-h-10 items-center rounded-full bg-[var(--bg)] px-4 py-2 font-bold text-[var(--text)]"
          aria-label="Tutup form snapshot Studio"
        >
          Tutup
        </button>
      </div>
    </form>
  );
}

function StudioSection({ studio, videos }: { studio: Dashboard["studio"]; videos: Video[] }) {
  const totalStudioViews = studio.entries.reduce((sum, entry) => sum + entry.views, 0);
  return (
    <section className="mt-6" aria-label="Metrik YouTube Studio">
      <SectionTitle
        icon={<Activity size={20} aria-hidden />}
        title="Metrik Studio"
        aside={
          studio.checkedAt
            ? `Snapshot ${studio.checkedLabel ?? `${formatWhen(studio.checkedAt)} WIB`} · ${relativeWhen(studio.checkedAt)}`
            : undefined
        }
      />
      <p className="mt-1 px-1 text-xs text-[var(--dim)]">
        Engaged views, tetap menonton vs melewati, dan durasi tonton hanya ada di YouTube Studio —
        dicatat manual, bukan dari halaman publik.
      </p>
      {studio.entries.length > 0 ? (
        <>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {studio.entries.map((entry) => (
              <StudioCard key={entry.videoId} entry={entry} />
            ))}
          </div>
          {totalStudioViews < 1000 ? (
            <p className="mt-3 flex gap-2 rounded-3xl bg-[var(--surface)] p-4 text-sm leading-relaxed text-[var(--dim)] shadow-sm">
              <Info size={17} className="mt-0.5 shrink-0 text-[var(--amber)]" aria-hidden />
              <span>
                <strong className="text-[var(--text)]">Catatan belajar:</strong> sampel snapshot
                ini baru {nf.format(totalStudioViews)} views — belum cukup untuk kesimpulan soal
                distribusi atau retensi. Angka 100% tetap menonton di sampel sekecil ini belum
                berarti hook-nya terbukti kuat.
              </span>
            </p>
          ) : null}
        </>
      ) : (
        <p className="mt-2 rounded-3xl bg-[var(--surface)] p-4 text-sm text-[var(--dim)] shadow-sm">
          Belum ada snapshot Studio tercatat. Metrik khusus Studio (engaged views, tetap menonton
          vs melewati, durasi tonton) dicatat manual dari YouTube Studio.
        </p>
      )}
      <div className="px-1">
        <StudioSnapshotForm videos={videos} />
      </div>
    </section>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const dashboard = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.getDashboard({}),
  });

  const refresh = useMutation({
    mutationFn: () => api.refreshInsights({}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    // RefreshStatusLine shows the failure next to the stored data.
    onError: () => undefined,
  });

  // Auto-update on open when the stored insight is older than the 15-minute cadence.
  const autoRefreshedFor = useRef<string | null>(null);
  const fetchedAt = dashboard.data?.channel?.fetchedAt ?? null;
  useEffect(() => {
    if (!dashboard.data || refresh.isPending) return;
    const stale = !fetchedAt || Date.now() - new Date(fetchedAt).getTime() > STALE_MS;
    const key = fetchedAt ?? "empty";
    if (stale && autoRefreshedFor.current !== key) {
      autoRefreshedFor.current = key;
      refresh.mutate();
    }
  }, [dashboard.data, fetchedAt, refresh]);

  const data = dashboard.data;
  const channel = data?.channel ?? null;
  const videos = data?.videos ?? [];
  const liveVideos = videos.filter((v) => !v.missing);
  const missingVideos = videos.filter((v) => v.missing);
  const topLive = liveVideos[0] ?? null;
  const liveViews = liveVideos.reduce((sum, v) => sum + v.views, 0);
  const liveLikes = liveVideos.reduce((sum, v) => sum + (v.likes ?? 0), 0);
  const liveLikesKnown = liveVideos.some((v) => v.likes !== null);
  const avgLiveViews = liveVideos.length > 0 ? Math.round(liveViews / liveVideos.length) : null;
  const likeRate = liveLikesKnown && liveViews > 0 ? (liveLikes / liveViews) * 100 : null;

  const history = (data?.history ?? []).filter((point) => !point.partial);
  const partialCount = (data?.history ?? []).filter((point) => point.partial).length;
  const peak = history.reduce(
    (best, point) => (point.totalViews > best.totalViews ? point : best),
    history[0] ?? { fetchedAt: "", totalViews: 0, videoCount: 0, partial: false },
  );
  // Growth versus ~24 hours ago when history reaches that far, else since the
  // first snapshot. Labelled honestly either way.
  const latestPoint = history[history.length - 1];
  const dayAgoCutoff = latestPoint
    ? new Date(latestPoint.fetchedAt).getTime() - 24 * 60 * 60 * 1000
    : 0;
  const dayAgoPoint = [...history]
    .reverse()
    .find((point) => new Date(point.fetchedAt).getTime() <= dayAgoCutoff);
  const growthBase = dayAgoPoint ?? history[0];
  const growth = channel && growthBase ? channel.totalViews - growthBase.totalViews : null;
  const growthLabel = dayAgoPoint
    ? "dalam ±24 jam terakhir"
    : growthBase
      ? `sejak snapshot pertama (${formatShort(growthBase.fetchedAt)} WIB)`
      : "";

  const chartData = history.map((point) => ({
    label: formatShort(point.fetchedAt),
    views: point.totalViews,
    videos: point.videoCount,
  }));

  return (
    <main className="mx-auto w-full max-w-4xl px-4 pt-4 pb-10">
      {/* Channel row + manual refresh */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <a
          href="https://www.youtube.com/@animaloss"
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[var(--surface)] py-1.5 pr-3.5 pl-2 shadow-sm"
          aria-label="Buka channel animalo di YouTube"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--coral)] text-white">
            <Play size={14} fill="currentColor" aria-hidden />
          </span>
          <span className="font-display text-lg font-extrabold text-[var(--text)]">animalo</span>
          <span className="text-sm text-[var(--dim)]">@animaloss</span>
        </a>
        <button
          type="button"
          onClick={() => refresh.mutate()}
          disabled={refresh.isPending}
          className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[var(--coral)] px-4 py-2 font-bold text-white shadow-sm disabled:opacity-60"
          aria-label="Perbarui insight sekarang"
        >
          <RefreshCw size={16} className={refresh.isPending ? "animate-spin" : ""} aria-hidden />
          {refresh.isPending ? "Memperbarui…" : "Perbarui"}
        </button>
      </div>

      {dashboard.isPending ? (
        <p className="py-16 text-center text-[var(--dim)]">Memuat insight channel…</p>
      ) : dashboard.isError ? (
        <div className="rounded-3xl bg-[var(--surface)] p-6 text-center shadow-sm">
          <p className="font-semibold text-[var(--text)]">Insight gagal dimuat.</p>
          <p className="mt-1 text-sm text-[var(--dim)]">Coba tekan tombol Perbarui di atas.</p>
        </div>
      ) : !channel ? (
        <div className="rounded-3xl bg-[var(--surface)] p-6 text-center shadow-sm">
          <p className="font-display text-xl font-extrabold text-[var(--text)]">
            Belum ada data insight
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--dim)]">
            {refresh.isPending
              ? "Sedang mengambil angka pertama dari YouTube…"
              : "Tekan Perbarui untuk mengambil angka pertama dari channel animalo. Setelah itu dashboard ter-update otomatis tiap 15 menit."}
          </p>
          <div className="mt-3 text-sm text-[var(--dim)]">
            <RefreshStatusLine
              status={data?.status}
              mutation={refresh}
              locale="id-ID"
              text={{
                refreshing: "Mengambil insight dari YouTube…",
                failed: "Update terakhir gagal. Coba lagi sebentar lagi.",
              }}
            />
          </div>
        </div>
      ) : (
        <>
          {/* Hero: total views + freshness */}
          <section
            className="overflow-hidden rounded-[2rem] bg-[var(--accent)] p-5 text-white shadow-md sm:p-6"
            style={{
              backgroundImage: "radial-gradient(rgba(255,255,255,.09) 1.5px, transparent 1.5px)",
              backgroundSize: "22px 22px",
            }}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-widest text-white/70 uppercase">
                  <Eye size={14} aria-hidden />
                  Total views channel
                </p>
                <p className="font-display mt-1 text-7xl leading-none font-extrabold text-[var(--amber)]">
                  {nf.format(channel.totalViews)}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {growth !== null ? <DeltaChip delta={growth} suffix={growthLabel} dark /> : null}
                  {peak.totalViews > channel.totalViews ? (
                    <span className="text-xs text-white/70">
                      Puncak tercatat {nf.format(peak.totalViews)} views ({formatShort(peak.fetchedAt)}{" "}
                      WIB) — total turun saat video tidak lagi tampil di channel.
                    </span>
                  ) : null}
                </div>
                {channel.joinedText ? (
                  <p className="mt-2 text-xs text-white/60">
                    {channel.joinedText.replace(/^Joined/, "Bergabung")} · sumber: halaman publik
                    YouTube
                  </p>
                ) : null}
              </div>
              <div className="rounded-3xl bg-white/10 px-4 py-3">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-widest text-white/70 uppercase">
                  <CalendarClock size={13} aria-hidden />
                  Terakhir diperbarui
                </p>
                <p className="font-display mt-0.5 text-xl leading-tight font-extrabold">
                  {formatWhen(channel.fetchedAt)} WIB
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-white/75">
                  <Clock size={12} aria-hidden />
                  {relativeWhen(channel.fetchedAt)} · update otomatis tiap 15 menit
                </p>
              </div>
            </div>
            {refresh.isPending || data?.status.error ? (
              <div className="mt-3 text-sm text-white/85">
                <RefreshStatusLine
                  status={data?.status}
                  mutation={refresh}
                  locale="id-ID"
                  text={{
                    refreshing: "Mengambil insight terbaru dari YouTube…",
                    failed:
                      "Update terakhir gagal, menampilkan data sebelumnya. Coba lagi sebentar lagi.",
                    slow: "Update sedang berjalan lebih lama dari biasanya…",
                  }}
                />
              </div>
            ) : null}
          </section>

          {/* Stat tiles */}
          <section
            className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4"
            aria-label="Ringkasan channel"
          >
            <StatTile
              icon={<Gauge size={16} aria-hidden />}
              label="Rata-rata views"
              value={avgLiveViews === null ? "—" : nf.format(avgLiveViews)}
              note={
                avgLiveViews === null
                  ? "Belum ada video aktif terbaca"
                  : `Per video aktif (${nf.format(liveVideos.length)} video)`
              }
              tint="var(--amber)"
            />
            <StatTile
              icon={<Heart size={16} aria-hidden />}
              label="Likes video aktif"
              value={liveLikesKnown ? nf.format(liveLikes) : "—"}
              note={
                likeRate !== null
                  ? `Like-rate ${formatPct(likeRate)} dari views aktif`
                  : "Likes belum terbaca publik"
              }
              tint="var(--coral)"
            />
            <StatTile
              icon={<Users size={16} aria-hidden />}
              label="Subscriber"
              value={
                channel.subscribers !== null
                  ? nf.format(channel.subscribers)
                  : (channel.subscribersText?.replace(/\s*subscribers$/i, "") ?? "—")
              }
              note={
                channel.subscribers === null && !channel.subscribersText
                  ? "Belum tampil publik di YouTube — bukan nol, memang belum terbaca"
                  : "Terbaca dari halaman channel"
              }
              tint="#2e7d6b"
            />
            <StatTile
              icon={<Clapperboard size={16} aria-hidden />}
              label="Video di channel"
              value={nf.format(channel.videoCount)}
              note={
                missingVideos.length > 0
                  ? `${nf.format(missingVideos.length)} video arsip tidak ikut total`
                  : "Semua video tercatat masih tampil"
              }
              tint="#7a5fb5"
            />
          </section>

          {/* Top live video spotlight + trend */}
          <div className="mt-6 grid gap-5 lg:grid-cols-5">
            <section className="lg:col-span-2" aria-label="Video teratas saat ini">
              <SectionTitle icon={<Trophy size={20} aria-hidden />} title="Video teratas" />
              {topLive ? (
                <a
                  href={topLive.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 block overflow-hidden rounded-3xl bg-[var(--surface)] shadow-sm transition-transform active:scale-[0.99]"
                  aria-label={`Buka video teratas ${topLive.title} di YouTube`}
                >
                  <div className="relative aspect-[16/10] bg-[var(--accent)]">
                    {topLive.thumbnailUrl ? (
                      <img
                        src={topLive.thumbnailUrl}
                        alt={`Thumbnail ${topLive.title}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-white/70">
                        <Play size={40} aria-hidden />
                      </div>
                    )}
                    <span className="font-display absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-[var(--amber)] px-2.5 py-1 text-xs font-extrabold text-[#3a2703]">
                      <Trophy size={12} aria-hidden />
                      Teratas saat ini
                    </span>
                    <span className="absolute right-3 bottom-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--coral)] text-white shadow-md">
                      <Play size={18} fill="currentColor" aria-hidden />
                    </span>
                  </div>
                  <div className="p-4">
                    <p className="line-clamp-2 leading-snug font-semibold text-[var(--text)]">
                      {topLive.title}
                    </p>
                    <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                      <span className="inline-flex items-baseline gap-1.5 text-sm text-[var(--dim)]">
                        <Eye size={15} className="translate-y-0.5" aria-hidden />
                        <strong className="font-display text-3xl leading-none font-extrabold text-[var(--text)]">
                          {nf.format(topLive.views)}
                        </strong>
                        views
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-sm text-[var(--text)]">
                        <Heart size={15} className="text-[var(--coral)]" aria-hidden />
                        {topLive.likes === null
                          ? "likes belum terbaca"
                          : `${nf.format(topLive.likes)} likes`}
                      </span>
                      {topLive.deltaViews !== null && topLive.deltaViews !== 0 ? (
                        <DeltaChip delta={topLive.deltaViews} suffix="sejak snapshot sebelumnya" />
                      ) : null}
                    </div>
                    {topLive.publishedText ? (
                      <p className="mt-1.5 text-xs text-[var(--dim)]">
                        Terbit {topLive.publishedText}
                      </p>
                    ) : null}
                  </div>
                </a>
              ) : (
                <p className="mt-2 rounded-3xl bg-[var(--surface)] p-4 text-sm text-[var(--dim)] shadow-sm">
                  Belum ada video aktif terbaca di channel pada update terakhir. Video yang pernah
                  tercatat tetap ditampilkan di daftar bawah dengan penanda tidak terlihat.
                </p>
              )}
            </section>

            <section className="lg:col-span-3" aria-label="Tren total views">
              <SectionTitle
                icon={<BarChart3 size={20} aria-hidden />}
                title="Tren total views"
                aside={`${nf.format(history.length)} snapshot bersih${partialCount > 0 ? ` · ${nf.format(partialCount)} bacaan parsial disembunyikan` : ""}`}
              />
              <div className="mt-2 rounded-3xl bg-[var(--surface)] p-4 shadow-sm sm:p-5">
                {chartData.length >= 2 ? (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {growth !== null ? <DeltaChip delta={growth} suffix={growthLabel} /> : null}
                      <span className="inline-flex items-center rounded-full bg-[var(--bg)] px-2.5 py-1 text-xs font-bold text-[var(--dim)]">
                        Puncak {nf.format(peak.totalViews)} views · {formatShort(peak.fetchedAt)} WIB
                      </span>
                    </div>
                    <div className="mt-2 h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 11, fill: "var(--dim)" }}
                            interval="preserveStartEnd"
                            minTickGap={40}
                          />
                          <YAxis
                            domain={[0, "dataMax"]}
                            allowDecimals={false}
                            width={44}
                            tick={{ fontSize: 12, fill: "var(--dim)" }}
                          />
                          <Tooltip
                            formatter={(value, name) =>
                              name === "views"
                                ? [`${nf.format(Number(value))} views`, "Total channel"]
                                : [`${nf.format(Number(value))} video`, "Video di channel"]
                            }
                          />
                          <Area
                            type="linear"
                            dataKey="views"
                            stroke="var(--amber)"
                            strokeWidth={2.5}
                            fill="var(--amber)"
                            fillOpacity={0.28}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--dim)]">
                      Tiap update 15 menit menambah satu titik, dihitung dari video aktif yang
                      sama. Bacaan parsial (sebagian video gagal terbaca) mempertahankan angka
                      terakhir dan tidak ditampilkan di grafik, jadi garisnya tidak anjlok karena
                      scrape yang setengah-setengah.
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-[var(--dim)]">
                    Grafik muncul setelah update berikutnya — setiap update menambah satu titik
                    pertumbuhan di sini.
                  </p>
                )}
              </div>
            </section>
          </div>

          {/* Studio-only metrics (manual snapshots) */}
          {data ? <StudioSection studio={data.studio} videos={videos} /> : null}

          {/* Per-video insight: active first, archive separated */}
          <section className="mt-6">
            <SectionTitle
              icon={<Clapperboard size={20} aria-hidden />}
              title="Insight per video"
              aside={`${nf.format(liveVideos.length)} aktif di channel`}
            />
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {liveVideos.map((video, index) => (
                <VideoCard
                  key={video.videoId}
                  video={video}
                  rank={index + 1}
                  sharePct={liveViews > 0 ? (video.views / liveViews) * 100 : 0}
                />
              ))}
            </div>
            {liveVideos.length === 0 ? (
              <p className="mt-2 rounded-3xl bg-[var(--surface)] p-4 text-sm text-[var(--dim)] shadow-sm">
                Belum ada video aktif terbaca di channel pada update terakhir.
              </p>
            ) : null}
            {missingVideos.length > 0 ? (
              <>
                <h3 className="font-display mt-5 px-1 text-base font-extrabold text-[var(--dim)]">
                  Arsip — tidak terlihat di channel ({nf.format(missingVideos.length)})
                </h3>
                <p className="mt-0.5 px-1 text-xs text-[var(--dim)]">
                  Video yang pernah tercatat tapi sudah tidak tampil (kemungkinan dihapus atau
                  diprivat). Angka terakhirnya disimpan sebagai riwayat dan tidak ikut total,
                  rata-rata, maupun grafik aktif.
                </p>
                <div className="mt-2 grid gap-3 opacity-80 sm:grid-cols-2">
                  {missingVideos.map((video, index) => (
                    <VideoCard
                      key={video.videoId}
                      video={video}
                      rank={liveVideos.length + index + 1}
                      sharePct={null}
                    />
                  ))}
                </div>
              </>
            ) : null}
            <p className="mt-4 flex gap-2 px-1 text-xs leading-relaxed text-[var(--dim)]">
              <Info size={15} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                Angka publik dari YouTube, diperbarui otomatis tiap 15 menit (terakhir{" "}
                {formatWhen(channel.fetchedAt)} WIB). Metrik Studio di atas dicatat manual tiap kali
                dicek di YouTube Studio. Angka yang belum terbaca ditampilkan sebagai “—”, bukan
                nol.
              </span>
            </p>
          </section>
        </>
      )}
    </main>
  );
}
