/* Pintor Pro v1 — Rapalo Jr Painting LLC. Vanilla JS, offline, localStorage. */
(function () {
"use strict";
const KEY = "pintorpro.v1";
const $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = v => { const n = parseFloat(String(v).replace(/,/g, "")); return isFinite(n) ? n : 0; };
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const r1 = n => Math.round(n * 10) / 10, r2 = n => Math.round(n * 100) / 100;
const todayStr = (d = new Date()) => { const z = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()); };
const parseDay = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return todayStr(d); };

const DEFAULT_SETTINGS = {
  lang: "es", company: "Rapalo Jr Painting LLC", phone: "", email: "", address: "", license: "",
  rateInt: 1.75, rateExt: 2.25, hourRate: 55, galPrice: 45, primerPrice: 32, coverage: 375, primerCov: 300,
  doorSqft: 21, winSqft: 15, markup: 15, tax: 6.75, taxOn: "mat", validDays: 30, ot: true, weekStart: 1,
  workStart: "08:00", workEnd: "18:00", lunchMin: 60, lunchAfter: 6
};
function fresh() {
  return {
    settings: { ...DEFAULT_SETTINGS }, quotes: [], jobs: [], workers: [], entries: [], seq: 1000,
    calc: { mode: "room", l: 12, w: 14, h: 8, len: 12, n: 4, sqft: 400, openings: true, doors: 1, windows: 2, coats: 2, waste: 10, primer: false, ceil: false, cl: 12, cw: 14, ceilCoats: 2, trim: false, trimLf: 52, trimIn: 4 },
    drywall: { sheet: 32, waste: 12, extras: true, rooms: [{ id: uid(), name: "", perim: 52, h: 8, ceil: true, cl: 12, cw: 14, open: 0 }] }
  };
}
let S;
function load() {
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
  const f = fresh();
  if (!S || typeof S !== "object") S = f;
  S.settings = { ...DEFAULT_SETTINGS, ...(S.settings || {}) };
  for (const k of ["quotes", "jobs", "workers", "entries"]) if (!Array.isArray(S[k])) S[k] = [];
  S.calc = { ...f.calc, ...(S.calc || {}) };
  S.drywall = { ...f.drywall, ...(S.drywall || {}) };
  if (!Array.isArray(S.drywall.rooms) || !S.drywall.rooms.length) S.drywall.rooms = f.drywall.rooms;
  if (!S.seq) S.seq = 1000;
}
let saveTimer = null;
function save(now, fromCloud) {
  clearTimeout(saveTimer);
  if (!fromCloud && window.Cloud && window.Cloud.onSave) window.Cloud.onSave();
  const w = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast("⚠️ " + e.message); } };
  if (now) w(); else saveTimer = setTimeout(w, 250);
}
window.addEventListener("pagehide", () => save(true));

const L = () => (S.settings.lang === "en" ? 1 : 0);
const t = k => { const v = window.I18N[k]; return v ? v[L()] : k; };
const money = n => (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtN = (n, d = 1) => Number(n).toLocaleString(L() ? "en-US" : "es-US", { maximumFractionDigits: d });
const fmtDate = s => { if (!s) return ""; const d = parseDay(s); return d.toLocaleDateString(L() ? "en-US" : "es-US", { year: "numeric", month: "short", day: "numeric" }); };
const fmtTime = ms => new Date(ms).toLocaleTimeString(L() ? "en-US" : "es-US", { hour: "numeric", minute: "2-digit" });
function toast(msg) { const el = $("#toast"); el.textContent = msg; el.classList.remove("hidden"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.add("hidden"), 2200); }
function download(name, blob) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

/* ---------- form helpers ---------- */
const nIn = (b, label, v, extra = "") => `<label class="f">${esc(label)}<input data-b="${b}" data-n inputmode="decimal" type="number" step="any" value="${v === "" || v == null ? "" : esc(v)}" ${extra}></label>`;
const tIn = (b, label, v, extra = "") => `<label class="f">${esc(label)}<input data-b="${b}" value="${esc(v)}" ${extra}></label>`;
const chk = (b, label, v, rr = true) => `<label class="check"><input type="checkbox" data-b="${b}" ${v ? "checked" : ""} ${rr ? "data-rr" : ""}> ${esc(label)}</label>`;
const seg = (b, cur, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-act="seg" data-b="${b}" data-v="${esc(v)}" class="${String(cur) === String(v) ? "on" : ""}">${esc(l)}</button>`).join("")}</div>`;

/* ---------- calculations ---------- */
function areaSqft(a, s) {
  let walls = 0, ceil = 0;
  if (a.mode === "room") { walls = 2 * (num(a.l) + num(a.w)) * num(a.h); if (a.ceil) ceil = num(a.l) * num(a.w); }
  else if (a.mode === "walls") walls = num(a.len) * num(a.h) * num(a.n);
  else walls = num(a.sqft);
  if (a.mode !== "sqft") walls -= num(a.doors) * num(s.doorSqft) + num(a.windows) * num(s.winSqft);
  return Math.max(0, walls) + ceil;
}
function quoteCalc(q) {
  const s = S.settings, m = num(q.markup) / 100;
  const areas = q.areas.map(a => { const sq = areaSqft(a, s); return { sq, gal: sq * num(a.coats || 1) / num(s.coverage || 375), labor: q.laborMode === "hours" ? 0 : sq * num(a.rate) }; });
  const labor = q.laborMode === "hours" ? num(q.hours) * num(q.hourRate) : areas.reduce((x, a) => x + a.labor, 0);
  const prep = q.prep.reduce((x, p) => x + num(p.amount), 0);
  const mat = q.materials.reduce((x, p) => x + num(p.qty) * num(p.price), 0);
  const sub = labor + prep + mat, markupAmt = sub * m, subM = sub + markupAmt;
  const tax = num(q.tax) / 100 * (q.taxOn === "all" ? subM : mat * (1 + m));
  const sqft = areas.reduce((x, a) => x + a.sq, 0), gal = areas.reduce((x, a) => x + a.gal, 0);
  return { areas, labor, prep, mat, sub, markupAmt, subM, tax, total: subM + tax, m, sqft, gal };
}
function buckets(g) { const G = Math.ceil(Math.max(0, g) - 1e-9); let f = Math.floor(G / 5), o = G - f * 5; if (o >= 4) { f++; o = 0; } return { G, f, o }; }
function bucketTxt(g) { const b = buckets(g); const p = []; if (b.f) p.push(`<b>${b.f}</b> ${t("bucket5")}`); if (b.o || !b.f) p.push(`<b>${b.o}</b> ${t("gallon1")}`); return p.join(" + "); }
function paintCalc(c) {
  const s = S.settings, w = 1 + num(c.waste) / 100, cov = num(s.coverage) || 375;
  let walls = c.mode === "room" ? 2 * (num(c.l) + num(c.w)) * num(c.h) : c.mode === "walls" ? num(c.len) * num(c.h) * num(c.n) : num(c.sqft);
  let open = 0; if (c.openings && c.mode !== "sqft") open = num(c.doors) * num(s.doorSqft) + num(c.windows) * num(s.winSqft);
  walls = Math.max(0, walls - open);
  const ceilSq = c.ceil ? (c.mode === "room" && !c.cl ? num(c.l) * num(c.w) : num(c.cl) * num(c.cw)) : 0;
  const trimSq = c.trim ? num(c.trimLf) * num(c.trimIn) / 12 : 0;
  const wallGal = walls * num(c.coats) / cov * w, ceilGal = ceilSq * num(c.ceilCoats) / cov * w, trimGal = trimSq * num(c.coats) / cov * w;
  const primerGal = c.primer ? (walls + ceilSq + trimSq) / (num(s.primerCov) || 300) * w : 0;
  return { walls, open, ceilSq, trimSq, wallGal, ceilGal, trimGal, primerGal, totalGal: wallGal + ceilGal + trimGal };
}
function dryCalc(d) {
  const size = num(d.sheet) || 32, w = 1 + num(d.waste) / 100;
  const rooms = d.rooms.map(r => { const walls = num(r.perim) * num(r.h), ceil = r.ceil ? num(r.cl) * num(r.cw) : 0, net = Math.max(0, walls + ceil - num(r.open)); return { walls, ceil, net, sheets: Math.ceil(net * w / size - 1e-9) }; });
  const net = rooms.reduce((x, r) => x + r.net, 0), withW = net * w;
  const sheets = Math.ceil(withW / size - 1e-9), sumRooms = rooms.reduce((x, r) => x + r.sheets, 0);
  const mud = Math.ceil(net / 500 - 1e-9), tapeFt = net * 0.37, tape = Math.ceil(tapeFt / 500 - 1e-9), screws = Math.round(net), screwBoxes = Math.ceil(screws / 1000 - 1e-9);
  return { rooms, net, withW, sheets, sumRooms, mud, tapeFt, tape, screws, screwBoxes, size };
}
function entryHours(e) { if (e.hours != null && e.hours !== "") return num(e.hours); if (e.start && e.end) return Math.max(0, Math.round((e.end - e.start) / 60000) - num(e.lunch)) / 60; return 0; }
function closeEntry(e, now) { e.end = now; e.status = "approved"; e.updatedAt = now; const h = (e.end - e.start) / 3.6e6; e.lunch = h >= num(S.settings.lunchAfter) ? num(S.settings.lunchMin) : 0; }
function dayHours() { const m = s => { const [h, mi] = String(s || "0:0").split(":").map(Number); return h * 60 + (mi || 0); }; return Math.max(0, m(S.settings.workEnd) - m(S.settings.workStart) - num(S.settings.lunchMin)) / 60; } // clock hours rounded to whole minutes
function entryDay(e) { return e.date || (e.start ? todayStr(new Date(e.start)) : ""); }
function weekStartOf(dayStr) { const d = parseDay(dayStr), ws = num(S.settings.weekStart); const diff = (d.getDay() - ws + 7) % 7; d.setDate(d.getDate() - diff); return todayStr(d); }
const isApproved = e => !e.status || e.status === "approved";
function weekCalc(ws) {
  const we = addDays(ws, 7), ot = !!S.settings.ot;
  const inWeek = S.entries.filter(isApproved).filter(e => e.end || e.hours != null).filter(e => { const d = entryDay(e); return d >= ws && d < we; });
  const rows = S.workers.map(w => {
    const h = inWeek.filter(e => e.workerId === w.id).reduce((x, e) => x + entryHours(e), 0);
    const reg = ot ? Math.min(h, 40) : h, oth = ot ? Math.max(0, h - 40) : 0, rate = num(w.rate);
    return { w, h, reg, oth, pay: reg * rate + oth * rate * 1.5 };
  }).filter(r => r.h > 0 || r.w.active !== false);
  const jobs = S.jobs.map(j => { const es = inWeek.filter(e => e.jobId === j.id); const h = es.reduce((x, e) => x + entryHours(e), 0); const cost = es.reduce((x, e) => x + entryHours(e) * num((S.workers.find(w => w.id === e.workerId) || {}).rate), 0); return { j, h, cost }; }).filter(r => r.h > 0);
  return { rows, jobs, entries: inWeek, totH: rows.reduce((x, r) => x + r.h, 0), totPay: rows.reduce((x, r) => x + r.pay, 0) };
}
function jobLabor(jobId) {
  const es = S.entries.filter(e => e.jobId === jobId && isApproved(e) && (e.end || e.hours != null));
  const byW = {};
  for (const e of es) { const w = S.workers.find(x => x.id === e.workerId); const k = e.workerId; byW[k] = byW[k] || { name: w ? w.name : "?", h: 0, cost: 0 }; const h = entryHours(e); byW[k].h += h; byW[k].cost += h * num(w ? w.rate : 0); }
  const list = Object.values(byW);
  return { list, h: list.reduce((x, r) => x + r.h, 0), cost: list.reduce((x, r) => x + r.cost, 0) };
}

/* ---------- routing ---------- */
let route = { tab: "home" };
let qDraft = null, jobsTab = "jobs", weekOf = null, editJobId = null, editWorkerId = null;
function go(r) { route = r; render(); window.scrollTo(0, 0); }

function ctxObj(name) {
  if (name === "q") return qDraft; if (name === "c") return S.calc; if (name === "d") return S.drywall; if (name === "s") return S.settings;
  if (name === "j") return S.jobs.find(j => j.id === editJobId); if (name === "w") return S.workers.find(w => w.id === editWorkerId);
  if (name === "m") return manualDraft; return null;
}
function setPath(path, val) {
  const parts = path.split("."); let o = ctxObj(parts.shift());
  if (!o) return; while (parts.length > 1) o = o[parts.shift()]; o[parts[0]] = val;
}
function getPath(path) { const parts = path.split("."); let o = ctxObj(parts.shift()); while (o && parts.length) o = o[parts.shift()]; return o; }

/* ---------- views ---------- */
const V = {};
V.home = () => {
  const active = S.entries.filter(e => e.start && !e.end).length;
  return `<div class="card"><h2>${esc(S.settings.company)}</h2><p class="muted">${t("homeHello")}${active ? ` · <b class="timer">${active} ${t("activeNow")}</b>` : ""}</p></div>
  <div class="home-grid">
    <button data-act="newQuote"><span>📝</span>${t("homeQuote")}</button>
    <button data-act="tab" data-v="calc"><span>🪣</span>${t("homeCalc")}</button>
    <button data-act="tab" data-v="drywall"><span>🧱</span>${t("homeDry")}</button>
    <button data-act="jobsTab" data-v="clock"><span>⏱️</span>${t("homeClock")}</button>
    <button data-act="jobsTab" data-v="week"><span>📊</span>${t("homeWeek")}</button>
    <button data-act="tab" data-v="photo"><span>🏠</span>${t("homePhoto")}</button>
  </div>${(() => { const np = S.entries.filter(e => e.status === "pending").length; return np ? `<button class="bigbtn green full" style="margin-top:12px" data-act="jobsTab" data-v="review">✅ ${np} ${t("pendingToReview")}</button>` : ""; })()}
  ${window.Cloud && window.Cloud.mode !== "boss" ? `<button class="bigbtn ghost full" style="margin-top:12px" data-act="startJoin">👷 ${t("iAmWorker")}</button>` : ""}`;
};

V.quotes = () => {
  const qs = S.quotes.slice().sort((a, b) => b.num - a.num);
  const f = (route.search || "").toLowerCase();
  const list = qs.filter(q => !f || (q.client.name + " " + q.client.address).toLowerCase().includes(f));
  return `<button class="bigbtn primary full" data-act="newQuote">${t("newQuote")}</button>
  <div class="card">${qs.length > 3 ? `<input class="in" id="qsearch" placeholder="${t("search")}" value="${esc(route.search || "")}">` : ""}
  <div class="list">${list.length ? list.map(q => { const c = quoteCalc(q); return `<div class="item" data-act="openQuote" data-id="${q.id}">
    <div class="grow"><div class="t">#${q.num} · ${esc(q.client.name || "—")}</div><div class="s">${esc(q.client.address || "")} · ${fmtDate(q.date)}</div><span class="pill ${q.status}">${t("st_" + q.status)}</span></div>
    <div class="amt">${money(c.total)}</div></div>`; }).join("") : `<div class="empty">${t("noQuotes")}</div>`}</div></div>`;
};

function newArea(kind = "int", from) {
  const s = S.settings;
  return Object.assign({ id: uid(), name: "", kind, mode: "room", l: "", w: "", h: 8, len: "", n: 4, sqft: "", doors: kind === "int" ? 1 : 0, windows: kind === "int" ? 1 : 0, ceil: false, coats: 2, rate: kind === "ext" ? s.rateExt : s.rateInt }, from || {});
}
function newQuote(area) {
  const s = S.settings; S.seq = (S.seq || 1000) + 1;
  const q = { id: uid(), num: S.seq, date: todayStr(), status: "draft", client: { name: "", address: "", phone: "", email: "" }, areas: [newArea("int", area)], laborMode: "sqft", hours: "", hourRate: s.hourRate,
    prep: [], materials: [], markup: s.markup, tax: s.tax, taxOn: s.taxOn, notes: t("notesDefault"), validDays: s.validDays };
  S.quotes.push(q); save(); return q;
}
V.quoteEdit = () => {
  const q = qDraft; if (!q) return V.quotes();
  const sel = (b, cur, opts) => `<select data-b="${b}" class="in" data-rr>${opts.map(([v, l]) => `<option value="${v}" ${cur === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  const area = (a, i) => {
    const p = `q.areas.${i}.`;
    let dims = "";
    if (a.mode === "room") dims = `<div class="grid3">${nIn(p + "l", t("length"), a.l)}${nIn(p + "w", t("width"), a.w)}${nIn(p + "h", t("height"), a.h)}</div>`;
    else if (a.mode === "walls") dims = `<div class="grid3">${nIn(p + "len", t("wallLen"), a.len)}${nIn(p + "h", t("height"), a.h)}${nIn(p + "n", t("numWalls"), a.n)}</div>`;
    else dims = nIn(p + "sqft", t("sqft"), a.sqft);
    return `<div class="area"><div class="hdr"><input class="in" data-b="${p}name" placeholder="${t("areaName")}" value="${esc(a.name)}"><button class="x" data-act="delArea" data-i="${i}" aria-label="${t("del")}">✕</button></div>
      ${seg(p + "kind", a.kind, [["int", t("interior")], ["ext", t("exterior")]])}
      ${seg(p + "mode", a.mode, [["room", t("mRoom")], ["walls", t("mWalls")], ["sqft", t("mSqft")]])}
      ${dims}
      ${a.mode !== "sqft" ? `<div class="grid2">${nIn(p + "doors", t("doors"), a.doors)}${nIn(p + "windows", t("windows"), a.windows)}</div>` : ""}
      ${a.mode === "room" ? chk(p + "ceil", t("ceilingToo"), a.ceil) : ""}
      <div class="grid2">${nIn(p + "coats", t("coats"), a.coats)}${q.laborMode === "sqft" ? nIn(p + "rate", t("rateSqft"), a.rate) : ""}</div>
      <div class="muted" id="live-area-${i}"></div></div>`;
  };
  const presets = window.I18N.prepPresets[L()];
  return `<button class="bigbtn ghost sm noprint" data-act="tab" data-v="quotes">${t("back")}</button>
  <div class="card"><div class="row between"><h2>${t("quoteNo")}${q.num}</h2>${sel("q.status", q.status, ["draft", "sent", "accepted", "rejected"].map(v => [v, t("st_" + v)]))}</div>
    ${tIn("q.client.name", t("clientName"), q.client.name, 'autocomplete="name"')}
    ${tIn("q.client.address", t("address"), q.client.address, 'autocomplete="street-address"')}
    <div class="grid2">${tIn("q.client.phone", t("phone"), q.client.phone, 'type="tel" inputmode="tel"')}${tIn("q.client.email", t("email"), q.client.email, 'type="email"')}</div>
    <div class="grid2"><label class="f">${t("date")}<input type="date" data-b="q.date" value="${q.date}"></label>${nIn("q.validDays", t("validDays"), q.validDays)}</div></div>
  <div class="card"><h2>${t("areas")}</h2>${q.areas.map(area).join("")}
    <div class="row"><button class="bigbtn full" data-act="addArea" data-v="int">+ ${t("interior")}</button><button class="bigbtn full" data-act="addArea" data-v="ext">+ ${t("exterior")}</button></div></div>
  <div class="card"><h2>${t("labor")}</h2><p class="muted small">${t("laborMode")}</p>
    ${seg("q.laborMode", q.laborMode, [["sqft", t("perSqft")], ["hours", t("perHour")]])}
    ${q.laborMode === "hours" ? `<div class="grid2">${nIn("q.hours", t("estHours"), q.hours)}${nIn("q.hourRate", t("rateHour"), q.hourRate)}</div>` : ""}
    <div id="live-labor" class="muted"></div></div>
  <div class="card"><h2>${t("prep")}</h2><div class="chips">${presets.map(p => `<button class="chip" data-act="addPrep" data-v="${esc(p)}">+ ${esc(p)}</button>`).join("")}</div>
    ${q.prep.map((p, i) => `<div class="row"><input class="in" data-b="q.prep.${i}.desc" value="${esc(p.desc)}" placeholder="${t("prepDesc")}" style="flex:2"><input class="in" data-b="q.prep.${i}.amount" data-n type="number" inputmode="decimal" step="any" value="${esc(p.amount)}" placeholder="$" style="flex:1"><button class="x" data-act="delPrep" data-i="${i}">✕</button></div><div style="height:8px"></div>`).join("")}
    <button class="bigbtn ghost full" data-act="addPrep" data-v="">${t("addPrep")}</button></div>
  <div class="card"><h2>${t("materials")}</h2>
    ${q.materials.map((p, i) => `<div class="area"><div class="hdr"><input class="in" data-b="q.materials.${i}.desc" value="${esc(p.desc)}" placeholder="${t("description")}"><button class="x" data-act="delMat" data-i="${i}">✕</button></div>
      <div class="grid2">${nIn(`q.materials.${i}.qty`, t("qty"), p.qty)}${nIn(`q.materials.${i}.price`, t("unitPrice"), p.price)}</div></div>`).join("")}
    <button class="bigbtn full" data-act="addPaintMat">${t("addPaintCalc")}</button>
    <button class="bigbtn ghost full" data-act="addMat">${t("addMat")}</button></div>
  <div class="card"><div class="grid2">${nIn("q.markup", t("markup"), q.markup)}${nIn("q.tax", t("tax"), q.tax)}</div>
    <p class="muted small">${t("taxOn")}</p>${seg("q.taxOn", q.taxOn, [["mat", t("taxMat")], ["all", t("taxAll")]])}
    <label class="f">${t("notes")}<textarea data-b="q.notes">${esc(q.notes)}</textarea></label></div>
  <div class="card" id="live-totals"></div>
  <div class="row wrap noprint"><button class="bigbtn primary full" data-act="viewQuote">${t("viewQuote")}</button>
    <button class="bigbtn ghost" data-act="dupQuote" style="flex:1">${t("duplicate")}</button><button class="bigbtn red" data-act="delQuote" style="flex:1">${t("del")}</button></div>`;
};
V.quoteEdit.live = () => {
  const q = qDraft, c = quoteCalc(q), o = {};
  c.areas.forEach((a, i) => { o["live-area-" + i] = `<b>${fmtN(a.sq, 0)}</b> ${t("paintable")} · ≈ ${fmtN(a.gal)} ${t("gal")}${q.laborMode === "sqft" ? ` · <b>${money(a.labor)}</b>` : ""}`; });
  o["live-labor"] = `${t("labor")}: <b>${money(c.labor)}</b> · ${fmtN(c.sqft, 0)} ${t("drySqft")}`;
  o["live-totals"] = `<table class="totals"><tr><td>${t("labor")}</td><td>${money(c.labor)}</td></tr><tr><td>${t("prep")}</td><td>${money(c.prep)}</td></tr><tr><td>${t("materials")}</td><td>${money(c.mat)}</td></tr>
    <tr><td class="muted">${t("profitInt")} ${fmtN(q.markup)}%</td><td class="muted">${money(c.markupAmt)}</td></tr><tr><td>${t("subtotal")}</td><td>${money(c.subM)}</td></tr><tr><td>${t("tax")}</td><td>${money(c.tax)}</td></tr>
    <tr class="grand"><td>${t("total")}</td><td id="qtotal">${money(c.total)}</td></tr></table>`;
  return o;
};

V.quoteView = () => {
  const q = qDraft, s = S.settings, c = quoteCalc(q), k = 1 + c.m;
  const rows = [];
  q.areas.forEach((a, i) => {
    const d = `${esc(a.name || (t("room") + " " + (i + 1)))} — ${a.kind === "ext" ? t("exterior") : t("interior")}<br><span style="color:#666;font-size:13px">${fmtN(c.areas[i].sq, 0)} ${t("drySqft")} · ${a.coats} ${t("coats").toLowerCase()}${a.mode === "room" && a.ceil ? " · " + t("ceiling").toLowerCase() : ""}</span>`;
    rows.push([d, q.laborMode === "sqft" ? money(c.areas[i].labor * k) : ""]);
  });
  if (q.laborMode === "hours") rows.push([t("labor"), money(c.labor * k)]);
  q.prep.forEach(p => rows.push([esc(p.desc || t("prep")), money(num(p.amount) * k)]));
  q.materials.forEach(p => rows.push([`${p.hex ? `<span style="display:inline-block;width:14px;height:14px;border-radius:3px;vertical-align:-2px;border:1px solid #999;background:${esc(p.hex)}"></span> ` : ""}${esc(p.desc || t("materials"))} <span style="color:#666">× ${fmtN(num(p.qty), 2)}</span>`, money(num(p.qty) * num(p.price) * k)]));
  const valid = addDays(q.date, num(q.validDays) || 30);
  return `<div class="row wrap noprint" style="margin-bottom:10px">
    <button class="bigbtn ghost sm" data-act="openQuote" data-id="${q.id}">${t("back")}</button>
    <button class="bigbtn primary sm" data-act="print">${t("print")}</button>
    <button class="bigbtn sm" data-act="shareQuote">📤 ${t("share")}</button>
    <button class="bigbtn sm" data-act="toJob">${t("toJob")}</button></div>
  <p class="muted small noprint">${t("printTip")}</p>
  <div class="quote-doc" id="quoteDoc">
    <div class="qhead"><div><div class="co">${esc(s.company)}</div><div>${esc(s.address)}</div><div>${esc(s.phone)} ${s.email ? "· " + esc(s.email) : ""}</div>${s.license ? `<div style="font-size:12px">${esc(s.license)}</div>` : ""}</div>
      <div class="qmeta"><b>${t("estimate")}</b>#${q.num}<br>${t("date")}: ${fmtDate(q.date)}<br>${t("validUntil")}: ${fmtDate(valid)}</div></div>
    <div class="box"><b>${t("preparedFor")}:</b> ${esc(q.client.name)}<br>${esc(q.client.address)}<br>${esc(q.client.phone)} ${q.client.email ? "· " + esc(q.client.email) : ""}</div>
    <table><tr><th>${t("description")}</th><th class="n">${t("price")}</th></tr>${rows.map(r => `<tr><td>${r[0]}</td><td class="n">${r[1]}</td></tr>`).join("")}</table>
    <table class="sum"><tr><td>${t("subtotal")}</td><td class="n">${money(c.subM)}</td></tr><tr><td>${t("taxLbl")} (${fmtN(num(q.tax), 2)}%)</td><td class="n">${money(c.tax)}</td></tr><tr class="grand"><td>${t("total")}</td><td class="n">${money(c.total)}</td></tr></table>
    ${q.notes ? `<p style="white-space:pre-wrap">${esc(q.notes)}</p>` : ""}
    <div class="sign"><div>${t("accepted")}</div><div>${t("date")}</div></div>
    <p style="text-align:center;margin-top:18px;color:var(--blue);font-weight:700">${t("thanks")}</p>
  </div>`;
};
function quoteText(q) {
  const c = quoteCalc(q), s = S.settings;
  return `${s.company}\n${t("estimate")} #${q.num} — ${fmtDate(q.date)}\n${t("client")}: ${q.client.name}\n${q.client.address}\n\n` +
    q.areas.map((a, i) => `• ${a.name || t("room") + " " + (i + 1)} (${a.kind === "ext" ? t("exterior") : t("interior")}): ${fmtN(c.areas[i].sq, 0)} ${t("drySqft")}`).join("\n") +
    `\n\n${t("subtotal")}: ${money(c.subM)}\n${t("tax")}: ${money(c.tax)}\n${t("total")}: ${money(c.total)}\n${t("validUntil")}: ${fmtDate(addDays(q.date, num(q.validDays) || 30))}\n\n${q.notes || ""}\n${s.phone || ""}`;
}

V.calc = () => {
  const c = S.calc, s = S.settings;
  let dims = c.mode === "room" ? `<div class="grid3">${nIn("c.l", t("length"), c.l)}${nIn("c.w", t("width"), c.w)}${nIn("c.h", t("height"), c.h)}</div>`
    : c.mode === "walls" ? `<div class="grid3">${nIn("c.len", t("wallLen"), c.len)}${nIn("c.h", t("height"), c.h)}${nIn("c.n", t("numWalls"), c.n)}</div>` : nIn("c.sqft", t("sqft"), c.sqft);
  return `<div class="card"><h2>${t("calcTitle")}</h2><p class="muted small">${t("howMeasure")}</p>
    ${seg("c.mode", c.mode, [["room", t("mRoom")], ["walls", t("mWalls")], ["sqft", t("mSqft")]])}${dims}
    ${c.mode !== "sqft" ? chk("c.openings", t("openings"), c.openings) + (c.openings ? `<div class="grid2">${nIn("c.doors", t("doors"), c.doors)}${nIn("c.windows", t("windows"), c.windows)}</div><div class="grid2">${nIn("s.doorSqft", t("doorSize"), s.doorSqft)}${nIn("s.winSqft", t("winSize"), s.winSqft)}</div>` : "") : ""}
    <div class="grid2">${nIn("c.coats", t("coats"), c.coats)}${nIn("s.coverage", t("coverage"), s.coverage)}</div>
    ${nIn("c.waste", t("waste"), c.waste)}
    ${chk("c.ceil", t("ceiling"), c.ceil)}${c.ceil ? `<div class="grid3">${nIn("c.cl", t("ceilL"), c.cl)}${nIn("c.cw", t("ceilW"), c.cw)}${nIn("c.ceilCoats", t("ceilCoats"), c.ceilCoats)}</div>` : ""}
    ${chk("c.trim", t("trim"), c.trim)}${c.trim ? `<div class="grid2">${nIn("c.trimLf", t("trimLf"), c.trimLf)}${nIn("c.trimIn", t("trimWidth"), c.trimIn)}</div>` : ""}
    ${chk("c.primer", t("primer"), c.primer)}${c.primer ? nIn("s.primerCov", t("primerCov"), s.primerCov) : ""}
    <div class="result" id="live-calc"></div>
    <p class="muted small">${t("calcNote")}</p>
    <button class="bigbtn full" data-act="calcToQuote">📝 ${t("copyToQuote")}</button></div>`;
};
V.calc.live = () => {
  const r = paintCalc(S.calc);
  const line = (label, sq, g) => `<div class="kv"><span>${label}<br><span class="muted small">${fmtN(sq, 0)} ${t("drySqft")} · ${fmtN(g)} ${t("gal")}</span></span><span style="text-align:right">${bucketTxt(g)}</span></div>`;
  let h = `<div class="muted">${t("result")}</div><div class="big" id="calcGal">${fmtN(r.totalGal)} ${t("gal")}</div><div style="margin-bottom:8px">${t("buy")}: ${bucketTxt(r.totalGal)}</div>`;
  h += line(t("wallArea"), r.walls, r.wallGal);
  if (S.calc.ceil) h += line(t("ceiling"), r.ceilSq, r.ceilGal);
  if (S.calc.trim) h += line(t("trim"), r.trimSq, r.trimGal);
  if (S.calc.primer) h += line(t("primer"), r.walls + r.ceilSq + r.trimSq, r.primerGal);
  return { "live-calc": h };
};

V.drywall = () => {
  const d = S.drywall;
  const room = (r, i) => { const p = `d.rooms.${i}.`; return `<div class="area"><div class="hdr"><b style="white-space:nowrap">${i + 1}.</b><input class="in" data-b="${p}name" placeholder="${t("room")} ${i + 1}" value="${esc(r.name)}">${d.rooms.length > 1 ? `<button class="x" data-act="delRoom" data-i="${i}">✕</button>` : ""}</div>
    <div class="grid2">${nIn(p + "perim", t("perimeter"), r.perim)}${nIn(p + "h", t("height"), r.h)}</div>
    <div class="row between" style="margin:-4px 0 6px"><span class="muted small">${t("perimHint")}</span><button class="bigbtn ghost sm" data-act="sumWalls" data-i="${i}">➕ ${t("sumWalls")}</button></div>
    ${chk(p + "ceil", t("ceilingIncl"), r.ceil)}${r.ceil ? `<div class="grid2">${nIn(p + "cl", t("length"), r.cl)}${nIn(p + "cw", t("width"), r.cw)}</div>` : ""}
    ${nIn(p + "open", t("bigOpen"), r.open, `placeholder="0"`)}<p class="muted small" style="margin-top:-6px">${t("bigOpenHint")}</p>
    <div id="live-room-${i}"></div></div>`; };
  return `<div class="card"><h2>🧱 ${t("dryTitle")}</h2><p class="muted small">${t("dryHelp")}</p>
    <p class="muted small" style="margin-bottom:4px">${t("sheetSize")}</p>${seg("d.sheet", d.sheet, [[32, "4×8 (32)"], [40, "4×10 (40)"], [48, "4×12 (48)"]])}
    <label class="f">${t("waste")}: <b id="wasteVal">${d.waste}%</b><input type="range" min="10" max="15" step="1" data-b="d.waste" data-n value="${d.waste}" style="padding:0;min-height:40px;border:0"></label>
  </div>
  <div class="card">${d.rooms.map(room).join("")}<button class="bigbtn full" data-act="addRoom">${t("addRoom")}</button></div>
  <div class="card"><h2>🏠 ${t("wholeHouse")}</h2><div class="result" id="live-dry"></div>
    ${chk("d.extras", t("extras"), d.extras)}<div id="live-extras"></div></div>`;
};
V.drywall.live = () => {
  const d = S.drywall, r = dryCalc(d), o = {};
  const sz = { 32: "4×8", 40: "4×10", 48: "4×12" }[r.size] || "";
  r.rooms.forEach((x, i) => { o["live-room-" + i] = `<div class="kv"><span>${t("walls")} ${fmtN(x.walls, 0)}${d.rooms[i].ceil ? ` + ${t("ceiling").toLowerCase()} ${fmtN(x.ceil, 0)}` : ""}${num(d.rooms[i].open) ? ` − ${fmtN(num(d.rooms[i].open), 0)}` : ""} = <b>${fmtN(x.net, 0)} ${t("drySqft")}</b></span><span class="amt">${x.sheets} ${t("sheets")}</span></div>`; });
  o["wasteVal"] = d.waste + "%";
  o["live-dry"] = `<div class="kv"><span>${t("sqft")}</span><b>${fmtN(r.net, 0)} ${t("drySqft")}</b></div><div class="kv"><span>+ ${d.waste}% ${t("withWaste")}</span><b>${fmtN(r.withW, 0)} ${t("drySqft")}</b></div>
    <div class="muted" style="margin-top:8px">${t("result")}</div><div class="big" id="drySheets">${r.sheets} ${t("sheets")} ${sz}</div>
    <div class="muted small">${L() ? "Sum of rooms rounded one by one" : "Suma de cuartos redondeando cada uno"}: ${r.sumRooms} ${t("sheets")}</div>`;
  o["live-extras"] = d.extras ? `<div class="result" style="background:#fff8e6;border-color:#f3d48a"><div class="kv"><span>🪣 ${t("mud")}</span><b id="dryMud">${r.mud} ${t("buckets")}</b></div>
    <div class="kv"><span>🧻 ${t("tape")}<br><span class="muted small">≈ ${fmtN(r.tapeFt, 0)} ft</span></span><b id="dryTape">${r.tape} ${t("rolls")}</b></div>
    <div class="kv"><span>🔩 ${t("screws")}<br><span class="muted small">≈ ${fmtN(r.screws, 0)} ${t("screwsCount")}</span></span><b id="dryScrews">${r.screwBoxes} ${t("boxes")}</b></div></div><p class="muted small">${t("extrasNote")}</p>` : "";
  return o;
};

let manualDraft = { workerId: "", jobId: "", date: todayStr(), hours: 8 };
V.jobs = () => {
  const np = S.entries.filter(e => e.status === "pending").length;
  const tabs = `<div class="seg jobsseg">${[["jobs", "🏗️", t("jobs")], ["workers", "👷", t("workers")], ["clock", "⏱️", t("clock")], ["review", "✅", t("review") + (np ? ` <span class="badge-n">${np}</span>` : "")], ["week", "📊", t("week")]].map(([v, i, l]) => `<button data-act="seg" data-b="_jobsTab" data-v="${v}" class="${jobsTab === v ? "on" : ""}"><span>${i}</span>${l}</button>`).join("")}</div>`;
  return tabs + (V["jobs_" + jobsTab] || V.jobs_jobs)();
};
V.jobs_jobs = () => {
  const order = { progress: 0, pending: 1, done: 2, paid: 3 };
  const js = S.jobs.slice().sort((a, b) => (order[a.status] - order[b.status]) || (b.created - a.created));
  return `<button class="bigbtn primary full" data-act="newJob">${t("newJob")}</button><div class="card list">${js.length ? js.map(j => { const lb = jobLabor(j.id); return `<div class="item" data-act="openJob" data-id="${j.id}"><div class="grow"><div class="t">${esc(j.name || "—")}</div><div class="s">${esc(j.address || "")}${lb.h ? ` · ${fmtN(lb.h)} h · ${money(lb.cost)}` : ""}</div><span class="pill ${j.status}">${t("js_" + j.status)}</span></div><div class="amt">${money(num(j.price))}</div></div>`; }).join("") : `<div class="empty">${t("noJobs")}</div>`}</div>`;
};
V.jobDetail = () => {
  const j = S.jobs.find(x => x.id === editJobId); if (!j) return V.jobs();
  const lb = jobLabor(j.id);
  return `<button class="bigbtn ghost sm" data-act="jobsTab" data-v="jobs">${t("back")}</button>
  <div class="card"><h2>${esc(j.name || t("job"))}</h2>${seg("j.status", j.status, ["pending", "progress", "done", "paid"].map(v => [v, t("js_" + v)]))}
    ${tIn("j.name", t("jobName"), j.name)}${tIn("j.client", t("client"), j.client)}${tIn("j.address", t("address"), j.address)}
    <div class="grid2">${tIn("j.phone", t("phone"), j.phone, 'type="tel"')}${nIn("j.price", t("contractPrice"), j.price)}</div>
    <label class="f">${t("startDate")}<input type="date" data-b="j.start" value="${esc(j.start || "")}"></label>
    <label class="f">${t("notes")}<textarea data-b="j.notes">${esc(j.notes || "")}</textarea></label></div>
  <div class="card"><h2>${t("laborCost")}</h2><div id="live-joblabor"></div>
    ${lb.list.length ? `<table class="t"><tr><th>${t("worker")}</th><th class="n">${t("hours")}</th><th class="n">${t("pay")}</th></tr>${lb.list.map(r => `<tr><td>${esc(r.name)}</td><td class="n">${fmtN(r.h, 2)}</td><td class="n">${money(r.cost)}</td></tr>`).join("")}</table>` : `<p class="muted">${t("noHours")}</p>`}</div>
  <button class="bigbtn red full" data-act="delJob">${t("del")}</button>`;
};
V.jobDetail.live = () => { const j = S.jobs.find(x => x.id === editJobId); if (!j) return {}; const lb = jobLabor(j.id); return { "live-joblabor": `<div class="kv"><span>${t("totalHours")}</span><b>${fmtN(lb.h, 2)}</b></div><div class="kv"><span>${t("laborCost")}</span><b>${money(lb.cost)}</b></div><div class="kv"><span>${t("profitEst")}</span><b>${money(num(j.price) - lb.cost)}</b></div>` }; };
V.jobs_workers = () => `<button class="bigbtn primary full" data-act="newWorker">${t("newWorker")}</button>
  <div class="card list">${S.workers.length ? S.workers.map(w => editWorkerId === w.id ? `<div class="area">${tIn("w.name", t("workerName"), w.name)}<div class="grid2">${nIn("w.rate", t("payRate"), w.rate)}${tIn("w.phone", t("phone"), w.phone, 'type="tel"')}</div>
    <button class="bigbtn ghost sm" data-act="toggleInactive" style="margin-bottom:8px">${w.active === false ? "☑" : "☐"} ${t("inactive")}</button>
    <div class="row"><button class="bigbtn primary" style="flex:2" data-act="doneWorker">${t("save")}</button><button class="bigbtn red" style="flex:1" data-act="delWorker">${t("del")}</button></div></div>`
    : `<div class="item" data-act="editWorker" data-id="${w.id}"><div class="grow"><div class="t">${esc(w.name || "—")}${w.active === false ? ` <span class="pill">${t("inactive")}</span>` : ""}</div><div class="s">${esc(w.phone || "")}</div></div><div class="amt">${money(num(w.rate))}/h</div></div>${inviteRow(w)}`).join("") : `<div class="empty">${t("noWorkers")}</div>`}</div>
  ${cloudOn() ? `<p class="muted small">${t("inviteHelp")}</p>` : `<div class="card"><p class="muted">☁️ ${t("cloudNeeded")}</p><button class="bigbtn full" data-act="tab" data-v="settings">⚙️ ${t("settings")}</button></div>`}`;
const cloudOn = () => window.Cloud && window.Cloud.mode === "boss" && window.Cloud.status === "on";
function inviteRow(w) {
  if (!cloudOn() || editWorkerId === w.id) return "";
  const linked = window.Cloud.linkedFor(w.id);
  return `<div class="row wrap" style="padding:0 0 10px;border-bottom:1px solid var(--line)">${linked.length ? `<span class="pill done">📱 ${t("linked")}${linked.length > 1 ? " ×" + linked.length : ""}</span>` : `<span class="pill">${t("notLinked")}</span>`}
    <button class="bigbtn sm" data-act="invite" data-id="${w.id}">📲 ${t("invite")}</button>${linked.map(m => `<button class="bigbtn ghost sm" data-act="revoke" data-id="${esc(m.uid)}">${t("disconnect")}</button>`).join("")}</div>`;
}
let reviewShowDone = false;
V.jobs_review = () => {
  const pend = S.entries.filter(e => e.status === "pending"), drafts = S.entries.filter(e => e.status === "draft").length;
  const wname = e => { const w = S.workers.find(x => x.id === e.workerId); return w ? w.name : e.workerName || "?"; };
  const byW = {}; pend.forEach(e => { (byW[e.workerId] = byW[e.workerId] || []).push(e); });
  const jobOpts = sel => S.jobs.map(j => `<option value="${j.id}" ${sel === j.id ? "selected" : ""}>${esc(j.name)}</option>`).join("");
  const row = e => `<div class="area" data-entry="${esc(e.id)}"><div class="row between"><b>${fmtDate(entryDay(e))}</b><span class="muted small">${e.start ? `${fmtTime(e.start)}–${e.end ? fmtTime(e.end) : "…"}${e.lunch ? ` · −${e.lunch} min lunch` : ""}` : t("manualShort")}</span></div>
    <div class="grid2"><label class="f">${t("hours")}<input type="number" step="any" inputmode="decimal" data-rv="hours" data-id="${esc(e.id)}" value="${r2(entryHours(e))}"></label><label class="f">${t("job")}<select data-rv="job" data-id="${esc(e.id)}">${jobOpts(e.jobId)}</select></label></div>
    <div class="row"><button class="bigbtn green" style="flex:1" data-act="approveEntry" data-id="${esc(e.id)}">✓ ${t("approve")}</button><button class="bigbtn red" style="flex:1" data-act="rejectEntry" data-id="${esc(e.id)}">✕ ${t("reject")}</button></div></div>`;
  const done = S.entries.filter(e => (e.status === "approved" || e.status === "rejected") && e.reviewedAt).sort((a, b) => b.reviewedAt - a.reviewedAt).slice(0, 15);
  return `<div class="card"><h2>✅ ${t("reviewTitle")}</h2><p class="muted small">${t("reviewHelp")}</p>
    ${pend.length ? `<button class="bigbtn green full" data-act="approveAll">✓ ${t("approveAll")} (${pend.length})</button>` : `<p class="empty" id="noPending">${t("noPending")}</p>`}
    ${drafts ? `<p class="muted small">📝 ${drafts} ${t("draftsWaiting")}</p>` : ""}</div>
  ${Object.keys(byW).map(wid => `<div class="card"><h2>👷 ${esc(wname(byW[wid][0]))} · ${fmtN(byW[wid].reduce((x, e) => x + entryHours(e), 0), 2)} h</h2>${byW[wid].sort((a, b) => entryDay(a).localeCompare(entryDay(b))).map(row).join("")}</div>`).join("")}
  ${done.length ? `<div class="card"><h2>${t("recentReviewed")}</h2><div class="list">${done.map(e => `<div class="item"><div class="grow"><div class="t">${esc(wname(e))} · ${fmtN(entryHours(e), 2)} h</div><div class="s">${fmtDate(entryDay(e))} · ${esc(e.jobName || jobNameOf(e.jobId))}</div><span class="pill e-${e.status}">${t("st_e_" + e.status)}</span></div><button class="bigbtn ghost sm" data-act="${e.status === "approved" ? "rejectEntry" : "approveEntry"}" data-id="${esc(e.id)}">${e.status === "approved" ? t("reject") : t("approve")}</button></div>`).join("")}</div></div>` : ""}`;
};
V.jobs_clock = () => {
  const ws = S.workers.filter(w => w.active !== false);
  if (!ws.length) return `<div class="card empty">${t("noWorkers")}<br><br><button class="bigbtn primary" data-act="jobsTab" data-v="workers">${t("newWorker")}</button></div>`;
  const openJobs = S.jobs.filter(j => j.status === "pending" || j.status === "progress");
  if (!openJobs.length) return `<div class="card empty">${t("needJob")}<br><br><button class="bigbtn primary" data-act="newJob">${t("newJob")}</button></div>`;
  const jobOpts = sel => openJobs.map(j => `<option value="${j.id}" ${sel === j.id ? "selected" : ""}>${esc(j.name)}</option>`).join("");
  const crewJob = route.crewJob || openJobs[0].id;
  const recent = S.entries.filter(e => e.end || e.hours != null).sort((a, b) => (b.end || b.created || 0) - (a.end || a.created || 0)).slice(0, 12);
  return `<div class="card"><h2>👥 ${t("crew")}</h2><select class="in" id="crewJob">${jobOpts(crewJob)}</select><div class="row" style="margin-top:8px"><button class="bigbtn green" style="flex:1" data-act="crewIn">${t("crewIn")}</button><button class="bigbtn red" style="flex:1" data-act="crewOut">${t("crewOut")}</button></div>
    <div class="row" style="margin-top:10px"><input type="date" class="in" id="crewDate" value="${route.crewDate || todayStr()}" style="flex:1"><button class="bigbtn primary" style="flex:1.3" data-act="dayNormal">${t("dayNormal")}</button></div>
    <p class="muted small">${t("dayNormalHelp")} ${esc(S.settings.workStart)}–${esc(S.settings.workEnd)} ${t("lunchLess")} ${num(S.settings.lunchMin)} min = <b>${fmtN(dayHours(), 2)} h</b></p></div>
  <div class="card">${ws.map(w => { const a = S.entries.find(e => e.workerId === w.id && e.start && !e.end); const j = a && S.jobs.find(x => x.id === a.jobId);
    return a ? `<div class="clockcard active"><div class="grow"><div class="t"><b>${esc(w.name)}</b></div><div class="s">${esc(j ? j.name : "")} · ${t("since")} ${fmtTime(a.start)} · <span class="timer" data-start="${a.start}"></span></div></div><button class="bigbtn red" data-act="clockOut" data-id="${w.id}">${t("clockOut")}</button></div>`
      : `<div class="clockcard"><div class="grow"><b>${esc(w.name)}</b><select class="in" id="cj-${w.id}" style="margin-top:4px;min-height:44px;padding:8px">${jobOpts(crewJob)}</select></div><button class="bigbtn green" data-act="clockIn" data-id="${w.id}">${t("clockIn")}</button></div>`; }).join("")}</div>
  <div class="card"><h2>✍️ ${t("manual")}</h2>
    <label class="f">${t("worker")}<select data-b="m.workerId"><option value="">—</option>${ws.map(w => `<option value="${w.id}" ${manualDraft.workerId === w.id ? "selected" : ""}>${esc(w.name)}</option>`).join("")}</select></label>
    <label class="f">${t("job")}<select data-b="m.jobId"><option value="">—</option>${S.jobs.map(j => `<option value="${j.id}" ${manualDraft.jobId === j.id ? "selected" : ""}>${esc(j.name)}</option>`).join("")}</select></label>
    <div class="grid2"><label class="f">${t("date")}<input type="date" data-b="m.date" value="${manualDraft.date}"></label>${nIn("m.hours", t("hours"), manualDraft.hours)}</div>
    <button class="bigbtn primary full" data-act="addManual">${t("add")}</button></div>
  <div class="card"><h2>${t("recent")}</h2>${recent.length ? `<div class="list">${recent.map(e => { const w = S.workers.find(x => x.id === e.workerId), j = S.jobs.find(x => x.id === e.jobId);
    return `<div class="item"><div class="grow"><div class="t">${esc(w ? w.name : e.workerName || "?")} · ${fmtN(entryHours(e), 2)} h ${e.status && e.status !== "approved" ? `<span class="pill e-${e.status}">${t("st_e_" + e.status)}</span>` : ""}</div><div class="s">${esc(j ? j.name : "?")} · ${fmtDate(entryDay(e))}${e.start ? ` · ${fmtTime(e.start)}–${fmtTime(e.end)}` : ""}</div></div><button class="x" data-act="delEntry" data-id="${e.id}">✕</button></div>`; }).join("")}</div>` : `<p class="muted">${t("noHours")}</p>`}</div>`;
};
V.jobs_week = () => {
  const ws = weekOf || weekStartOf(todayStr()), w = weekCalc(ws);
  return `<div class="card"><div class="row between"><button class="bigbtn sm" data-act="weekNav" data-v="-7">◀</button><b>${t("weekOf")} ${fmtDate(ws)} – ${fmtDate(addDays(ws, 6))}</b><button class="bigbtn sm" data-act="weekNav" data-v="7">▶</button></div></div>
  <div class="card"><h2>👷 ${t("workers")}</h2><table class="t" id="weekTable"><tr><th>${t("worker")}</th><th class="n">${t("hours")}</th><th class="n">${t("overtime")}</th><th class="n">${t("pay")}</th></tr>
    ${w.rows.map(r => `<tr><td>${esc(r.w.name)}<br><span class="muted small">${money(num(r.w.rate))}/h</span></td><td class="n">${fmtN(r.h, 2)}</td><td class="n">${r.oth ? fmtN(r.oth, 2) : "–"}</td><td class="n"><b>${money(r.pay)}</b></td></tr>`).join("")}
    <tr><td><b>${t("totalWeek")}</b></td><td class="n"><b>${fmtN(w.totH, 2)}</b></td><td></td><td class="n"><b id="weekPay">${money(w.totPay)}</b></td></tr></table>
    ${S.settings.ot ? `<p class="muted small">${t("otNote")}</p>` : ""}</div>
  <div class="card"><h2>🏗️ ${t("laborByJob")}</h2>${w.jobs.length ? `<table class="t"><tr><th>${t("job")}</th><th class="n">${t("hours")}</th><th class="n">${t("laborCost")}</th></tr>${w.jobs.map(r => `<tr><td>${esc(r.j.name)}</td><td class="n">${fmtN(r.h, 2)}</td><td class="n">${money(r.cost)}</td></tr>`).join("")}</table>` : `<p class="muted">${t("noHours")}</p>`}</div>
  <button class="bigbtn full" data-act="exportCsv">${t("exportCsv")}</button>`;
};

V.settings = () => {
  const s = S.settings, C = window.Cloud || {};
  const cloudCard = `<div class="card" id="cloudCard"><h2>☁️ ${t("cloudTitle")}</h2>
    ${C.mode === "boss" ? `<p>✅ ${t("signedInAs")} <b>${esc(C.bossEmail)}</b></p><p class="muted small">${C.status === "on" ? t("cloudOn") : C.status === "syncing" ? t("syncing") : esc(C.error || "")}</p><button class="bigbtn ghost full" data-act="cloudOut">${t("signOut")}</button>`
      : `<p class="muted small">${t("cloudHelp")}</p><button class="bigbtn primary full" data-act="cloudIn">🔐 ${t("signInGoogle")}</button>${C.error ? `<p style="color:var(--red)">${esc(C.error)}</p>` : ""}`}
    <button class="bigbtn ghost full" data-act="startJoin">👷 ${t("iAmWorker")}</button></div>`;
  return cloudCard + `<div class="card"><h2>⚙️ ${t("settings")}</h2>${tIn("s.company", t("company"), s.company)}${tIn("s.phone", t("companyPhone"), s.phone, 'type="tel"')}${tIn("s.email", t("companyEmail"), s.email, 'type="email"')}${tIn("s.address", t("companyAddr"), s.address)}${tIn("s.license", t("license"), s.license)}</div>
  <div class="card"><h2>${t("defaults")}</h2><div class="grid2">${nIn("s.rateInt", t("rateInt"), s.rateInt)}${nIn("s.rateExt", t("rateExt"), s.rateExt)}${nIn("s.hourRate", t("rateHour"), s.hourRate)}${nIn("s.galPrice", t("galPrice"), s.galPrice)}${nIn("s.primerPrice", t("primerPrice"), s.primerPrice)}${nIn("s.coverage", t("coverage"), s.coverage)}${nIn("s.markup", t("markup"), s.markup)}${nIn("s.tax", t("tax"), s.tax)}${nIn("s.validDays", t("validDays"), s.validDays)}${nIn("s.doorSqft", t("doorSize"), s.doorSqft)}</div>
    ${chk("s.ot", t("otRule"), s.ot, false)}</div>
  <div class="card"><h2>⏰ ${t("workday")}</h2><div class="grid2"><label class="f">${t("workStart")}<input type="time" data-b="s.workStart" value="${esc(s.workStart)}"></label><label class="f">${t("workEnd")}<input type="time" data-b="s.workEnd" value="${esc(s.workEnd)}"></label>${nIn("s.lunchMin", t("lunchMin"), s.lunchMin)}${nIn("s.lunchAfter", t("lunchAfter"), s.lunchAfter)}</div><p class="muted small">${t("weekStart")}</p>${seg("s.weekStart", s.weekStart, [[1, t("monday")], [0, t("sunday")]])}</div>
  <div class="card"><h2>${t("backup")}</h2><p class="muted small">${t("backupNote")}</p><button class="bigbtn full" data-act="exportData">${t("exportData")}</button>
    <label class="bigbtn ghost full">${t("importData")}<input type="file" accept="application/json,.json" id="importFile" hidden></label></div>`;
};

/* ---------- render ---------- */
function curView() {
  if (route.tab === "quotes") return route.sub === "edit" ? V.quoteEdit : route.sub === "view" ? V.quoteView : V.quotes;
  if (route.tab === "jobs") return route.sub === "job" ? V.jobDetail : V.jobs;
  return V[route.tab] || V.home;
}
function live() { const v = curView(); if (!v.live) return; const o = v.live(); for (const id in o) { const el = document.getElementById(id); if (el) el.innerHTML = o[id]; } }
function applyI18n() {
  document.documentElement.lang = L() ? "en" : "es";
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  $("#btnLang").textContent = L() ? "ES" : "EN";
  $("#topTitle").textContent = route.tab === "settings" ? t("settings") : S.settings.company || t("appName");
}
function render() {
  applyI18n();
  const CL = window.Cloud, wm = CL && (CL.mode === "worker" || CL.mode === "join");
  document.body.classList.toggle("workermode", !!wm);
  if (wm) { $("#photo").classList.add("hidden"); $("#main").classList.remove("hidden"); $("#topTitle").textContent = S.settings.company || (CL.w.config && CL.w.config.company) || t("appName"); $("#main").innerHTML = CL.renderWorker(); tick(); return; }
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === route.tab));
  const isPhoto = route.tab === "photo";
  $("#photo").classList.toggle("hidden", !isPhoto); $("#main").classList.toggle("hidden", isPhoto);
  if (isPhoto) { window.PaintTool && window.PaintTool.onShow(); return; }
  $("#main").innerHTML = curView()();
  live(); tick();
}
function tick() { document.querySelectorAll(".timer[data-start]").forEach(el => { const m = Math.floor((Date.now() - num(el.dataset.start)) / 60000); el.textContent = Math.floor(m / 60) + "h " + String(m % 60).padStart(2, "0") + "m"; }); }
setInterval(tick, 20000);

/* ---------- actions ---------- */
const A = {
  tab: el => go({ tab: el.dataset.v }),
  jobsTab: el => { jobsTab = el.dataset.v; go({ tab: "jobs" }); },
  seg: el => {
    const b = el.dataset.b, v = el.dataset.v, cur = b === "_jobsTab" ? null : getPath(b);
    if (b === "_jobsTab") { jobsTab = v; editWorkerId = null; return render(); }
    let val = typeof cur === "number" || b === "s.weekStart" || b === "d.sheet" ? num(v) : v;
    const m = b.match(/^q\.areas\.(\d+)\.kind$/);
    if (m) { const a = qDraft.areas[+m[1]], s = S.settings, oldDef = a.kind === "ext" ? s.rateExt : s.rateInt; if (num(a.rate) === num(oldDef)) a.rate = val === "ext" ? s.rateExt : s.rateInt; }
    setPath(b, val); save(); render();
  },
  newQuote: () => { qDraft = newQuote(); go({ tab: "quotes", sub: "edit" }); },
  openQuote: el => { qDraft = S.quotes.find(q => q.id === el.dataset.id); go({ tab: "quotes", sub: "edit" }); },
  viewQuote: () => { save(true); go({ tab: "quotes", sub: "view" }); },
  addArea: el => { qDraft.areas.push(newArea(el.dataset.v)); save(); render(); },
  delArea: el => { qDraft.areas.splice(+el.dataset.i, 1); save(); render(); },
  addPrep: el => { qDraft.prep.push({ desc: el.dataset.v, amount: "" }); save(); render(); const ins = document.querySelectorAll('[data-b^="q.prep."][data-n]'); ins.length && ins[ins.length - 1].focus(); },
  delPrep: el => { qDraft.prep.splice(+el.dataset.i, 1); save(); render(); },
  addMat: () => { qDraft.materials.push({ desc: "", qty: 1, price: "" }); save(); render(); },
  delMat: el => { qDraft.materials.splice(+el.dataset.i, 1); save(); render(); },
  addPaintMat: () => { const c = quoteCalc(qDraft); const g = buckets(c.gal * 1.1).G; const ex = qDraft.materials.find(m => m.auto); if (ex) ex.qty = g; else qDraft.materials.push({ desc: t("paintGallons"), qty: g, price: S.settings.galPrice, auto: true }); save(); render(); toast(`${g} ${t("gal")}`); },
  dupQuote: () => { const c = JSON.parse(JSON.stringify(qDraft)); S.seq++; c.id = uid(); c.num = S.seq; c.date = todayStr(); c.status = "draft"; S.quotes.push(c); qDraft = c; save(); render(); toast(t("duplicate") + " ✔"); },
  delQuote: () => { if (!confirm(t("confirmDel"))) return; S.quotes = S.quotes.filter(q => q !== qDraft); qDraft = null; save(); go({ tab: "quotes" }); },
  print: () => window.print(),
  shareQuote: async () => {
    const text = quoteText(qDraft), title = `${S.settings.company} — ${t("estimate")} #${qDraft.num}`;
    if (qDraft.status === "draft") { qDraft.status = "sent"; save(); }
    if (navigator.share) { try { await navigator.share({ title, text }); return; } catch (e) { if (e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(text); } catch (e) {} toast(t("shareNo"));
  },
  toJob: () => {
    const q = qDraft, c = quoteCalc(q);
    let j = S.jobs.find(x => x.quoteId === q.id);
    if (!j) { j = { id: uid(), created: Date.now(), name: (q.client.name || t("job")) + (q.client.address ? " – " + q.client.address.split(",")[0] : ""), client: q.client.name, address: q.client.address, phone: q.client.phone, price: r2(c.total), status: "pending", start: "", notes: "", quoteId: q.id }; S.jobs.push(j); }
    q.status = "accepted"; save(); editJobId = j.id; toast(t("jobCreated")); go({ tab: "jobs", sub: "job" });
  },
  calcToQuote: () => { const c = S.calc; qDraft = newQuote({ mode: c.mode, l: c.l, w: c.w, h: c.h, len: c.len, n: c.n, sqft: c.sqft, doors: c.openings ? c.doors : 0, windows: c.openings ? c.windows : 0, coats: c.coats, ceil: c.ceil && c.mode === "room" }); go({ tab: "quotes", sub: "edit" }); },
  addRoom: () => { const last = S.drywall.rooms[S.drywall.rooms.length - 1] || {}; S.drywall.rooms.push({ id: uid(), name: "", perim: "", h: last.h || 8, ceil: true, cl: "", cw: "", open: "" }); save(); render(); },
  delRoom: el => { S.drywall.rooms.splice(+el.dataset.i, 1); save(); render(); },
  sumWalls: el => { const v = prompt(t("sumWallsPrompt")); if (v == null) return; const tot = v.split(/[+\s,;]+/).map(num).reduce((a, b) => a + b, 0); if (tot > 0) { S.drywall.rooms[+el.dataset.i].perim = r2(tot); save(); render(); } },
  newJob: () => { const j = { id: uid(), created: Date.now(), name: "", client: "", address: "", phone: "", price: "", status: "pending", start: todayStr(), notes: "" }; S.jobs.push(j); editJobId = j.id; save(); go({ tab: "jobs", sub: "job" }); setTimeout(() => { const i = document.querySelector('[data-b="j.name"]'); i && i.focus(); }, 50); },
  openJob: el => { editJobId = el.dataset.id; go({ tab: "jobs", sub: "job" }); },
  delJob: () => { if (!confirm(t("confirmDel"))) return; S.jobs = S.jobs.filter(j => j.id !== editJobId); S.entries = S.entries.filter(e => e.jobId !== editJobId); save(); jobsTab = "jobs"; go({ tab: "jobs" }); },
  newWorker: () => { const w = { id: uid(), name: "", rate: 18, phone: "", active: true }; S.workers.push(w); editWorkerId = w.id; save(); render(); const i = document.querySelector('[data-b="w.name"]'); i && i.focus(); },
  editWorker: el => { editWorkerId = el.dataset.id; render(); },
  doneWorker: () => { editWorkerId = null; save(); render(); toast(t("saved")); },
  toggleInactive: () => { const w = S.workers.find(x => x.id === editWorkerId); w.active = w.active === false; save(); render(); },
  delWorker: () => { if (!confirm(t("confirmDel"))) return; S.workers = S.workers.filter(w => w.id !== editWorkerId); S.entries = S.entries.filter(e => e.workerId !== editWorkerId); editWorkerId = null; save(); render(); },
  clockIn: el => { const id = el.dataset.id, sel = document.getElementById("cj-" + id); if (!sel || !sel.value) return toast(t("pickJob")); S.entries.push({ id: uid(), workerId: id, jobId: sel.value, jobName: jobNameOf(sel.value), start: Date.now(), end: null, status: "open" }); markProgress(sel.value); save(true); render(); },
  clockOut: el => { const a = S.entries.find(e => e.workerId === el.dataset.id && e.start && !e.end); if (a) closeEntry(a, Date.now()); save(true); render(); },
  crewIn: () => { const jid = $("#crewJob").value; const now = Date.now(); let n = 0; S.workers.filter(w => w.active !== false).forEach(w => { if (!S.entries.find(e => e.workerId === w.id && e.start && !e.end)) { S.entries.push({ id: uid(), workerId: w.id, jobId: jid, jobName: jobNameOf(jid), start: now, end: null, status: "open" }); n++; } }); markProgress(jid); route.crewJob = jid; save(true); render(); toast(`✔ ${n}`); },
  crewOut: () => { const now = Date.now(); let n = 0; S.entries.forEach(e => { if (e.start && !e.end) { closeEntry(e, now); n++; } }); save(true); render(); toast(`✔ ${n}`); },
  dayNormal: () => {
    const jid = $("#crewJob").value, day = $("#crewDate").value || todayStr(), h = dayHours(); route.crewJob = jid; route.crewDate = day;
    let n = 0, skip = 0;
    S.workers.filter(w => w.active !== false).forEach(w => { if (S.entries.some(e => e.workerId === w.id && entryDay(e) === day)) { skip++; return; } S.entries.push({ id: uid(), workerId: w.id, jobId: jid, jobName: jobNameOf(jid), date: day, hours: h, normal: true, created: Date.now(), status: "approved" }); n++; });
    markProgress(jid); save(true); render(); toast(`${t("dayAdded")}: ${n}` + (skip ? ` · ${skip} ${t("already")}` : ""));
  },
  cloudIn: () => window.Cloud && window.Cloud.signIn(),
  cloudOut: () => window.Cloud && window.Cloud.signOut(),
  startJoin: () => window.Cloud && window.Cloud.startJoin(),
  invite: async el => {
    const w = S.workers.find(x => x.id === el.dataset.id); if (!w || !w.name) return toast(t("nameFirst"));
    await window.Cloud.flush(); const code = await window.Cloud.createInvite(w.id); if (!code) return toast("⚠️");
    const link = window.Cloud.inviteLink(code), msg = t("inviteMsg").replace("{name}", w.name).replace("{company}", S.settings.company).replace("{code}", code).replace("{link}", link);
    lastInvite = { code, link, msg, name: w.name }; showInvite();
  },
  revoke: async el => { if (!confirm(t("revokeConfirm"))) return; await window.Cloud.revoke(el.dataset.id); toast(t("saved")); },
  approveEntry: el => { const e = S.entries.find(x => x.id === el.dataset.id); if (!e) return; e.status = "approved"; e.reviewedAt = Date.now(); e.updatedAt = Date.now(); save(); render(); },
  rejectEntry: el => { const e = S.entries.find(x => x.id === el.dataset.id); if (!e) return; e.status = "rejected"; e.reviewedAt = Date.now(); e.updatedAt = Date.now(); save(); render(); },
  approveAll: () => { const now = Date.now(); let n = 0; S.entries.forEach(e => { if (e.status === "pending") { e.status = "approved"; e.reviewedAt = now; e.updatedAt = now; n++; } }); save(); render(); toast(`✓ ${n}`); },
  addColorToQuote: (qid, label, hex) => window.App.addColorToQuote(qid, label, hex),
  addManual: () => { const m = manualDraft; if (!m.workerId || !m.jobId || !(num(m.hours) > 0)) return toast(t("pickWorkerJob")); S.entries.push({ id: uid(), workerId: m.workerId, jobId: m.jobId, jobName: jobNameOf(m.jobId), date: m.date || todayStr(), hours: num(m.hours), created: Date.now(), status: "approved" }); save(true); render(); toast(t("saved")); },
  delEntry: el => { if (!confirm(t("confirmDel"))) return; S.entries = S.entries.filter(e => e.id !== el.dataset.id); save(); render(); },
  weekNav: el => { weekOf = addDays(weekOf || weekStartOf(todayStr()), num(el.dataset.v)); render(); },
  exportCsv: () => {
    const ws = weekOf || weekStartOf(todayStr()), w = weekCalc(ws), q = v => `"${String(v).replace(/"/g, '""')}"`;
    let csv = [[t("worker"), t("hours"), t("regular"), t("overtime"), t("payRate"), t("pay")].map(q).join(",")];
    w.rows.forEach(r => csv.push([r.w.name, r2(r.h), r2(r.reg), r2(r.oth), num(r.w.rate), r2(r.pay)].map(q).join(",")));
    csv.push(""); csv.push([t("date"), t("worker"), t("job"), t("hours")].map(q).join(","));
    w.entries.sort((a, b) => entryDay(a).localeCompare(entryDay(b))).forEach(e => { const wk = S.workers.find(x => x.id === e.workerId), j = S.jobs.find(x => x.id === e.jobId); csv.push([entryDay(e), wk ? wk.name : "", j ? j.name : "", r2(entryHours(e))].map(q).join(",")); });
    download(`horas-${ws}.csv`, new Blob(["\ufeff" + csv.join("\n")], { type: "text/csv" }));
  },
  exportData: () => download(`pintor-pro-respaldo-${todayStr()}.json`, new Blob([JSON.stringify(S, null, 1)], { type: "application/json" }))
};
let lastInvite = null;
function showInvite() {
  const i = lastInvite; if (!i) return;
  $("#sheetTitle").textContent = "📲 " + t("invite") + " · " + i.name;
  $("#sheetBody").innerHTML = `<p class="muted">${t("inviteSheetHelp")}</p><div class="invcode" id="inviteCode">${i.code}</div><p class="small" style="word-break:break-all"><a href="${esc(i.link)}">${esc(i.link)}</a></p>
    <a class="bigbtn green full" id="waLink" href="https://wa.me/?text=${encodeURIComponent(i.msg)}" target="_blank" rel="noopener">💬 WhatsApp</a>
    <button class="bigbtn full" data-act="shareInvite">📤 ${t("share")}</button><p class="muted small">${t("inviteExpires")}</p>`;
  $("#sheet").classList.remove("hidden");
}
A.shareInvite = async () => { const i = lastInvite; if (navigator.share) { try { await navigator.share({ text: i.msg }); return; } catch (e) { if (e.name === "AbortError") return; } } try { await navigator.clipboard.writeText(i.msg); } catch (e) {} toast(t("shareNo")); };
function jobNameOf(id) { const j = S.jobs.find(x => x.id === id); return j ? j.name || "" : ""; }
function markProgress(jid) { const j = S.jobs.find(x => x.id === jid); if (j && j.status === "pending") j.status = "progress"; }

document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]"); if (!el) return;
  if (el.tagName === "INPUT") return;
  const f = A[el.dataset.act]; if (f) { e.preventDefault(); f(el); }
});
function onBind(e) {
  const el = e.target; if (!el.dataset || !el.dataset.b) return;
  let v = el.type === "checkbox" ? el.checked : el.value;
  if (el.type !== "checkbox" && el.dataset.n !== undefined) v = v === "" ? "" : num(v);
  setPath(el.dataset.b, v); save();
  if (el.dataset.b === "s.company") applyI18n();
  if (el.hasAttribute("data-rr") || (e.type === "change" && el.tagName === "SELECT" && !el.dataset.b.startsWith("m."))) render(); else live();
}
document.addEventListener("input", e => { if (e.target.id === "qsearch") { route.search = e.target.value; const pos = e.target.selectionStart; render(); const i = $("#qsearch"); i.focus(); i.setSelectionRange(pos, pos); return; } if (e.target.type !== "checkbox" && e.target.tagName !== "SELECT") onBind(e); });
document.addEventListener("change", e => {
  if (e.target.dataset && e.target.dataset.rv) { const en = S.entries.find(x => x.id === e.target.dataset.id); if (!en) return; if (e.target.dataset.rv === "hours") { en.hours = num(e.target.value); } else { en.jobId = e.target.value; en.jobName = jobNameOf(en.jobId); } en.editedByBoss = true; en.updatedAt = Date.now(); save(); return; }
  if (e.target.id === "crewJob") { route.crewJob = e.target.value; document.querySelectorAll('[id^="cj-"]').forEach(s => s.value = e.target.value); return; }
  if (e.target.id === "importFile") { const f = e.target.files[0]; if (!f) return; f.text().then(txt => { const d = JSON.parse(txt); if (!d || !d.settings) throw new Error("bad file"); localStorage.setItem(KEY, JSON.stringify(d)); load(); render(); toast(t("imported")); }).catch(err => toast("⚠️ " + err.message)); return; }
  if (e.target.type === "checkbox" || e.target.tagName === "SELECT") onBind(e);
});
document.querySelectorAll("#tabs button").forEach(b => b.addEventListener("click", () => { if (b.dataset.tab === "jobs") { editJobId = null; } go({ tab: b.dataset.tab }); }));
$("#btnHome").addEventListener("click", () => go({ tab: "home" }));
$("#btnSettings").addEventListener("click", () => go({ tab: "settings" }));
$("#btnLang").addEventListener("click", () => { S.settings.lang = L() ? "es" : "en"; save(true); render(); window.PaintTool && window.PaintTool.relabel(); });

function addColorToQuote(qid, label, hex) {
  let q = qid ? S.quotes.find(x => x.id === qid) : null; if (!q) q = newQuote();
  const c = quoteCalc(q), g = Math.max(1, buckets(c.gal * 1.1).G), desc = `${t("paintWord")} ${label}`;
  const auto = q.materials.find(m => m.auto && !m.color);
  if (auto) { auto.desc = desc; auto.color = label; auto.hex = hex; }
  else if (!q.materials.some(m => m.color === label)) q.materials.push({ desc, qty: g, price: S.settings.galPrice, color: label, hex });
  save(true); qDraft = q; toast(t("colorAdded")); go({ tab: "quotes", sub: "edit" });
}
load();
window.App = { addColorToQuote, dayHours, entryHours, entryDay, esc, fmtN, fmtDate, fmtTime, addDays, isApproved, t, toast, download, get S() { return S; }, render, go, quoteCalc, paintCalc, dryCalc, weekCalc, buckets, jobLabor, weekStartOf, todayStr, save, KEY };
render();
if (window.Cloud) window.Cloud.init();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
