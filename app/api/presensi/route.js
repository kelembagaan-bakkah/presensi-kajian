import { NextResponse } from "next/server";
import { configured, gasGet, gasPost, gasResponse } from "../../../lib/gas";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const notConfigured = () =>
  NextResponse.json({ ok: false, error: "Server belum dikonfigurasi (GAS_URL / API_KEY)." }, { status: 500 });

/** GET /api/presensi                                    -> konfigurasi lokasi (cache CDN 60 detik)
 *  GET /api/presensi?action=rekap&dari=yyyy-mm-dd&sampai=yyyy-mm-dd -> rekap semua pegawai pada rentang tanggal (cache CDN 20 detik)
 *  GET /api/presensi?action=riwayat&tanggal=yyyy-mm-dd  -> riwayat presensi per tanggal
 *  Tambahkan &poll=1 untuk penyegaran otomatis: dilayani dari cache CDN 15 detik. Tanpa poll tidak di-cache,
 *  sehingga peserta langsung melihat presensinya sendiri setelah mencatat. */
export async function GET(request) {
  if (!configured()) return notConfigured();
  try {
    const sp = new URL(request.url).searchParams;
    if (sp.get("action") === "riwayat") {
      const params = { action: "riwayat" };
      const tanggal = sp.get("tanggal") || "";
      if (/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) params.tanggal = tanggal;
      const data = await gasGet(params);
      const headers = data.ok && sp.get("poll") === "1" ? { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" } : {};
      return gasResponse(NextResponse, data, 502, headers);
    }
    if (sp.get("action") === "rekap") {
      const dari = sp.get("dari") || "";
      const sampai = sp.get("sampai") || "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dari) || !/^\d{4}-\d{2}-\d{2}$/.test(sampai)) {
        return NextResponse.json({ ok: false, error: "Rentang tanggal tidak valid." }, { status: 400 });
      }
      const data = await gasGet({ action: "rekap", dari, sampai });
      const headers = data.ok ? { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=40" } : {};
      return gasResponse(NextResponse, data, 400, headers);
    }
    const data = await gasGet({ action: "init" });
    const headers = data.ok ? { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } : {};
    return gasResponse(NextResponse, data, 502, headers);
  } catch {
    return NextResponse.json({ ok: false, error: "Tidak dapat terhubung ke spreadsheet." }, { status: 502 });
  }
}

export async function POST(request) {
  if (!configured()) return notConfigured();
  try {
    const body = await request.json();
    const data = await gasPost(
      {
        action: "presensi",
        id: body.id,
        pin: body.pin,
        jenis: body.jenis,
        lat: body.lat,
        lng: body.lng,
        akurasi: body.akurasi,
      },
      { write: true }
    );
    return gasResponse(NextResponse, data, 400);
  } catch {
    return NextResponse.json(
      { ok: false, error: "Presensi gagal dikirim. Periksa koneksi lalu coba lagi." },
      { status: 502 }
    );
  }
}
