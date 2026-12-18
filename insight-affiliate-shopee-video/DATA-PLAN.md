# Data Plan

## Context provenance
- `bikin masing2 ruang untuk monitoring insight YT Animasi, Affiliate Instagram, Affiliate Shopee Video, Wefluence, YT Klipping core, Facebook. Dashboard untuk monitor insightnya aja, gausah ada untuk generate apapun. Bikin diruang terpisah yaa.` (verbatim request; ruang ini hanya Affiliate Shopee Video, monitoring saja, tanpa generate)
- `dashboard harus auto update. Insight diperbarui otomatis berkala (jadwal refresh) dan tampilkan waktu update terakhir di dashboard.` (penegasan Joe; refresh harian terjadwal + tombol refresh manual + waktu update terakhir tampil)
- Riset dashboard Shopee Affiliate Joe 16 Des 2026 dini hari WIB (`~/workspace/affiliate/riset-dashboard-shopee.md`, dibaca Omega dari dashboard affiliate.shopee.co.id milik Joe setelah login): dashboard aktif tipe Perorangan, 0 klik / 0 pesanan / Rp0 komisi; informasi pembayaran & pajak belum lengkap (komisi belum bisa dibayarkan); media sosial belum terdaftar (@zerrko___ belum terdaftar); koleksi joecol "All Stuff" 4 item (Phone Holder Waterproof 360 muncul 2x, ZACRO GUB P30, Open Ending Dompet Kartu https://s.shopee.co.id/1BOht5xmj8); upload Shopee Video app-only, video dompet belum terposting, Joe posting manual dari aplikasi.
- Memory topik content-automation (Shopee affiliate @zerrko___, mulai 2026-12-15): Draft 01 dompet, 02 holder HP motor, 03 jas hujan, 04 Gas Spontan Acerbis V2; versi Shopee Video menunggu posting manual Joe dari aplikasi; jas hujan & gas spontan masih perlu ditambah ke joecol; kandidat komisi Shopee Video dari riset: Gas Spontan 25% est. Rp12.500, Aimon jas hujan est. Rp5.440, Kahf est. Rp4.350, dompet RFID est. Rp2.145.

## Tested sources
### Dashboard Shopee Affiliate Joe (affiliate.shopee.co.id)
**Used by**: refreshInsight (agent task) -> saveSnapshot
**Test command**: `muse.connector_search queries=["Shopee affiliate","Shopee"]` -> No matches (tidak ada connector Shopee); sumber angka insight hanya dashboard web Joe yang perlu login, dibaca agent task Omega seperti pembacaan 16 Des 2026 dini hari yang tercatat di riset di atas.
**Sample output**: 0 klik, 0 pesanan, Rp0 komisi, pembayaran/pajak belum lengkap, media sosial belum terdaftar, koleksi 4 item.
**Processing**: snapshot awal di-seed sekali dari riset 16 Des 2026; refresh berikutnya agent task membuka dashboard affiliate + Pusat Kreator Shopee Video, membaca klik/pesanan/komisi/views video/status akun/koleksi, lalu menyimpan snapshot baru lewat saveSnapshot. Kalau login terhalang, agent menyimpan catatan status terhalang tanpa mengubah angka lama.

## Agent-task sources
### Insight Shopee Video & affiliate
**Delivered by**: refreshInsight -> saveSnapshot (startBackgroundRefresh/finishBackgroundRefresh)
**Checked with**: tidak ada connector Shopee; dashboard perlu sesi login Joe yang sebelumnya berhasil dibaca Omega. Jadwal harian via cron artifact action refreshInsight.

## Long-term data behavior
- **Refresh policy**: otomatis tiap 15 menit (cron, digeser antar-dashboard; arahan Joe 18 Des 2026) + tombol Refresh sekarang; label update 15 menit, waktu update terakhir, sumber, dan status refresh tampil mencolok di dashboard. Redesign 18 Des 2026: hero komisi, KPI views/klik/pesanan/komisi dengan delta vs snapshot sebelumnya, rasio konversi & rata-rata turunan, progress kesiapan akun + penghambat, pipeline video, ranking kandidat produk, koleksi joecol, tren snapshot; angka belum terbaca tampil "—" bukan nol; tetap monitoring-only.
- **Growth**: satu baris snapshot per refresh; tren dari riwayat snapshot.
- **Ordering**: snapshot terbaru di atas; tren kronologis.
- **Time semantics**: captured_at instant snapshot; snapshot awal berlabel tanggal riset 16 Des 2026 dini hari WIB.

## Rejected approaches
- **Tried**: connector Shopee
  **Why rejected**: tidak ada; angka insight hanya ada di dashboard login Joe / aplikasi Shopee (app-only untuk upload & sebagian insight), jadi refresh lewat agent task dan status terhalang ditampilkan jujur bila login gagal.
