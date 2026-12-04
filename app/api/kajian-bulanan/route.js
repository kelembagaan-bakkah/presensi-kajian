import { NextResponse } from "next/server";
import { configured, gasGet, gasPost, gasResponse } from "../../../lib/gas";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const notConfigured = () =>
  NextResponse.json({ ok: false, error: "Server belum dikonfigurasi (GAS_URL / API_KEY)." }, { status: 500 });

/** GET /api/kajian-bulanan?action=rekap&dari=...&sampai=... -> rekap semua peserta pada rentang tanggal
 *  GET /api/kajian-bulanan -> konfigurasi lokasi dan ringkasan kehadiran bulan ini (tanpa daftar nama)
 *  Pembukaan halaman dilayani dari cache CDN 10 detik agar lonjakan peserta tidak semuanya sampai ke Apps Script.
 *  GET /api/kajian-bulanan?fresh=1 -> tanpa cache CDN (dipakai sesudah presensi tercatat) */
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
      const rekap = await gasGet({ action: "kb_rekap", dari, sampai });
      const h = rekap.ok ? { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=40" } : {};
      return gasResponse(NextResponse, rekap, 400, h);
    }
    const fresh = sp.get("fresh") === "1";
    const data = await gasGet({ action: "kb_init" });
    const headers = data.ok && !fresh ? { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=30" } : {};
    return gasResponse(NextResponse, data, 502, headers);
  } catch {
    return NextResponse.json({ ok: false, error: "Tidak dapat terhubung ke spreadsheet." }, { status: 502 });
  }
}

/** POST /api/kajian-bulanan { id, pin, jenis, lat, lng, akurasi } -> catat presensi kajian bulanan */
export async function POST(request) {
  if (!configured()) return notConfigured();
  try {
    const b = await request.json();
    const data = await gasPost(
      {
        action: "kb_presensi",
        id: b.id,
        pin: b.pin,
        jenis: b.jenis,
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
