/* Pintor Pro cloud: boss sync (Google) + worker phones (anonymous + invite code). Loaded before app.js. */
(function () {
"use strict";
const OWNER = window.PINTOR_OWNER, CID = window.PINTOR_COMPANY, MKEY = "pintorpro.member", EMUKEY = "pintorpro.emu";
const isLocalHost = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
const params = new URLSearchParams(location.search);
if (isLocalHost && params.get("emu") === "1") localStorage.setItem(EMUKEY, "1");
const EMU = isLocalHost && localStorage.getItem(EMUKEY) === "1";
const KINDS = ["quotes", "jobs", "workers", "entries"];
const $ = s => document.querySelector(s);
let F = null, app = null, auth = null, db = null, user = null;
let member = null; try { member = JSON.parse(localStorage.getItem(MKEY)); } catch (e) { member = null; }
const inviteParam = (params.get("invite") || "").replace(/\D/g, "").slice(0, 6);
const C = {
  mode: member ? "worker" : inviteParam ? "join" : "local", // local | boss | worker | join
  status: "off", bossEmail: "", error: "", members: [], invites: [],
  w: { jobs: [], config: {}, entries: [], unlocked: sessionStorage.getItem("pintorpro.unlocked") === "1", joinCode: inviteParam, busy: false }
};
window.Cloud = C;
const A = () => window.App, t = k => A().t(k);
const synced = { quotes: new Map(), jobs: new Map(), workers: new Map(), entries: new Map(), state: "", config: "", pub: new Map() };
const clean = o => JSON.parse(JSON.stringify(o, (k, v) => (v === undefined ? null : v)));
const path = (...p) => ["companies", CID].concat(p).join("/");

function init() {
  if (!window.FB || !window.FIREBASE_CONFIG) { C.status = "nosdk"; return; }
  F = window.FB;
  try {
    app = F.initializeApp(window.FIREBASE_CONFIG);
    auth = F.getAuth(app);
    db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
    if (EMU) { F.connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true }); F.connectFirestoreEmulator(db, "127.0.0.1", 8080); }
  } catch (e) { C.status = "error"; C.error = e.message; return; }
  F.getRedirectResult(auth).catch(() => {});
  F.onAuthStateChanged(auth, u => { user = u; onUser(); });
}
function onUser() {
  if (C.mode === "worker") { if (user) startWorker(); return; }
  if (C.mode === "join") return;
  if (user && !user.isAnonymous && (user.email || "").toLowerCase() === OWNER && user.emailVerified) { C.bossEmail = user.email; startBoss(); }
  else { if (user && !user.isAnonymous) { C.error = t("notOwner") + " (" + (user.email || "") + ")"; F.signOut(auth); } stopAll(); C.mode = "local"; C.status = "off"; A() && A().render(); }
}
let unsubs = [];
function stopAll() { unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = []; }

/* ---------------- boss ---------------- */
C.signIn = async () => {
  C.error = "";
  const p = new F.GoogleAuthProvider(); p.setCustomParameters({ login_hint: OWNER, prompt: "select_account" });
  try { await F.signInWithPopup(auth, p); }
  catch (e) { if (/popup|cancelled|blocked|operation-not-supported/i.test(e.code || e.message)) { try { await F.signInWithRedirect(auth, p); } catch (e2) { C.error = e2.message; A().render(); } } else { C.error = e.message; A().render(); } }
};
C.signOut = async () => { stopAll(); await F.signOut(auth); C.mode = "local"; C.status = "off"; A().render(); };
C.testBossSignIn = async (email = OWNER) => { if (!EMU) return; await F.signInWithCredential(auth, F.GoogleAuthProvider.credential(JSON.stringify({ sub: "boss-" + email, email, email_verified: true }))); };
async function startBoss() {
  if (C.mode === "boss" && C.status !== "off") return;
  C.mode = "boss"; C.status = "syncing"; A().render();
  const S = A().S;
  try {
    // first sign-in: merge this phone's local data with the cloud (cloud wins on the same id, local-only items are uploaded)
    const [stateSnap, ...cols] = await Promise.all([F.getDoc(F.doc(db, path("boss/state"))), ...KINDS.map(k => F.getDocs(F.collection(db, path(k))))]);
    if (stateSnap.exists()) { const st = stateSnap.data(); if (st.settings) Object.assign(S.settings, st.settings, { lang: S.settings.lang }); if (st.calc) S.calc = st.calc; if (st.drywall) S.drywall = st.drywall; S.seq = Math.max(S.seq || 0, st.seq || 0); }
    KINDS.forEach((k, i) => {
      const remote = new Map(); cols[i].forEach(d => remote.set(d.id, { ...d.data(), id: d.id }));
      const merged = S[k].map(x => { if (k === "entries" && !x.status) x.status = "approved"; return remote.has(x.id) ? remote.get(x.id) : x; });
      remote.forEach((v, id) => { if (!merged.find(x => x.id === id)) merged.push(v); });
      S[k] = merged; remote.forEach((v, id) => synced[k].set(id, JSON.stringify(v)));
    });
    if (!stateSnap.exists()) await F.setDoc(F.doc(db, "companies", CID), { ownerEmail: OWNER, createdAt: Date.now() }, { merge: true }).catch(() => {});
    await push(true);
    listenBoss();
    C.status = "on"; A().save(); A().render();
  } catch (e) { C.status = "error"; C.error = e.message; A().render(); }
}
function listenBoss() {
  stopAll();
  KINDS.forEach(k => unsubs.push(F.onSnapshot(F.collection(db, path(k)), snap => {
    const S = A().S; let changed = false;
    snap.docChanges().forEach(ch => {
      const id = ch.doc.id, i = S[k].findIndex(x => x.id === id);
      if (ch.type === "removed") { synced[k].delete(id); if (i >= 0) { S[k].splice(i, 1); changed = true; } return; }
      const data = { ...ch.doc.data(), id }, js = JSON.stringify(data);
      if (synced[k].get(id) === js && i >= 0) return;
      synced[k].set(id, js); if (i >= 0) S[k][i] = data; else S[k].push(data); changed = true;
    });
    if (changed) { A().save(true, true); softRender(); }
  }, e => { C.error = e.message; })));
  unsubs.push(F.onSnapshot(F.collection(db, path("members")), snap => { C.members = snap.docs.map(d => ({ uid: d.id, ...d.data() })); softRender(); }));
  unsubs.push(F.onSnapshot(F.collection(db, path("invites")), snap => { C.invites = snap.docs.map(d => ({ code: d.id, ...d.data() })); }));
}
let rtimer = null;
function softRender() { clearTimeout(rtimer); rtimer = setTimeout(() => { const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.closest("#main")) { a.addEventListener("blur", softRender, { once: true }); return; } A().render(); }, 120); }
let ptimer = null;
C.onSave = () => { if (C.mode !== "boss" || C.status !== "on") return; clearTimeout(ptimer); ptimer = setTimeout(() => push(), 400); };
async function push(now) {
  const S = A().S, ops = [];
  for (const k of KINDS) {
    const ids = new Set();
    for (const x of S[k]) {
      if (!x || !x.id) continue; ids.add(x.id);
      const js = JSON.stringify(clean(x)); if (synced[k].get(x.id) === js) continue;
      synced[k].set(x.id, js); ops.push(F.setDoc(F.doc(db, path(k, x.id)), clean(x)));
      if (k === "jobs") { const pub = { name: x.name || "", address: x.address || "", status: x.status || "pending" }; const pj = JSON.stringify(pub); if (synced.pub.get(x.id) !== pj) { synced.pub.set(x.id, pj); ops.push(F.setDoc(F.doc(db, path("jobsPublic", x.id)), pub)); } }
    }
    for (const id of [...synced[k].keys()]) if (!ids.has(id)) { synced[k].delete(id); ops.push(F.deleteDoc(F.doc(db, path(k, id)))); if (k === "jobs") { synced.pub.delete(id); ops.push(F.deleteDoc(F.doc(db, path("jobsPublic", id)))); } }
  }
  const st = clean({ settings: S.settings, calc: S.calc, drywall: S.drywall, seq: S.seq }), sj = JSON.stringify(st);
  if (synced.state !== sj) { synced.state = sj; ops.push(F.setDoc(F.doc(db, path("boss/state")), st)); }
  const s = S.settings, cfg = { company: s.company || "", workStart: s.workStart, workEnd: s.workEnd, lunchMin: s.lunchMin, lunchAfter: s.lunchAfter }, cj = JSON.stringify(cfg);
  if (synced.config !== cj) { synced.config = cj; ops.push(F.setDoc(F.doc(db, path("public/config")), cfg)); }
  // writes resolve when the server confirms; offline they are queued by the persistent cache
  const p = Promise.all(ops).catch(e => { C.error = e.message; });
  if (now) await p;
}
C.flush = () => push(true);
C.createInvite = async workerId => {
  const w = A().S.workers.find(x => x.id === workerId); if (!w) return null;
  for (let tries = 0; tries < 8; tries++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const ref = F.doc(db, path("invites", code)), ex = await F.getDoc(ref).catch(() => null);
    if (ex && ex.exists()) continue;
    await F.setDoc(ref, { workerId: w.id, workerName: w.name || "", createdAt: Date.now(), expiresAt: F.Timestamp.fromMillis(Date.now() + 7 * 864e5), usedBy: null });
    return code;
  }
  return null;
};
C.revoke = async uid => { await F.deleteDoc(F.doc(db, path("members", uid))); };
C.inviteLink = code => location.origin + location.pathname.replace(/index\.html$/, "") + "?invite=" + code;
C.linkedFor = workerId => C.members.filter(m => m.workerId === workerId);

/* ---------------- worker ---------------- */
async function hashPin(pin, salt) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + ":" + pin)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
C.join = async (code, pin) => {
  C.w.busy = true; C.error = ""; A().render();
  try {
    if (!/^\d{6}$/.test(code)) throw new Error(t("badCode"));
    if (!/^\d{4,6}$/.test(pin)) throw new Error(t("badPin"));
    const cred = auth.currentUser && auth.currentUser.isAnonymous ? { user: auth.currentUser } : await F.signInAnonymously(auth);
    const uid = cred.user.uid, iref = F.doc(db, path("invites", code));
    const inv = await F.getDoc(iref);
    if (!inv.exists()) throw new Error(t("badCode"));
    const d = inv.data();
    if (d.usedBy) throw new Error(t("codeUsed"));
    if (d.expiresAt && d.expiresAt.toMillis() < Date.now()) throw new Error(t("codeExpired"));
    const b = F.writeBatch(db);
    b.set(F.doc(db, path("members", uid)), { workerId: d.workerId, workerName: d.workerName, inviteCode: code, createdAt: F.Timestamp.now() });
    b.update(iref, { usedBy: uid, usedAt: F.Timestamp.now() });
    await b.commit();
    member = { cid: CID, uid, workerId: d.workerId, workerName: d.workerName, pinHash: await hashPin(pin, uid), joinedAt: Date.now() };
    localStorage.setItem(MKEY, JSON.stringify(member)); sessionStorage.setItem("pintorpro.unlocked", "1"); C.w.unlocked = true;
    C.mode = "worker"; history.replaceState(null, "", location.pathname); startWorker();
  } catch (e) { C.error = /permission/i.test(e.message) ? t("codeInvalid") : e.message; }
  C.w.busy = false; A().render();
};
C.unlock = async pin => { if (member && (await hashPin(pin, member.uid)) === member.pinHash) { C.w.unlocked = true; sessionStorage.setItem("pintorpro.unlocked", "1"); C.error = ""; } else C.error = t("wrongPin"); A().render(); };
C.unlink = () => { if (!confirm(t("unlinkConfirm"))) return; localStorage.removeItem(MKEY); member = null; stopAll(); C.mode = "local"; if (auth) F.signOut(auth); A().render(); };
C.member = () => member;
function startWorker() {
  if (!user || !member) return; if (user.uid !== member.uid) { C.error = t("sessionLost"); A().render(); return; }
  stopAll(); C.status = "on";
  unsubs.push(F.onSnapshot(F.collection(db, path("jobsPublic")), s => { C.w.jobs = s.docs.map(d => ({ id: d.id, ...d.data() })); softRender(); }, e => { C.error = /permission/i.test(e.message) ? t("accessRemoved") : e.message; softRender(); }));
  unsubs.push(F.onSnapshot(F.doc(db, path("members", member.uid)), s => { if (!s.exists() && !s.metadata.fromCache) { C.error = t("accessRemoved"); C.w.removed = true; softRender(); } }, e => { C.error = t("accessRemoved"); softRender(); }));
  unsubs.push(F.onSnapshot(F.doc(db, path("public/config")), s => { C.w.config = s.exists() ? s.data() : {}; softRender(); }, () => {}));
  unsubs.push(F.onSnapshot(F.query(F.collection(db, path("entries")), F.where("uid", "==", member.uid)), s => { C.w.entries = s.docs.map(d => ({ id: d.id, ...d.data() })); softRender(); }, () => {}));
  A().render();
}
const wcfg = () => Object.assign({ workStart: "08:00", workEnd: "18:00", lunchMin: 60, lunchAfter: 6 }, C.w.config);
function wDayHours() { const c = wcfg(), m = s => { const [h, mi] = String(s).split(":").map(Number); return h * 60 + (mi || 0); }; return Math.max(0, m(c.workEnd) - m(c.workStart) - Number(c.lunchMin || 0)) / 60; }
const eid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function baseEntry(o) { const now = Date.now(); return Object.assign({ uid: member.uid, workerId: member.workerId, workerName: member.workerName, jobId: "", jobName: "", date: A().todayStr(), start: null, end: null, lunch: 0, hours: null, status: "draft", note: "", createdAt: now, updatedAt: now, manual: false }, o); }
C.wClockIn = jobId => { const j = C.w.jobs.find(x => x.id === jobId); if (!j) return A().toast(t("pickJob")); const id = eid(); F.setDoc(F.doc(db, path("entries", id)), baseEntry({ jobId, jobName: j.name, start: Date.now(), status: "open" })).catch(e => A().toast(e.message)); };
C.wClockOut = () => { const e = C.w.entries.find(x => x.status === "open"); if (!e) return; const end = Date.now(), h = (end - e.start) / 3.6e6, c = wcfg(); F.updateDoc(F.doc(db, path("entries", e.id)), { end, lunch: h >= Number(c.lunchAfter) ? Number(c.lunchMin) : 0, status: "draft", updatedAt: end }).catch(x => A().toast(x.message)); };
C.wManual = (jobId, date, hours) => { const j = C.w.jobs.find(x => x.id === jobId); if (!j || !(hours > 0)) return A().toast(t("pickWorkerJob")); F.setDoc(F.doc(db, path("entries", eid())), baseEntry({ jobId, jobName: j.name, date, hours, manual: true })).catch(e => A().toast(e.message)); A().toast(t("saved")); };
C.wDayNormal = (jobId, date) => C.wManual(jobId, date, wDayHours());
C.wDelete = id => { if (!confirm(t("confirmDel"))) return; F.deleteDoc(F.doc(db, path("entries", id))).catch(e => A().toast(e.message)); };
C.wSubmit = () => { const ds = C.w.entries.filter(e => e.status === "draft"); if (!ds.length) return A().toast(t("nothingToSend")); const now = Date.now(); ds.forEach(e => F.updateDoc(F.doc(db, path("entries", e.id)), { status: "pending", submittedAt: now, updatedAt: now }).catch(x => A().toast(x.message))); A().toast(`${t("sent")} (${ds.length})`); };
C.wDayHours = wDayHours;

/* worker / join screens (rendered by App.render when mode is worker or join) */
C.renderWorker = () => {
  const a = A(), esc = a.esc, fmtN = a.fmtN;
  const err = C.error ? `<div class="card" style="background:#fde8e8;color:#8a1c1c"><b>⚠️ ${esc(C.error)}</b></div>` : "";
  if (C.mode === "join") {
    return `${err}<div class="card"><h2>👷 ${t("joinTitle")}</h2><p class="muted">${t("joinHelp")}</p>
      <label class="f">${t("inviteCode")}<input id="jCode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" value="${esc(C.w.joinCode || "")}" style="font-size:28px;letter-spacing:6px;text-align:center"></label>
      <label class="f">${t("newPin")}<input id="jPin" type="password" inputmode="numeric" maxlength="6"></label>
      <label class="f">${t("repeatPin")}<input id="jPin2" type="password" inputmode="numeric" maxlength="6"></label>
      <button class="bigbtn green full" data-wact="join" ${C.w.busy ? "disabled" : ""}>${C.w.busy ? "…" : t("joinBtn")}</button>
      <button class="bigbtn ghost full" data-wact="cancelJoin">${t("cancel")}</button></div>`;
  }
  if (!member) return "";
  if (!C.w.unlocked) return `${err}<div class="card" style="text-align:center"><h2>🔒 ${esc(member.workerName)}</h2><p class="muted">${t("enterPin")}</p>
    <input id="uPin" type="password" inputmode="numeric" maxlength="6" class="in" style="font-size:28px;text-align:center;letter-spacing:8px">
    <button class="bigbtn primary full" data-wact="unlock" style="margin-top:10px">${t("unlockBtn")}</button>
    <button class="bigbtn ghost full" data-wact="unlink">${t("forgotPin")}</button></div>`;
  const open = C.w.entries.find(e => e.status === "open");
  const jobs = C.w.jobs.filter(j => j.status === "pending" || j.status === "progress");
  const ws = a.weekStartOf(a.todayStr()), we = a.addDays(ws, 7);
  const week = C.w.entries.filter(e => e.status !== "open" && a.entryDay(e) >= ws && a.entryDay(e) < we).sort((x, y) => a.entryDay(y).localeCompare(a.entryDay(x)));
  const sum = st => week.filter(e => st.includes(e.status)).reduce((x, e) => x + a.entryHours(e), 0);
  const drafts = C.w.entries.filter(e => e.status === "draft").length;
  const jobOpts = sel => jobs.map(j => `<option value="${esc(j.id)}" ${sel === j.id ? "selected" : ""}>${esc(j.name)}${j.address ? " – " + esc(j.address) : ""}</option>`).join("");
  return `${err}<div class="card"><h2>👋 ${t("hello")}, ${esc(member.workerName)}</h2>
    ${open ? `<div class="clockcard active"><div class="grow"><b>${esc(open.jobName)}</b><div class="s">${t("since")} ${a.fmtTime(open.start)} · <span class="timer" data-start="${open.start}"></span></div></div></div>
      <button class="bigbtn red full" data-wact="out" style="min-height:76px;font-size:24px">⏹ ${t("clockOut")}</button>`
    : jobs.length ? `<label class="f">${t("pickJob")}<select id="wJob" class="in">${jobOpts(C.w.lastJob)}</select></label><button class="bigbtn green full" data-wact="in" style="min-height:76px;font-size:24px">▶️ ${t("clockIn")}</button>`
    : `<p class="muted">${t("noOpenJobs")}</p>`}</div>
  <div class="card"><h2>📅 ${t("myWeek")}</h2>
    <div class="kv"><span>${t("st_e_approved")}</span><b id="wApproved">${fmtN(sum(["approved"]), 2)} h</b></div>
    <div class="kv"><span>${t("st_e_pending")}</span><b>${fmtN(sum(["pending"]), 2)} h</b></div>
    <div class="kv"><span>${t("st_e_draft")}</span><b id="wDraft">${fmtN(sum(["draft"]), 2)} h</b></div>
    <button class="bigbtn primary full" data-wact="submit" style="margin-top:10px">📤 ${t("sendHours")} (${drafts})</button>
    <div class="list">${week.length ? week.map(e => `<div class="item"><div class="grow"><div class="t">${a.fmtDate(a.entryDay(e))} · ${fmtN(a.entryHours(e), 2)} h</div><div class="s">${esc(e.jobName)}${e.start ? ` · ${a.fmtTime(e.start)}–${a.fmtTime(e.end)}` : ""}${e.lunch ? ` · −${e.lunch} min lunch` : ""}</div><span class="pill e-${e.status}">${t("st_e_" + e.status)}</span></div>${e.status === "draft" ? `<button class="x" data-wact="del" data-id="${esc(e.id)}">✕</button>` : ""}</div>`).join("") : `<p class="muted">${t("noHours")}</p>`}</div></div>
  ${jobs.length ? `<div class="card"><h2>✍️ ${t("manual")}</h2><label class="f">${t("job")}<select id="mJob" class="in">${jobOpts(C.w.lastJob)}</select></label>
    <div class="grid2"><label class="f">${t("date")}<input type="date" id="mDate" value="${a.todayStr()}"></label><label class="f">${t("hours")}<input id="mHours" type="number" inputmode="decimal" step="any" value="${wDayHours()}"></label></div>
    <button class="bigbtn full" data-wact="manual">${t("add")}</button><p class="muted small">${t("workerNote")}</p></div>` : ""}
  <button class="bigbtn ghost full" data-wact="unlink">${t("unlinkPhone")}</button>`;
};
document.addEventListener("click", e => {
  const b = e.target.closest("[data-wact]"); if (!b) return; e.preventDefault();
  const v = id => (document.getElementById(id) || {}).value || "";
  switch (b.dataset.wact) {
    case "join": if (v("jPin") !== v("jPin2")) { C.error = t("pinMismatch"); A().render(); return; } C.join(v("jCode").trim(), v("jPin")); break;
    case "cancelJoin": C.mode = "local"; C.error = ""; history.replaceState(null, "", location.pathname); A().render(); break;
    case "unlock": C.unlock(v("uPin")); break;
    case "unlink": C.unlink(); break;
    case "in": C.w.lastJob = v("wJob"); C.wClockIn(v("wJob")); break;
    case "out": C.wClockOut(); break;
    case "submit": C.wSubmit(); break;
    case "del": C.wDelete(b.dataset.id); break;
    case "manual": C.w.lastJob = v("mJob"); C.wManual(v("mJob"), v("mDate") || A().todayStr(), parseFloat(v("mHours"))); break;
  }
});
C.startJoin = () => { C.mode = "join"; C.error = ""; A().render(); };
C.init = init;
})();
