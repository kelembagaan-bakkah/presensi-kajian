/** Pembantu server untuk memanggil Web App Google Apps Script, tahan terhadap lonjakan trafik. */
const GAS_URL = process.env.GAS_URL;
const API_KEY = process.env.API_KEY;

export const configured = () => Boolean(GAS_URL && API_KEY);

const TIMEOUT_MS = 9000; // per percobaan
const MAX_TRY = 3;
const BUSY_MSG = "Server sedang ramai. Coba lagi dalam beberapa detik.";
const INVALID_MSG = "Respons Apps Script tidak valid. Periksa deployment Web App.";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const backoff = (n) => 400 * 2 ** n + Math.random() * 400; // ~0,5 dtk, ~1,0 dtk dengan jitter

/**
 * Satu panggilan ke Apps Script dengan batas waktu dan percobaan ulang.
 * - Baca (aman diulang): diulang untuk 429/5xx, respons bukan JSON (halaman error Google), timeout, dan gangguan jaringan.
 * - Tulis: hanya diulang bila pasti belum diproses, yaitu 429/503 atau busy:true dari Apps Script (lock tidak didapat).
 *   Timeout pada penulisan tidak diulang karena presensi mungkin sudah tercatat.
 */
async function call(url, init, { write }) {
  let last = { ok: false, busy: true, error: BUSY_MSG };
  for (let n = 0; n < MAX_TRY; n++) {
    let retry = false;
    try {
      const res = await fetch(url, { ...init, cache: "no-store", redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS) });
      const text = await res.text();
      let data = null;
      try {
        data = JSON.parse(text);
      } catch {}
      const busy = res.status === 429 || res.status === 503 || Boolean(data && data.busy);
      if (data && !busy && res.status < 500) return data;
      if (busy || res.status >= 500) {
        // Apps Script kewalahan atau lock tidak didapat: belum ada yang tertulis
        last = data && data.busy ? data : { ok: false, busy: true, error: BUSY_MSG };
        // Penulisan hanya diulang bila pasti belum diproses (429/503/busy); 500/502/504 bisa terjadi setelah tertulis
        retry = write ? res.status === 429 || res.status === 503 || Boolean(data && data.busy) : true;
      } else {
        // Bukan JSON (mis. halaman error Google). Baca aman diulang; tulis tidak, karena status penulisan tidak diketahui
        last = write ? { ok: false, error: INVALID_MSG } : { ok: false, busy: true, error: BUSY_MSG };
        retry = !write;
      }
    } catch {
      last = { ok: false, busy: true, error: write ? "Koneksi ke spreadsheet terputus. Periksa riwayat presensi sebelum mengulang." : BUSY_MSG };
      retry = !write;
    }
    if (!retry) break;
    if (n < MAX_TRY - 1) await sleep(backoff(n));
  }
  return last;
}

export function gasGet(params) {
  const q = new URLSearchParams({ ...params, key: API_KEY });
  return call(`${GAS_URL}?${q}`, {}, { write: false });
}

/** opsi.write: true untuk aksi yang menulis sheet (default false, mis. pencarian nama lewat PIN). */
export function gasPost(body, opsi = {}) {
  return call(
    GAS_URL,
    {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ ...body, key: API_KEY }),
    },
    { write: Boolean(opsi.write) }
  );
}

/** Status HTTP untuk hasil gas: 200 bila ok, 503 + Retry-After bila server sibuk, selain itu `galat`. */
export function gasResponse(NextResponse, data, galat = 400, headers = {}) {
  if (data.ok) return NextResponse.json(data, { status: 200, headers });
  if (data.busy) return NextResponse.json(data, { status: 503, headers: { "Retry-After": "3" } });
  return NextResponse.json(data, { status: galat });
}
