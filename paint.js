/* Photo recolor tool: bucket fill (tolerance) + brush + eraser, shading preserved via luminance offset. */
(function () {
"use strict";
const App = window.App, t = k => App.t(k), $ = s => document.querySelector(s);
const COLORS = [
  ["#F4F4F0", "Blanco puro", "Pure white"], ["#EDE6D6", "Blanco hueso", "Off-white"], ["#F1E3C2", "Crema", "Cream"], ["#D9C7A7", "Beige", "Beige"],
  ["#BFB5A4", "Greige", "Greige"], ["#C9CCCD", "Gris claro", "Light gray"], ["#8F969A", "Gris medio", "Mid gray"], ["#4A4F55", "Gris carbón", "Charcoal"],
  ["#232427", "Negro", "Black"], ["#24364F", "Azul marino", "Navy"], ["#5C7A99", "Azul acero", "Steel blue"], ["#9DB8D3", "Azul cielo", "Sky blue"],
  ["#9CAF88", "Verde salvia", "Sage green"], ["#3E5641", "Verde bosque", "Forest green"], ["#C3A27A", "Arena", "Tan"], ["#E8C766", "Amarillo", "Yellow"],
  ["#B5653F", "Terracota", "Terracotta"], ["#7E2A22", "Rojo granero", "Barn red"]
];
const cv = $("#cv"), ctx = cv.getContext("2d", { willReadFrequently: true });
let W = 0, H = 0, orig = null, lum = null, ids = null, out = null, ops = [null];
let tool = "fill", color = "#2F3D4C", colorName = -1, brand = "sw", label = "SW 6244 Naval", undo = [], showBefore = false, compare = false, split = 0.5;
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

function setImage(img) {
  const max = 1400, s = Math.min(1, max / Math.max(img.width, img.height));
  W = cv.width = Math.round(img.width * s); H = cv.height = Math.round(img.height * s);
  ctx.drawImage(img, 0, 0, W, H);
  orig = ctx.getImageData(0, 0, W, H); out = ctx.createImageData(W, H);
  const d = orig.data; lum = new Float32Array(W * H);
  for (let i = 0, p = 0; i < lum.length; i++, p += 4) lum[i] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
  ids = new Int32Array(W * H); ops = [null]; undo = []; compare = false; showBefore = false;
  $("#photoPick").classList.add("hidden"); $("#editor").classList.remove("hidden");
  draw();
}
function renderRect(x0, y0, x1, y1) {
  x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
  const o = out.data, d = orig.data;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * W + x, p = i * 4, id = ids[i];
    if (!id) { o[p] = d[p]; o[p + 1] = d[p + 1]; o[p + 2] = d[p + 2]; o[p + 3] = 255; continue; }
    const op = ops[id], dl = (lum[i] - op.ref) * 0.9;
    o[p] = clamp(op.r + dl); o[p + 1] = clamp(op.g + dl); o[p + 2] = clamp(op.b + dl); o[p + 3] = 255;
  }
}
const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v;
function draw(rect) {
  if (!orig) return;
  if (showBefore) { ctx.putImageData(orig, 0, 0); return; }
  if (rect) renderRect(...rect); else renderRect(0, 0, W, H);
  if (compare) {
    const sx = Math.round(W * split);
    ctx.putImageData(out, 0, 0); ctx.putImageData(orig, 0, 0, 0, 0, sx, H);
    ctx.fillStyle = "#fff"; ctx.fillRect(sx - 2, 0, 4, H);
    const f = Math.max(14, Math.round(W / 28)); ctx.font = `bold ${f}px sans-serif`;
    const lab = (txt, x) => { const w = ctx.measureText(txt).width + f; ctx.fillStyle = "rgba(0,0,0,.65)"; ctx.fillRect(x, f * 0.4, w, f * 1.5); ctx.fillStyle = "#fff"; ctx.fillText(txt, x + f / 2, f * 1.45); };
    lab(t("before"), f * 0.4); lab(t("after"), Math.min(W - ctx.measureText(t("after")).width - f * 1.4, sx + f * 0.4));
  } else if (rect) ctx.putImageData(out, 0, 0, rect[0] | 0, rect[1] | 0, Math.ceil(rect[2] - rect[0]) + 1, Math.ceil(rect[3] - rect[1]) + 1);
  else ctx.putImageData(out, 0, 0);
}
function newOp(ref) { const [r, g, b] = hex(color); ops.push({ r, g, b, ref, label: label || color.toUpperCase(), hex: color }); return ops.length - 1; }
function colorRef() { const [r, g, b] = hex(color); return 0.299 * r + 0.587 * g + 0.114 * b; }

function fill(sx, sy) {
  const tol = +$("#tol").value, d = orig.data, s0 = (sy * W + sx) * 4;
  const sr = d[s0], sg = d[s0 + 1], sb = d[s0 + 2];
  const thr = (tol * 1.6) ** 2;
  const ok = i => { const p = i * 4, dr = d[p] - sr, dg = d[p + 1] - sg, db = d[p + 2] - sb;
    const dy = 0.299 * dr + 0.587 * dg + 0.114 * db, cr = dr - dy, cb = db - dy; // chroma diffs weigh more than light/shadow
    return dy * dy * 0.3 + (cr * cr + cb * cb) * 3 + (dg - dy) ** 2 * 1.5 <= thr; };
  const seen = new Uint8Array(W * H), stack = [sx, sy], idx = [];
  let minX = sx, maxX = sx, minY = sy, maxY = sy, lsum = 0;
  while (stack.length) {
    const y = stack.pop(); let x = stack.pop(); let i = y * W + x;
    while (x >= 0 && !seen[i] && ok(i)) { x--; i--; } x++; i++;
    let up = false, dn = false;
    while (x < W && !seen[i] && ok(i)) {
      seen[i] = 1; idx.push(i); lsum += lum[i]; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (y > 0) { const j = i - W; if (!seen[j] && ok(j)) { if (!up) { stack.push(x, y - 1); up = true; } } else up = false; }
      if (y < H - 1) { const j = i + W; if (!seen[j] && ok(j)) { if (!dn) { stack.push(x, y + 1); dn = true; } } else dn = false; }
      x++; i++;
    }
  }
  if (!idx.length) return 0;
  const id = tool === "erase" ? 0 : newOp(lsum / idx.length);
  const prev = new Int32Array(idx.length), at = Int32Array.from(idx);
  for (let k = 0; k < at.length; k++) { prev[k] = ids[at[k]]; ids[at[k]] = id; }
  pushUndo(at, prev); draw([minX, minY, maxX + 1, maxY + 1]);
  return idx.length;
}
function pushUndo(at, prev) { undo.push({ at, prev }); if (undo.length > 40) undo.shift(); }
function doUndo() {
  const u = undo.pop(); if (!u) return;
  for (let k = u.at.length - 1; k >= 0; k--) ids[u.at[k]] = u.prev[k];
  draw();
}
// brush
let stroke = null;
function brushAt(x, y) {
  const r = +$("#bsize").value / 2 * (W / Math.max(320, cv.getBoundingClientRect().width || W)) * 1.0;
  const R = Math.max(2, r), x0 = Math.max(0, Math.floor(x - R)), x1 = Math.min(W - 1, Math.ceil(x + R)), y0 = Math.max(0, Math.floor(y - R)), y1 = Math.min(H - 1, Math.ceil(y + R));
  for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
    if ((xx - x) ** 2 + (yy - y) ** 2 > R * R) continue;
    const i = yy * W + xx; if (ids[i] === stroke.id) continue;
    if (!stroke.touched.has(i)) stroke.touched.set(i, ids[i]);
    ids[i] = stroke.id;
  }
  draw([x0, y0, x1 + 1, y1 + 1]);
}
function brushRef(x, y) { // average luminance around the start point; falls back to the color's own lightness
  const R = 40; let s = 0, n = 0;
  for (let yy = Math.max(0, y - R); yy < Math.min(H, y + R); yy += 3) for (let xx = Math.max(0, x - R); xx < Math.min(W, x + R); xx += 3) { s += lum[yy * W + xx]; n++; }
  return n ? s / n : colorRef();
}
function pt(e) { const r = cv.getBoundingClientRect(); return [Math.max(0, Math.min(W - 1, Math.round((e.clientX - r.left) * W / r.width))), Math.max(0, Math.min(H - 1, Math.round((e.clientY - r.top) * H / r.height)))]; }
let down = null;
cv.addEventListener("pointerdown", e => {
  if (!orig) return; e.preventDefault(); cv.setPointerCapture(e.pointerId);
  const [x, y] = pt(e); down = { x, y };
  if (compare) { split = x / W; draw(); return; }
  if (tool === "brush" || tool === "erase") {
    stroke = { id: tool === "erase" ? 0 : newOp(brushRef(x, y)), touched: new Map(), last: [x, y] }; brushAt(x, y);
  }
});
cv.addEventListener("pointermove", e => {
  if (!down) return; const [x, y] = pt(e);
  if (compare) { split = x / W; draw(); return; }
  if (!stroke) return;
  const [lx, ly] = stroke.last, dist = Math.hypot(x - lx, y - ly), step = Math.max(1, +$("#bsize").value / 6);
  for (let s = step; s <= dist; s += step) brushAt(lx + (x - lx) * s / dist, ly + (y - ly) * s / dist);
  brushAt(x, y); stroke.last = [x, y];
});
const end = e => {
  if (!down) return;
  if (stroke) { const at = Int32Array.from(stroke.touched.keys()), prev = Int32Array.from(stroke.touched.values()); if (at.length) pushUndo(at, prev); stroke = null; }
  else if (!compare && tool === "fill") fill(down.x, down.y);
  down = null;
};
cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);

function setTool(tl) {
  tool = tl; document.querySelectorAll(".tool").forEach(b => b.classList.toggle("on", b.dataset.tool === tl));
  $("#tolRow").classList.toggle("hidden", tl !== "fill"); $("#sizeRow").classList.toggle("hidden", tl === "fill");
}
document.querySelectorAll(".tool").forEach(b => b.addEventListener("click", () => setTool(b.dataset.tool)));
$("#tol").addEventListener("input", e => $("#tolVal").textContent = e.target.value);
$("#bsize").addEventListener("input", e => $("#sizeVal").textContent = e.target.value);
function buildPalette() {
  $("#palette").innerHTML = COLORS.map((c, i) => `<button class="sw ${brand === "custom" && colorName === i ? "on" : ""}" data-i="${i}" style="background:${c[0]}" aria-label="${c[1]}"></button>`).join("");
  relabel();
}
const norm = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
function buildList() {
  if (brand === "custom") return;
  const q = norm($("#colorSearch").value || ""), list = window.PAINT_COLORS[brand] || [];
  const hits = list.filter(c => !q || norm(c[0] + " " + c[1]).includes(q) || norm(c[1]).includes(q) || norm(c[0]).includes(q));
  $("#colorList").innerHTML = hits.length ? hits.map(c => `<button class="crow ${label === c[0] + " " + c[1] ? "on" : ""}" data-code="${c[0]}"><span class="chip-sw" style="background:#${c[2]}"></span><span><div class="cn">${c[1]}</div><div class="cc">${c[0]} · #${c[2]}</div></span></button>`).join("") : `<div class="empty">${t("noColors")}</div>`;
}
function setBrand(b) {
  brand = b; document.querySelectorAll("#brandSeg button").forEach(x => x.classList.toggle("on", x.dataset.brand === b));
  $("#brandBox").classList.toggle("hidden", b === "custom"); $("#customBox").classList.toggle("hidden", b !== "custom");
  if (b === "custom") buildPalette(); else buildList();
}
function pickCode(code) {
  for (const k of ["sw", "bm"]) { const c = window.PAINT_COLORS[k].find(x => x[0] === code); if (c) { color = "#" + c[2]; label = c[0] + " " + c[1]; colorName = -1; relabel(); if (brand === k) buildList(); return true; } }
  return false;
}
function relabel() {
  const L = App.S.settings.lang === "en" ? 2 : 1;
  if (!label) label = colorName >= 0 ? COLORS[colorName][L] + " " + color.toUpperCase() : color.toUpperCase();
  $("#colorName").textContent = label; $("#selSwatch").style.background = color;
  $("#colorSearch").placeholder = t("searchColor");
}
$("#palette").addEventListener("click", e => { const b = e.target.closest(".sw"); if (!b) return; colorName = +b.dataset.i; color = COLORS[colorName][0]; label = ""; $("#customColor").value = color.toLowerCase(); buildPalette(); });
$("#customColor").addEventListener("input", e => { color = e.target.value; colorName = -1; label = ""; buildPalette(); });
$("#brandSeg").addEventListener("click", e => { const b = e.target.closest("[data-brand]"); if (b) setBrand(b.dataset.brand); });
$("#colorSearch").addEventListener("input", buildList);
$("#colorList").addEventListener("click", e => { const b = e.target.closest(".crow"); if (b) pickCode(b.dataset.code); });
// quote picker sheet
function openSheet(title, html) { $("#sheetTitle").textContent = title; $("#sheetBody").innerHTML = html; $("#sheet").classList.remove("hidden"); }
function closeSheet() { $("#sheet").classList.add("hidden"); }
$("#sheetClose").addEventListener("click", closeSheet);
$("#sheet").addEventListener("click", e => { if (e.target.id === "sheet") return closeSheet(); const b = e.target.closest("[data-q]"); if (!b) return; closeSheet(); App.addColorToQuote(b.dataset.q, label, color); });
$("#btnColorQuote").addEventListener("click", () => {
  const qs = App.S.quotes.slice().sort((a, b) => b.num - a.num).slice(0, 15);
  openSheet(t("pickQuote"), `<div class="list">${qs.map(q => `<button class="crow" data-q="${q.id}"><span class="cn">#${q.num} · ${(q.client.name || "—").replace(/</g, "&lt;")}</span></button>`).join("")}</div><button class="bigbtn primary full" data-q="">${t("newQuoteOpt")}</button>`);
});
$("#btnUndo").addEventListener("click", doUndo);
const bOn = e => { e.preventDefault(); showBefore = true; $("#beforeBadge").classList.remove("hidden"); draw(); }, bOff = () => { if (!showBefore) return; showBefore = false; $("#beforeBadge").classList.add("hidden"); draw(); };
$("#btnBefore").addEventListener("pointerdown", bOn); ["pointerup", "pointerleave", "pointercancel"].forEach(ev => $("#btnBefore").addEventListener(ev, bOff));
$("#btnCompare").addEventListener("click", () => { compare = !compare; split = 0.5; $("#btnCompare").classList.toggle("primary", compare); draw(); });
function usedLabels() {
  if (!ids) return []; const seen = new Uint8Array(ops.length); for (let i = 0; i < ids.length; i++) seen[ids[i]] = 1;
  const out = []; for (let k = 1; k < ops.length; k++) if (seen[k] && !out.find(o => o.label === ops[k].label)) out.push(ops[k]); return out;
}
function exportCanvas() {
  const used = usedLabels(), f = Math.max(16, Math.round(W / 40)), rowH = Math.round(f * 1.7), pad = Math.round(f * 0.6);
  const extra = used.length ? pad * 2 + rowH * (used.length + 1) : 0;
  const c = document.createElement("canvas"); c.width = W; c.height = H + extra; const g = c.getContext("2d");
  g.drawImage(cv, 0, 0);
  if (used.length) {
    g.fillStyle = "#fff"; g.fillRect(0, H, W, extra); g.fillStyle = "#1f4e79"; g.font = `bold ${f}px sans-serif`;
    g.fillText(`${App.S.settings.company} — ${t("colorsUsed")}:`, pad, H + pad + f);
    used.forEach((o, k) => { const y = H + pad + rowH * (k + 1); g.fillStyle = o.hex; g.fillRect(pad, y + 2, rowH * 1.4, rowH - 6); g.strokeStyle = "#999"; g.strokeRect(pad, y + 2, rowH * 1.4, rowH - 6); g.fillStyle = "#111"; g.font = `${f}px sans-serif`; g.fillText(o.label, pad + rowH * 1.4 + pad, y + f); });
  }
  return c;
}
function blob() { return new Promise(r => exportCanvas().toBlob(r, "image/jpeg", 0.9)); }
$("#btnSaveImg").addEventListener("click", async () => { const b = await blob(); App.download(`casa-pintada-${App.todayStr()}.jpg`, b); App.toast(t("imgSaved")); });
$("#btnShareImg").addEventListener("click", async () => {
  const b = await blob(), f = new File([b], "casa-pintada.jpg", { type: "image/jpeg" });
  if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: App.S.settings.company }); } catch (e) {} }
  else { App.download("casa-pintada.jpg", b); App.toast(t("imgSaved")); }
});
$("#btnNewPhoto").addEventListener("click", () => { $("#editor").classList.add("hidden"); $("#photoPick").classList.remove("hidden"); });
function loadFile(f) { if (!f) return; const img = new Image(); img.onload = () => { setImage(img); URL.revokeObjectURL(img.src); }; img.onerror = () => App.toast("⚠️"); img.src = URL.createObjectURL(f); }
$("#fileCam").addEventListener("change", e => { loadFile(e.target.files[0]); e.target.value = ""; });
$("#fileGal").addEventListener("change", e => { loadFile(e.target.files[0]); e.target.value = ""; });
$("#btnDemo").addEventListener("click", () => setImage(demoHouse()));

function demoHouse() { // simple shaded sample house so the tool can be tried without a photo
  const c = document.createElement("canvas"); c.width = 1000; c.height = 750; const g = c.getContext("2d");
  let gr = g.createLinearGradient(0, 0, 0, 500); gr.addColorStop(0, "#8fbbe6"); gr.addColorStop(1, "#d6e9f7"); g.fillStyle = gr; g.fillRect(0, 0, 1000, 750);
  gr = g.createLinearGradient(0, 560, 0, 750); gr.addColorStop(0, "#5f8f3e"); gr.addColorStop(1, "#3f6b28"); g.fillStyle = gr; g.fillRect(0, 560, 1000, 190);
  gr = g.createLinearGradient(170, 0, 830, 0); gr.addColorStop(0, "#d7d2c4"); gr.addColorStop(0.7, "#ece8dc"); gr.addColorStop(1, "#bfb9aa"); g.fillStyle = gr; g.fillRect(170, 300, 660, 280);
  g.fillStyle = "#b9b3a4"; g.fillRect(170, 300, 660, 18);
  g.fillStyle = "#5b4a42"; g.beginPath(); g.moveTo(130, 310); g.lineTo(500, 120); g.lineTo(870, 310); g.closePath(); g.fill();
  gr = g.createLinearGradient(0, 120, 0, 310); gr.addColorStop(0, "#6b5950"); gr.addColorStop(1, "#4a3c35"); g.fillStyle = gr; g.fill();
  const win = (x, y) => { g.fillStyle = "#f7f7f4"; g.fillRect(x - 8, y - 8, 126, 116); g.fillStyle = "#3c5670"; g.fillRect(x, y, 110, 100); g.fillStyle = "#f7f7f4"; g.fillRect(x + 52, y, 6, 100); g.fillRect(x, y + 47, 110, 6); };
  win(240, 380); win(650, 380);
  g.fillStyle = "#f7f7f4"; g.fillRect(442, 382, 116, 198); g.fillStyle = "#7a2f25"; g.fillRect(450, 390, 100, 190); g.fillStyle = "#d8b14a"; g.beginPath(); g.arc(535, 490, 6, 0, 7); g.fill();
  g.fillStyle = "#9a9a96"; g.fillRect(430, 580, 140, 14);
  for (let i = 0; i < 9; i++) { g.fillStyle = "rgba(0,0,0,0.05)"; g.fillRect(170, 330 + i * 28, 660, 2); }
  return c;
}
window.PaintTool = { onShow() { relabel(); if (brand !== "custom") buildList(); }, relabel, fill: (x, y) => fill(x, y), setTool, setColor: h => { color = h; colorName = COLORS.findIndex(c => c[0] === h); label = ""; buildPalette(); }, pickCode, setBrand, usedLabels: () => usedLabels().map(o => o.label), exportSize: () => { const c = exportCanvas(); return [c.width, c.height]; }, exportDataURL: () => exportCanvas().toDataURL("image/jpeg", 0.8), get label() { return label; }, undoCount: () => undo.length, get W() { return W; }, get H() { return H; }, demo: () => setImage(demoHouse()), pixel: (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data), stroke: (pts) => { down = { x: pts[0][0], y: pts[0][1] }; stroke = { id: newOp(brushRef(pts[0][0], pts[0][1])), touched: new Map(), last: pts[0] }; pts.forEach(p => brushAt(p[0], p[1])); end({}); }, compare: v => { compare = v; draw(); } };
setBrand("sw"); setTool("fill"); relabel();
})();
