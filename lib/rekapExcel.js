import ExcelJS from "exceljs";

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const labelBulan = (b) => `${BULAN[Number(b.slice(5, 7)) - 1]} ${b.slice(0, 4)}`;
const jam = (j) => (j ? String(j).replace(":", ".") : "-");
const GARIS = { bottom: { style: "thin", color: { argb: "FFC8E2D2" } } };

export const xlsxHeaders = (nama) => ({
  "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "Content-Disposition": `attachment; filename="${nama}"`,
  "Cache-Control": "no-store",
});

function head(row) {
  row.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF00803E" } };
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
  row.height = 24;
}

function judul(ws, kolom, teks, sub) {
  ws.mergeCells(1, 1, 1, kolom);
  ws.getCell(1, 1).value = teks;
  ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: "FF052E1B" } };
  ws.mergeCells(2, 1, 2, kolom);
  ws.getCell(2, 1).value = sub;
  ws.getCell(2, 1).font = { color: { argb: "FF46604F" } };
}

/**
 * Workbook rekap rentang tanggal.
 * opsi: { judul, orang: "Marbot", denom: "Hari presensi", catatan, jabatan: bool, menit: bool,
 *         kolom: [{ header, width, val: (cells, data) => nilai }] }
 * Sheet: Rincian (satu baris per orang per tanggal), Rekap Bulanan (jumlah hadir per bulan, rumus SUM),
 * dan bila opsi.menit, Waktu per Bulan (jam per bulan).
 */
export async function buatRekapWorkbook(data, opsi) {
  const orang = data.orang || data.pegawai || [];
  const wb = new ExcelJS.Workbook();
  wb.creator = "Presensi Kajian Pegawai";
  const periode = `${data.dari} sampai ${data.sampai} (WITA). ${opsi.catatan || ""}`.trim();
  const offJab = opsi.jabatan ? 1 : 0;

  /* Rincian */
  const nKolR = 3 + offJab + opsi.kolom.length;
  const rc = wb.addWorksheet("Rincian", { views: [{ state: "frozen", ySplit: 4 }] });
  judul(rc, nKolR, `Rincian ${opsi.judul}`, periode);
  const h1 = rc.getRow(4);
  h1.values = ["No", opsi.orang, ...(opsi.jabatan ? ["Jabatan"] : []), "Tanggal", ...opsi.kolom.map((k) => k.header)];
  head(h1);
  let no = 0;
  orang.forEach((p) => {
    p.hari.forEach(([t, ...sel]) => {
      const row = rc.addRow([++no, p.nama, ...(opsi.jabatan ? [p.jabatan || "-"] : []), t, ...opsi.kolom.map((k, i) => k.val(sel[i], data))]);
      row.eachCell((c, col) => {
        c.border = GARIS;
        if (col !== 2 && !(opsi.jabatan && col === 3)) c.alignment = { horizontal: "center" };
      });
    });
  });
  const lebar = [6, 30, ...(opsi.jabatan ? [22] : []), 13, ...opsi.kolom.map((k) => k.width || 12)];
  lebar.forEach((w, i) => (rc.getColumn(i + 1).width = w));

  /* Rekap per bulan: dipakai untuk jumlah hadir dan (opsional) waktu */
  function sheetBulanan(nama, teks, sub, nilai, denomBaris, fmtAngka) {
    const nKol = 2 + offJab + data.bulan.length + 1;
    const ws = wb.addWorksheet(nama, { views: [{ state: "frozen", ySplit: 5, xSplit: 2 + offJab }] });
    judul(ws, nKol, teks, sub);
    const h = ws.getRow(4);
    h.values = ["No", opsi.orang, ...(opsi.jabatan ? ["Jabatan"] : []), ...data.bulan.map(labelBulan), "Total"];
    head(h);
    const d = ws.getRow(5);
    d.values = ["", denomBaris.label, ...(opsi.jabatan ? [""] : []), ...data.bulan.map((b) => denomBaris.bulan(b)), denomBaris.total];
    d.font = { italic: true, color: { argb: "FF46604F" } };
    d.eachCell((c, col) => { if (col > 2 + offJab) c.alignment = { horizontal: "center" }; });

    orang.forEach((p, i) => {
      const row = ws.addRow([i + 1, p.nama, ...(opsi.jabatan ? [p.jabatan || "-"] : []), ...data.bulan.map((b) => nilai.bulan(p, b)), nilai.total(p)]);
      row.eachCell((c, col) => {
        c.border = GARIS;
        if (col !== 2 && !(opsi.jabatan && col === 3)) c.alignment = { horizontal: "center" };
        if (fmtAngka && col > 2 + offJab) c.numFmt = fmtAngka;
      });
      row.getCell(nKol).font = { bold: true };
    });

    const awal = 6;
    const akhir = 5 + orang.length;
    const rumus = (col) => ({ formula: orang.length ? `SUM(${ws.getColumn(col).letter}${awal}:${ws.getColumn(col).letter}${akhir})` : "0" });
    const jml = ws.addRow(["", "Jumlah", ...(opsi.jabatan ? [""] : []), ...data.bulan.map((_, k) => rumus(3 + offJab + k)), rumus(nKol)]);
    jml.eachCell((c, col) => {
      c.font = { bold: true, color: { argb: "FF052E1B" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F5EC" } };
      if (col > 2 + offJab) { c.alignment = { horizontal: "center" }; if (fmtAngka) c.numFmt = fmtAngka; }
    });
    ws.getColumn(1).width = 6;
    ws.getColumn(2).width = 30;
    if (opsi.jabatan) ws.getColumn(3).width = 22;
    for (let c = 3 + offJab; c <= nKol; c++) ws.getColumn(c).width = 11;
  }

  sheetBulanan(
    "Rekap Bulanan", `Jumlah hadir per bulan`, periode,
    { bulan: (p, b) => p.perBulan[b] || 0, total: (p) => p.total },
    { label: opsi.denom, bulan: (b) => data.hariPerBulan[b], total: data.hariKajian }
  );

  if (opsi.menit) {
    const jamAngka = (m) => Math.round(((m || 0) / 60) * 100) / 100;
    sheetBulanan(
      "Waktu per Bulan", "Total waktu hadir per bulan (jam)", periode,
      { bulan: (p, b) => jamAngka(p.menitBulan && p.menitBulan[b]), total: (p) => jamAngka(p.menitTotal) },
      { label: "Hari presensi", bulan: (b) => data.hariPerBulan[b], total: data.hariKajian },
      "0.00"
    );
  }

  return wb.xlsx.writeBuffer();
}

export { jam as jamTeks };
