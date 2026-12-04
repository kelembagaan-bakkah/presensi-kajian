import { NextResponse } from "next/server";
import { configured, gasGet, gasPost, gasResponse } from "../../../lib/gas";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const notConfigured = () =>
  NextResponse.json({ ok: false, error: "Server belum dikonfigurasi (GAS_URL / API_KEY)." }, { status: 500 });

/** GET /api/marbot?action=rekap&dari=yyyy-mm-dd&sampai=yyyy-mm-dd -> rekap semua marbot pada rentang tanggal
 *  GET /api/marbot                                    -> lokasi, daftar marbot, jadwal sesi
 *  GET /api/marbot?action=riwayat&tanggal=yyyy-mm-dd  -> riwayat presensi marbot per tanggal */
export async function GET(request) {
  if (!configured()) return notConfigured();
  try {
    const sp = new URL(request.url).searchParams;
    if (sp.get("action") === "rekap") {
      const dari = sp.get("dari") || "";
      const sampai = sp.get("sampai") || "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dari) || !/^\d{4}-\d{2}-\d{2}$/.test(sampai)) {
        return NextResponse.json({ ok: false, error: "Rentang tanggal tidak valid." }, { status: 400 });
      }
      const data = await gasGet({ action: "marbot_rekap", dari, sampai });
      const headers = data.ok ? { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=40" } : {};
      return gasResponse(NextResponse, data, 400, headers);
    }
    const isRiwayat = sp.get("action") === "riwayat";
    const params = { action: isRiwayat ? "marbot_riwayat" : "marbot_init" };
    const tanggal = sp.get("tanggal") || "";
    if (isRiwayat && /^\d{4}-\d{2}-\d{2}$/.test(tanggal)) params.tanggal = tanggal;
    const data = await gasGet(params);
    return gasResponse(NextResponse, data, 502);
  } catch {
    return NextResponse.json({ ok: false, error: "Tidak dapat terhubung ke spreadsheet." }, { status: 502 });
  }
}

export async function POST(request) {
  if (!configured()) return notConfigured();
  try {
    const b = await request.json();
    const data = await gasPost(
      {
        action: "marbot_presensi",
        jenis: b.jenis === "keluar" ? "keluar" : "masuk",
        id: b.id,
        pin: b.pin,
        lat: b.lat,
        lng: b.lng,
        akurasi: b.akurasi,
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
