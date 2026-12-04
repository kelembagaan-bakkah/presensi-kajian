"use client";

import RekapPresensi, { jamOrDash } from "./RekapPresensi";

const CFG_KB = {
  api: "/api/kajian-bulanan",
  export: "/api/kajian-bulanan/export",
  orang: "peserta",
  hariKajian: "bulan kajian",
  satuanTotal: "bulan",
  penjelasan: "Hadir per bulan: 1 bila peserta presensi (Mulai atau Selesai) pada bulan itu, dari bulan yang kajiannya terlaksana.",
  kolom: [
    { label: "Mulai", fmt: jamOrDash },
    { label: "Selesai", fmt: jamOrDash },
  ],
  presets: "tahunan",
};

/** Riwayat kajian bulanan: rekap semua peserta pada rentang tanggal yang dipilih. */
export default function RekapKajianBulanan({ today }) {
  return (
    <section className="panel history" aria-labelledby="kb-rekap-judul">
      <h2 id="kb-rekap-judul">Rekap presensi kajian bulanan</h2>
      {today ? <RekapPresensi today={today} cfg={CFG_KB} /> : <p className="empty">Memuat…</p>}
    </section>
  );
}
