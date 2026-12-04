import ExcelJS from "exceljs";
import { configured, gasGet } from "../../../../lib/gas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const GAS_URL = process.env.GAS_URL;
const API_KEY = process.env.API_KEY;

const toMin = (j) => {
  if (!j) return null;
  const [h, m] = j.split(":").map(Number);
  return h * 60 + m;
};

function durasi(mulai, selesai) {
  const a = toMin(mulai);
  const b = toMin(selesai);
  if (a === null || b === null || b < a) return "-";
  const d = b - a;
  return d >= 60 ? `${Math.floor(d / 60)} j ${d % 60} m` : `${d} m`;
}

function fail(message, status) {
  return Response.json({ ok: false, error: message }, { status });
}

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const labelBulan = (b) => `${BULAN[Number(b.slice(5, 7)) - 1]} ${b.slice(0, 4)}`;
const HIJAU = "FF00803E";

function styleHead(row) {
  row.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HIJAU } };
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
  row.height = 22;
}

/** Rekap rentang tanggal: sheet Rincian (per pegawai per tanggal) dan Rekap Bulanan (jumlah hadir per bulan). */
async function exportRekap(dari, sampai) {
  let data;
  try {
    data = await gasGet({ action: "rekap", dari, sampai });
  } catch {
    return fail("Tidak dapat mengambil data dari spreadsheet.", 502);
  }
  if (!data.ok) return fail(data.error || "Rekap belum bisa dimuat.", data.busy ? 503 : 502);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Presensi Kajian Pegawai";
  const periode = `${dari} sampai ${sampai} (WITA)`;

  /* Sheet 1: rincian */
  const rc = wb.addWorksheet("Rincian", { views: [{ state: "frozen", ySplit: 4 }] });
  rc.mergeCells("A1:H1");
  rc.getCell("A1").value = "Rincian presensi kajian pegawai";
  rc.getCell("A1").font = { bold: true, size: 14, color: { argb: "FF052E1B" } };
  rc.mergeCells("A2:H2");
  rc.getCell("A2").value = periode;
  rc.getCell("A2").font = { color: { argb: "FF46604F" } };
  const h1 = rc.getRow(4);
  h1.values = ["No", "Nama", "Jabatan", "Tanggal", "Mulai", "Selesai", "Durasi", "Status"];
  styleHead(h1);
  let no = 0;
  data.pegawai.forEach((p) => {
    p.hari.forEach(([t, mulai, selesai]) => {
      no += 1;
      const row = rc.addRow([
        no, p.nama, p.jabatan || "-", t, mulai || "-", selesai || "-", durasi(mulai, selesai),
        mulai && selesai ? "Lengkap" : mulai ? "Belum selesai" : "Tanpa mulai",
      ]);
      row.eachCell((c, col) => {
        c.border = { bottom: { style: "thin", color: { argb: "FFC8E2D2" } } };
        if (col !== 2 && col !== 3) c.alignment = { horizontal: "center" };
      });
    });
  });
  [6, 30, 22, 13, 10, 10, 12, 16].forEach((w, i) => (rc.getColumn(i + 1).width = w));

  /* Sheet 2: jumlah hadir per bulan */
  const rb = wb.addWorksheet("Rekap Bulanan", { views: [{ state: "frozen", ySplit: 5, xSplit: 3 }] });
  const nKol = 3 + data.bulan.length + 1;
  rb.mergeCells(1, 1, 1, nKol);
  rb.getCell("A1").value = "Jumlah hadir per bulan";
  rb.getCell("A1").font = { bold: true, size: 14, color: { argb: "FF052E1B" } };
  rb.mergeCells(2, 1, 2, nKol);
  rb.getCell("A2").value = `${periode}. Hadir = ada presensi Mulai atau Selesai pada tanggal itu.`;
  rb.getCell("A2").font = { color: { argb: "FF46604F" } };
  const h2 = rb.getRow(4);
  h2.values = ["No", "Nama", "Jabatan", ...data.bulan.map(labelBulan), "Total"];
  styleHead(h2);
  const hk = rb.getRow(5);
  hk.values = ["", "Hari kajian", "", ...data.bulan.map((b) => data.hariPerBulan[b]), data.hariKajian];
  hk.font = { italic: true, color: { argb: "FF46604F" } };
  hk.eachCell((c, col) => { if (col > 3) c.alignment = { horizontal: "center" }; });

  data.pegawai.forEach((p, i) => {
    const row = rb.addRow([i + 1, p.nama, p.jabatan || "-", ...data.bulan.map((b) => p.perBulan[b]), p.total]);
    row.eachCell((c, col) => {
      c.border = { bottom: { style: "thin", color: { argb: "FFC8E2D2" } } };
      if (col !== 2 && col !== 3) c.alignment = { horizontal: "center" };
    });
    row.getCell(nKol).font = { bold: true };
  });

  const first = 6;
  const lastRow = 5 + data.pegawai.length;
  const jml = rb.addRow(["", "Jumlah hadir", "", ...data.bulan.map((_, k) => {
    const col = rb.getColumn(4 + k).letter;
    return { formula: data.pegawai.length ? `SUM(${col}${first}:${col}${lastRow})` : "0" };
  }), { formula: data.pegawai.length ? `SUM(${rb.getColumn(nKol).letter}${first}:${rb.getColumn(nKol).letter}${lastRow})` : "0" }]);
  jml.eachCell((c, col) => {
    c.font = { bold: true, color: { argb: "FF052E1B" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F5EC" } };
    if (col > 3) c.alignment = { horizontal: "center" };
  });
  rb.getColumn(1).width = 6;
  rb.getColumn(2).width = 30;
  rb.getColumn(3).width = 22;
  for (let c = 4; c <= nKol; c++) rb.getColumn(c).width = 11;

  const buffer = await wb.xlsx.writeBuffer();
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="rekap-presensi-${dari}_${sampai}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}

/** GET /api/presensi/export?tanggal=yyyy-mm-dd            -> file .xlsx riwayat presensi tanggal tersebut
 *  GET /api/presensi/export?dari=yyyy-mm-dd&sampai=yyyy-mm-dd -> file .xlsx rekap semua pegawai pada rentang tanggal */
export async function GET(request) {
  if (!GAS_URL || !API_KEY || !configured()) return fail("Server belum dikonfigurasi (GAS_URL / API_KEY).", 500);

  const sp = new URL(request.url).searchParams;
  if (sp.get("dari") || sp.get("sampai")) {
    const dari = sp.get("dari") || "";
    const sampai = sp.get("sampai") || "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dari) || !/^\d{4}-\d{2}-\d{2}$/.test(sampai)) return fail("Rentang tanggal tidak valid.", 400);
    return exportRekap(dari, sampai);
  }

  const tanggal = sp.get("tanggal") || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return fail("Tanggal tidak valid.", 400);

  let data;
  try {
    const url = `${GAS_URL}?action=riwayat&tanggal=${tanggal}&key=${encodeURIComponent(API_KEY)}`;
    const res = await fetch(url, { cache: "no-store", redirect: "follow" });
    data = JSON.parse(await res.text());
  } catch {
    return fail("Tidak dapat mengambil data dari spreadsheet.", 502);
  }
  if (!data.ok) return fail(data.error || "Riwayat belum bisa dimuat.", 502);

  const label = new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric",
  }).format(new Date(`${tanggal}T00:00:00Z`));

  const wb = new ExcelJS.Workbook();
  wb.creator = "Presensi Kajian Pegawai";
  const ws = wb.addWorksheet("Riwayat", { views: [{ state: "frozen", ySplit: 4 }] });

  ws.mergeCells("A1:G1");
  ws.getCell("A1").value = "Riwayat presensi kajian pegawai";
  ws.getCell("A1").font = { bold: true, size: 14, color: { argb: "FF052E1B" } };
  ws.mergeCells("A2:G2");
  ws.getCell("A2").value = `${label} (WITA)`;
  ws.getCell("A2").font = { color: { argb: "FF46604F" } };

  const head = ws.getRow(4);
  head.values = ["No", "Nama", "Jabatan", "Mulai", "Selesai", "Durasi", "Status"];
  head.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF00803E" } };
    c.alignment = { vertical: "middle", horizontal: "center" };
  });
  head.height = 22;

  data.rows.forEach((r, i) => {
    const row = ws.addRow([
      i + 1,
      r.nama,
      r.jabatan || "-",
      r.mulai || "-",
      r.selesai || "-",
      durasi(r.mulai, r.selesai),
      r.selesai ? "Selesai" : "Belum selesai",
    ]);
    row.eachCell((c, col) => {
      c.border = { bottom: { style: "thin", color: { argb: "FFC8E2D2" } } };
      if (col !== 2 && col !== 3) c.alignment = { horizontal: "center" };
    });
  });

  [6, 30, 22, 10, 10, 12, 16].forEach((w, i) => (ws.getColumn(i + 1).width = w));

  const buffer = await wb.xlsx.writeBuffer();
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="riwayat-presensi-${tanggal}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
