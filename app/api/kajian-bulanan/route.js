import { NextResponse } from "next/server";
import { configured, gasGet, gasPost } from "../../../lib/gas";

export const dynamic = "force-dynamic";

const notConfigured = () =>
  NextResponse.json({ ok: false, error: "Server belum dikonfigurasi (GAS_URL / API_KEY)." }, { status: 500 });

/** GET /api/kajian-bulanan -> konfigurasi lokasi dan ringkasan kehadiran bulan ini (tanpa daftar nama) */
export async function GET() {
  if (!configured()) return notConfigured();
  try {
    const data = await gasGet({ action: "kb_init" });
    return NextResponse.json(data, { status: data.ok ? 200 : 502 });
  } catch {
    return NextResponse.json({ ok: false, error: "Tidak dapat terhubung ke spreadsheet." }, { status: 502 });
  }
}

/** POST /api/kajian-bulanan { id, pin, jenis, lat, lng, akurasi } -> catat presensi kajian bulanan */
export async function POST(request) {
  if (!configured()) return notConfigured();
  try {
    const b = await request.json();
    const data = await gasPost({
      action: "kb_presensi",
      id: b.id,
      pin: b.pin,
      jenis: b.jenis,
      lat: b.lat,
      lng: b.lng,
      akurasi: b.akurasi,
    });
    return NextResponse.json(data, { status: data.ok ? 200 : 400 });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Presensi gagal dikirim. Periksa koneksi lalu coba lagi." },
      { status: 502 }
    );
  }
}
