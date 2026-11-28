import { NextResponse } from "next/server";
import { configured, gasPost, gasResponse } from "../../../../lib/gas";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** POST /api/kajian-bulanan/cari { pin } -> { ok, pegawai: [{ id, nama, jabatan }] }
 *  Hanya peserta (sheet Pegawai1) dengan PIN yang cocok yang dikembalikan. */
export async function POST(request) {
  if (!configured()) {
    return NextResponse.json({ ok: false, error: "Server belum dikonfigurasi (GAS_URL / API_KEY)." }, { status: 500 });
  }
  try {
    const b = await request.json();
    const client =
      request.headers.get("x-real-ip") ||
      (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
      "anon";
    const data = await gasPost({ action: "kb_cari", pin: b.pin, client });
    return gasResponse(NextResponse, data, 400);
  } catch {
    return NextResponse.json(
      { ok: false, error: "Nama belum bisa dicari. Periksa koneksi lalu coba lagi." },
      { status: 502 }
    );
  }
}
