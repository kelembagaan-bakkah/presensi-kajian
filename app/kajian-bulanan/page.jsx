"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Hero from "../../components/Hero";
import LokasiCard from "../../components/LokasiCard";
import RekapKajianBulanan from "../../components/RekapKajianBulanan";
import useLokasi, { formatDistance } from "../../lib/useLokasi";
import { fmtDate, fmtIso, fmtTime, menitHariIni } from "../../lib/waktu";

const JENIS = [
  { value: "Mulai", hint: "Awal kajian" },
  { value: "Selesai", hint: "Akhir kajian" },
];

const toMenit = (hhmm) => {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + m;
};
const tampilJam = (hhmm) => String(hhmm).replace(":", ".");

const STORAGE_KEY = "presensi-kajian-bulanan:peserta";
const CARI_DELAY_MS = 500; // jeda setelah berhenti mengetik PIN sebelum mencari nama

export default function Page() {
  const [boot, setBoot] = useState({ state: "loading", config: null, ringkas: null, error: "" });
  const [pesertaId, setPesertaId] = useState("");
  const [pin, setPin] = useState("");
  const [cari, setCari] = useState({ state: "idle", peserta: [], error: "" });
  const [jenis, setJenis] = useState("Mulai");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState(null);
  const [now, setNow] = useState(null);
  const cariReq = useRef(0);

  const cfg = boot.config;
  const lokasi = useLokasi(cfg, boot.state === "error");
  const { geo, metrics, inRange, accOk } = lokasi;

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  /* Konfigurasi lokasi dan ringkasan kehadiran bulan ini (jumlah saja, tanpa nama) */
  const loadBoot = useCallback(async (silent = false) => {
    if (!silent) setBoot((b) => ({ ...b, state: "loading", error: "" }));
    try {
      const res = await fetch(silent ? "/api/kajian-bulanan?fresh=1" : "/api/kajian-bulanan", { cache: "no-store" });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Data kajian bulanan belum bisa dimuat.");
      setBoot({
        state: "ready",
        config: data.config,
        ringkas: { bulanLabel: data.bulanLabel, hadir: data.hadir, mulai: data.mulai, selesai: data.selesai, peserta: data.peserta },
        error: "",
      });
    } catch (e) {
      if (!silent) setBoot({ state: "error", config: null, ringkas: null, error: e.message });
    }
  }, []);

  useEffect(() => {
    loadBoot();
  }, [loadBoot]);

  /* Cari nama sesuai PIN. Hanya nama dengan PIN yang cocok yang diterima dari server. */
  useEffect(() => {
    const id = ++cariReq.current;
    setPesertaId("");
    if (pin.length < 4) {
      setCari({ state: "idle", peserta: [], error: "" });
      return;
    }
    setCari({ state: "loading", peserta: [], error: "" });
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/kajian-bulanan/cari", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin }),
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || "Nama belum bisa dicari.");
        if (id !== cariReq.current) return;
        const list = data.pegawai || [];
        setCari({ state: list.length ? "found" : "none", peserta: list, error: "" });
        if (list.length === 1) setPesertaId(list[0].id);
        else if (list.length > 1) {
          try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved && list.some((p) => p.id === saved)) setPesertaId(saved);
          } catch {}
        }
      } catch (e) {
        if (id === cariReq.current) setCari({ state: "error", peserta: [], error: e.message });
      }
    }, CARI_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pin]);

  /* Jendela presensi (WITA). Server tetap yang memutuskan; ini hanya untuk tampilan. */
  const buka = cfg?.kbBuka || "12:30";
  const tutup = cfg?.kbTutup || "14:30";
  const rentang = `${tampilJam(buka)} sampai ${tampilJam(tutup)} WITA`;
  const menit = now ? Math.floor(menitHariIni(now)) : null;
  const hariIni = now ? fmtIso.format(now) : ""; // yyyy-mm-dd WITA
  const jendela =
    menit === null || !cfg ? "unknown" : menit < toMenit(buka) ? "belum" : menit >= toMenit(tutup) ? "tutup" : "buka";

  const blocker = jendela === "belum"
    ? `Presensi belum dibuka. Dibuka pukul ${rentang}.`
    : jendela === "tutup"
    ? `Presensi sudah ditutup. Dibuka pukul ${rentang}.`
    : pin.length < 4
    ? "Masukkan PIN Anda."
    : cari.state === "loading"
    ? "Mencari nama sesuai PIN…"
    : cari.state === "none"
    ? "PIN tidak ditemukan."
    : cari.state === "error"
    ? cari.error
    : !pesertaId
    ? "Pilih nama Anda untuk melanjutkan."
    : !metrics
    ? "Menunggu lokasi Anda."
    : !accOk
    ? "Tunggu hingga akurasi GPS membaik."
    : !inRange
    ? "Presensi aktif setelah Anda berada di area kajian."
    : "";

  const canSubmit = !blocker && !sending && boot.state === "ready";

  async function onSubmit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    setSending(true);
    setNotice(null);
    try {
      const res = await fetch("/api/kajian-bulanan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pesertaId, pin, jenis, lat: geo.pos.lat, lng: geo.pos.lng, akurasi: geo.pos.acc }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Presensi belum bisa dicatat.");
      const x = data.data;
      setNotice({
        type: "ok",
        title: `Presensi ${jenis.toLowerCase()} kajian bulanan ${x.bulanLabel} tercatat`,
        detail: `${x.nama} pada ${x.tanggal} pukul ${x.jam} WITA, ${formatDistance(x.jarak)} m dari titik kajian.`,
      });
      setPin("");
      loadBoot(true);
    } catch (err) {
      setNotice({ type: "err", title: "Presensi belum tercatat", detail: err.message });
    } finally {
      setSending(false);
    }
  }

  function onPickPeserta(id) {
    setPesertaId(id);
    setNotice(null);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {}
  }

  const r = boot.ringkas;
  const persen = r && r.peserta ? Math.min(100, Math.round((r.hadir / r.peserta) * 100)) : 0;

  return (
    <main>
      <Hero
        title="Presensi kajian bulanan"
        place={cfg?.namaLokasi}
        time={now ? fmtTime.format(now) : "--.--.--"}
        date={now ? `${fmtDate.format(now)}, WITA` : "\u00A0"}
        active="bulanan"
      />

      <div className="grid">
        <LokasiCard cfg={cfg} lokasi={lokasi} />

        <form className="panel form" onSubmit={onSubmit} noValidate>
          <p className={`sesi-now${jendela === "belum" || jendela === "tutup" ? " none" : ""}`}>
            <strong>{r ? `Kajian bulan ${r.bulanLabel}` : "Kajian bulanan"}</strong>
            <span>
              {jendela === "buka"
                ? `Presensi sedang dibuka sampai pukul ${tampilJam(tutup)} WITA.`
                : jendela === "belum"
                ? `Presensi belum dibuka. Dibuka pukul ${rentang}.`
                : jendela === "tutup"
                ? `Presensi sudah ditutup. Dibuka pukul ${rentang}.`
                : `Presensi dibuka pukul ${rentang}.`}{" "}
              Mulai dan Selesai masing-masing satu kali per bulan.
            </span>
          </p>

          <fieldset className="field">
            <legend>Jenis presensi</legend>
            <div className="choice">
              {JENIS.map((j) => (
                <label key={j.value}>
                  <input
                    type="radio"
                    name="jenis"
                    value={j.value}
                    checked={jenis === j.value}
                    onChange={() => {
                      setJenis(j.value);
                      setNotice(null);
                    }}
                  />
                  <span className="tile">
                    <i className="dot" aria-hidden="true" />
                    <strong>{j.value}</strong>
                    <small>{j.hint}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="field">
            <label htmlFor="pin">PIN</label>
            <input
              id="pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/\D/g, ""));
                setNotice(null);
              }}
              placeholder="Masukan 6 Digit Awal ID Pegawai"
            />
          </div>

          {cari.state === "found" && (
            <div className="field">
              {cari.peserta.length === 1 ? (
                <>
                  <span className="label" id="peserta-label">Nama peserta</span>
                  <output className="nama-pegawai" aria-labelledby="peserta-label">
                    {cari.peserta[0].nama}
                    {cari.peserta[0].jabatan ? ` (${cari.peserta[0].jabatan})` : ""}
                  </output>
                </>
              ) : (
                <>
                  <label htmlFor="peserta">Nama peserta</label>
                  <select id="peserta" value={pesertaId} onChange={(e) => onPickPeserta(e.target.value)}>
                    <option value="">Pilih nama Anda</option>
                    {cari.peserta.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nama}
                        {p.jabatan ? ` (${p.jabatan})` : ""}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          )}

          <button type="submit" className="primary" disabled={!canSubmit}>
            {sending ? "Mencatat…" : `Catat presensi ${jenis.toLowerCase()}`}
          </button>
          {blocker && boot.state === "ready" && <p className="blocker">{blocker}</p>}

          {boot.state === "error" && (
            <div className="notice err" role="alert">
              <strong>Data kajian bulanan belum termuat</strong>
              <p>{boot.error}</p>
              <button type="button" className="ghost small" onClick={() => loadBoot()}>
                Muat ulang data
              </button>
            </div>
          )}

          {notice && (
            <div className={`notice ${notice.type}`} role={notice.type === "err" ? "alert" : "status"}>
              <strong>{notice.title}</strong>
              <p>{notice.detail}</p>
            </div>
          )}
        </form>
      </div>

      {r && (
        <div className="below">
          <section className="panel kb-ringkas" aria-labelledby="kb-judul">
            <h2 id="kb-judul">Kehadiran {r.bulanLabel}</h2>
            <p className="kb-angka">
              <strong>{r.hadir}</strong> dari {r.peserta} peserta sudah presensi
            </p>
            <div
              className="kb-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={r.peserta}
              aria-valuenow={Math.min(r.hadir, r.peserta)}
              aria-label="Peserta yang sudah presensi bulan ini"
            >
              <i style={{ width: `${persen}%` }} />
            </div>
            <p className="caption">
              Mulai: {r.mulai ?? 0} peserta, Selesai: {r.selesai ?? 0} peserta. Rekap lengkap per bulan ada di sheet rekap-kajian-bulanan.
            </p>
          </section>
        </div>
      )}

      <div className="below">
        <RekapKajianBulanan today={hariIni} />
      </div>

      <footer>
        Lokasi Anda hanya dibaca saat halaman ini terbuka, untuk memastikan Anda berada di area kajian.
      </footer>
    </main>
  );
}
