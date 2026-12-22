// THROWAWAY (ticket #111): on-device OCR check page. Not production code.
import "./ocr-check.css";
import { registerPlugin } from "@capacitor/core";

type Line = { text: string; box: number[]; confidence: number; angle: number };
type Page = {
  ocrMs: number;
  width: number;
  height: number;
  rotation: number;
  text: string;
  blocks: { box: number[]; lines: Line[] }[];
  decodeMs?: number;
  renderMs?: number;
  renderWidth?: number;
  renderHeight?: number;
  textLayer?: string;
  textLayerMs?: number;
};
type Result = {
  kind: "image" | "pdf";
  coldStart: boolean;
  initMs: number;
  writeMs: number;
  bytes: number;
  pageCount?: number;
  pages: Page[];
  totalMs: number;
  nativeHeapMb: number;
};

const ReceiptOcr = registerPlugin<{
  deviceInfo(): Promise<Record<string, unknown>>;
  runBatch(): Promise<{ count: number; resultFile?: string }>;
  recognize(o: { data: string; dpi?: number; maxPages?: number; whiteFill?: boolean }): Promise<Result>;
}>("ReceiptOcr");

const app = document.querySelector<HTMLElement>("#app")!;
app.innerHTML = `
  <h1>OCR test (#111)</h1>
  <p id="device">…</p>
  <fieldset>
    <legend>Vybrat doklad</legend>
    <label class="btn">Obrázek (photo picker)<input type="file" accept="image/*" data-kind="image"></label>
    <label class="btn">Obrázek nebo PDF<input type="file" accept="image/*,application/pdf" data-kind="image+pdf"></label>
    <label class="btn">Cokoli (bez filtru)<input type="file" data-kind="any"></label>
  </fieldset>
  <fieldset>
    <legend>Volby</legend>
    <label><input type="checkbox" id="downscale"> Obrázek zmenšit ve WebView na 2000 px</label>
    <label><input type="checkbox" id="boxes"> Ukázat řádky s boxy</label>
    <label><input type="checkbox" id="whiteFill" checked> PDF: bílé pozadí</label>
    <label>PDF DPI <input type="number" id="dpi" value="200" min="72" max="400" step="10"></label>
  </fieldset>
  <p id="status"></p>
  <div id="summary"></div>
  <button id="copy" type="button" hidden>Zkopírovat výsledek (JSON)</button>
  <div id="out"></div>
  <h2>Historie běhů</h2>
  <table id="history"><thead><tr><th>#</th><th>soubor</th><th>druh</th><th>cold</th><th>celkem ms</th><th>OCR ms</th><th>px</th></tr></thead><tbody></tbody></table>
`;

const $ = <T extends HTMLElement>(sel: string) => app.querySelector<T>(sel)!;
let runs = 0;
let lastJson = "";

ReceiptOcr.runBatch().then(
  (r) => {
    if (r.count > 0) $("#status").textContent = `Dávka: ${r.count} běhů zapsáno do ${r.resultFile}`;
  },
  (e) => ($("#status").textContent = `Dávka selhala: ${e}`),
);

ReceiptOcr.deviceInfo().then(
  (info) => ($("#device").textContent = JSON.stringify(info)),
  (e) => ($("#device").textContent = `deviceInfo selhalo: ${e}`),
);

for (const input of app.querySelectorAll<HTMLInputElement>("input[type=file]")) {
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    input.value = "";
    if (file) void run(file, input.dataset.kind ?? "");
  });
}

$("#copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(lastJson);
    $("#status").textContent = "Zkopírováno.";
  } catch {
    const ta = document.createElement("textarea");
    ta.value = lastJson;
    document.body.append(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    $("#status").textContent = "Zkopírováno (fallback).";
  }
});

async function run(file: File, picker: string): Promise<void> {
  const status = $("#status");
  const out = $("#out");
  out.textContent = "";
  $("#summary").textContent = "";
  $("#copy").hidden = true;
  status.textContent = `Čtu ${file.name} (${file.type || "bez typu"}, ${Math.round(file.size / 1024)} kB)…`;
  const t0 = performance.now();
  try {
    const downscale = $<HTMLInputElement>("#downscale").checked;
    const isPdf = file.type === "application/pdf" || (await sniffPdf(file));
    let blob: Blob = file;
    let webMs = 0;
    if (downscale && !isPdf) {
      const s = performance.now();
      blob = await downscaleImage(file, 2000);
      webMs = Math.round(performance.now() - s);
    }
    const data = await toBase64(blob);
    const result = await ReceiptOcr.recognize({
      data,
      dpi: Number($<HTMLInputElement>("#dpi").value) || 200,
      whiteFill: $<HTMLInputElement>("#whiteFill").checked,
    });
    const roundTripMs = Math.round(performance.now() - t0);
    runs += 1;
    const record = {
      run: runs,
      picker,
      file: { name: file.name, type: file.type, size: file.size },
      downscaled: downscale && !isPdf,
      webDownscaleMs: webMs,
      roundTripMs,
      ...result,
    };
    lastJson = JSON.stringify(record, null, 1);
    // Capture with: adb logcat -s Capacitor/Console | grep OCRCHECK > ~/ocr-check/results.log
    console.log(`OCRCHECK ${JSON.stringify(record)}`);
    status.textContent = "Hotovo.";
    render(record, result, roundTripMs, webMs);
    $("#copy").hidden = false;
  } catch (e) {
    const err = e as { code?: string; message?: string };
    status.textContent = `Chyba: ${err.code ?? ""} ${err.message ?? String(e)}`;
    console.log(`OCRCHECK ${JSON.stringify({ error: err.code, message: err.message, file: file.name, type: file.type })}`);
  }
}

function render(record: { file: { name: string } }, r: Result, roundTripMs: number, webMs: number): void {
  const ocrMs = r.pages.reduce((a, p) => a + p.ocrMs, 0);
  const px = r.pages.map((p) => `${p.width}×${p.height}`).join(", ");
  $("#summary").innerHTML = "";
  const dl = document.createElement("dl");
  const rows: [string, string][] = [
    ["druh", r.kind + (r.pageCount != null ? ` (${r.pageCount} str.)` : "")],
    ["cold start", r.coldStart ? `ano (init ${r.initMs} ms)` : "ne"],
    ["celkem (tap → text)", `${roundTripMs} ms`],
    ["z toho nativně", `${r.totalMs} ms`],
    ["OCR", `${ocrMs} ms`],
    ["zmenšení ve WebView", `${webMs} ms`],
    ["rozměr pro OCR", px],
    ["rotace", r.pages.map((p) => p.rotation).join(", ")],
    ["native heap", `${r.nativeHeapMb.toFixed(1)} MB`],
  ];
  for (const p of r.pages) {
    if (p.renderMs != null) rows.push(["render PDF", `${p.renderMs} ms`]);
    if (p.textLayerMs != null) rows.push(["textová vrstva PDF", `${p.textLayerMs} ms, ${p.textLayer?.length ?? 0} znaků`]);
  }
  for (const [k, v] of rows) {
    const dt = document.createElement("dt");
    dt.textContent = k;
    const dd = document.createElement("dd");
    dd.textContent = v;
    dl.append(dt, dd);
  }
  $("#summary").append(dl);

  const out = $("#out");
  const showBoxes = $<HTMLInputElement>("#boxes").checked;
  r.pages.forEach((p, i) => {
    const h = document.createElement("h3");
    h.textContent = r.pages.length > 1 ? `Strana ${i + 1}: text OCR` : "Text OCR";
    const pre = document.createElement("pre");
    pre.textContent = p.text;
    out.append(h, pre);
    if (p.textLayer != null) {
      const h2 = document.createElement("h3");
      h2.textContent = "Textová vrstva PDF (getTextContents)";
      const pre2 = document.createElement("pre");
      pre2.textContent = p.textLayer;
      out.append(h2, pre2);
    }
    if (showBoxes) {
      const h3 = document.createElement("h3");
      h3.textContent = "Bloky / řádky [x, y, w, h] conf";
      const pre3 = document.createElement("pre");
      pre3.textContent = p.blocks
        .map(
          (b, bi) =>
            `B${bi} [${b.box.join(",")}]\n` +
            b.lines.map((l) => `  [${l.box.join(",")}] ${l.confidence.toFixed(2)}  ${l.text}`).join("\n"),
        )
        .join("\n");
      out.append(h3, pre3);
    }
  });

  const tr = document.createElement("tr");
  for (const v of [
    String(runs),
    record.file.name,
    r.kind,
    r.coldStart ? "ano" : "",
    String(roundTripMs),
    String(ocrMs),
    px,
  ]) {
    const td = document.createElement("td");
    td.textContent = v;
    tr.append(td);
  }
  $("#history tbody").append(tr);
}

async function sniffPdf(file: File): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  return String.fromCharCode(...head) === "%PDF-";
}

async function downscaleImage(file: File, maxSide: number): Promise<Blob> {
  // createImageBitmap applies EXIF orientation by default (imageOrientation "from-image").
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png"),
  );
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
