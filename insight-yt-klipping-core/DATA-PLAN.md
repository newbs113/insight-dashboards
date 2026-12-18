# Data Plan

## Context provenance
- `bikin masing2 ruang untuk monitoring insight YT Animasi, Affiliate Instagram, Affiliate Shopee Video, Wefluence, YT Klipping core, Facebook. Dashboard untuk monitor insightnya aja, gausah ada untuk generate apapun. Bikin diruang terpisah yaa.` (verbatim request; ruang ini khusus YT Klipping Core, monitoring saja, tanpa fitur generate)
- `Joe menegaskan: dashboard harus auto update. Insight diperbarui otomatis berkala (jadwal refresh) dan tampilkan waktu update terakhir di dashboard. Dashboard monitoring saja, tanpa fitur generate apa pun.` (follow-up; refresh terjadwal (sejak 2026-12-16: tiap 3 jam atas permintaan Joe "update dashboard automatis tiap 3 jam") + cap waktu update terakhir wajib tampil)
- `YouTube Shorts lane (YT klipping core, different account from animalo, account not yet named): Joe's idea (2026-12-16) is “Top 5 Core” opened with a “Top Singko” dialog; episode 1 Reza Auditore best moments. ... V4 delivered 2026-12-16 awaiting Joe's verdict on the splice, not uploaded` (~/memory/topics/content-automation.md; akun channel belum dinamai/dibuat dan belum ada video tayang, jadi belum ada angka insight nyata hari ini — dashboard mulai dari empty state jujur, bukan angka karangan)
- Refresh trigger dari brief: `cron: every 3 hours` (menggantikan jadwal harian awal).

## Tested sources
### ctx.tool.web_search (probe jalur data publik YouTube)
**Used by**: tidak dipakai sebagai sumber utama; hanya bukti jalur ini tidak cukup.
**Test command**: `bun /opt/muse/assets/spaces/ts-runtime/dist/probe-ctx.js < /tmp/probe-yt.ts` dengan query `youtube.com @animaloss channel subscribers views`
**Sample output**: 20 hasil, teratas vidIQ compare untuk channel lain (@digicat001, @animal_channel); channel yang dicari tidak muncul, snippet tidak memuat angka pasti channel target.
**Processing**: ditolak sebagai sumber angka insight — hasil pencarian tidak andal untuk statistik channel spesifik.

### ctx.agent.spawnTask (agen Joe membaca sumber langsung)
**Used by**: action `refreshInsights` (dipicu cron tiap 3 jam + tombol refresh manual) -> agen membaca halaman publik channel YouTube dan/atau YouTube Studio, lalu menyimpan lewat action `saveInsights`.
**Test command**: tidak bisa diprobe sebelum artifact terbangun (ctx.agent butuh artifact jadi); pola ini yang diresepkan live-data.md untuk fakta user yang berubah setelah build.
**Sample output**: n/a
**Processing**: pesan spawn hanya membawa slug + instruksi: cari identitas channel YT Klipping Core dari konfigurasi dashboard/memory/chat; kalau channel belum ada, simpan status `belum_ada_channel` tanpa angka; kalau ada, baca subscriber, total views, jumlah video, dan per-video (judul, URL, tanggal tayang, views, likes, komentar) lalu simpan sebagai snapshot baru. Angka yang tidak terbaca disimpan null, tidak dikarang.

## Long-term data behavior
- **Refresh policy**: cron interval 3 jam (`cron.add_artifact_action`) memanggil `refreshInsights`; tombol "Perbarui sekarang" memanggil action yang sama. Refresh berjalan di latar via spawnTask + `startBackgroundRefresh`/`finishBackgroundRefresh`; kegagalan tidak menimpa snapshot lama dan tercatat di status line. Waktu update terakhir selalu tampil di dashboard (dari `refreshStatus` + snapshot terbaru).
- **Growth**: satu baris snapshot channel per refresh berhasil + baris per-video per snapshot; riwayat dipertahankan untuk grafik tren dan delta antar-snapshot (prune snapshot > 180 hari bila perlu).
- **Ordering**: video diurut views terbanyak; tren kronologis menaik.
- **Time semantics**: `captured_at` adalah instans pengambilan, ditampilkan waktu lokal penonton (WIB untuk Joe); tanggal tayang video disimpan apa adanya dari sumber.

## Rejected approaches
- **Tried**: ctx.tool.web_search untuk angka channel.
  **Why rejected**: probe nyata tidak menemukan channel target dan snippet-nya bukan angka pasti; insight harus dari halaman channel/Studio langsung via agen.
- **Tried**: mengisi angka awal dari draft Top 5 Reza v4.
  **Why rejected**: draft belum diupload dan akun belum ada; angka apa pun hari ini adalah karangan. Dashboard menampilkan empty state + status episode 1, dan mulai terisi otomatis setelah channel dibuat dan video tayang.

## Perubahan 2026-12-16 malam — refresh tanpa login/verifikasi
- Pemicu: refresh terjadwal 21.15 WIB memicu prompt verifikasi Google ("Cocokkan angka") ke HP Joe karena agen mencoba sign-in Studio akun mokomok. Joe meminta jalur ini diperbaiki.
- Aturan baru di pesan `refreshInsights`: refresh (terjadwal maupun manual) TIDAK PERNAH memulai sign-in Google baru, tidak mengisi kredensial, tidak memicu verifikasi/approval ke HP. YouTube Studio hanya dibaca bila sesi browser yang sudah ada masih login sebagai mokomok @mokomokx; bila Studio meminta login/verifikasi, Studio dilewati diam-diam dan refresh memakai data publik channel/video saja (`sourceKind: "publik"`; `"studio"` hanya untuk bacaan Studio dari sesi yang sudah login).
- `saveInsights` menggabungkan snapshot baru dengan snapshot terakhir: field channel/video yang null (tidak terbaca publik) mempertahankan angka tersimpan terakhir (termasuk angka Studio terakhir), video yang tidak muncul di bacaan publik tetap dipertahankan, dan refresh "ok" tanpa angka apa pun tidak membuat snapshot baru. Dashboard menampilkan chip sumber snapshot terakhir (YouTube Studio / Halaman publik) beserta waktu update-nya.
- Jadwal tidak berubah: cron `insight-yt-klipping-core-3jam` interval 3 jam tetap aktif. Data yang sudah ada (3 video mokomok, total 1.721 views, 2 subscriber per 16 Des 2026 21.51 WIB) tidak dihapus/direset.

## Perubahan 2026-12-18 — redesign + interval 15 menit
- Joe meminta update dipercepat ke interval tercepat yang aman; keenam dashboard insight kini refresh tiap 15 menit (staggered). Label di dashboard ini diperbarui menjadi "Auto-update tiap 15 menit".
- Tampilan diperbarui lebih informatif & eye-catching (hero total views + sparkline, 6 tile KPI, sorotan terhitung dari snapshot, podium top 3, tren views/subscriber, bar performa per video) tanpa mengubah sumber data, action refresh, atau aturan tanpa login/verifikasi. Angka tak terbaca tampil "Belum terbaca", bukan nol.

## Perubahan 2026-12-18 — angka aktual saja
- Pemicu: Joe melihat total dashboard 5.090 tidak cocok dengan jumlah views per video 5.911 (2.500 + 1.881 + 1.415 + 115) lalu meminta "tampilin angka sesuai aktual aja didashboard". Penyebabnya: total channel lama/tertinggal ditampilkan di samping views per video yang lebih baru, snapshot baru membawa angka lama untuk field yang tidak terbaca, total bisa disintesis dari jumlah per video atau nilai maksimum lama, dan angka singkatan publik bisa tersimpan seolah angka persis.
- `saveInsights` kini menyimpan satu bacaan apa adanya: tanpa membawa angka/video dari snapshot lama, tanpa total sintesis/maksimum, dedupe video dalam satu bacaan. Field yang tidak terbaca persis tetap null dan tampil "Belum terbaca".
- Pesan `refreshInsights` mewajibkan angka persis dari bacaan kali ini saja: singkatan seperti "2,5 rb"/"2.5K" tidak boleh dikonversi jadi 2500 (cari angka persis di halaman video/Studio atau isi null), tidak boleh menyalin angka dashboard/snapshot lama/memory, `totalViews` hanya total seumur channel yang terbaca persis (bukan jumlah per video, bukan periode 28 hari), dan daftar video hanya yang terlihat pada bacaan itu. Aturan tanpa login/verifikasi tidak berubah; jadwal 15 menit tidak berubah.
- Hero dashboard kini "Total views video tercatat": jumlah views persis per video pada bacaan terakhir (hanya bila semua video tercatat punya views persis), sehingga selalu cocok dengan angka per video di bawahnya. Total channel dari sumber hanya tampil sebagai fallback berlabel bila jumlah itu tidak bisa dihitung. Rata-rata, pangsa, total likes/komentar, dan like rate hanya dihitung dari bacaan terakhir yang lengkap; jumlah sebagian tidak ditampilkan sebagai total. Tren views memakai jumlah per video tiap snapshot (180 snapshot terbaru).
- Data lama tidak dihapus; snapshot berikutnya dari refresh terjadwal/manual menggantikan angka campuran lama dengan bacaan persis-atau-null.
