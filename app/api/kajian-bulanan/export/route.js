import { configured, gasGet } from "../../../../lib/gas";
import { buatRekapWorkbook, jamTeks, xlsxHeaders } from "../../../../lib/rekapExcel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const fail = (message, status) => Response.json({ ok: false, error: message }, { status });

/** GET /api/kajian-bulanan/export?dari=yyyy-mm-dd&sampai=yyyy-mm-dd -> .xlsx rekap semua peserta kajian bulanan */
export async function GET(request) {
  if (!configured()) return fail("Server belum dikonfigurasi (GAS_URL / API_KEY).", 500);
  const sp = new URL(request.url).searchParams;
  const dari = sp.get("dari") || "";
  const sampai = sp.get("sampai") || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dari) || !/^\d{4}-\d{2}-\d{2}$/.test(sampai)) return fail("Rentang tanggal tidak valid.", 400);

  let data;
  try {
    data = await gasGet({ action: "kb_rekap", dari, sampai });
  } catch {
    return fail("Tidak dapat mengambil data dari spreadsheet.", 502);
  }
  if (!data.ok) return fail(data.error || "Rekap belum bisa dimuat.", data.busy ? 503 : 502);

  const buffer = await buatRekapWorkbook(data, {
    judul: "presensi kajian bulanan",
    orang: "Peserta",
    denom: "Bulan kajian",
    jabatan: true,
    catatan: "Hadir per bulan = 1 bila peserta presensi (Mulai atau Selesai) pada bulan itu.",
    kolom: [
      { header: "Mulai", width: 10, val: (v) => jamTeks(v) },
      { header: "Selesai", width: 10, val: (v) => jamTeks(v) },
    ],
  });
  return new Response(buffer, { headers: xlsxHeaders(`rekap-kajian-bulanan-${dari}_${sampai}.xlsx`) });
}
