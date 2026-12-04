"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const PER_PAGE = 10;
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const fmtJam = (j) => (j ? j.replace(":", ".") : "");
const labelBulan = (b) => `${BULAN[Number(b.slice(5, 7)) - 1]} ${b.slice(0, 4)}`;
const fmtTanggal = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric",
});
const labelTanggal = (t) => fmtTanggal.format(new Date(`${t}T00:00:00Z`));

/** Tanggal ISO (yyyy-MM-dd) dari tahun, bulan (1-12), hari; hari 0 = hari terakhir bulan sebelumnya. */
const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

function presets(today) {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  return [
    { label: "Bulan ini", dari: iso(y, m, 1), sampai: today },
    { label: "Bulan lalu", dari: iso(y, m - 1, 1), sampai: iso(y, m, 0) },
    { label: "3 bulan", dari: iso(y, m - 2, 1), sampai: today },
    { label: "Tahun ini", dari: iso(y, 1, 1), sampai: today },
  ];
}

export default function RekapPresensi({ today }) {
  const [dari, setDari] = useState(`${today.slice(0, 8)}01`);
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
      const r = await fetch(`/api/presensi?action=rekap&dari=${d}&sampai=${s}`, { cache: "no-store" });
      const data = await r.json();
      if (!data.ok) throw new Error(data.error || "Rekap belum bisa dimuat.");
      if (id === req.current) {
        setRes({ state: "ready", data, error: "" });
        setPage(1);
      }
    } catch (e) {
      if (id === req.current) setRes((r) => ({ ...r, state: "error", error: e.message }));
    }
  }, []);

  useEffect(() => {
    load(`${today.slice(0, 8)}01`, today);
  }, [today, load]);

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
  const daftar = useMemo(() => {
    if (!data) return [];
    const key = q.trim().toLowerCase();
    return key ? data.pegawai.filter((p) => p.nama.toLowerCase().includes(key)) : data.pegawai;
  }, [data, q]);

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
          {presets(today).map((p) => (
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
              {labelTanggal(data.dari)} sampai {labelTanggal(data.sampai)}: {data.hariKajian} hari kajian, {data.pegawai.length} pegawai
            </p>
            <div className="rk-actions">
              <button type="button" className="ghost small" onClick={() => setBuka((v) => !v)}>
                {buka ? "Tutup semua" : "Buka semua"}
              </button>
              {data.hariKajian > 0 ? (
                <a className="ghost small solid" href={`/api/presensi/export?dari=${data.dari}&sampai=${data.sampai}`} download>
                  Excel
                </a>
              ) : (
                <button type="button" className="ghost small solid" disabled>
                  Excel
                </button>
              )}
            </div>
          </div>

          <label className="sr-only" htmlFor="rk-cari">Cari nama pegawai</label>
          <input
            id="rk-cari"
            className="rk-cari"
            type="search"
            placeholder="Cari nama pegawai"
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
                    <small>hari</small>
                  </span>
                </summary>
                <div className="rk-body">
                  {p.hari.length > 0 ? (
                    <table className="rk-table">
                      <thead>
                        <tr><th>Tanggal</th><th>Mulai</th><th>Selesai</th></tr>
                      </thead>
                      <tbody>
                        {p.hari.map(([t, mulai, selesai]) => (
                          <tr key={t}>
                            <td>{labelTanggal(t)}</td>
                            <td className={mulai ? "" : "no"}>{mulai ? fmtJam(mulai) : "–"}</td>
                            <td className={selesai ? "" : "no"}>{selesai ? fmtJam(selesai) : "–"}</td>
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
                      </span>
                    ))}
                    <span className="rk-pill sum">
                      <small>Total hadir</small>
                      {p.total}
                      <em>/{data.hariKajian}</em>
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
              <p className="caption">Angka hadir per pegawai dari jumlah hari kajian pada bulan itu.</p>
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
                      <th>Hari kajian</th>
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
                          <td key={b} className={p.perBulan[b] ? "" : "no"}>{p.perBulan[b]}</td>
                        ))}
                        <td className="tot">{p.total}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Jumlah hadir</th>
                      {data.bulan.map((b) => (
                        <td key={b}>{jumlahBulan[b]}</td>
                      ))}
                      <td className="tot">{jumlahTotal}</td>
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
