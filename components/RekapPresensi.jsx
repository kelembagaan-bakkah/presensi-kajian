"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const PER_PAGE = 10;
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const fmtJam = (j) => (j ? String(j).replace(":", ".") : "");
export const jamOrDash = (v) => (v ? fmtJam(v) : "–");
export const fmtDurasi = (menit) => {
  const m = Math.round(menit || 0);
  return m >= 60 ? `${Math.floor(m / 60)} j${m % 60 ? ` ${m % 60} m` : ""}` : `${m} m`;
};

/** Konfigurasi bawaan: presensi kajian pegawai. Halaman lain memberi konfigurasinya sendiri lewat prop `cfg`. */
export const CFG_PEGAWAI = {
  api: "/api/presensi",
  export: "/api/presensi/export",
  orang: "pegawai", // kata untuk orangnya
  hariKajian: "hari kajian", // satu penyebut: tanggal yang ada presensinya
  satuanTotal: "hari",
  kolom: [
    { label: "Mulai", fmt: jamOrDash },
    { label: "Selesai", fmt: jamOrDash },
  ],
  presets: "harian",
};
const labelBulan = (b) => `${BULAN[Number(b.slice(5, 7)) - 1]} ${b.slice(0, 4)}`;
const fmtTanggal = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric",
});
const labelTanggal = (t) => fmtTanggal.format(new Date(`${t}T00:00:00Z`));

/** Tanggal ISO (yyyy-MM-dd) dari tahun, bulan (1-12), hari; hari 0 = hari terakhir bulan sebelumnya. */
const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

function presets(today, mode) {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  if (mode === "tahunan") {
    return [
      { label: "Tahun ini", dari: iso(y, 1, 1), sampai: today },
      { label: "Tahun lalu", dari: iso(y - 1, 1, 1), sampai: iso(y - 1, 12, 31) },
      { label: "6 bulan", dari: iso(y, m - 5, 1), sampai: today },
      { label: "3 bulan", dari: iso(y, m - 2, 1), sampai: today },
    ];
  }
  return [
    { label: "Bulan ini", dari: iso(y, m, 1), sampai: today },
    { label: "Bulan lalu", dari: iso(y, m - 1, 1), sampai: iso(y, m, 0) },
    { label: "3 bulan", dari: iso(y, m - 2, 1), sampai: today },
    { label: "Tahun ini", dari: iso(y, 1, 1), sampai: today },
  ];
}

export default function RekapPresensi({ today, cfg = CFG_PEGAWAI }) {
  const awal = cfg.presets === "tahunan" ? `${today.slice(0, 4)}-01-01` : `${today.slice(0, 8)}01`;
  const [dari, setDari] = useState(awal);
  const [sampai, setSampai] = useState(today);
  const [res, setRes] = useState({ state: "loading", data: null, error: "" });
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [buka, setBuka] = useState(true);
  const req = useRef(0);

  const load = useCallback(async (d, s) => {
    const id = ++req.current;
    setRes((r) => ({ ...r, state: "loading", error: "" }));
    try {
      const r = await fetch(`${cfg.api}?action=rekap&dari=${d}&sampai=${s}`, { cache: "no-store" });
      const data = await r.json();
      if (!data.ok) throw new Error(data.error || "Rekap belum bisa dimuat.");
      if (id === req.current) {
        setRes({ state: "ready", data, error: "" });
        setPage(1);
      }
    } catch (e) {
      if (id === req.current) setRes((r) => ({ ...r, state: "error", error: e.message }));
    }
  }, [cfg.api]);

  useEffect(() => {
    load(awal, today);
  }, [today, awal, load]);

  function tampilkan(e) {
    e.preventDefault();
    if (!dari || !sampai) return;
    if (dari > sampai) {
      setRes((r) => ({ ...r, state: "error", error: "Tanggal awal harus sebelum atau sama dengan tanggal akhir." }));
      return;
    }
    load(dari, sampai);
  }

  function pakaiPreset(p) {
    setDari(p.dari);
    setSampai(p.sampai);
    load(p.dari, p.sampai);
  }

  const data = res.data;
  const semua = data ? data.orang || data.pegawai || [] : [];
  const daftar = useMemo(() => {
    const key = q.trim().toLowerCase();
    return key ? semua.filter((p) => p.nama.toLowerCase().includes(key)) : semua;
  }, [semua, q]);
  const adaMenit = Boolean(data && semua.some((p) => p.menitBulan));

  useEffect(() => setPage(1), [q]);

  const pages = Math.max(1, Math.ceil(daftar.length / PER_PAGE));
  const cur = Math.min(page, pages);
  const from = (cur - 1) * PER_PAGE;
  const view = daftar.slice(from, from + PER_PAGE);

  const jumlahBulan = useMemo(() => {
    if (!data) return {};
    const m = {};
    data.bulan.forEach((b) => (m[b] = daftar.reduce((a, p) => a + (p.perBulan[b] || 0), 0)));
    return m;
  }, [data, daftar]);
  const jumlahTotal = daftar.reduce((a, p) => a + p.total, 0);
  const jumlahMenit = useMemo(() => {
    const m = {};
    if (data) data.bulan.forEach((b) => (m[b] = daftar.reduce((a, p) => a + ((p.menitBulan && p.menitBulan[b]) || 0), 0)));
    return m;
  }, [data, daftar]);
  const jumlahMenitTotal = daftar.reduce((a, p) => a + (p.menitTotal || 0), 0);

  return (
    <div className="rk">
      <form className="rk-form" onSubmit={tampilkan} noValidate>
        <div className="rk-dates">
          <label>
            <span>Dari</span>
            <input type="date" value={dari} max={today} onChange={(e) => setDari(e.target.value)} />
          </label>
          <label>
            <span>Sampai</span>
            <input type="date" value={sampai} max={today} onChange={(e) => setSampai(e.target.value)} />
          </label>
          <button type="submit" className="ghost small solid" disabled={res.state === "loading"}>
            {res.state === "loading" ? "Memuat…" : "Tampilkan"}
          </button>
        </div>
        <div className="rk-presets" role="group" aria-label="Rentang cepat">
          {presets(today, cfg.presets).map((p) => (
            <button type="button" key={p.label} className="ghost small" onClick={() => pakaiPreset(p)}>
              {p.label}
            </button>
          ))}
        </div>
      </form>

      {res.state === "error" && (
        <div className="notice err" role="alert">
          <strong>Rekap belum termuat</strong>
          <p>{res.error}</p>
        </div>
      )}

      {data && (
        <>
          <div className="rk-bar">
            <p className="caption">
              {labelTanggal(data.dari)} sampai {labelTanggal(data.sampai)}: {data.hariKajian} {cfg.hariKajian}, {semua.length} {cfg.orang}
            </p>
            <div className="rk-actions">
              <button type="button" className="ghost small" onClick={() => setBuka((v) => !v)}>
                {buka ? "Tutup semua" : "Buka semua"}
              </button>
              {data.hariKajian > 0 ? (
                <a className="ghost small solid" href={`${cfg.export}?dari=${data.dari}&sampai=${data.sampai}`} download>
                  Excel
                </a>
              ) : (
                <button type="button" className="ghost small solid" disabled>
                  Excel
                </button>
              )}
            </div>
          </div>

          <label className="sr-only" htmlFor="rk-cari">{`Cari nama ${cfg.orang}`}</label>
          <input
            id="rk-cari"
            className="rk-cari"
            type="search"
            placeholder={`Cari nama ${cfg.orang}`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />

          {data.hariKajian === 0 && <p className="empty">Belum ada presensi pada rentang tanggal ini.</p>}
          {daftar.length === 0 && data.hariKajian > 0 && <p className="empty">Nama tidak ditemukan.</p>}

          <div className="rk-cards">
            {view.map((p) => (
              <details key={`${p.id}-${buka}`} className="rk-card" open={buka}>
                <summary>
                  <span className="avatar" aria-hidden="true">{p.nama.trim().charAt(0).toUpperCase()}</span>
                  <span className="who">
                    <strong>{p.nama}</strong>
                    {p.jabatan && <small>{p.jabatan}</small>}
                  </span>
                  <span className={`rk-total${p.total ? "" : " zero"}`}>
                    {p.total}
                    <small>{cfg.satuanTotal}</small>
                  </span>
                </summary>
                <div className="rk-body">
                  {p.hari.length > 0 ? (
                    <table className="rk-table">
                      <thead>
                        <tr>
                          <th>Tanggal</th>
                          {cfg.kolom.map((k) => (
                            <th key={k.label}>{k.label}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {p.hari.map(([t, ...sel]) => (
                          <tr key={t}>
                            <td>{labelTanggal(t)}</td>
                            {cfg.kolom.map((k, i) => {
                              const teks = k.fmt(sel[i], data);
                              return (
                                <td key={k.label} className={teks === "–" ? "no" : ""}>
                                  {teks}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="empty">Tidak ada presensi pada rentang ini.</p>
                  )}
                  <div className="rk-bulan" aria-label={`Jumlah hadir per bulan, ${p.nama}`}>
                    {data.bulan.map((b) => (
                      <span key={b} className={`rk-pill${p.perBulan[b] ? " on" : ""}`}>
                        <small>{labelBulan(b)}</small>
                        {p.perBulan[b]}
                        <em>/{data.hariPerBulan[b]}</em>
                        {p.menitBulan && <small>{fmtDurasi(p.menitBulan[b])}</small>}
                      </span>
                    ))}
                    <span className="rk-pill sum">
                      <small>Total hadir</small>
                      {p.total}
                      <em>/{data.hariKajian}</em>
                      {p.menitBulan && <small>{fmtDurasi(p.menitTotal)}</small>}
                    </span>
                  </div>
                </div>
              </details>
            ))}
          </div>

          {daftar.length > PER_PAGE && (
            <nav className="pager" aria-label="Halaman rekap">
              <button type="button" className="ghost small" onClick={() => setPage(cur - 1)} disabled={cur <= 1}>
                Sebelumnya
              </button>
              <span>
                {from + 1}–{Math.min(from + PER_PAGE, daftar.length)} dari {daftar.length}
              </span>
              <button type="button" className="ghost small" onClick={() => setPage(cur + 1)} disabled={cur >= pages}>
                Berikutnya
              </button>
            </nav>
          )}

          {data.hariKajian > 0 && daftar.length > 0 && (
            <section className="rk-sum" aria-labelledby="rk-sum-judul">
              <h3 id="rk-sum-judul">Jumlah hadir per bulan</h3>
              <p className="caption">{cfg.penjelasan || `Jumlah hadir per ${cfg.orang} pada tiap bulan.`}</p>
              <div className="rk-scroll">
                <table className="rk-grid">
                  <thead>
                    <tr>
                      <th>Nama</th>
                      {data.bulan.map((b) => (
                        <th key={b}>{labelBulan(b)}</th>
                      ))}
                      <th>Total</th>
                    </tr>
                    <tr className="sub">
                      <th>{cfg.hariKajian[0].toUpperCase() + cfg.hariKajian.slice(1)}</th>
                      {data.bulan.map((b) => (
                        <th key={b}>{data.hariPerBulan[b]}</th>
                      ))}
                      <th>{data.hariKajian}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {daftar.map((p) => (
                      <tr key={p.id}>
                        <th scope="row">{p.nama}</th>
                        {data.bulan.map((b) => (
                          <td key={b} className={p.perBulan[b] ? "" : "no"}>
                            {p.perBulan[b]}
                            {adaMenit && p.menitBulan && p.menitBulan[b] > 0 && <small>{fmtDurasi(p.menitBulan[b])}</small>}
                          </td>
                        ))}
                        <td className="tot">
                          {p.total}
                          {adaMenit && p.menitTotal > 0 && <small>{fmtDurasi(p.menitTotal)}</small>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Jumlah hadir</th>
                      {data.bulan.map((b) => (
                        <td key={b}>
                          {jumlahBulan[b]}
                          {adaMenit && <small>{fmtDurasi(jumlahMenit[b])}</small>}
                        </td>
                      ))}
                      <td className="tot">
                        {jumlahTotal}
                        {adaMenit && <small>{fmtDurasi(jumlahMenitTotal)}</small>}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      {res.state === "loading" && !data && <p className="empty">Memuat rekap…</p>}
    </div>
  );
}
