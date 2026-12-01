import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getDatabase, ref, onValue, get, set, push, remove, update, query, limitToLast, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
import { initializeAuth, browserSessionPersistence, inMemoryPersistence, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, updateProfile, sendPasswordResetEmail, sendEmailVerification } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

/* Refuse to run inside another site's frame (clickjacking) */
if (window.top !== window.self) { document.documentElement.textContent = ""; throw new Error("Framing is not allowed"); }

/* >>> Paste YOUR Firebase project config here <<< */
const cfg = { apiKey: "AIzaSyAzA0XPVzn7dZYYKbqjoWD4XoH2MEHxq_s", authDomain: "pos-system-b20e2.firebaseapp.com", databaseURL: "https://pos-system-b20e2-default-rtdb.firebaseio.com", projectId: "pos-system-b20e2", appId: "1:709615712934:web:2a06fe3e6aa1630fe69267" };
const SUPPORT_WA = ""; /* your support WhatsApp number with country code, e.g. 96170123456 (shown to shops when their subscription ends) */
const app = initializeApp(cfg), app2 = initializeApp(cfg, "sec"); /* app2: lets the owner create staff without being signed out */
const db = getDatabase(app), auth = initializeAuth(app, { persistence: [browserSessionPersistence, inMemoryPersistence] }), auth2 = initializeAuth(app2, { persistence: inMemoryPersistence }), $ = i => document.getElementById(i);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeSym = v => String(v ?? "$").replace(/[<>&"'`]/g, "").slice(0, 5) || "$";
const reqList = v => list(v).map(r => ({ ...r, items: Object.values(r.items && typeof r.items === "object" ? r.items : {}).filter(i => i && typeof i === "object").slice(0, 100) }));
const csvCell = v => { let t = String(v ?? ""); if (typeof v === "string" && /^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"` }; /* blocks spreadsheet formula injection */
const S = { reqKeys: new Set(), bill: null, audit: [], customers: [], ledger: {}, held: [], staff: [], set: { name: "My Shop", sym: "$", cur2: "", rate: 0, phone: "", address: "", taxId: "", footer: "Thank you!", low: 5, accept: true }, products: [], orders: [], expenses: [], requests: [], cart: [], disc: 0, cat: "All" };
let base = "", off = [], uid = "";
const m = n => S.set.sym + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const stk = p => { const n = Number(p.stock) || 0; return n <= 0 ? '<span class="badge" style="background:#fee2e2;color:#b91c1c">Out</span>' : n <= S.set.low ? `${n} <span class="badge" style="background:#fef3c7;color:#92400e">Low</span>` : n };
const m2 = n => S.set.cur2 && S.set.rate > 0 ? Math.round(n * S.set.rate).toLocaleString("en-US") + " " + esc(S.set.cur2) : "";
function toast(t, bad) { const x = $("toast"); x.textContent = t; x.style.background = bad ? "#b91c1c" : "#1d2433"; x.style.display = "block"; clearTimeout(toast.t); toast.t = setTimeout(() => x.style.display = "none", 3200) }
const err = x => x?.code === "auth/invalid-credential" ? "Incorrect email or password." : x?.code === "auth/email-already-in-use" ? "This email is already registered." : x?.code === "auth/too-many-requests" ? "Too many attempts. Try again later." : String(x?.code || "").includes("PERMISSION") ? (S.bill && !billOK() ? "Your subscription has expired. The shop is read-only until renewed." : "Access denied by database rules.") : x?.message || "Error";
const list = v => v ? Object.entries(v).map(([k, o]) => ({ k, ...o })) : [];
const watch = (p, cb) => off.push(onValue(ref(db, p), s => cb(s.val()), x => toast(err(x), true)));
const modal = h => { $("mBody").innerHTML = h; $("modal").classList.add("open") }; $("mClose").onclick = () => $("modal").classList.remove("open");

/* ---------- Customer menu mode ---------- */
const rawShop = new URLSearchParams(location.search).get("shop"), shopId = rawShop && /^[A-Za-z0-9_-]{1,128}$/.test(rawShop) ? rawShop : null;
if (shopId) {
  $("cust").classList.remove("hidden"); const cc = {}; let cp = [], cs = S.set;
  const draw = () => {
    $("cName").textContent = "🛍️ " + cs.name; $("cInfo").textContent = [cs.address, cs.phone].filter(Boolean).join(" · "); $("cSend").disabled = cs.accept === false;
    $("cGrid").innerHTML = cp.map(p => `<div class="card"><div class="em">${esc(p.emoji || "📦")}</div><b>${esc(p.name)}</b><div>${cs.sym}${Number(p.price).toFixed(2)}</div>
      <div class="q" style="justify-content:center;margin-top:6px"><button data-m="${esc(p.k)}">−</button><b>${cc[p.k] || 0}</b><button data-a="${esc(p.k)}" ${Number(p.stock) <= (cc[p.k] || 0) ? "disabled" : ""}>+</button></div></div>`).join("") || "<p class='mut'>No products yet.</p>";
    $("cGrid").querySelectorAll("[data-a]").forEach(b => b.onclick = () => { cc[b.dataset.a] = (cc[b.dataset.a] || 0) + 1; draw() });
    $("cGrid").querySelectorAll("[data-m]").forEach(b => b.onclick = () => { cc[b.dataset.m] = Math.max(0, (cc[b.dataset.m] || 0) - 1); draw() });
    const sel = cp.filter(p => cc[p.k] > 0); $("cCart").innerHTML = sel.length ? sel.map(p => `${esc(p.name)} × ${cc[p.k]}`).join("<br>") + `<h3>${cs.sym}${sel.reduce((s, p) => s + p.price * cc[p.k], 0).toFixed(2)}</h3>` : "Nothing selected."
  };
  onValue(ref(db, `publicMenu/${shopId}/settings`), s => { cs = { ...cs, ...(s.val() || {}) }; cs.sym = safeSym(cs.sym); draw() }, () => { });
  onValue(ref(db, `publicMenu/${shopId}/products`), s => { cp = list(s.val()).filter(p => Number(p.stock) > 0); draw() }, () => { });
  $("cSend").onclick = async () => {
    const items = cp.filter(p => cc[p.k] > 0).map(p => ({ id: p.k, name: p.name, qty: cc[p.k], price: Number(p.price) }));
    if (!items.length) return toast("Select at least one product.", true);
    try {
      await set(push(ref(db, `shops/${shopId}/requests`)), { customer: $("cWho").value.trim().slice(0, 60) || "Customer", note: $("cNote").value.trim().slice(0, 200), time: new Date().toISOString(), items });
      for (const k in cc) delete cc[k]; draw(); toast("Order sent. Thank you!")
    } catch (x) { toast(err(x), true) }
  };
}

/* ---------- Auth ---------- */
let signup = false, pendingName = null;
$("authToggle").onclick = ev => { ev.preventDefault(); signup = !signup; $("nameWrap").classList.toggle("hidden", !signup); $("authBtn").textContent = signup ? "Create shop" : "Sign in"; $("authTitle").textContent = signup ? "Create your shop" : "Welcome back"; $("authSub").textContent = signup ? "Set up your own private shop account in a minute." : "Sign in to continue to your dashboard."; $("authToggle").textContent = signup ? "I already have an account" : "Create a new shop account" };
$("authForm").onsubmit = async ev => {
  ev.preventDefault(); $("authErr").textContent = ""; $("authBtn").disabled = true;
  try {
    const e = $("email").value.trim(), p = $("pass").value;
    if (signup && (p.length < 8 || !/\p{L}/u.test(p) || !/\d/.test(p))) throw Error("Use at least 8 characters with letters and numbers.");
    if (signup) { pendingName = $("shopName").value.trim() || "My Shop"; await createUserWithEmailAndPassword(auth, e, p) }
    else await signInWithEmailAndPassword(auth, e, p)
  } catch (x) { $("authErr").textContent = err(x) } finally { $("authBtn").disabled = false }
};
$("logout").onclick = () => signOut(auth);
const setTheme = t => { document.documentElement.dataset.theme = t; try { localStorage.setItem("theme", t) } catch (_) { } $("themeBtn").textContent = t === "dark" ? "☀️" : "🌙" };
let th = "light"; try { th = localStorage.getItem("theme") || (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light") } catch (_) { }
setTheme(th); $("themeBtn").onclick = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
let me = { owner: true, perms: {}, name: "" };
const P = ["pos", "products", "sales", "expenses", "requests", "customers"], PL = { pos: "Make sales (POS)", products: "Manage products & stock", sales: "View sales & reports", expenses: "Manage expenses", requests: "Handle customer orders", customers: "Manage customers & debts" }, PS = { pos: "POS", products: "Products", sales: "Sales", expenses: "Expenses", requests: "Orders", customers: "Customers" };
const PRE = { cashier: ["pos"], stock: ["products"], accountant: ["sales", "expenses", "customers"], manager: P };
let F = {}; /* per-shop features set by the admin: billing/features. Modules default ON, add-ons default OFF */
const feat = k => F[k] !== false, addon = k => F[k] === true;
const can = k => me.owner || me.perms[k] === true, NAVP = { home: "sales", pos: "pos", customers: "customers", products: "products", orders: "sales", expenses: "expenses", requests: "requests" };
function applyNav() {
  document.querySelectorAll(".nav button").forEach(b => { const k = b.dataset.p; b.classList.toggle("hidden", k === "settings" ? !me.owner : (!can(NAVP[k]) || !feat(k))) });
  const cur = document.querySelector(".nav button.on");
  if (!cur || cur.classList.contains("hidden")) { const f = document.querySelector(".nav button:not(.hidden)"); if (f) f.click() }
}
onAuthStateChanged(auth, async u => {
  if (shopId) return; off.forEach(f => f()); off = [];
  $("auth").classList.toggle("hidden", !!u); $("app").classList.add("hidden"); if (!u) return;
  Object.assign(S, { bill: null, customers: [], ledger: {}, held: [], products: [], orders: [], expenses: [], requests: [], staff: [], cart: [], disc: 0 });
  const dn = u.displayName || "", isStaff = dn.startsWith("S:"); uid = isStaff ? dn.slice(2) : u.uid; base = `shops/${uid}`; me = { owner: !isStaff, perms: {}, name: "" };
  if (isStaff) {
    try {
      const st = (await get(ref(db, `${base}/staff/${u.uid}`))).val();
      if (!st || !st.active) { await signOut(auth); $("authErr").textContent = "Your access is disabled or removed. Contact the shop owner."; return }
      me.perms = st.perms || {}; me.name = st.name || ""
    } catch (x) { await signOut(auth); $("authErr").textContent = err(x); return }
  }
  $("uEmail").textContent = u.email + " · " + (isStaff ? (me.name || "Staff") : "Owner");
  if (me.owner) {
    try {
      const isNew = !(await get(ref(db, base + "/billing/trialStart"))).exists();
      if (isNew && !u.emailVerified) { try { await sendEmailVerification(u) } catch (_) { } try { localStorage.setItem("pendingShop", pendingName ?? "") } catch (_) { } await signOut(auth); $("authErr").textContent = "Verification link sent to your email. Open it, then sign in."; return }
      if (isNew) await set(ref(db, base + "/billing/trialStart"), serverTimestamp());
      if (isNew && pendingName === null) { try { pendingName = localStorage.getItem("pendingShop") || null; localStorage.removeItem("pendingShop") } catch (_) { } }
      if (pendingName !== null) { await set(ref(db, base + "/settings"), { name: pendingName, sym: "$", cur2: "", rate: 0 }); pendingName = null }
      if (!(await get(ref(db, `shopIndex/${uid}/created`))).exists()) await set(ref(db, `shopIndex/${uid}/created`), serverTimestamp())
    } catch (x) { toast(err(x), true) }
  }
  menuReady = false; F = {}; applyNav(); const showApp = () => $("app").classList.remove("hidden"); setTimeout(() => auth.currentUser && showApp(), 4000); const first = document.querySelector(".nav button:not(.hidden)"); if (first) first.click(); logA("Signed in", "");
  watch(base + "/billing", v => { S.bill = v || null; F = (v && v.features) || {}; applyNav(); showApp(); rBill(); syncMenu() });
  watch(base + "/settings", v => { S.set = { ...S.set, ...(v || {}) }; S.set.sym = safeSym(S.set.sym); if (me.owner && v) syncSettings(); $("topName").textContent = "🛍️ " + S.set.name; fillSet(); all(); if (me.owner && v) update(ref(db, "shopIndex/" + uid), { name: S.set.name, phone: S.set.phone || "", email: auth.currentUser?.email || "", lastSeen: Date.now() }).catch(() => { }) });
  watch(base + "/products", v => { S.products = list(v); menuReady = true; all(); syncMenu() });
  if (can("sales")) watch(base + "/orders", v => { S.orders = list(v).map(applyReturns); all() });
  if (can("expenses") || can("sales")) watch(base + "/expenses", v => { S.expenses = list(v); all() });
  if (can("requests")) { let first = true, seen = 0; watch(base + "/requests", v => { S.requests = reqList(v); rReq(); if (!first && S.requests.length > seen) { beep(); toast("🔔 New customer order!") } seen = S.requests.length; first = false }) }
  if (can("customers") || can("pos")) { watch(base + "/customers", v => { S.customers = list(v); rCust() }); watch(base + "/ledger", v => { S.ledger = v || {}; rCust() }) }
  if (can("products")) { watch(base + "/suppliers", v => { S.suppliers = list(v); rSup() }); off.push(onValue(query(ref(db, base + "/purchases"), limitToLast(80)), sn => { S.purchases = list(sn.val()); rSup() }, () => { })); off.push(onValue(query(ref(db, base + "/spayments"), limitToLast(80)), sn => { S.spay = list(sn.val()) }, () => { })) }
  if (me.owner || can("pos") || can("customers")) { watch(base + "/loyalty/config", v => { LOY = { on: !!(v && v.on), earn: Number(v && v.earn) || 0, value: Number(v && v.value) || 0, min: Number(v && v.min) || 0 }; $("lyBtn").classList.toggle("hidden", !me.owner); rCust() }); watch(base + "/points", v => { S.points = v || {}; all() }) }
  if (can("pos") || can("sales")) off.push(onValue(query(ref(db, base + "/shifts"), limitToLast(40)), sn => { S.shifts = list(sn.val()); S.myShift = S.shifts.find(x => x.status === "open" && x.by === (me.owner ? "Owner" : (me.name || "Staff"))) || null; shiftBtnUpd() }, () => { }));
  if (me.owner) { watch(base + "/payroll", v => { S.payroll = list(v); rStaff() }); watch(base + "/staff", v => { S.staff = list(v); rTeam(); rStaff() }); off.push(onValue(query(ref(db, base + "/audit"), limitToLast(150)), s => { S.audit = list(s.val()).reverse(); rAudit() }, x => toast(err(x), true))) }
});

/* ---------- Public customer menu: only safe fields are copied (never cost, barcode or tax number) ---------- */
let menuReady = false, menuTimer = 0;
function syncSettings() { const t = S.set; set(ref(db, `publicMenu/${uid}/settings`), { name: String(t.name || "My Shop").slice(0, 60), sym: safeSym(t.sym), address: String(t.address || "").slice(0, 120), phone: String(t.phone || "").slice(0, 30), accept: t.accept !== false }).catch(() => { }) }
function syncMenu() {
  clearTimeout(menuTimer); menuTimer = setTimeout(() => {
    if (!menuReady || !auth.currentUser || !(can("pos") || can("products")) || !S.bill || !billOK()) return;
    const o = {}; for (const p of S.products) if (typeof p.name === "string" && typeof p.price === "number") o[p.k] = { name: p.name, price: p.price, emoji: String(p.emoji || "📦").slice(0, 8), stock: Math.max(0, Math.min(99, Number(p.stock) || 0)) };
    set(ref(db, `publicMenu/${uid}/products`), o).catch(() => { })
  }, 500)
}

/* ---------- Navigation & settings ---------- */
document.querySelectorAll(".nav button").forEach(b => b.onclick = () => { document.querySelectorAll(".page").forEach(p => p.id.startsWith("p-") && p.classList.add("hidden")); $("p-" + b.dataset.p).classList.remove("hidden"); document.querySelectorAll(".nav button").forEach(x => x.classList.toggle("on", x === b)) });
function fillSet() { const t = S.set, v = (i, x) => $(i).value = x; v("sName", t.name); v("sPhone", t.phone || ""); v("sAddr", t.address || ""); v("sTax", t.taxId || ""); v("sFoot", t.footer || ""); v("sSym", t.sym); v("sCur2", t.cur2 || ""); v("sRate", t.rate || 0); v("sLow", t.low ?? 5); v("sAcc", t.accept === false ? "0" : "1"); v("sLink", location.origin + location.pathname + "?shop=" + uid); v("aEmail", auth.currentUser?.email || ""); v("aId", uid) }
document.querySelectorAll("input[readonly]").forEach(i => i.addEventListener("click", () => i.select()));
$("pwTog").onclick = () => { const p = $("pass"); p.type = p.type === "password" ? "text" : "password" };
document.querySelectorAll(".sv").forEach(b => b.onclick = async () => { try { await set(ref(db, base + "/settings"), { name: $("sName").value.trim() || "My Shop", phone: $("sPhone").value.trim(), address: $("sAddr").value.trim(), taxId: $("sTax").value.trim(), footer: $("sFoot").value.trim() || "Thank you!", sym: $("sSym").value.trim() || "$", cur2: $("sCur2").value.trim(), rate: Math.max(0, Number($("sRate").value) || 0), low: Math.max(0, parseInt($("sLow").value) || 0), accept: $("sAcc").value === "1" }); logA("Settings updated", ""); toast("Settings saved.") } catch (x) { toast(err(x), true) } });
document.querySelectorAll("#sTabs button").forEach(b => b.onclick = () => { document.querySelectorAll("#sTabs button").forEach(x => x.classList.toggle("on", x === b)); document.querySelectorAll("[data-sec]").forEach(p => p.classList.toggle("hidden", p.dataset.sec !== b.dataset.s)) });
$("aReset").onclick = async () => { try { await sendPasswordResetEmail(auth, auth.currentUser.email); toast("Password reset email sent.") } catch (x) { toast(err(x), true) } };
/* ----- Team & permissions ----- */
const boxes = (pre, pm) => P.map(k => `<label class="chk"><input type="checkbox" id="${pre}${k}" ${pm[k] ? "checked" : ""}> ${PL[k]}</label>`).join("");
const readBoxes = pre => Object.fromEntries(P.map(k => [k, $(pre + k).checked]));
$("tBoxes").innerHTML = boxes("t-", { pos: true });
$("tRole").onchange = () => { const v = PRE[$("tRole").value]; if (v) P.forEach(k => $("t-" + k).checked = v.includes(k)) };
$("tForm").onsubmit = async ev => {
  ev.preventDefault(); const name = $("tName").value.trim(), email = $("tEmail").value.trim(), pw = $("tPass").value, perms = readBoxes("t-");
  if (!P.some(k => perms[k])) return toast("Choose at least one permission.", true); $("tBtn").disabled = true;
  try {
    const c = await createUserWithEmailAndPassword(auth2, email, pw); await updateProfile(c.user, { displayName: "S:" + uid }); const sid = c.user.uid; await signOut(auth2);
    await set(ref(db, `${base}/staff/${sid}`), { name, email, active: true, perms, created: new Date().toISOString(), ...(Number($("tSal").value) > 0 ? { salary: Number($("tSal").value) } : {}), ...($("tJob").value.trim() ? { jobTitle: $("tJob").value.trim() } : {}), ...($("tPh").value.trim() ? { phone: $("tPh").value.trim() } : {}) }); ev.target.reset(); $("tBoxes").innerHTML = boxes("t-", { pos: true }); logA("Team member created", name + " (" + P.filter(k => perms[k]).map(k => PS[k]).join(", ") + ")"); toast("Team member created.")
  }
  catch (x) { toast(err(x), true) } finally { $("tBtn").disabled = false }
};
function rTeam() {
  const on = '<span class="badge" style="background:#dcfce7;color:#166534">Active</span>', offb = '<span class="badge" style="background:#fee2e2;color:#b91c1c">Disabled</span>';
  $("tTable").innerHTML = S.staff.map(x => `<tr><td><b>${esc(x.name)}</b><div class="mut">${esc(x.email)}</div></td><td>${P.filter(k => x.perms?.[k]).map(k => `<span class="badge">${PS[k]}</span>`).join(" ")}</td><td>${x.active ? on : offb}</td><td><button class="lt" data-pe="${esc(x.k)}">Permissions</button> <button class="lt" data-pt="${esc(x.k)}">${x.active ? "Disable" : "Enable"}</button> <button class="lt" data-pr="${esc(x.k)}">Reset password</button> <button class="red" data-px="${esc(x.k)}">Remove</button></td></tr>`).join("") || '<tr><td colspan="4" class="mut">No team members yet.</td></tr>';
  const g = k => S.staff.find(x => x.k === k), run = async f => { try { await f() } catch (x) { toast(err(x), true) } };
  $("tTable").querySelectorAll("[data-pe]").forEach(b => b.onclick = () => { const x = g(b.dataset.pe); modal(`<h3>Permissions: ${esc(x.name)}</h3>${boxes("e-", x.perms || {})}<button class="pri full" id="eSave">Save</button>`); $("eSave").onclick = () => run(async () => { const p = readBoxes("e-"); if (!P.some(k => p[k])) return toast("Choose at least one permission.", true); await set(ref(db, `${base}/staff/${x.k}/perms`), p); logA("Permissions changed", x.name); $("modal").classList.remove("open"); toast("Permissions updated.") }) });
  $("tTable").querySelectorAll("[data-pt]").forEach(b => b.onclick = () => { const x = g(b.dataset.pt); run(async () => { await set(ref(db, `${base}/staff/${x.k}/active`), !x.active); logA(x.active ? "Team member disabled" : "Team member enabled", x.name) }) });
  $("tTable").querySelectorAll("[data-pr]").forEach(b => b.onclick = () => run(async () => { await sendPasswordResetEmail(auth, g(b.dataset.pr).email); toast("Reset email sent.") }));
  $("tTable").querySelectorAll("[data-px]").forEach(b => b.onclick = () => { if (cf("Remove this team member? They will lose access.")) run(async () => { const x = g(b.dataset.px); await remove(ref(db, `${base}/staff/${b.dataset.px}`)); logA("Team member removed", x?.name || "") }) })
}
if (!shopId) $("auth").classList.remove("hidden");

/* ---------- POS ---------- */
$("search").oninput = debounce(() => { gridN = 60; rProducts() }, 140);
$("search").addEventListener("keydown", ev => { if (ev.key !== "Enter") return; let q = $("search").value.trim().toLowerCase(), n = 1; const mq = q.match(/^(\d{1,3})\s*[*x×]\s*(.+)$/); if (mq) { n = +mq[1]; q = mq[2].trim() } if (!q) return; let p = S.products.find(x => x.barcode && String(x.barcode).toLowerCase() === q); if (!p) { const a = S.products.filter(x => String(x.name).toLowerCase().includes(q)); if (a.length === 1) p = a[0] } if (p) { for (let k = 0; k < n; k++) add(p.k); $("search").value = ""; rProducts() } else toast("No single matching product.", true) });
addEventListener("keydown", ev => { if (shopId || $("app").classList.contains("hidden") || $("modal").classList.contains("open")) return; if (ev.key === "F2") { ev.preventDefault(); const b = document.querySelector('[data-p="pos"]:not(.hidden)'); if (b) { b.click(); $("search").focus() } } if (ev.key === "F9" && can("pos")) { ev.preventDefault(); $("checkBtn").click() } });
$("holdBtn").onclick = () => { if (!S.cart.length) return toast("Cart is empty.", true); S.held.push({ cart: S.cart, disc: S.disc, t: new Date(), reqs: [...S.reqKeys] }); S.cart = []; S.disc = 0; rCart(); rHeld(); toast("Sale put on hold.") };
function rHeld() { $("heldN").textContent = S.held.length ? `(${S.held.length})` : "" }
$("heldBtn").onclick = () => {
  if (!S.held.length) return toast("No held sales.", true); modal("<h3>Held sales</h3>" + S.held.map((h, i) => `<div class="row"><span>${esc(h.t.toLocaleTimeString())} · ${h.cart.reduce((a, x) => a + x.qty, 0)} items · ${m(h.cart.reduce((a, x) => a + x.price * x.qty, 0))}</span><button class="pri" data-rs="${i}">Resume</button></div>`).join(""));
  $("mBody").querySelectorAll("[data-rs]").forEach(b => b.onclick = () => { if (S.cart.length) return toast("Finish or hold the current sale first.", true); const h = S.held.splice(Number(b.dataset.rs), 1)[0]; S.cart = h.cart; S.disc = h.disc; S.reqKeys = new Set(h.reqs || []); rCart(); rHeld(); $("modal").classList.remove("open") })
};
function rCats() { const c = ["All", ...new Set(S.products.map(p => p.category).filter(Boolean))]; $("cats").innerHTML = c.map(x => `<button class="${S.cat === x ? "on" : ""}" data-c="${esc(x)}">${esc(x)}</button>`).join(""); $("cats").querySelectorAll("button").forEach(b => b.onclick = () => { S.cat = b.dataset.c; gridN = 60; rCats(); rProducts() }) }
const FAV = new Set((() => { try { return JSON.parse(localStorage.getItem("favs") || "[]") } catch (_) { return [] } })());
const saveFav = () => { try { localStorage.setItem("favs", JSON.stringify([...FAV].slice(-200))) } catch (_) { } };
function rProducts() {
  const q = $("search").value.toLowerCase(), a = S.products.filter(p => (S.cat === "All" || p.category === S.cat) && String(p.name).toLowerCase().includes(q)).sort((x, y) => FAV.has(y.k) - FAV.has(x.k));
  $("pGrid").innerHTML = a.slice(0, gridN).map(p => { const ic = S.cart.find(x => x.id === p.k), n = Number(p.stock) || 0; return `<div class="card" style="position:relative"><button type="button" data-fav="${esc(p.k)}" aria-label="Favorite" style="position:absolute;top:6px;inset-inline-end:6px;background:none;border:0;font-size:18px;cursor:pointer;padding:0;line-height:1">${FAV.has(p.k) ? "⭐" : "☆"}</button><span class="badge cb" data-cb="${esc(p.k)}" style="position:absolute;top:6px;inset-inline-start:6px;background:#dcfce7;color:#166534;display:${ic ? "inline-block" : "none"}">× ${ic ? ic.qty : ""}</span><div class="em">${esc(p.emoji || "📦")}</div><b>${esc(p.name)}</b><div>${m(p.price)}</div><small class="mut" style="${n > 0 && n <= S.set.low ? "color:var(--red)" : ""}">Stock: ${n}</small>${expTag(p)}<button class="pri full" data-add="${esc(p.k)}" ${Number(p.stock) > 0 ? "" : "disabled"}>Add</button></div>` }).join("") || "<p class='mut'>No products.</p>";
  $("pGrid").querySelectorAll("[data-add]").forEach(b => b.onclick = () => add(b.dataset.add));
  $("pGrid").querySelectorAll("[data-fav]").forEach(b => b.onclick = () => { FAV.has(b.dataset.fav) ? FAV.delete(b.dataset.fav) : FAV.add(b.dataset.fav); saveFav(); rProducts() });
  if (a.length > gridN) { const mo = document.createElement("div"); mo.style.cssText = "grid-column:1/-1;text-align:center;padding:10px"; mo.innerHTML = '<button class="lt"><span>Show more</span></button>'; $("pGrid").append(mo); mo.firstChild.onclick = () => { gridN += 60; rProducts() }; if ("IntersectionObserver" in window) new IntersectionObserver((es, ob) => { if (es[0].isIntersecting) { ob.disconnect(); gridN += 60; rProducts() } }, { rootMargin: "300px" }).observe(mo) }
  syncBadges()
}
function add(id) { const p = S.products.find(x => x.k === id); if (!p) return; const i = S.cart.find(x => x.id === id); if ((i ? i.qty : 0) + 1 > Number(p.stock)) return toast("Not enough stock.", true); i ? i.qty++ : S.cart.push({ id, name: p.name, price: Number(p.price), cost: Number(p.cost) || 0, qty: 1 }); rCart() }
const totals = () => { const s = S.cart.reduce((a, i) => a + i.price * i.qty, 0); return { s, t: Math.max(0, s - S.disc) } };
function rCart0() {
  if (!S.cart.length && S.reqKeys.size) { S.reqKeys.clear(); rReq() }
  const { s, t } = totals(); $("cart").innerHTML = S.cart.map(i => `<div class="row"><div><b>${esc(i.name)}</b><div class="mut">${m(i.price)} × ${i.qty}</div></div><div class="q"><button data-d="${esc(i.id)}">−</button><b>${i.qty}</b><button data-u="${esc(i.id)}">+</button></div></div>`).join("") || "<p class='mut'>Cart is empty.</p>";
  $("cart").querySelectorAll("[data-d]").forEach(b => b.onclick = () => { const i = S.cart.find(x => x.id === b.dataset.d); if (--i.qty <= 0) S.cart = S.cart.filter(x => x !== i); rCart() });
  $("cart").querySelectorAll("[data-u]").forEach(b => b.onclick = () => add(b.dataset.u));
  $("sub").textContent = m(s); $("dis").textContent = m(S.disc); $("gt").textContent = m(t); $("gt2").innerHTML = m2(t)
}
$("discBtn").onclick = () => { const v = Number(pq("Discount amount:", S.disc)); if (!Number.isFinite(v) || v < 0) return; S.disc = Math.min(v, totals().s); rCart() };
$("checkBtn").onclick = () => {
  if (!S.cart.length) return toast("Cart is empty.", true); const { t } = totals(); modal(`<h2>Confirm sale</h2><h1 id="ckT">${m(t)}</h1><p class="mut" id="ckT2">${m2(t)}</p><label>Payment</label><select id="pay"><option value="Cash">Cash</option><option value="Card">Card</option><option value="Split">Split (Cash + Card)</option><option value="Other">Other</option><option value="Credit">Credit (pay later)</option></select>${lyHTML()}<div id="credBox" class="hidden"><label>Customer</label><select id="cSel">${S.customers.map(c => `<option value="${esc(c.k)}">${esc(c.name)} — ${m(bal(c.k))}</option>`).join("")}<option value="__new">➕ New customer…</option></select><div id="newC" class="hidden"><label>Customer name</label><input id="ncName" maxlength="60"><label>Phone (with country code)</label><input id="ncPhone" maxlength="30"></div></div><div id="splitBox" class="hidden"><label>Paid by card</label><input id="cardIn" type="number" min="0" step="any"><div class="row"><span class="mut">Cash part</span><b id="cashPart">—</b></div></div><div id="cashBox"><label>Cash received (optional)</label><input id="rcv" type="number" min="0" step="any"><div class="row"><span class="mut">Change due</span><b id="chg">—</b></div></div><button class="grn full" id="ok">Confirm sale</button>`);
  const upd = () => { const ly0 = lyRed(), t0 = Math.max(0, totals().t - ly0.val), r = Number($("rcv").value); lyUi(ly0, t0); $("cashBox").classList.toggle("hidden", $("pay").value !== "Cash"); $("splitBox").classList.toggle("hidden", $("pay").value !== "Split"); { const cd = Math.min(Math.max(Number($("cardIn").value) || 0, 0), t0); $("cashPart").textContent = $("pay").value === "Split" && cd > 0 ? m(t0 - cd) : "—" } $("credBox").classList.toggle("hidden", $("pay").value !== "Credit"); $("newC").classList.toggle("hidden", $("cSel").value !== "__new"); $("chg").textContent = r > 0 ? (r >= t0 ? m(r - t0) : "Short by " + m(t0 - r)) : "—" }; $("rcv").oninput = $("cardIn").oninput = $("pay").onchange = $("cSel").onchange = upd; if ($("lySel")) $("lySel").onchange = $("lyUse").oninput = upd;
  $("ok").onclick = async () => {
    if (!NET) return toast("You are offline. Reconnect to complete the sale.", true);
    $("ok").disabled = true; try {
      const { s, t: tg } = totals(), ly = lyRed(), t = Math.max(0, tg - ly.val), u = {}; for (const i of S.cart) { const p = S.products.find(x => x.k === i.id); if (!p || Number(p.stock) < i.qty) throw Error("Insufficient stock: " + i.name); u[`${base}/products/${p.k}/stock`] = Number(p.stock) - i.qty }
      const k = push(ref(db, base + "/orders")).key, rid = "R-" + Date.now().toString().slice(-6), pm = $("pay").value, by = me.owner ? "Owner" : (me.name || "Staff"); let cid = "", cname = ""; const cardV = pm === "Split" ? Math.round((Number($("cardIn").value) || 0) * 100) / 100 : 0; if (pm === "Split" && !(cardV > 0 && cardV < t)) throw Error("Enter a card amount between 0 and the total.");
      if (pm === "Credit") {
        cid = $("cSel").value; if (cid === "__new") { cname = $("ncName").value.trim(); if (!cname) throw Error("Enter the customer name."); cid = push(ref(db, base + "/customers")).key; u[`${base}/customers/${cid}`] = { name: cname, phone: $("ncPhone").value.trim(), limit: 0, created: new Date().toISOString() } }
        else { const c = S.customers.find(x => x.k === cid); if (!c) throw Error("Choose a customer."); cname = c.name; if (Number(c.limit) > 0 && bal(cid) + t > Number(c.limit)) throw Error("Credit limit exceeded for " + cname) }
        u[`${base}/ledger/${cid}/${push(ref(db, `${base}/ledger/${cid}`)).key}`] = { type: "charge", amount: t, date: new Date().toISOString(), orderId: rid, by }
      }
      const lcid = pm === "Credit" ? cid : ly.cid, earnV = LOY.on && lcid ? Math.floor(t * LOY.earn) : 0; if (lcid && (earnV || ly.pts)) u[`${base}/points/${lcid}`] = Math.max(0, ptsOf(lcid) - ly.pts + earnV);
      u[`${base}/orders/${k}`] = { id: rid, date: new Date().toISOString(), items: S.cart.map(i => ({ ...i })), subtotal: s, discount: S.disc + ly.val, total: t, cost: S.cart.reduce((a, i) => a + i.cost * i.qty, 0), paymentMethod: pm, ...(pm === "Split" ? { cardPart: cardV, cashPart: Math.round((t - cardV) * 100) / 100 } : {}), ...(pm === "Credit" ? { customerId: cid, customerName: cname } : ly.cid ? { customerId: ly.cid, customerName: (S.customers.find(x => x.k === ly.cid) || {}).name || "" } : {}), ...(earnV ? { pts: earnV } : {}), ...(ly.pts ? { ptsUsed: ly.pts } : {}), by: me.owner ? "Owner" : (me.name || "Staff") };
      if (S.myShift) { const sh = S.myShift, sp = f => `${base}/shifts/${sh.k}/${f}`, rd = x => Math.round(x * 100) / 100, cp = pm === "Cash" ? t : pm === "Split" ? t - cardV : 0, cd = pm === "Card" ? t : pm === "Split" ? cardV : 0; u[sp("cashSales")] = rd((sh.cashSales || 0) + cp); u[sp("cardSales")] = rd((sh.cardSales || 0) + cd); u[sp("otherSales")] = rd((sh.otherSales || 0) + (pm === "Other" || pm === "Credit" ? t : 0)); u[sp("sales")] = (sh.sales || 0) + 1 }
      await update(ref(db), u); const rk = [...S.reqKeys]; S.reqKeys.clear(); rk.forEach(q => remove(ref(db, `${base}/requests/${q}`)).catch(() => { })); logA("Sale", rid + " · " + m(t) + " · " + pm); S.cart = []; S.disc = 0; rCart(); toast("Sale recorded."); const ord = u[`${base}/orders/${k}`]; modal('<h3 style="color:var(--grn)">✅ Sale completed</h3>' + invHTML(ord) + '<button class="pri full" id="prR">🖨️ Print invoice</button><button class="lt full" id="waR">💬 Share on WhatsApp</button><select id="paperSel" style="width:100%;margin-top:8px"><option value="80">Receipt 80 mm</option><option value="58">Receipt 58 mm</option><option value="a4">A4 page</option></select>'); $("prR").onclick = () => printR(ord); $("waR").onclick = () => shareWA(ord); initPaper()
    } catch (x) { toast(err(x), true); $("ok").disabled = false }
  }
};

/* ---------- Products ---------- */
$("pForm").onsubmit = async ev => {
  ev.preventDefault(); const n = $("pName").value.trim(), pr = Number($("pPrice").value), st = Number($("pStock").value); if (!n || !(pr > 0) || !Number.isInteger(st) || st < 0) return toast("Check product details.", true);
  try { await set(push(ref(db, base + "/products")), { name: n, price: pr, cost: Number($("pCost").value) || 0, stock: st, category: $("pCat").value.trim() || "General", emoji: $("pEmoji").value.trim() || "📦", barcode: $("pBar").value.trim(), ...($("pExp").value ? { expiry: $("pExp").value } : {}) }); ev.target.reset(); $("pStock").value = 0; $("pCost").value = 0; logA("Product added", n); toast("Product added.") } catch (x) { toast(err(x), true) }
};
function rPTable0() {
  $("pTable").innerHTML = S.products.slice(0, ptN).map(p => `<tr><td>${esc(p.emoji || "📦")} ${esc(p.name)}${p.barcode ? `<div class="mut" style="font-size:11px">▮ ${esc(p.barcode)}</div>` : ""}${expBadge(p)}</td><td>${esc(p.category)}</td><td>${m(p.price)}</td><td>${m(p.cost)}${Number(p.cost) > 0 && Number(p.price) > 0 ? `<div class="mut" style="font-size:11px">Margin <b style="color:${(p.price - p.cost) / p.price < .1 ? "var(--red)" : "inherit"}">${Math.round((p.price - p.cost) / p.price * 100)}%</b></div>` : ""}</td><td>${stk(p)} <button class="lt" data-st="${esc(p.k)}">Edit</button></td><td><button class="lt" data-ed="${esc(p.k)}">Edit</button> <button class="red" data-del="${esc(p.k)}">Delete</button></td></tr>`).join("") || '<tr><td colspan="6" class="mut">No products yet.</td></tr>';
  $("pTable").querySelectorAll("[data-st]").forEach(b => b.onclick = async () => { const v = pq("New stock quantity:"); if (v === null) return; const n = Number(v); if (!Number.isInteger(n) || n < 0) return toast("Invalid quantity.", true); try { await set(ref(db, `${base}/products/${b.dataset.st}/stock`), n); logA("Stock changed", (S.products.find(x => x.k === b.dataset.st)?.name || "") + " → " + n) } catch (x) { toast(err(x), true) } });
  $("pTable").querySelectorAll("[data-ed]").forEach(b => b.onclick = () => editProduct(b.dataset.ed));
  $("pTable").querySelectorAll("[data-del]").forEach(b => b.onclick = async () => { if (!cf("Delete this product?")) return; try { const pd = S.products.find(x => x.k === b.dataset.del); await remove(ref(db, `${base}/products/${b.dataset.del}`)); logA("Product deleted", pd?.name || ""); S.cart = S.cart.filter(i => i.id !== b.dataset.del); rCart() } catch (x) { toast(err(x), true) } })
}

/* ---------- Sales ---------- */
const dt = v => { const d = new Date(v); return isNaN(d) ? null : d };
function bounds() { const p = $("fP").value, n = new Date(), s = new Date(n.getFullYear(), n.getMonth(), n.getDate()); let f = null; if (p === "today") f = s; else if (p === "7" || p === "30") { f = new Date(s); f.setDate(f.getDate() - Number(p) + 1) } else if (p === "month") f = new Date(n.getFullYear(), n.getMonth(), 1); return f }
let shown = [];
function rOrders0() {
  const q = $("fQ").value.trim().toLowerCase(), pay = $("fPay").value, f = bounds();
  shown = S.orders.filter(o => { const d = dt(o.date); return (pay === "all" || o.paymentMethod === pay) && (!f || (d && d >= f)) && (!q || [o.id, ...(o.items || []).map(i => i.name)].join(" ").toLowerCase().includes(q)) }).sort((a, b) => (dt(b.date) || 0) - (dt(a.date) || 0));
  const ok = shown.filter(o => !o.voided), rev = ok.reduce((s, o) => s + Number(o.total || 0), 0), cost = ok.reduce((s, o) => s + Number(o.cost || 0), 0), ex = S.expenses.filter(x => { const d = dt(x.date); return !f || (d && d >= f) }).reduce((s, x) => s + Number(x.amount || 0), 0), pr = rev - cost - ex;
  const pm = {}; ok.forEach(o => addPay(pm, o)); const st = [["Net sales", m(rev)], ["Receipts", ok.length], ["Product cost", m(cost)], ["Expenses", m(ex)], ["Estimated profit", `<span style="color:${pr >= 0 ? "var(--grn)" : "var(--red)"}">${m(pr)}</span>`], ["Average receipt", m(ok.length ? rev / ok.length : 0)], ["Cash sales", m(pm.Cash || 0)], ["Card sales", m(pm.Card || 0)]];
  $("stats").innerHTML = st.map(([a, b]) => `<div class="stat"><small>${a}</small><b>${b}</b></div>`).join("");
  $("oTable").innerHTML = shown.slice(0, ordN).map(o => { const it = o.items || [], d = dt(o.date); return `<tr><td><b>${esc(o.id || o.k)}</b>${o.voided ? ' <span class="badge" style="background:#fee2e2;color:#b91c1c">VOIDED</span>' : ""}</td><td>${d ? esc(d.toLocaleString()) : "—"}</td><td>${it.map(i => esc(i.name) + " ×" + (Number(i.qty) || 0)).join(", ")}</td><td>${m(o.discount)}</td><td><b>${m(o.total)}</b></td><td><span class="badge">${esc(o.paymentMethod || "?")}</span></td><td><button class="lt" data-r="${esc(o.k)}">Details</button></td></tr>` }).join("") || '<tr><td colspan="7" class="mut">No sales match.</td></tr>';
  $("oTable").querySelectorAll("[data-r]").forEach(b => b.onclick = () => { const o = S.orders.find(x => x.k === b.dataset.r); modal(invHTML(o) + '<button class="pri full" id="prR">🖨️ Print invoice</button><button class="lt full" id="waR">💬 Share on WhatsApp</button><select id="paperSel" style="width:100%;margin-top:8px"><option value="80">Receipt 80 mm</option><option value="58">Receipt 58 mm</option><option value="a4">A4 page</option></select>' + (me.owner && !o.voided && (o.items || []).length ? '<button class="lt full" id="rtR">↩ Partial return</button>' : "") + (me.owner && !o.voided ? '<button class="red full" id="vdR">↩️ Void sale</button>' : "") + (o.voided ? '<p class="mut"><b>VOIDED</b></p>' : "")); $("prR").onclick = () => printR(o); $("waR").onclick = () => shareWA(o); initPaper(); if ($("vdR")) $("vdR").onclick = () => voidSale(o); if ($("rtR")) $("rtR").onclick = () => returnModal(o) })
}
["fQ", "fP", "fPay"].forEach(i => $(i).addEventListener(i === "fQ" ? "input" : "change", rOrders));
$("csv").onclick = () => {
  const r = [["Receipt", "Date", "Items", "Subtotal", "Discount", "Total", "Cost", "Payment", "Status", "Cash", "Card", "Served by"], ...shown.map(o => [o.id || o.k, o.date, (o.items || []).map(i => i.name + " x" + i.qty).join("; "), o.subtotal, o.discount, o.total, o.cost, o.paymentMethod, o.voided ? "VOIDED" : "OK", o.paymentMethod === "Split" ? o.cashPart : o.paymentMethod === "Cash" ? o.total : "", o.paymentMethod === "Split" ? o.cardPart : o.paymentMethod === "Card" ? o.total : "", o.by || ""])];
  const c = r.map(a => a.map(csvCell).join(",")).join("\r\n"), a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\uFEFF" + c], { type: "text/csv" })); a.download = "sales.csv"; a.click()
};

/* ---------- Expenses ---------- */
$("xForm").onsubmit = async ev => {
  ev.preventDefault(); const a = Number($("xAmt").value), t = $("xTitle").value.trim(); if (!t || !(a > 0)) return toast("Check the details.", true);
  try { await set(push(ref(db, base + "/expenses")), { category: $("xCat").value, title: t, amount: a, date: new Date().toISOString() }); ev.target.reset(); logA("Expense added", t + " · " + m(a)); toast("Expense saved.") } catch (x) { toast(err(x), true) }
};
function rExp() {
  $("xTable").innerHTML = [...S.expenses].sort((a, b) => (dt(b.date) || 0) - (dt(a.date) || 0)).map(x => `<tr><td>${esc(dt(x.date)?.toLocaleDateString() || "—")}</td><td>${esc(x.category)}</td><td>${esc(x.title)}</td><td>${m(x.amount)}</td><td><button class="red" data-x="${esc(x.k)}">Delete</button></td></tr>`).join("") || '<tr><td colspan="5" class="mut">No expenses.</td></tr>';
  $("xTable").querySelectorAll("[data-x]").forEach(b => b.onclick = async () => { if (cf("Delete this expense?")) try { const ex = S.expenses.find(x => x.k === b.dataset.x); await remove(ref(db, `${base}/expenses/${b.dataset.x}`)); logA("Expense deleted", ex ? ex.title + " · " + m(ex.amount) : "") } catch (x) { toast(err(x), true) } })
}

/* ---------- Customer orders ---------- */
function rReq() {
  $("reqN").textContent = S.requests.length ? `(${S.requests.length})` : "";
  $("rTable").innerHTML = [...S.requests].reverse().map(r => `<tr${S.reqKeys.has(r.k) ? ' style="background:rgba(22,163,74,.16)"' : ""}><td>${esc(r.customer)}</td><td>${esc(dt(r.time)?.toLocaleString() || "—")}</td><td>${(r.items || []).map(i => esc(i.name) + " ×" + (Number(i.qty) || 0)).join("; ")}</td><td>${esc(r.note || "—")}</td><td>${can("pos") ? (S.reqKeys.has(r.k) ? '<span class="badge" style="background:#dcfce7;color:#166534">✓ In cart</span>' : `<button class="pri" data-go="${esc(r.k)}">To cart</button>`) : ""} <button class="red" data-no="${esc(r.k)}">Delete</button></td></tr>`).join("") || '<tr><td colspan="5" class="mut">No incoming orders.</td></tr>';
  $("rTable").querySelectorAll("[data-go]").forEach(b => b.onclick = () => {
    const r = S.requests.find(x => x.k === b.dataset.go); if (S.reqKeys.has(r.k)) return toast("Order is already in the cart.", true);
    for (const it of r.items || []) {
      const p = S.products.find(x => x.k === it.id), q = Number(it.qty); if (!p) return toast("Product no longer exists: " + it.name, true); if (!Number.isInteger(q) || q <= 0 || q > 1000) return toast("Invalid quantity.", true);
      const c = S.cart.find(x => x.id === p.k); if ((c ? c.qty : 0) + q > Number(p.stock)) return toast("Not enough stock: " + p.name, true)
    }
    for (const it of r.items) { const p = S.products.find(x => x.k === it.id), c = S.cart.find(x => x.id === p.k); c ? c.qty += Number(it.qty) : S.cart.push({ id: p.k, name: p.name, price: Number(p.price), cost: Number(p.cost) || 0, qty: Number(it.qty) }) }
    S.reqKeys.add(r.k); rReq(); rCart(); document.querySelector('[data-p="pos"]').click(); toast("Order added to cart (current prices applied).")
  });
  $("rTable").querySelectorAll("[data-no]").forEach(b => b.onclick = async () => { if (cf("Delete this order?")) try { await remove(ref(db, `${base}/requests/${b.dataset.no}`)) } catch (x) { toast(err(x), true) } })
}

const INV_CSS = '.inv{font:12px/1.45 system-ui,Arial,sans-serif;color:#000;background:#fff;width:72mm;max-width:100%;margin:0 auto;padding:10px 8px;border-radius:6px;box-shadow:0 0 0 1px #e2e8f0}.inv .hd{text-align:center;border-bottom:1px dashed #000;padding-bottom:8px;margin-bottom:6px}.inv h2{margin:0 0 2px;font-size:17px}.inv .ti{text-align:center;margin:6px 0}.inv .ti b{font-size:14px;letter-spacing:.12em}.inv .mt{border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px}.inv table{width:100%;border-collapse:collapse;min-width:0;margin:4px 0}.inv th{padding:3px 2px;font-size:11px;text-align:start;border-bottom:1px solid #000}.inv td{padding:4px 2px;border-bottom:1px dotted #999;vertical-align:top}.inv .u{color:#555;font-size:10px}.inv .n{text-align:end!important;white-space:nowrap}.inv .s{display:flex;justify-content:space-between;gap:8px;padding:2px 0}.inv .g{border-top:2px solid #000;border-bottom:2px solid #000;font-size:15px;font-weight:800;padding:5px 0;margin:6px 0}.inv .ft{text-align:center;margin-top:10px;padding-top:6px;border-top:1px dashed #000;font-size:11px}@media print{.inv{box-shadow:none;padding:0;border-radius:0}}';
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: INV_CSS }));
function invHTML(o) {
  const rt = o.returned || 0, net = o.total; if (o.orig) o = { ...o, ...o.orig };
  const t = S.set, it = o.items || [], d = dt(o.date), n = it.reduce((a, i) => a + (Number(i.qty) || 0), 0), sub = Number(o.subtotal ?? it.reduce((a, i) => a + Number(i.price || 0) * Number(i.qty || 0), 0)), eq = m2(Number(o.total)), L = (a, b) => `<div class="s"><span>${a}</span><span>${b}</span></div>`;
  return `<div class="inv"><div class="hd"><h2>${esc(t.name)}</h2>${t.address ? `<div>${esc(t.address)}</div>` : ""}${t.phone ? `<div>${esc(t.phone)}</div>` : ""}${t.taxId ? `<div>Tax ID: ${esc(t.taxId)}</div>` : ""}</div>
<div class="ti"><b>INVOICE</b><div>${esc(o.id || o.k)}</div></div>
<div class="mt">${L("Date &amp; time", esc(d ? d.toLocaleString() : "—"))}${L("Served by", esc(o.by || "—"))}${o.customerName ? L("Customer", esc(o.customerName)) : ""}${L("Payment", esc(o.paymentMethod === "Split" ? (LANG === "ar" ? "نقداً " : "Cash ") + m(o.cashPart) + " + " + (LANG === "ar" ? "بطاقة " : "Card ") + m(o.cardPart) : (o.paymentMethod || "—")))}</div>
<table><thead><tr><th>Item</th><th class="n">Qty</th><th class="n">Amount</th></tr></thead><tbody>${it.map(i => `<tr><td>${esc(i.name)}<div class="u">${m(i.price)}</div></td><td class="n">${Number(i.qty) || 0}</td><td class="n">${m(Number(i.price || 0) * Number(i.qty || 0))}</td></tr>`).join("") || '<tr><td colspan="3">No item details saved.</td></tr>'}</tbody></table>
${L("Total items", n)}${L("Subtotal", m(sub))}${Number(o.discount) > 0 ? L("Discount", "− " + m(o.discount)) : ""}<div class="s g"><span>TOTAL</span><span>${m(o.total)}</span></div>${rt ? L("Returned", "− " + m(rt)) + L("Net total", m(net)) : ""}${o.pts ? L("Points earned", o.pts) : ""}${o.ptsUsed ? L("Points redeemed", o.ptsUsed) : ""}${eq ? L("Equivalent", eq) : ""}<div class="ft">${esc(t.footer || "Thank you!")}</div></div>`
}
function addPay(pay, o) { if (o.paymentMethod === "Split") { pay.Cash = (pay.Cash || 0) + Number(o.cashPart || 0); pay.Card = (pay.Card || 0) + Number(o.cardPart || 0) } else { const k = o.paymentMethod || "?"; pay[k] = (pay[k] || 0) + Number(o.total || 0) } }
function shareWA(o) {
  const c = S.customers.find(x => x.k === o.customerId), ph = String(c?.phone || "").replace(/\D/g, ""), ar = LANG === "ar";
  const txt = [`*${S.set.name}*`, o.id || "", ...(o.items || []).map(i => `${i.name} × ${Number(i.qty) || 0} — ${m(Number(i.price || 0) * Number(i.qty || 0))}`), `*${ar ? "الإجمالي" : "Total"}: ${m(o.total)}*`, S.set.footer || "Thank you!"].join("\n");
  window.open(`https://wa.me/${ph}?text=${encodeURIComponent(txt)}`, "_blank", "noopener")
}
function printR(o) {
  const w = window.open("", "_blank", "width=720,height=900"); if (!w) return toast("Allow pop-ups to print.", true);
  wr(w, `<html><head><title>Invoice ${esc(o.id || "")}</title><style>${INV_CSS}${paperCSS()}</style></head><body>${invHTML(o)}</body></html>`); w.document.close()
}
function beep() { try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.setValueAtTime(.15, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .6); o.start(); o.stop(c.currentTime + .6) } catch (_) { } }
function editProduct(k) {
  const p = S.products.find(x => x.k === k); if (!p) return;
  modal(`<h3>Edit product</h3><div class="fg"><div><label>Name</label><input id="eN" maxlength="100" value="${esc(p.name)}"></div><div><label>Emoji</label><input id="eE" maxlength="8" value="${esc(p.emoji || "")}"></div><div><label>Price</label><input id="eP" type="number" min=".01" step=".01" value="${Number(p.price) || 0}"></div><div><label>Cost</label><input id="eC" type="number" min="0" step=".01" value="${Number(p.cost) || 0}"></div><div><label>Category</label><input id="eK" maxlength="60" value="${esc(p.category || "")}"></div><div><label>Barcode</label><input id="eB" maxlength="40" value="${esc(p.barcode || "")}"></div><div><label>Expiry date (optional)</label><input id="eX" type="date" value="${esc(p.expiry || "")}"></div></div><button class="pri full" id="eOk">Save changes</button>`);
  $("eOk").onclick = async () => {
    const n = $("eN").value.trim(), pr = Number($("eP").value), c = Number($("eC").value) || 0; if (!n || !(pr > 0) || c < 0) return toast("Check product details.", true);
    try { await update(ref(db, `${base}/products/${k}`), { name: n, price: pr, cost: c, category: $("eK").value.trim() || "General", emoji: $("eE").value.trim() || "📦", barcode: $("eB").value.trim(), expiry: $("eX").value || null }); $("modal").classList.remove("open"); logA("Product edited", n + " · " + m(pr)); toast("Product updated.") } catch (x) { toast(err(x), true) }
  }
}
const dayK = d => d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate();
function rHome() {
  if (!can("sales")) return; const now = new Date(), today = dayK(now), mo = now.getMonth(), yr = now.getFullYear(), O = S.orders.filter(o => !o.voided).map(o => ({ o, d: dt(o.date) })).filter(x => x.d), sum = a => a.reduce((t, x) => t + Number(x.o.total || 0), 0);
  const tod = O.filter(x => dayK(x.d) === today), mon = O.filter(x => x.d.getMonth() === mo && x.d.getFullYear() === yr);
  const days = [...Array(7)].map((_, i) => { const d = new Date(yr, mo, now.getDate() - 6 + i); return { d, v: sum(O.filter(x => dayK(x.d) === dayK(d))) } }), mx = Math.max(1, ...days.map(x => x.v));
  const chart = `<svg viewBox="0 0 420 170" width="100%" role="img" aria-label="Sales, last 7 days"><defs><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#06b6d4"/><stop offset="1" stop-color="#2563eb"/></linearGradient></defs>${days.map((x, i) => { const ht = Math.round(x.v / mx * 115), X = 14 + i * 58; return `<rect x="${X}" y="${140 - ht}" width="40" height="${Math.max(ht, 2)}" rx="7" fill="url(#hg)"/><text x="${X + 20}" y="${134 - ht}" text-anchor="middle" font-size="10" fill="currentColor">${x.v ? Math.round(x.v) : ""}</text><text x="${X + 20}" y="158" text-anchor="middle" font-size="11" fill="#94a3b8">${esc(x.d.toLocaleDateString(undefined, { weekday: "short" }))}</text>` }).join("")}</svg>`;
  const since = new Date(yr, mo, now.getDate() - 29), tp = {}; O.filter(x => x.d >= since).forEach(x => (x.o.items || []).forEach(i => { const t = tp[i.name] || (tp[i.name] = { q: 0 }); t.q += Number(i.qty) || 0 }));
  const top = Object.entries(tp).sort((a, b) => b[1].q - a[1].q).slice(0, 5), tm = Math.max(1, ...top.map(x => x[1].q)), pay = {}; mon.forEach(x => addPay(pay, x.o));
  const low = S.products.filter(p => Number(p.stock) <= S.set.low).sort((a, b) => a.stock - b.stock).slice(0, 6), exM = S.expenses.filter(e => { const d = dt(e.date); return d && d.getMonth() === mo && d.getFullYear() === yr }).reduce((t, e) => t + Number(e.amount || 0), 0), costM = mon.reduce((t, x) => t + Number(x.o.cost || 0), 0), prof = sum(mon) - costM - exM, hr = now.getHours();
  const yd = new Date(yr, mo, now.getDate() - 1), ys = sum(O.filter(x => dayK(x.d) === dayK(yd))), dl = ys > 0 ? Math.round((sum(tod) - ys) / ys * 100) : null, hrs = Array(24).fill(0), pr = {};
  O.filter(x => x.d >= since).forEach(x => { hrs[x.d.getHours()] += Number(x.o.total || 0); (x.o.items || []).forEach(i => { pr[i.name] = (pr[i.name] || 0) + (Number(i.price || 0) - Number(i.cost || 0)) * (Number(i.qty) || 0) }) });
  const hm = Math.max(1, ...hrs), best = Object.entries(pr).sort((a, b) => b[1] - a[1]).slice(0, 5), bm = Math.max(1, ...best.map(x => x[1]));
  const hch = `<svg viewBox="0 0 420 110" width="100%" role="img" aria-label="Sales by hour">${hrs.map((v, h) => { const ht = Math.round(v / hm * 70); return `<rect x="${6 + h * 17}" y="${80 - ht}" width="13" height="${Math.max(ht, 2)}" rx="3" fill="${v === hm && v > 0 ? "#2563eb" : "#93c5fd"}"/>${h % 3 === 0 ? `<text x="${12 + h * 17}" y="98" text-anchor="middle" font-size="10" fill="#94a3b8">${h}</text>` : ""}` }).join("")}</svg>`;
  $("homeBody").innerHTML = `<div class="hello"><div><h2>${hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening"}${me.name ? ", " + esc(me.name) : ""} 👋</h2><p class="mut">Here is how ${esc(S.set.name)} is doing.</p></div><button class="lt" id="zRep">🖨️ Print today's report</button></div>
${rCheck()}<div class="stats">${[["Today's sales", m(sum(tod)) + (dl === null ? "" : ` <span style="font-size:12px;font-weight:600;color:${dl >= 0 ? "var(--grn)" : "var(--red)"}">${dl >= 0 ? "▲" : "▼"} ${Math.abs(dl)}% <span>vs yesterday</span></span>`)], ["Today's receipts", tod.length], ["This month", m(sum(mon))], ...(can("products") ? [["Inventory value (cost)", m(S.products.reduce((t, p) => t + Math.max(0, Number(p.stock) || 0) * (Number(p.cost) || 0), 0))]] : []), ...(can("customers") ? [["Customer debts", m(S.customers.reduce((t, c) => t + Math.max(0, bal(c.k)), 0))]] : []), ["Month profit (est.)", `<span style="color:${prof >= 0 ? "var(--grn)" : "var(--red)"}">${m(prof)}</span>`]].map(([a, b]) => `<div class="stat"><small>${a}</small><b>${b}</b></div>`).join("")}</div>
<div class="two"><div class="panel"><h3>Last 7 days</h3>${chart}</div><div class="panel"><h3>Top sellers · 30 days</h3>${top.map(([n, t]) => `<div class="bar2"><div class="row"><span>${esc(n)}</span><b>${t.q}</b></div><div class="trk"><i style="width:${Math.round(t.q / tm * 100)}%"></i></div></div>`).join("") || '<p class="mut">No sales yet.</p>'}</div></div>
<div class="two"><div class="panel"><h3>Payments · this month</h3>${Object.entries(pay).map(([k, v]) => `<div class="row"><span class="badge">${esc(k)}</span><b>${m(v)}</b></div>`).join("") || '<p class="mut">No sales yet.</p>'}</div><div class="panel"><h3>⚠️ Stock alerts</h3>${low.map(p => `<div class="row"><span>${esc(p.emoji || "📦")} ${esc(p.name)}</span><span>${stk(p)}</span></div>`).join("") || '<p class="mut">Everything is well stocked 🎉</p>'}</div></div>
<div class="two"><div class="panel"><h3>Busiest hours · 30 days</h3>${hch}</div><div class="panel"><h3>Most profitable · 30 days</h3>${best.map(([n, v]) => `<div class="bar2"><div class="row"><span>${esc(n)}</span><b>${m(v)}</b></div><div class="trk"><i style="width:${Math.max(0, Math.round(v / bm * 100))}%"></i></div></div>`).join("") || '<p class="mut">No sales yet.</p>'}</div></div>${(() => { const ex = S.products.filter(p => p.expiry && Number(p.stock) > 0).map(p => ({ p, d: expDays(p) })).filter(x => x.d <= 30).sort((a, b) => a.d - b.d); return ex.length ? `<div class="panel"><h3>Expiring soon</h3>${ex.slice(0, 8).map(({ p, d }) => `<div class="row"><span>${esc(p.name)} <small class="mut">× ${Number(p.stock)}</small></span><b style="color:${d < 0 ? "var(--red)" : "#b45309"}">${expLabel(d)}</b></div>`).join("")}</div>` : "" })()}`;
  $("zRep").onclick = () => printZ(tod); $("homeBody").querySelectorAll("[data-go]").forEach(b => b.onclick = () => document.querySelector(`[data-p="${b.dataset.go}"]`).click())
}
function printZ(tod) {
  const w = window.open("", "_blank", "width=720,height=900"); if (!w) return toast("Allow pop-ups to print.", true); const pay = {}, it = {}, sm = f => tod.reduce((t, x) => t + Number(f(x.o) || 0), 0);
  tod.forEach(x => { addPay(pay, x.o); (x.o.items || []).forEach(i => { const t = it[i.name] || (it[i.name] = { q: 0, v: 0 }); t.q += Number(i.qty) || 0; t.v += (Number(i.price) || 0) * (Number(i.qty) || 0) }) });
  const ex = S.expenses.filter(e => { const d = dt(e.date); return d && dayK(d) === dayK(new Date()) }).reduce((t, e) => t + Number(e.amount || 0), 0);
  wr(w, `<html><head><title>Daily report</title><style>${INV_CSS}${paperCSS()}</style></head><body><div class="inv"><div class="hd"><div><h2>${esc(S.set.name)}</h2><div>${esc(new Date().toLocaleDateString())}</div></div><div class="ti"><b>DAILY REPORT</b></div></div><div class="s"><span>Receipts</span><span>${tod.length}</span></div><div class="s"><span>Discounts given</span><span>${m(sm(o => o.discount))}</span></div><div class="s"><span>Expenses today</span><span>${m(ex)}</span></div>${Object.entries(pay).map(([k, v]) => `<div class="s"><span>${esc(k)}</span><span>${m(v)}</span></div>`).join("")}<div class="s g"><span>NET SALES</span><span>${m(sm(o => o.total))}</span></div><table><thead><tr><th>Item</th><th class="n">Qty</th><th class="n">Amount</th></tr></thead><tbody>${Object.entries(it).map(([n, t]) => `<tr><td>${esc(n)}</td><td class="n">${t.q}</td><td class="n">${m(t.v)}</td></tr>`).join("")}</tbody></table><div class="ft">Printed ${esc(new Date().toLocaleString())}</div></div></body></html>`); w.document.close()
}
function all0() { rHome(); rCust(); rCats(); rProducts(); rCart(); rPTable(); rOrders(); rExp(); rReq() }

/* ---------- Customers & credit ledger ---------- */
const bal = cid => Object.values(S.ledger[cid] || {}).reduce((t, e) => t + (e.type === "payment" || e.type === "void" ? -1 : 1) * Number(e.amount || 0), 0);
$("cForm").onsubmit = async ev => { ev.preventDefault(); const n = $("cuName").value.trim(); if (!n) return; try { await set(push(ref(db, base + "/customers")), { name: n, phone: $("cuPhone").value.trim(), limit: Math.max(0, Number($("cuLim").value) || 0), created: new Date().toISOString() }); ev.target.reset(); $("cuLim").value = 0; toast("Customer added.") } catch (x) { toast(err(x), true) } };
$("cuSearch").oninput = () => rCust();
function statHTML(c) {
  let run = 0; const E = Object.values(S.ledger[c.k] || {}).sort((a, b) => (dt(a.date) || 0) - (dt(b.date) || 0));
  const rows = E.map(e => { const dr = e.type === "charge" ? Number(e.amount) : 0, cr = e.type !== "charge" ? Number(e.amount) : 0, d = dt(e.date); run += dr - cr; return `<tr><td>${esc(d ? d.toLocaleDateString() : "—")}</td><td>${e.type === "charge" ? "Sale " + esc(e.orderId || "") : e.type === "void" ? "Sale voided " + esc(e.orderId || "") : "Payment received" + (e.note ? " · " + esc(e.note) : "")}</td><td class="n">${dr ? m(dr) : ""}</td><td class="n">${cr ? m(cr) : ""}</td><td class="n">${m(run)}</td></tr>` }).join("");
  return `<div class="inv"><div class="hd"><div><h2>${esc(S.set.name)}</h2><div>${esc(S.set.phone || "")}</div></div><div class="ti"><b>STATEMENT</b><div>${esc(new Date().toLocaleDateString())}</div></div></div><div class="mt"><div><small>Customer</small>${esc(c.name)}</div><div><small>Phone</small>${esc(c.phone || "—")}</div></div><table><thead><tr><th>Date</th><th>Description</th><th class="n">Charges</th><th class="n">Payments</th><th class="n">Balance</th></tr></thead><tbody>${rows || '<tr><td colspan="5">No activity yet.</td></tr>'}</tbody></table><div class="s g"><span>BALANCE OWED</span><span>${m(run)}</span></div></div>`
}
function rCust0() {
  const q = $("cuSearch").value.trim().toLowerCase(), L = S.customers.map(c => ({ c, b: bal(c.k) })), owing = L.filter(x => x.b > .005);
  $("cStats").innerHTML = [["Total owed to you", m(owing.reduce((t, x) => t + x.b, 0))], ["Customers owing", owing.length], ["Customers", S.customers.length]].map(([a, b]) => `<div class="stat"><small>${a}</small><b>${b}</b></div>`).join("");
  $("cuTable").innerHTML = L.filter(x => !q || (x.c.name + " " + (x.c.phone || "")).toLowerCase().includes(q)).sort((a, b) => b.b - a.b).slice(0, cuN).map(({ c, b }) => `<tr><td><b>${esc(c.name)}</b>${LOY.on ? ` <span class="badge">⭐ ${ptsOf(c.k)}</span>` : ""}</td><td>${esc(c.phone || "—")}</td><td><b style="color:${b > .005 ? "var(--red)" : "var(--grn)"}">${m(b)}</b></td><td>${Number(c.limit) > 0 ? m(c.limit) : "—"}</td><td><button class="grn" data-cp="${esc(c.k)}">💵 Receive payment</button> <button class="lt" data-cs="${esc(c.k)}">Statement</button> ${me.owner && LOY.on ? `<button class="lt" data-cy="${esc(c.k)}">⭐ Points</button> ` : ""}<button class="lt" data-ce="${esc(c.k)}">Edit</button>${c.phone && b > .005 ? ` <button class="lt" data-cw="${esc(c.k)}">💬 Remind</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="5" class="mut">No customers yet.</td></tr>';
  const g = k => S.customers.find(x => x.k === k), T = $("cuTable");
  T.querySelectorAll("[data-cp]").forEach(b => b.onclick = () => {
    const c = g(b.dataset.cp), x = bal(c.k); modal(`<h3>Receive payment · ${esc(c.name)}</h3><p class="mut">Balance: ${m(x)}</p><label>Amount</label><input id="pyA" type="number" min=".01" step="any" value="${x > 0 ? x.toFixed(2) : ""}"><label>Note (optional)</label><input id="pyN" maxlength="80"><button class="grn full" id="pyOk">Save payment</button>`);
    $("pyOk").onclick = async () => { const a = Number($("pyA").value); if (!(a > 0)) return toast("Check the details.", true); try { await set(push(ref(db, `${base}/ledger/${c.k}`)), { type: "payment", amount: a, date: new Date().toISOString(), note: $("pyN").value.trim(), by: me.owner ? "Owner" : (me.name || "Staff") }); $("modal").classList.remove("open"); logA("Payment received", c.name + " · " + m(a)); toast("Payment recorded.") } catch (e) { toast(err(e), true) } }
  });
  T.querySelectorAll("[data-cs]").forEach(b => b.onclick = () => { const c = g(b.dataset.cs); modal(statHTML(c) + '<button class="pri full" id="stP">🖨️ Print statement</button>'); $("stP").onclick = () => { const w = window.open("", "_blank", "width=720,height=900"); if (!w) return toast("Allow pop-ups to print.", true); wr(w, `<html><head><title>Statement</title><style>${INV_CSS}${paperCSS()}</style></head><body>${statHTML(c)}</body></html>`); w.document.close() } });
  T.querySelectorAll("[data-ce]").forEach(b => b.onclick = () => {
    const c = g(b.dataset.ce); modal(`<h3>Edit customer</h3><label>Name</label><input id="eCn" maxlength="60" value="${esc(c.name)}"><label>Phone (with country code)</label><input id="eCp" maxlength="30" value="${esc(c.phone || "")}"><label>Credit limit (0 = no limit)</label><input id="eCl" type="number" min="0" step="any" value="${Number(c.limit) || 0}"><button class="pri full" id="eCo">Save changes</button>${me.owner ? '<button class="red full" id="eCd">Delete customer</button>' : ""}`);
    $("eCo").onclick = async () => { const n = $("eCn").value.trim(); if (!n) return toast("Check the details.", true); try { await update(ref(db, `${base}/customers/${c.k}`), { name: n, phone: $("eCp").value.trim(), limit: Math.max(0, Number($("eCl").value) || 0) }); $("modal").classList.remove("open"); toast("Customer updated.") } catch (e) { toast(err(e), true) } };
    if ($("eCd")) $("eCd").onclick = async () => { if (!cf("Delete this customer and their history?")) return; try { await update(ref(db), { [`${base}/customers/${c.k}`]: null, [`${base}/ledger/${c.k}`]: null }); $("modal").classList.remove("open"); toast("Customer deleted.") } catch (e) { toast(err(e), true) } }
  });
  T.querySelectorAll("[data-cw]").forEach(b => b.onclick = () => {
    const c = g(b.dataset.cw), x = m(bal(c.k)), msg = LANG === "ar" ? `مرحباً ${c.name}، نذكّرك بأن رصيدك المستحق لدى ${S.set.name} هو ${x}. شكراً لك.` : `Hello ${c.name}, a friendly reminder that your balance at ${S.set.name} is ${x}. Thank you!`;
    const ph = String(c.phone).replace(/\D/g, "").replace(/^00/, ""); window.open("https://wa.me/" + ph + "?text=" + encodeURIComponent(msg), "_blank", "noopener")
  })
}

/* ---------- Activity log, backup, install ---------- */
function logA(action, detail) { if (!base || !auth.currentUser) return; set(push(ref(db, base + "/audit")), { action, detail: String(detail || "").slice(0, 200), by: me.owner ? "Owner" : (me.name || "Staff"), uid: auth.currentUser.uid, date: new Date().toISOString() }).catch(() => { }) }
function rAudit() { $("lTable").innerHTML = S.audit.map(a => `<tr><td>${esc(dt(a.date)?.toLocaleString() || "—")}</td><td>${esc(a.by)}</td><td><b>${esc(a.action)}</b></td><td>${esc(a.detail || "")}</td></tr>`).join("") || '<tr><td colspan="4" class="mut">No activity recorded yet.</td></tr>' }
$("aBackup").onclick = async () => { try { const v = (await get(ref(db, base))).val() || {}, a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ exported: new Date().toISOString(), shop: uid, data: v }, null, 1)], { type: "application/json" })); a.download = "shop-backup-" + new Date().toISOString().slice(0, 10) + ".json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); logA("Backup downloaded", ""); toast("Backup downloaded.") } catch (x) { toast(err(x), true) } };
if (location.hash === "#signup" && !signup) $("authToggle").click();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => { });

/* ---------- Subscription banner, getting started, CSV import ---------- */
const billOK = () => { const b = S.bill || {}; return b.suspended !== true && (Number(b.paidUntil) > Date.now() || Number(b.trialStart) + 12096e5 > Date.now()) };
function rBill() {
  const el = $("billBar"), b = S.bill; if (!b) { el.className = "hidden"; return }
  const paid = Number(b.paidUntil) || 0, te = Number(b.trialStart) + 12096e5 || 0, end = Math.max(paid, te), days = Math.ceil((end - Date.now()) / 864e5), trial = !(paid > Date.now()) && te > Date.now(); let c = "", msg = "";
  if (b.suspended === true) { c = "bad"; msg = "🔒 This account is suspended. Contact support." }
  else if (end <= Date.now()) { c = "bad"; msg = "🔒 Subscription expired — the shop is read-only. You can still view and download your data. Contact us to renew." }
  else if (trial) { c = "info"; msg = `🎁 Free trial: ${days} day${days === 1 ? "" : "s"} left` }
  else if (days <= 7) { c = "warn"; msg = `⏰ Your subscription ends in ${days} day${days === 1 ? "" : "s"}` }
  if (!msg) { el.className = "hidden"; return }
  el.className = "bb-" + c; el.innerHTML = `<span>${msg}</span>${SUPPORT_WA && c !== "info" ? `<a class="lt" target="_blank" rel="noopener" href="https://wa.me/${SUPPORT_WA}?text=${encodeURIComponent("ShopPOS: " + S.set.name)}">💬 Contact us</a>` : ""}`
}
function rCheck() {
  if (!me.owner) return ""; const st = [["Complete your shop profile", !!(S.set.phone || S.set.address), "settings"], ["Add or import your products", S.products.length > 0, "products"], ["Make your first sale", S.orders.length > 0, "pos"], ["Invite a team member (optional)", S.staff.length > 0, "settings"]]; if (st.slice(0, 3).every(x => x[1])) return ""; const dn = st.filter(x => x[1]).length;
  return `<div class="panel"><h3>🚀 Getting started · ${dn}/4</h3><div class="trk" style="margin:8px 0 12px"><i style="width:${dn * 25}%"></i></div>${st.map(([t, ok, p]) => `<div class="row"><span>${ok ? "✅" : "⬜"} <span>${t}</span></span>${ok ? "" : `<button class="lt" data-go="${p}">Go</button>`}</div>`).join("")}</div>`
}
function parseCSV(t) {
  t = t.replace(/^\uFEFF/, ""); const l = t.split("\n")[0], d = (l.match(/;/g) || []).length > (l.match(/,/g) || []).length ? ";" : ",", R = []; let r = [], f = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++ } else q = false } else f += c } else if (c === '"') q = true; else if (c === d) { r.push(f); f = "" } else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; r.push(f); f = ""; if (r.some(x => x.trim())) R.push(r); r = [] } else f += c }
  r.push(f); if (r.some(x => x.trim())) R.push(r); return R
}
$("csvT").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\uFEFFname,price,cost,stock,category,barcode,emoji\nCroissant,1.5,0.6,40,Pastry,,🥐\nBaguette,0.8,0.3,60,Bread,6001234567890,🥖\n"], { type: "text/csv" })); a.download = "products-template.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) };
$("csvI").onclick = () => $("csvF").click();
$("csvF").onchange = async ev => {
  const f = ev.target.files[0]; ev.target.value = ""; if (!f) return; if (f.size > 2e6) return toast("File is too large (max 2 MB).", true);
  const R = parseCSV(await f.text()); if (R.length < 2) return toast("The file has no data rows.", true); const H = R[0].map(h => h.trim().toLowerCase()), ix = n => H.indexOf(n); if (ix("name") < 0 || ix("price") < 0) return toast("The file needs 'name' and 'price' columns.", true);
  const L = []; let bad = 0; for (const r of R.slice(1)) {
    const g = n => ix(n) < 0 ? "" : String(r[ix(n)] ?? "").trim(), name = g("name").slice(0, 100), price = Number(g("price").replace(",", ".")), cost = Number(g("cost").replace(",", ".")) || 0, stock = Math.round(Number(g("stock")) || 0);
    if (!name || !(price > 0) || price >= 1e8 || cost < 0 || stock < 0) { bad++; continue } L.push({ name, price, cost, stock, category: g("category").slice(0, 60) || "General", emoji: g("emoji").slice(0, 8) || "📦", barcode: g("barcode").slice(0, 40) })
  }
  if (!L.length) return toast("No valid rows found.", true); if (L.length > 1000) return toast("Maximum 1000 products per file.", true);
  modal(`<h3>Import products</h3><p>✅ <b>${L.length}</b> <span>products ready to import</span></p>${bad ? `<p>⚠️ <b>${bad}</b> <span>rows skipped (invalid data)</span></p>` : ""}<p class="mut">${esc(L.slice(0, 3).map(p => p.name).join(", "))}…</p><button class="grn full" id="csvGo">Import</button>`);
  $("csvGo").onclick = async () => { $("csvGo").disabled = true; try { for (let i = 0; i < L.length; i += 200) { const u = {}; L.slice(i, i + 200).forEach(p => u[`${base}/products/${push(ref(db, base + "/products")).key}`] = p); await update(ref(db), u) } logA("Products imported", L.length + " products"); $("modal").classList.remove("open"); toast("Products imported.") } catch (x) { toast(err(x), true); $("csvGo").disabled = false } }
};

/* ---------- Void sale ---------- */
async function voidSale(o) {
  if (!cf("Void this sale? Stock will be restored.")) return; const u = {}; for (const i of o.items || []) { const p = S.products.find(x => x.k === i.id); if (p) u[`${base}/products/${p.k}/stock`] = Number(p.stock) + (Number(i.qty) || 0) }
  u[`${base}/orders/${o.k}/voided`] = true; { const cid = o.customerId, back = Number(o.ptsUsed) || 0, e0 = Number(o.pts) || 0, ef = o.orig && Number(o.orig.total) > 0 ? Math.round(e0 * Number(o.total) / Number(o.orig.total)) : e0; if (cid && (back || ef)) u[`${base}/points/${cid}`] = Math.max(0, ptsOf(cid) - ef + back) } if (o.paymentMethod === "Credit" && o.customerId) u[`${base}/ledger/${o.customerId}/${push(ref(db, `${base}/ledger/${o.customerId}`)).key}`] = { type: "void", amount: Number(o.total) || 0, date: new Date().toISOString(), orderId: o.id || "", by: "Owner" }; u[`${base}/orders/${o.k}/voidedAt`] = new Date().toISOString();
  try { await update(ref(db), u); logA("Sale voided", (o.id || "") + " · " + m(o.total)); $("modal").classList.remove("open"); toast("Sale voided.") } catch (x) { toast(err(x), true) }
}

/* ---------- Arabic / English (RTL) ---------- */
const AR = Object.fromEntries(`Sign in|تسجيل الدخول
👥 Staff|👥 الموظفون
Team, salaries and access in one place.|الفريق والرواتب والصلاحيات في مكان واحد.
➕ Add team member|➕ إضافة موظف
Payroll history|سجل الرواتب
Employee|الموظف
Type|النوع
Month|الشهر
Job title|المسمى الوظيفي
Monthly salary|الراتب الشهري
Salary|الراتب
Remaining|المتبقي
Active|نشط
Disabled|معطّل
💵 Pay salary|💵 صرف راتب
🧾 Payslip|🧾 قسيمة الراتب
✏️ Edit|✏️ تعديل
🔑 Access|🔑 الصلاحيات
⏸ Disable|⏸ تعطيل
▶ Enable|▶ تفعيل
🔄 Reset password|🔄 إعادة تعيين كلمة المرور
🗑 Remove|🗑 حذف الموظف
Active staff|الموظفون النشطون
Monthly payroll|إجمالي الرواتب الشهرية
Paid this month|المدفوع هذا الشهر
Still to pay|المتبقي للدفع
💡 Salaries you pay here are added to Expenses (category Salaries) automatically, so they reduce your profit.|💡 الرواتب التي تصرفها من هنا تُضاف تلقائياً إلى المصاريف (فئة الرواتب) فتُخصم من أرباحك.
Salary payment|دفعة راتب
Advance|سلفة
Bonus|مكافأة
Deduction (no cash)|خصم (بدون نقد)
Deduction|خصم
Deductions|الخصومات
Recorded in Expenses (Salaries).|يُسجَّل في المصاريف (الرواتب).
No cash is paid: it reduces the salary due.|لا يُدفع نقد: يُخفّض الراتب المستحق.
The amount exceeds the remaining salary. Continue?|المبلغ أكبر من المتبقي من الراتب. متابعة؟
Details saved.|تم حفظ البيانات.
Delete this payment? Its expense entry will be removed too.|حذف هذه الدفعة؟ سيُحذف قيدها في المصاريف أيضاً.
Add your first team member to start tracking salaries.|أضف أول موظف لتبدأ بتتبع الرواتب.
PAYSLIP|قسيمة راتب
Base salary|الراتب الأساسي
Net paid|صافي المدفوع
Employee signature|توقيع الموظف
Manager signature|توقيع المدير
🖨 Print|🖨 طباعة
No payments this month.|لا توجد دفعات في هذا الشهر.
Show more|عرض المزيد
⚠ Offline — reconnecting…|⚠ لا يوجد اتصال — جارٍ إعادة الاتصال…
You are offline. Reconnect to complete the sale.|أنت غير متصل. أعد الاتصال لإتمام البيع.
🚚 Suppliers|🚚 الموردون
Add supplier|إضافة مورّد
Suppliers|الموردون
Supplier|المورّد
Recent purchases|آخر المشتريات
We owe|المستحق للمورّد
We owe suppliers|المستحق للموردين
Purchases this month|مشتريات هذا الشهر
Note (optional)|ملاحظة (اختياري)
Date|التاريخ
Items|الأصناف
Paid|المدفوع
View|عرض
📦 Receive goods|📦 استلام بضاعة
💵 Pay|💵 تسديد
No suppliers yet.|لا يوجد موردون بعد.
No purchases yet.|لا توجد مشتريات بعد.
Enter the supplier name.|أدخل اسم المورّد.
Supplier added.|تمت إضافة المورّد.
Supplier updated.|تم تحديث المورّد.
Delete this supplier?|حذف هذا المورّد؟
Save purchase|حفظ المشتريات
Add line|إضافة سطر
Unit cost|تكلفة الوحدة
Paid now|المدفوع الآن
Purchase saved.|تم حفظ المشتريات.
Add at least one item.|أضف صنفاً واحداً على الأقل.
Paid cannot exceed the total.|المدفوع لا يتجاوز الإجمالي.
Pay supplier|تسديد للمورّد
Payment saved.|تم حفظ الدفعة.
Purchase|مشتريات
Recent activity|آخر الحركات
⭐ Loyalty program|⭐ برنامج الولاء
Enable loyalty points|تفعيل نقاط الولاء
Points earned per 1 spent|النقاط المكتسبة لكل 1 يُنفق
Value of 1 point|قيمة النقطة الواحدة
Minimum points to redeem|الحد الأدنى للنقاط للاستبدال
⭐ Loyalty customer (optional)|⭐ زبون الولاء (اختياري)
Redeem points|استبدال النقاط
Points earned|النقاط المكتسبة
Points redeemed|النقاط المستبدلة
⭐ Points|⭐ النقاط
New points balance|رصيد النقاط الجديد
Settings saved.|تم حفظ الإعدادات.
Expiry date (optional)|تاريخ الانتهاء (اختياري)
Expired|منتهي الصلاحية
Expires today|ينتهي اليوم
Expiring soon|قريبة الانتهاء
Inventory value (cost)|قيمة المخزون (بالتكلفة)
🧾 Reorder list|🧾 قائمة إعادة الطلب
Items at or below the low-stock level. Edit the quantity to order.|الأصناف التي وصلت إلى حد التنبيه أو أقل. عدّل الكمية المراد طلبها.
💬 Send by WhatsApp|💬 إرسال عبر واتساب
Copy list|نسخ القائمة
Copied.|تم النسخ.
Could not copy.|تعذر النسخ.
📈 Profit report|📈 تقرير الأرباح
Based on the filters currently selected in Orders (voided sales excluded).|حسب الفلاتر المختارة حالياً في المبيعات (بدون الفواتير الملغاة).
By category|حسب الفئة
By product|حسب المنتج
Revenue|الإيرادات
Profit|الربح
Export CSV|تصدير CSV
No sales in this period.|لا توجد مبيعات في هذه الفترة.
↩ Partial return|↩ مرتجع جزئي
Refund amount|مبلغ الاسترجاع
Confirm return|تأكيد المرتجع
Choose at least one item.|اختر صنفاً واحداً على الأقل.
Return saved.|تم حفظ المرتجع.
Returned|مرتجع
Net total|الصافي
📖 Guide|📖 الدليل
Margin|الهامش
Split|مقسّم
📋 Stock count|📋 جرد المخزون
Enter the counted quantity only for the items you counted; empty rows are ignored.|أدخل الكمية المعدودة للأصناف التي جرّدتها فقط؛ الصفوف الفارغة تُتجاهل.
System|في النظام
Counted|المعدودة
Value difference|فرق القيمة
Apply count|تطبيق الجرد
No differences to apply.|لا توجد فروقات لتطبيقها.
Stock count applied.|تم تطبيق الجرد.
💵 Shift|💵 الوردية
💵 Shift open|💵 الوردية مفتوحة
💵 Open shift|💵 فتح وردية
💵 Shift in progress|💵 وردية جارية
✅ Shift closed|✅ تم إغلاق الوردية
Opening cash in drawer|النقد الافتتاحي في الصندوق
Open shift|فتح الوردية
Close shift|إغلاق الوردية
Recent shifts|آخر الورديات
Opening cash|النقد الافتتاحي
Cash sales|مبيعات نقدية
Card sales|مبيعات بالبطاقة
Other / credit sales|مبيعات أخرى / آجلة
Receipts|عدد الفواتير
Expected cash|النقد المتوقع
Counted cash|النقد المعدود
Difference|الفرق
Enter a valid amount.|أدخل مبلغاً صحيحاً.
Enter the counted cash.|أدخل النقد المعدود.
Shift opened.|تم فتح الوردية.
Shift closed.|تم إغلاق الوردية.
Split (Cash + Card)|مقسّم (نقداً + بطاقة)
Paid by card|المدفوع بالبطاقة
Cash part|الجزء النقدي
Enter a card amount between 0 and the total.|أدخل مبلغ البطاقة بين 0 والمجموع.
Receipt 80 mm|إيصال 80 ملم
Receipt 58 mm|إيصال 58 ملم
A4 page|صفحة A4
✓ In cart|✓ في السلة
Order is already in the cart.|هذا الطلب موجود في السلة بالفعل.
Busiest hours · 30 days|أكثر الساعات ازدحاماً · 30 يوماً
Most profitable · 30 days|الأكثر ربحاً · 30 يوماً
vs yesterday|مقارنة بالأمس
💬 Share on WhatsApp|💬 مشاركة عبر واتساب
📷 Scan with camera|📷 مسح بالكاميرا
Point the camera at a barcode.|وجّه الكاميرا نحو الباركود.
Could not open the camera.|تعذر فتح الكاميرا.
Welcome back|أهلاً بعودتك
Sign in to continue to your dashboard.|سجّل الدخول للمتابعة إلى لوحة التحكم.
Create your shop|أنشئ محلك
Set up your own private shop account in a minute.|أنشئ حساب محلك الخاص خلال دقيقة.
Shop name|اسم المحل
Email address|البريد الإلكتروني
Password|كلمة المرور
Create shop|إنشاء المحل
Create a new shop account|إنشاء حساب محل جديد
I already have an account|لدي حساب بالفعل
🔒 Encrypted connection · Private to your shop|🔒 اتصال مشفّر · بياناتك خاصة بمحلك
Run your shop|أدِر محلك
smarter & safer.|بذكاء وأمان أكبر.
Sales, stock, expenses and your whole team in one private place.|المبيعات والمخزون والمصاريف وفريقك كله في مكان واحد خاص.
Fast point of sale with live stock|نقطة بيع سريعة مع مخزون مباشر
Staff accounts with custom permissions|حسابات موظفين بصلاحيات مخصصة
Professional invoices and reports|فواتير وتقارير احترافية
Your data is isolated and protected|بياناتك معزولة ومحمية
© ShopPOS · All rights reserved|© ShopPOS · جميع الحقوق محفوظة
e.g. Green Market|مثال: السوبرماركت الأخضر
Use at least 8 characters with letters and numbers.|استخدم 8 أحرف على الأقل تتضمن حروفاً وأرقاماً.
Too many attempts. Try again later.|محاولات كثيرة. حاول لاحقاً.
Incorrect email or password.|البريد الإلكتروني أو كلمة المرور غير صحيحة.
This email is already registered.|هذا البريد مسجّل مسبقاً.
Access denied by database rules.|تم رفض الوصول من قواعد قاعدة البيانات.
Your access is disabled or removed. Contact the shop owner.|تم تعطيل وصولك أو إزالته. تواصل مع مالك المحل.
Error|خطأ
🏠 Home|🏠 الرئيسية
🛒 Sale|🛒 البيع
📦 Products|📦 المنتجات
📊 Sales|📊 المبيعات
💸 Expenses|💸 المصاريف
🔔 Orders|🔔 الطلبات
⚙️ Settings|⚙️ الإعدادات
Sign out|تسجيل الخروج
Search or scan barcode…  (F2)|ابحث أو امسح الباركود…  (F2)
Current sale|البيع الحالي
Subtotal|المجموع الفرعي
Discount|الخصم
Total|الإجمالي
🏷 Discount|🏷 خصم
⏸ Hold|⏸ تعليق
📋 Held|📋 المعلّقة
Checkout|الدفع
Add|إضافة
All|الكل
Cart is empty.|السلة فارغة.
No products.|لا توجد منتجات.
No products yet.|لا توجد منتجات بعد.
Add product|إضافة منتج
Name|الاسم
Emoji|الرمز
Price|السعر
Cost|التكلفة
Stock|المخزون
Category|الفئة
Barcode (optional)|الباركود (اختياري)
Product|المنتج
Edit|تعديل
Delete|حذف
Out|نفد
Low|منخفض
Edit product|تعديل المنتج
Barcode|الباركود
Save changes|حفظ التعديلات
Check product details.|تحقق من بيانات المنتج.
Product added.|تمت إضافة المنتج.
Product updated.|تم تحديث المنتج.
Net sales|صافي المبيعات
Receipts|الفواتير
Product cost|تكلفة المنتجات
Expenses|المصاريف
Estimated profit|الربح التقديري
Average receipt|متوسط الفاتورة
Search|بحث
Period|الفترة
Payment|الدفع
Export CSV|تصدير CSV
All time|كل الوقت
Today|اليوم
Last 7 days|آخر 7 أيام
Last 30 days|آخر 30 يوماً
This month|هذا الشهر
Cash|نقداً
Card|بطاقة
Other|أخرى
Receipt or product|رقم الفاتورة أو المنتج
Receipt|الفاتورة
Date|التاريخ
Items|الأصناف
Details|التفاصيل
No sales match.|لا توجد مبيعات مطابقة.
VOIDED|ملغاة
↩️ Void sale|↩️ إلغاء البيع
Void this sale? Stock will be restored.|إلغاء هذا البيع؟ سيُعاد المخزون.
Sale voided.|تم إلغاء البيع.
Record expense|تسجيل مصروف
Description|الوصف
Amount|المبلغ
Save|حفظ
Rent|إيجار
Utilities|خدمات
Supplies|مستلزمات
Salaries|رواتب
Maintenance|صيانة
No expenses.|لا توجد مصاريف.
Incoming customer orders|طلبات الزبائن الواردة
Customer|الزبون
Time|الوقت
Order|الطلب
Notes|ملاحظات
To cart|إلى السلة
No incoming orders.|لا توجد طلبات واردة.
Confirm sale|تأكيد البيع
Cash received (optional)|المبلغ المستلم (اختياري)
Change due|الباقي للزبون
Held sales|المبيعات المعلّقة
Resume|استئناف
Close|إغلاق
✅ Sale completed|✅ تمت عملية البيع
🖨️ Print invoice|🖨️ طباعة الفاتورة
Sale recorded.|تم تسجيل البيع.
Sale put on hold.|تم تعليق البيع.
No held sales.|لا توجد مبيعات معلّقة.
Finish or hold the current sale first.|أنهِ البيع الحالي أو علّقه أولاً.
No single matching product.|لا يوجد منتج واحد مطابق.
Not enough stock.|المخزون غير كافٍ.
Invalid quantity.|كمية غير صحيحة.
Check the details.|تحقق من البيانات.
Order added to cart (current prices applied).|أُضيف الطلب إلى السلة (بالأسعار الحالية).
Allow pop-ups to print.|اسمح بالنوافذ المنبثقة للطباعة.
🔔 New customer order!|🔔 طلب جديد من زبون!
Discount amount:|مبلغ الخصم:
New stock quantity:|كمية المخزون الجديدة:
Delete this product?|حذف هذا المنتج؟
Delete this expense?|حذف هذا المصروف؟
Delete this order?|حذف هذا الطلب؟
Remove this team member? They will lose access.|إزالة عضو الفريق؟ سيفقد وصوله.
Top sellers · 30 days|الأكثر مبيعاً · 30 يوماً
Payments · this month|المدفوعات · هذا الشهر
⚠️ Stock alerts|⚠️ تنبيهات المخزون
Today's sales|مبيعات اليوم
Today's receipts|فواتير اليوم
Month profit (est.)|ربح الشهر (تقديري)
🖨️ Print today's report|🖨️ طباعة تقرير اليوم
Everything is well stocked 🎉|المخزون جيد بالكامل 🎉
No sales yet.|لا توجد مبيعات بعد.
INVOICE|فاتورة
Date & time|التاريخ والوقت
Served by|تمت الخدمة بواسطة
Total items|عدد القطع
Item|الصنف
Qty|الكمية
Unit price|سعر الوحدة
TOTAL|الإجمالي
Equivalent|ما يعادله
No item details saved.|لا توجد تفاصيل أصناف.
Thank you!|شكراً لزيارتكم!
DAILY REPORT|التقرير اليومي
Daily report|التقرير اليومي
Discounts given|الخصومات الممنوحة
Expenses today|مصاريف اليوم
NET SALES|صافي المبيعات
🏪 Shop profile|🏪 ملف المحل
💱 Currency & stock|💱 العملة والمخزون
👥 Team & permissions|👥 الفريق والصلاحيات
🔐 Account|🔐 الحساب
Shop profile|ملف المحل
Shown on receipts and on your customer menu (name, address and phone are visible to customers).|يظهر على الفواتير وقائمة الزبائن (الاسم والعنوان والهاتف مرئية للزبائن).
Phone|الهاتف
Address|العنوان
Tax / registration no. (optional)|الرقم الضريبي / السجل (اختياري)
Receipt footer message|رسالة أسفل الفاتورة
Save settings|حفظ الإعدادات
Settings saved.|تم حفظ الإعدادات.
Currency & stock|العملة والمخزون
Currency symbol|رمز العملة
Second currency (e.g. LBP)|العملة الثانية (مثل LBP)
1 main unit = ? second units (0 = off)|1 وحدة رئيسية = كم وحدة ثانية (0 = إيقاف)
Low-stock warning at or below|تنبيه المخزون المنخفض عند أو أقل من
Customer menu|قائمة الزبائن
Accept customer orders|استقبال طلبات الزبائن
Yes|نعم
No (menu is view-only)|لا (القائمة للعرض فقط)
Menu link (share or make a QR code)|رابط القائمة (شاركه أو حوّله إلى QR)
Account|الحساب
Login email|بريد الدخول
Shop ID|معرّف المحل
Send password reset email|إرسال رابط إعادة تعيين كلمة المرور
Password reset email sent.|تم إرسال رابط إعادة التعيين.
Add a team member|إضافة عضو فريق
Create a login for an employee and choose exactly what they can do. They sign in on the same page with their own email and password.|أنشئ حساب دخول لموظف وحدّد بدقة ما يستطيع فعله. يسجّل دخوله من نفس الصفحة ببريده وكلمة مروره.
Full name|الاسم الكامل
Email|البريد الإلكتروني
Password (min 8)|كلمة المرور (8 أحرف على الأقل)
Role preset|الدور الجاهز
Cashier|كاشير
Stock keeper|أمين مخزن
Accountant|محاسب
Manager (everything except settings)|مدير (كل شيء عدا الإعدادات)
Custom|مخصص
Permissions|الصلاحيات
Create team member|إنشاء عضو الفريق
Team|الفريق
Member|العضو
Status|الحالة
Active|نشط
Disabled|معطّل
Disable|تعطيل
Enable|تفعيل
Reset password|إعادة تعيين كلمة المرور
Remove|إزالة
No team members yet.|لا يوجد أعضاء فريق بعد.
Make sales (POS)|إجراء المبيعات (نقطة البيع)
Manage products & stock|إدارة المنتجات والمخزون
View sales & reports|عرض المبيعات والتقارير
Manage expenses|إدارة المصاريف
Handle customer orders|معالجة طلبات الزبائن
POS|نقطة البيع
Products|المنتجات
Sales|المبيعات
Orders|الطلبات
Choose at least one permission.|اختر صلاحية واحدة على الأقل.
Team member created.|تم إنشاء عضو الفريق.
Permissions updated.|تم تحديث الصلاحيات.
Reset email sent.|تم إرسال رابط إعادة التعيين.
Your order|طلبك
Nothing selected.|لم يتم اختيار شيء.
Your name / table|اسمك / رقم الطاولة
Send order|إرسال الطلب
Select at least one product.|اختر منتجاً واحداً على الأقل.
Order sent. Thank you!|تم إرسال الطلب. شكراً لك!
👤 Customers|👤 الزبائن
Customers|الزبائن
Add customer|إضافة زبون
Phone (with country code)|الهاتف (مع رمز الدولة)
Credit limit (0 = no limit)|حد الائتمان (0 = بلا حد)
Search customers…|ابحث عن زبون…
Customer added.|تمت إضافة الزبون.
Total owed to you|إجمالي المستحق لك
Customers owing|زبائن عليهم ديون
Balance owed|الرصيد المستحق
Limit|الحد
💵 Receive payment|💵 استلام دفعة
Statement|كشف الحساب
💬 Remind|💬 تذكير
No customers yet.|لا يوجد زبائن بعد.
Save payment|حفظ الدفعة
Payment recorded.|تم تسجيل الدفعة.
Note (optional)|ملاحظة (اختياري)
Balance|الرصيد
Charges|المبالغ المستحقة
Payments|الدفعات
STATEMENT|كشف حساب
BALANCE OWED|الرصيد المستحق
No activity yet.|لا توجد حركات بعد.
🖨️ Print statement|🖨️ طباعة كشف الحساب
Customer debts|ديون الزبائن
Credit (pay later)|آجل (دفع لاحقاً)
Credit|آجل
➕ New customer…|➕ زبون جديد…
Customer name|اسم الزبون
Enter the customer name.|أدخل اسم الزبون.
Choose a customer.|اختر زبوناً.
Delete customer|حذف الزبون
Delete this customer and their history?|حذف هذا الزبون وسجله بالكامل؟
Customer deleted.|تم حذف الزبون.
Customer updated.|تم تحديث بيانات الزبون.
Edit customer|تعديل الزبون
Manage customers & debts|إدارة الزبائن والديون
🧾 Activity log|🧾 سجل النشاط
Activity log|سجل النشاط
Last 150 actions by you and your team. Entries cannot be edited or deleted.|آخر 150 إجراء منك ومن فريقك. لا يمكن تعديل السجل أو حذفه.
Who|المستخدم
Action|الإجراء
No activity recorded yet.|لا يوجد نشاط مسجّل بعد.
⬇️ Download full backup (JSON)|⬇️ تنزيل نسخة احتياطية كاملة (JSON)
Backup downloaded.|تم تنزيل النسخة الاحتياطية.
Owner|المالك
Staff|موظف
Signed in|تسجيل دخول
Sale|بيع
Sale voided|إلغاء بيع
Product added|إضافة منتج
Product edited|تعديل منتج
Product deleted|حذف منتج
Stock changed|تغيير المخزون
Expense added|إضافة مصروف
Expense deleted|حذف مصروف
Payment received|دفعة مستلمة
Team member created|إنشاء عضو فريق
Team member disabled|تعطيل عضو فريق
Team member enabled|تفعيل عضو فريق
Team member removed|إزالة عضو فريق
Permissions changed|تغيير صلاحيات
Settings updated|تحديث الإعدادات
Backup downloaded|تنزيل نسخة احتياطية
Your subscription has expired. The shop is read-only until renewed.|انتهى اشتراكك. المحل في وضع القراءة فقط حتى التجديد.
🔒 This account is suspended. Contact support.|🔒 هذا الحساب موقوف. تواصل مع الدعم.
🔒 Subscription expired — the shop is read-only. You can still view and download your data. Contact us to renew.|🔒 انتهى الاشتراك — المحل للقراءة فقط. ما زال بإمكانك عرض بياناتك وتنزيلها. تواصل معنا للتجديد.
💬 Contact us|💬 تواصل معنا
Complete your shop profile|أكمل ملف المحل
Add or import your products|أضف منتجاتك أو استوردها
Make your first sale|نفّذ أول عملية بيع
Invite a team member (optional)|ادعُ عضو فريق (اختياري)
Go|اذهب
Import products (CSV)|استيراد المنتجات (CSV)
Columns: name, price, cost, stock, category, barcode, emoji. Save your Excel sheet as CSV (UTF-8).|الأعمدة: name, price, cost, stock, category, barcode, emoji. احفظ ملف Excel بصيغة CSV (UTF-8).
⬇️ Download template|⬇️ تنزيل النموذج
⬆️ Import CSV|⬆️ استيراد CSV
Import products|استيراد المنتجات
Import|استيراد
products ready to import|منتجاً جاهزاً للاستيراد
rows skipped (invalid data)|صفوف تم تخطيها (بيانات غير صحيحة)
File is too large (max 2 MB).|الملف كبير جداً (الحد 2 ميغابايت).
Verification link sent to your email. Open it, then sign in.|تم إرسال رابط التحقق إلى بريدك. افتحه ثم سجّل الدخول.
The file has no data rows.|لا توجد صفوف بيانات في الملف.
The file needs 'name' and 'price' columns.|يحتاج الملف إلى عمودي 'name' و'price'.
No valid rows found.|لم يتم العثور على صفوف صالحة.
Maximum 1000 products per file.|الحد الأقصى 1000 منتج في الملف.
Products imported.|تم استيراد المنتجات.
Products imported|استيراد منتجات`.trim().split("\n").map(l => { const i = l.indexOf("|"); return [l.slice(0, i), l.slice(i + 1)] }));
const GR = { morning: "صباح الخير", afternoon: "طاب يومك", evening: "مساء الخير" };
const PAT = [[/^Stock: (\d+)$/, "المخزون: $1"], [/^Short by (.+)$/, "ينقص $1"], [/^(.+) · Owner$/, "$1 · المالك"], [/^Good (morning|afternoon|evening)(, .+)? 👋$/, (_, g, n) => GR[g] + (n ? "،" + n.slice(1) : "") + " 👋"], [/^Here is how (.+) is doing\.$/, "هذه نظرة على أداء $1."], [/^Tax ID: (.+)$/, "الرقم الضريبي: $1"], [/^(?:Insufficient|Not enough) stock: (.+)$/, "المخزون غير كافٍ: $1"], [/^Product no longer exists: (.+)$/, "المنتج لم يعد موجوداً: $1"], [/^Permissions: (.+)$/, "صلاحيات: $1"], [/^Printed (.+)$/, "طُبع: $1"], [/^(.+) · (\d+) items · (.+)$/, "$1 · $2 قطع · $3"], [/^Receive payment · (.+)$/, "استلام دفعة · $1"], [/^Balance: (.+)$/, "الرصيد: $1"], [/^Credit limit exceeded for (.+)$/, "تم تجاوز حد الائتمان للزبون $1"], [/^Sale (R-.+)$/, "بيع $1"], [/^Sale voided (.*)$/, "إلغاء بيع $1"], [/^Payment received( · .+)?$/, (_, n) => "دفعة مستلمة" + (n || "")], [/^🎁 Free trial: (\d+) days? left$/, "🎁 فترة تجريبية مجانية: بقي $1 يوم"], [/^⏰ Your subscription ends in (\d+) days?$/, "⏰ ينتهي اشتراكك بعد $1 يوم"], [/^🚀 Getting started · (\d)\/4$/, "🚀 للبدء · $1/4"]];
let LANG = "en"; try { LANG = localStorage.getItem("lang") || ((navigator.language || "").startsWith("ar") ? "ar" : "en") } catch (_) { }
function tr(s) { if (LANG !== "ar") return s; const k = String(s).trim(); if (AR[k]) return String(s).replace(k, AR[k]); for (const [r, t] of PAT) if (r.test(k)) return String(s).replace(k, k.replace(r, t)); return s }
const cf = s => window.confirm(tr(s)), pq = (s, d) => window.prompt(tr(s), d);
const trH = h => LANG === "ar" ? h.replace(/>([^<>]+)</g, (a, t) => { const k = t.trim().replace(/&amp;/g, "&"), o = tr(k); return o === k ? a : a.replace(t.trim(), o.replace(/&/g, "&amp;")) }) : h;
const wr = (w, h) => { w.opener = null; w.document.write(trH(h).replace("<html>", `<html dir="${LANG === "ar" ? "rtl" : "ltr"}">`)); setTimeout(() => { w.focus(); w.print() }, 300) };
const orig = new WeakMap();
function trNode(n) { const v = n.nodeValue; if (!v || !v.trim()) return; const r = orig.get(n), src = r && v === r.out ? r.src : v, out = LANG === "ar" ? tr(src) : src; orig.set(n, { src, out }); if (out !== v) n.nodeValue = out }
function trTree(root) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => /^(SCRIPT|STYLE)$/.test(n.parentNode?.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT }); let n; while (n = w.nextNode()) trNode(n) }
new MutationObserver(ms => { for (const m of ms) { if (m.type === "characterData") trNode(m.target); else m.addedNodes.forEach(a => a.nodeType === 3 ? trNode(a) : a.nodeType === 1 && trTree(a)) } }).observe(document.body, { childList: true, subtree: true, characterData: true });
function setLang(l) {
  LANG = l; try { localStorage.setItem("lang", l) } catch (_) { } document.documentElement.lang = l; document.documentElement.dir = l === "ar" ? "rtl" : "ltr"; $("langBtn").textContent = l === "ar" ? "🌐 English" : "🌐 العربية";
  document.querySelectorAll("[placeholder],[title]").forEach(e => { for (const a of ["placeholder", "title"]) { if (!e.hasAttribute(a)) continue; const k = "o" + a; if (e.dataset[k] === undefined) e.dataset[k] = e.getAttribute(a); e.setAttribute(a, l === "ar" ? tr(e.dataset[k]) : e.dataset[k]) } }); trTree(document.body)
}
$("langBtn").onclick = () => setLang(LANG === "ar" ? "en" : "ar"); setLang(LANG);

/* ---------- Camera barcode scanner (needs BarcodeDetector: Chrome/Edge on Android and desktop) ---------- */
(() => {
  if (!("BarcodeDetector" in window) || !navigator.mediaDevices?.getUserMedia) return;
  const s = $("search"), row = document.createElement("div"), b = document.createElement("button");
  row.style.cssText = "display:flex;gap:8px;margin-bottom:12px"; s.style.marginBottom = "0"; s.style.flex = "1"; s.before(row); row.append(s, b);
  b.type = "button"; b.className = "lt"; b.textContent = "📷"; b.title = "📷 Scan with camera"; b.setAttribute("aria-label", "Scan with camera");
  let stream = null, timer = 0;
  const stop = () => { clearInterval(timer); timer = 0; stream?.getTracks().forEach(t => t.stop()); stream = null };
  new MutationObserver(() => { if (!$("modal").classList.contains("open")) stop() }).observe($("modal"), { attributes: true, attributeFilter: ["class"] });
  b.onclick = async () => {
    modal('<h3>📷 Scan with camera</h3><video id="camV" playsinline muted style="width:100%;border-radius:12px;background:#000"></video><p class="mut">Point the camera at a barcode.</p>');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      const v = $("camV"); if (!v || !$("modal").classList.contains("open")) return stop(); v.srcObject = stream; await v.play();
      const det = new BarcodeDetector(), seen = {}; let busy = false;
      timer = setInterval(async () => { if (busy) return; busy = true; try { for (const c of await det.detect(v)) { const code = String(c.rawValue); if (Date.now() - (seen[code] || 0) < 2000) continue; seen[code] = Date.now(); const p = S.products.find(x => x.barcode && String(x.barcode) === code); if (p) { add(p.k); beep(); toast(p.name) } else toast("No single matching product.", true) } } catch (_) { } busy = false }, 300)
    } catch (_) { stop(); $("modal").classList.remove("open"); toast("Could not open the camera.", true) }
  }
})();

/* ---------- Paper size for invoices (saved per device, because every printer is different) ---------- */
let PAPER = (() => { try { return localStorage.getItem("paper") } catch (_) { return null } })();
if (!["80", "58", "a4"].includes(PAPER)) PAPER = "80";
const paperCSS = () => PAPER === "58" ? "@page{size:58mm auto;margin:2mm}body{margin:0}.inv{width:50mm;font-size:11px}" : PAPER === "a4" ? "@page{size:A4;margin:14mm}body{margin:0}.inv{width:100%;max-width:180mm;font-size:14px}" : "@page{size:80mm auto;margin:3mm}body{margin:0}.inv{width:72mm}";
const paperStyle = document.head.appendChild(document.createElement("style"));
const applyPaper = () => { paperStyle.textContent = paperCSS().replace(/@page\{[^}]*\}body\{[^}]*\}/, "") };
function initPaper() { const sel = $("paperSel"); if (!sel) return; sel.value = PAPER; sel.onchange = () => { PAPER = sel.value; try { localStorage.setItem("paper", PAPER) } catch (_) { } applyPaper() } }
applyPaper();

/* ---------- Shifts & cash drawer: open with a float, close with a count; every sale adds to the open shift ---------- */
const shBtn = $("holdBtn").after(document.createElement("button")) || $("holdBtn").nextElementSibling; shBtn.className = $("holdBtn").className; shBtn.id = "shiftBtn";
function shiftBtnUpd() { shBtn.textContent = S.myShift ? "💵 Shift open" : "💵 Shift"; shBtn.style.color = S.myShift ? "var(--grn)" : "" }
shBtn.onclick = () => {
  const sh = S.myShift, by = me.owner ? "Owner" : (me.name || "Staff"), rd = x => Math.round(x * 100) / 100, R = (a, b, c) => `<div class="row"><span class="mut">${a}</span><b${c ? ` style="color:${c}"` : ""}>${b}</b></div>`;
  const past = (S.shifts || []).filter(x => x.status === "closed").slice(-5).reverse().map(x => R(`${esc(x.by)} · ${esc(new Date(x.closed).toLocaleDateString())}`, m(x.diff), Number(x.diff) === 0 ? "var(--grn)" : "var(--red)")).join("");
  const hist = past ? `<h3>Recent shifts</h3>${past}` : "";
  if (!sh) {
    modal(`<h2>💵 Open shift</h2><label>Opening cash in drawer</label><input id="shOpen" type="number" min="0" step="any" value="0"><button class="grn full" id="shGo">Open shift</button>${hist}`);
    $("shGo").onclick = async () => { const v = Number($("shOpen").value); if (!(v >= 0) || $("shOpen").value === "") return toast("Enter a valid amount.", true); try { await set(push(ref(db, base + "/shifts")), { by, opened: new Date().toISOString(), opening: rd(v), status: "open" }); logA("Shift opened", m(v)); $("modal").classList.remove("open"); toast("Shift opened.") } catch (x) { toast(err(x), true) } };
    return
  }
  const exp = rd(Number(sh.opening) + Number(sh.cashSales || 0));
  modal(`<h2>💵 Shift in progress</h2><p class="mut">${esc(by)} · ${esc(new Date(sh.opened).toLocaleString())}</p>${R("Opening cash", m(sh.opening))}${R("Cash sales", m(sh.cashSales || 0))}${R("Card sales", m(sh.cardSales || 0))}${R("Other / credit sales", m(sh.otherSales || 0))}${R("Receipts", sh.sales || 0)}${R("Expected cash", m(exp))}<label>Counted cash</label><input id="shCnt" type="number" min="0" step="any"><div class="row"><span class="mut">Difference</span><b id="shDiff">—</b></div><button class="red full" id="shEnd">Close shift</button>${hist}`);
  $("shCnt").oninput = () => { const c = Number($("shCnt").value); $("shDiff").textContent = $("shCnt").value === "" ? "—" : m(rd(c - exp)) };
  $("shEnd").onclick = async () => {
    const c = Number($("shCnt").value); if ($("shCnt").value === "" || !(c >= 0)) return toast("Enter the counted cash.", true);
    const { k, ...rest } = sh, diff = rd(c - exp);
    try { await set(ref(db, `${base}/shifts/${k}`), { ...rest, status: "closed", closed: new Date().toISOString(), counted: rd(c), expected: exp, diff }); logA("Shift closed", "diff " + m(diff)); modal(`<h2>✅ Shift closed</h2>${R("Expected cash", m(exp))}${R("Counted cash", m(c))}${R("Difference", m(diff), diff === 0 ? "var(--grn)" : "var(--red)")}`) } catch (x) { toast(err(x), true) }
  }
};
shiftBtnUpd();

/* ---------- Stock count (inventory check): enter what you counted, apply only the differences ---------- */
$("csvI").after(Object.assign(document.createElement("button"), { className: "lt", id: "scBtn", textContent: "📋 Stock count" }));
$("scBtn").onclick = () => {
  const cnt = new Map(), rd = x => Math.round(x * 100) / 100;
  modal(`<h2>📋 Stock count</h2><p class="mut">Enter the counted quantity only for the items you counted; empty rows are ignored.</p><input id="scQ" placeholder="Search name or barcode"><div style="max-height:46vh;overflow:auto"><table><thead><tr><th>Item</th><th>System</th><th>Counted</th></tr></thead><tbody id="scT"></tbody></table></div><div class="row"><span class="mut">Value difference</span><b id="scV">—</b></div><button class="grn full" id="scGo">Apply count</button>`);
  const sum = () => { let v = 0, n = 0; cnt.forEach((c, k) => { const p = S.products.find(x => x.k === k); if (p && c !== Number(p.stock)) { n++; v += (c - Number(p.stock)) * (Number(p.cost) || 0) } }); $("scV").textContent = n ? m(rd(v)) + " · " + n : "—" };
  const draw = () => { const q = $("scQ").value.trim().toLowerCase(); $("scT").innerHTML = S.products.filter(p => !q || String(p.name).toLowerCase().includes(q) || String(p.barcode || "").toLowerCase().includes(q)).slice(0, 100).map(p => `<tr><td>${esc(p.emoji || "📦")} ${esc(p.name)}</td><td>${Number(p.stock)}</td><td><input type="number" min="0" step="1" style="width:80px" data-k="${esc(p.k)}" value="${cnt.has(p.k) ? cnt.get(p.k) : ""}"></td></tr>`).join("") };
  $("scQ").oninput = draw;
  $("scT").oninput = e => { const i = e.target, k = i.dataset.k; if (!k) return; i.value === "" ? cnt.delete(k) : cnt.set(k, Math.max(0, Math.floor(Number(i.value)))); sum() };
  draw(); sum();
  $("scGo").onclick = async () => {
    const u = {}, parts = []; cnt.forEach((c, k) => { const p = S.products.find(x => x.k === k); if (p && c !== Number(p.stock)) { u[`${base}/products/${k}/stock`] = c; parts.push(`${p.name}: ${p.stock}→${c}`) } });
    if (!parts.length) return toast("No differences to apply.", true);
    $("scGo").disabled = true;
    try { await update(ref(db), u); logA("Stock count", `${parts.length} items · ` + parts.join(", ")); $("modal").classList.remove("open"); toast("Stock count applied.") } catch (x) { $("scGo").disabled = false; toast(err(x), true) }
  }
};

/* Orders filter: include the Split payment type */
if (![...$("fPay").options].some(o => o.value === "Split")) $("fPay").add(new Option("Split", "Split"));

/* Keep the "× qty" badges on the product cards in sync with the cart */


/* ---------- Partial returns (owner): returns are stored on the order; reports see the net order ---------- */
function applyReturns(o) {
  const rs = Object.values(o.returns || {}); if (!rs.length) return o;
  const back = {}; let amt = 0, rc = 0; rs.forEach(r => { amt += Number(r.amount) || 0; Object.values(r.items || {}).forEach(i => back[i.id] = (back[i.id] || 0) + (Number(i.qty) || 0)) });
  const items = (o.items || []).map(i => { const q = Math.min(Number(i.qty) || 0, back[i.id] || 0); rc += q * (Number(i.cost) || 0); return { ...i, qty: (Number(i.qty) || 0) - q } }).filter(i => i.qty > 0);
  return { ...o, orig: { total: o.total, items: o.items, cost: o.cost, subtotal: o.subtotal }, returned: Math.round(amt * 100) / 100, total: Math.max(0, Math.round((Number(o.total) - amt) * 100) / 100), cost: Math.max(0, (Number(o.cost) || 0) - rc), items }
}
function returnModal(o) {
  const o0 = o.orig || o, rd = x => Math.round(x * 100) / 100, sub = (o0.items || []).reduce((a, i) => a + Number(i.price || 0) * (Number(i.qty) || 0), 0), ratio = sub > 0 ? Number(o0.total) / sub : 1;
  modal(`<h2>↩ Partial return</h2><p class="mut">${esc(o.id || "")}</p><div id="rtL">${o.items.map(i => `<div class="row"><span>${esc(i.name)} <small class="mut">(${Number(i.qty)} × ${m(i.price)})</small></span><input type="number" min="0" max="${Number(i.qty)}" step="1" value="0" data-r="${esc(i.id)}" style="width:70px"></div>`).join("")}</div><div class="row"><span class="mut">Refund amount</span><b id="rtAmt">—</b></div><button class="red full" id="rtGo">Confirm return</button>`);
  const calc = () => { const sel = []; let a = 0; $("rtL").querySelectorAll("[data-r]").forEach(inp => { const it = o.items.find(x => x.id === inp.dataset.r), q = Math.min(Math.max(Math.floor(Number(inp.value) || 0), 0), Number(it.qty)); if (q > 0) { sel.push({ id: it.id, qty: q }); a += q * Number(it.price || 0) * ratio } }); return { sel, amt: Math.min(rd(a), Number(o.total)) } };
  $("rtL").oninput = () => { const { amt } = calc(); $("rtAmt").textContent = amt > 0 ? m(amt) : "—" };
  $("rtGo").onclick = async () => {
    const { sel, amt } = calc(); if (!sel.length || !(amt > 0)) return toast("Choose at least one item.", true);
    const u = {}, now = new Date().toISOString(); u[`${base}/orders/${o.k}/returns/${push(ref(db, `${base}/orders/${o.k}/returns`)).key}`] = { date: now, by: "Owner", amount: amt, items: sel };
    sel.forEach(i => { const p = S.products.find(x => x.k === i.id); if (p) u[`${base}/products/${p.k}/stock`] = Number(p.stock) + i.qty });
    if (o.paymentMethod === "Credit" && o.customerId) u[`${base}/ledger/${o.customerId}/${push(ref(db, `${base}/ledger/${o.customerId}`)).key}`] = { type: "void", amount: amt, date: now, orderId: o.id || "", by: "Owner" };
    { const o0 = o.orig || o, e0 = Number(o0.pts) || 0; if (o.customerId && e0 > 0) u[`${base}/points/${o.customerId}`] = Math.max(0, ptsOf(o.customerId) - Math.round(e0 * amt / Number(o0.total))) }
    $("rtGo").disabled = true;
    try { await update(ref(db), u); logA("Partial return", (o.id || "") + " · " + m(amt)); $("modal").classList.remove("open"); toast("Return saved.") } catch (x) { $("rtGo").disabled = false; toast(err(x), true) }
  }
}

/* ---------- Help center: step-by-step guide (full page, searchable, role-aware, Arabic / English) ---------- */
const GUIDE = [
  { id: "start", ic: "🚀", tab: "settings", perm: "owner",
    en: { t: "Set up your shop", i: "Do this once; it takes about five minutes.", s: ["Open ⚙️ Settings → 🏪 Shop profile and enter the shop name, phone, address and the message printed at the bottom of every receipt.", "Open 💱 Currency &amp; stock and set the currency symbol, an optional second currency and the low-stock warning level.", "Add your products (see Products), then your team (see Team and security).", "From Settings, download a full backup (JSON) from time to time."], tip: "Your receipts show the shop name and footer exactly as written here." },
    ar: { t: "تجهيز المحل", i: "خطوات تقوم بها مرة واحدة وتستغرق نحو خمس دقائق.", s: ["افتح ⚙️ الإعدادات ← 🏪 ملف المحل وأدخل اسم المحل والهاتف والعنوان والرسالة التي تُطبع أسفل كل فاتورة.", "افتح 💱 العملة والمخزون وحدّد رمز العملة وعملة ثانية اختيارية وحد تنبيه المخزون المنخفض.", "أضف منتجاتك (انظر «إضافة المنتجات») ثم فريقك (انظر «الفريق والأمان»).", "نزّل من الإعدادات نسخة احتياطية كاملة (JSON) بين وقت وآخر."], tip: "تظهر على فواتيرك اسم المحل والرسالة كما كتبتهما هنا تماماً." } },
  { id: "products", ic: "📦", tab: "products", perm: "products",
    en: { t: "Add and manage products", i: "Everything you sell starts here.", s: ["Open 📦 Products and press Add product: name, emoji, price, cost, stock, category and an optional barcode.", "Many items? Use Import products (CSV): download the template, fill it in, then upload it.", "The Margin under each cost is your profit percentage; red means below 10%.", "After counting the shelves press 📋 Stock count to correct quantities, and 🧾 Reorder list to send a purchase order by WhatsApp.", "Set an Expiry date on perishable items: expired or soon-to-expire products are flagged in Products, on the sale cards and on Home."], tip: "Always enter the cost: profit reports and margins depend on it." },
    ar: { t: "إضافة المنتجات وإدارتها", i: "كل ما تبيعه يبدأ من هنا.", s: ["افتح 📦 المنتجات واضغط «إضافة منتج»: الاسم والرمز والسعر والتكلفة والمخزون والفئة والباركود (اختياري).", "عندك أصناف كثيرة؟ استخدم «استيراد المنتجات (CSV)»: نزّل النموذج واملأه ثم ارفعه.", "الهامش تحت التكلفة هو نسبة ربحك، والأحمر يعني أقل من 10%.", "بعد عدّ الرفوف اضغط 📋 جرد المخزون لتصحيح الكميات، و🧾 قائمة إعادة الطلب لإرسال طلب شراء عبر واتساب.", "حدّد «تاريخ الانتهاء» للمواد القابلة للتلف: تُعلَّم المنتجات المنتهية أو القريبة من الانتهاء في المنتجات وعلى بطاقات البيع وفي الرئيسية."], tip: "أدخل التكلفة دائماً، فتقارير الأرباح والهوامش تعتمد عليها." } },
  { id: "sale", ic: "🛒", tab: "pos", perm: "pos",
    en: { t: "Make a sale", i: "The screen your cashier uses all day.", s: ["Open 🛒 Sale. Tap Add on a product, scan with 📷, or type a name or barcode and press Enter (5*code adds 5 pieces).", "Pin your best sellers with ⭐ so they stay at the top.", "Change quantities in Current sale, add a 🏷 Discount, or press ⏸ Hold to park the sale and serve someone else; 📋 Held brings it back.", "Press Checkout and choose Cash, Card, Split (cash + card), Credit (pick the customer) or Other.", "Print the receipt or send it by WhatsApp. Choose 80 mm, 58 mm or A4 paper once on each device."], tip: "F2 jumps to the search box and F9 opens checkout." },
    ar: { t: "إجراء عملية بيع", i: "الشاشة التي يعمل عليها الكاشير طوال اليوم.", s: ["افتح 🛒 بيع. اضغط «إضافة» على المنتج، أو امسحه بالكاميرا 📷، أو اكتب الاسم أو الباركود واضغط Enter (الصيغة 5*الباركود تضيف 5 قطع).", "ثبّت أكثر المنتجات مبيعاً بنجمة ⭐ لتبقى في الأعلى.", "عدّل الكميات في «البيع الحالي» وأضف «🏷 الخصم»، أو اضغط «⏸ تعليق» لإيقاف البيع مؤقتاً وخدمة زبون آخر، ومن «📋 المعلّقة» تعيده.", "اضغط «الدفع» واختر نقداً أو بطاقة أو مقسّم (نقد + بطاقة) أو آجل (مع اختيار الزبون) أو أخرى.", "اطبع الفاتورة أو أرسلها عبر واتساب، واختر حجم الورق (80 ملم أو 58 ملم أو A4) مرة واحدة على كل جهاز."], tip: "F2 ينقلك إلى خانة البحث وF9 يفتح الدفع." } },
  { id: "shifts", ic: "💵", tab: "pos", perm: "pos",
    en: { t: "Shifts and the cash drawer", i: "Know exactly how much cash should be in the drawer.", s: ["At the start of the day press 💵 Shift, enter the cash in the drawer and open the shift.", "Every sale is added to the shift automatically (cash, card and other).", "At the end of the day press 💵 Shift, count the cash, enter it and close the shift.", "A difference of 0 shows green; anything else shows red."], tip: "Expected cash = opening cash + cash sales. Refunds and expenses paid from the drawer are not deducted." },
    ar: { t: "الورديات وصندوق النقد", i: "اعرف بالضبط كم يجب أن يكون في الصندوق من النقد.", s: ["في بداية اليوم اضغط 💵 الوردية وأدخل النقد الموجود في الصندوق ثم افتح الوردية.", "تُضاف كل عملية بيع إلى الوردية تلقائياً (نقد وبطاقة وأخرى).", "في نهاية اليوم اضغط 💵 الوردية وعُدّ النقد وأدخله ثم أغلق الوردية.", "الفرق صفر يظهر أخضر، وأي فرق آخر يظهر أحمر."], tip: "النقد المتوقع = النقد الافتتاحي + المبيعات النقدية. لا تُخصم المرتجعات ولا المصاريف المدفوعة من الصندوق." } },
  { id: "customers", ic: "👤", tab: "customers", perm: "customers",
    en: { t: "Customers and credit", i: "Sell on credit and keep every balance under control.", s: ["Open 👤 Customers → Add customer: name, phone with country code and an optional credit limit.", "At Checkout choose Credit and pick the customer; the amount is added to their balance.", "When they pay, press 💵 on their row to record the payment.", "Statement prints their account, and 💬 Remind sends a payment reminder by WhatsApp."], tip: "A credit limit of 0 means no limit." },
    ar: { t: "الزبائن والبيع الآجل", i: "بِع بالآجل وتحكّم في رصيد كل زبون.", s: ["افتح 👤 الزبائن ← «إضافة زبون»: الاسم والهاتف (مع رمز الدولة) وحد الائتمان إن أردت.", "عند «الدفع» اختر آجل ثم الزبون، فيُضاف المبلغ إلى رصيده.", "عندما يسدّد اضغط 💵 على صفّه لتسجيل الدفعة.", "«كشف الحساب» يطبع حركاته، و«💬 تذكير» يرسل له رسالة مطالبة عبر واتساب."], tip: "حد الائتمان 0 يعني بلا حد." } },
  { id: "sales", ic: "📊", tab: "orders", perm: "sales",
    en: { t: "Sales, returns and reports", i: "Review what you sold and how much you earned.", s: ["Open 📊 Sales: filter by period or payment type, or search by receipt number or item.", "Click any sale to reprint it or send it by WhatsApp.", "Owner only: Partial return puts the chosen items back in stock and refunds their value; Void sale cancels the whole receipt.", "📈 Profit report shows profit by product and category for the selected period; Export CSV is for your accountant.", "The daily (Z) report is on 🏠 Home."], tip: "Choose the period first, then open the profit report." },
    ar: { t: "المبيعات والمرتجعات والتقارير", i: "راجع ما بِعته وكم ربحت.", s: ["افتح 📊 المبيعات: صفِّ حسب الفترة أو طريقة الدفع، أو ابحث برقم الفاتورة أو الصنف.", "اضغط على أي عملية لإعادة طباعتها أو إرسالها عبر واتساب.", "للمالك فقط: «↩ مرتجع جزئي» يعيد الأصناف المختارة إلى المخزون ويحسب مبلغها، و«إلغاء البيع» يلغي الفاتورة كاملة.", "«📈 تقرير الأرباح» يعرض الربح حسب المنتج والفئة للفترة المختارة، و«تصدير CSV» لمحاسبك.", "التقرير اليومي (Z) موجود في 🏠 الرئيسية."], tip: "اختر الفترة أولاً ثم افتح تقرير الأرباح." } },
  { id: "expenses", ic: "💸", tab: "expenses", perm: "expenses",
    en: { t: "Track expenses", i: "Rent, salaries, bills: record them so profit stays accurate.", s: ["Open 💸 Expenses → Record expense: description and amount.", "Expenses are subtracted from the estimated profit in Sales and Home."], tip: "Record expenses regularly so the profit figures are reliable." },
    ar: { t: "تسجيل المصاريف", i: "الإيجار والرواتب والفواتير: سجّلها لتبقى أرقام الربح دقيقة.", s: ["افتح 💸 المصاريف ← «تسجيل مصروف»: الوصف والمبلغ.", "تُخصم المصاريف من الربح التقديري في المبيعات والرئيسية."], tip: "سجّل المصاريف بانتظام لتكون أرقام الأرباح موثوقة." } },
  { id: "requests", ic: "🔔", tab: "requests", perm: "requests",
    en: { t: "Orders from your customers", i: "Let customers send you orders from their phones.", s: ["In ⚙️ Settings turn on Accept customer orders, then copy the Menu link: share it or turn it into a QR code.", "New orders ring 🔔 in the 🔔 Orders tab.", "Press 'To cart': the order turns green and cannot be added twice.", "Finish it at Checkout and it leaves the list automatically."], tip: "If you empty the cart without selling, the order goes back to normal." },
    ar: { t: "طلبات الزبائن", i: "اترك زبائنك يرسلون طلباتهم من هواتفهم.", s: ["في ⚙️ الإعدادات فعّل «استقبال طلبات الزبائن» ثم انسخ «رابط القائمة» وشاركه أو حوّله إلى QR.", "تصلك الطلبات الجديدة مع تنبيه 🔔 في تبويب 🔔 الطلبات.", "اضغط زر «To cart» (إلى السلة) فيتحول الطلب إلى الأخضر ولا يمكن إضافته مرتين.", "أتمم البيع من «الدفع» فيختفي الطلب من القائمة تلقائياً."], tip: "إذا أفرغت السلة دون بيع يعود الطلب إلى حالته العادية." } },
  { id: "staff", ic: "👥", tab: "staff", perm: "owner",
    en: { t: "Staff and payroll", i: "Your team, their salaries and what each person can access.", s: ["Open 👥 Staff and press ➕ Add team member: name, login email, password (min 8), job title, phone and monthly salary, then tick the pages they may use.", "Each card shows the salary, what was paid this month and what remains. Use ‹ › to change the month.", "Press 💵 Pay salary to record a salary payment, an advance, a bonus or a deduction. Payments are added to Expenses (category Salaries) automatically, so they reduce your profit.", "Press 🧾 Payslip to print it or send it by WhatsApp. ✏️ Edit changes the salary and details, 🔑 Access changes permissions, and ⋯ disables the member, resets the password or removes them.", "The 🧾 Activity log in Settings records who did what and when. Closing the browser tab signs everyone out automatically."], tip: "A salary is recorded as an expense on the day you pay it, not on the day it is due." },
    ar: { t: "الموظفون والرواتب", i: "فريقك ورواتبهم وما يستطيع كل شخص الوصول إليه.", s: ["افتح 👥 الموظفون واضغط ➕ إضافة موظف: الاسم وبريد الدخول وكلمة المرور (8 أحرف على الأقل) والمسمى الوظيفي والهاتف والراتب الشهري، ثم حدّد الصفحات المسموحة له.", "تعرض كل بطاقة الراتب وما دُفع هذا الشهر وما تبقّى. استخدم ‹ › لتغيير الشهر.", "اضغط 💵 صرف راتب لتسجيل دفعة راتب أو سلفة أو مكافأة أو خصم. تُضاف الدفعات تلقائياً إلى المصاريف (فئة الرواتب) فتُخصم من أرباحك.", "اضغط 🧾 قسيمة الراتب لطباعتها أو إرسالها عبر واتساب. ✏️ تعديل يغيّر الراتب والبيانات، و🔑 الصلاحيات تغيّر ما يستطيع فعله، و⋯ لتعطيل الموظف أو إعادة تعيين كلمة المرور أو حذفه.", "«🧾 سجل النشاط» في الإعدادات يسجّل من فعل ماذا ومتى. إغلاق تبويب المتصفح يسجّل خروج الجميع تلقائياً."], tip: "يُسجَّل الراتب مصروفاً في يوم صرفه وليس في يوم استحقاقه." } },
  { id: "tips", ic: "⚡", tab: "", perm: "",
    en: { t: "Shortcuts and tips", i: "Small things that save time every day.", s: ["🌐 switches between Arabic and English; 🌙 switches dark mode.", "To install the app, use your browser menu → Add to Home screen.", "Favourites and paper size are saved separately on each device."], tip: "Reopen this guide any time from the 📖 button at the top." },
    ar: { t: "نصائح واختصارات", i: "أشياء صغيرة توفّر عليك الوقت كل يوم.", s: ["🌐 يبدّل بين العربية والإنجليزية، و🌙 يبدّل الوضع الداكن.", "لتثبيت التطبيق: من قائمة المتصفح اختر «إضافة إلى الشاشة الرئيسية».", "المفضلة وحجم الورق يُحفظان على كل جهاز على حدة."], tip: "افتح هذا الدليل متى شئت من زر 📖 في الأعلى." } }
];
const GUI = {
  en: { title: "Help center", search: "Search the guide…", close: "✕ Close", tip: "💡 Tip", open: "Open this page →", done: "Mark as done", doneOk: "✓ Done", none: "Nothing matches your search." },
  ar: { title: "مركز المساعدة", search: "ابحث في الدليل…", close: "✕ إغلاق", tip: "💡 نصيحة", open: "افتح هذه الصفحة ←", done: "تمّ إنجازه", doneOk: "✓ تم", none: "لا توجد نتائج مطابقة." }
};
document.head.appendChild(document.createElement("style")).textContent = `#guide{position:fixed;inset:0;z-index:90;background:var(--bg);color:var(--ink);overflow:auto}
#guide .gh{position:sticky;top:0;z-index:3;background:var(--dk);color:#fff;padding:12px 20px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
#guide .gh img{width:34px;height:34px;border-radius:9px}#guide .gh b{font-size:18px}
#guide .gh input{flex:1;min-width:150px;max-width:360px;margin-inline-start:auto}
#guide .gbar{position:sticky;top:58px;z-index:3;height:5px;background:rgba(148,163,184,.35)}#guide .gbar i{display:block;height:100%;width:0;background:var(--grn);transition:width .3s}
#guide .gw{display:grid;grid-template-columns:250px 1fr;gap:26px;max-width:1080px;margin:0 auto;padding:22px 20px 70px}
#guide .gs{position:sticky;top:84px;align-self:start;display:flex;flex-direction:column;gap:3px}
#guide .gs button{background:none;border:0;color:inherit;font:inherit;text-align:start;padding:9px 12px;border-radius:10px;cursor:pointer;display:flex;align-items:center;gap:9px}
#guide .gs button:hover{background:rgba(37,99,235,.12)}
#guide .gc{background:var(--card);border:1px solid rgba(148,163,184,.35);border-radius:16px;padding:20px 22px;margin-bottom:16px;box-shadow:0 2px 12px rgba(15,23,42,.06);scroll-margin-top:90px}
#guide .gt{display:flex;align-items:center;gap:12px}#guide .gt h2{margin:0;font-size:20px}
#guide .gi{width:42px;height:42px;border-radius:12px;background:rgba(37,99,235,.14);display:grid;place-items:center;font-size:22px;flex:none}
#guide ol{list-style:none;counter-reset:s;margin:12px 0;padding:0}
#guide li{counter-increment:s;display:flex;gap:12px;margin:11px 0;line-height:1.6}
#guide li::before{content:counter(s);flex:none;width:26px;height:26px;border-radius:50%;background:var(--pri);color:#fff;font-weight:700;font-size:13px;display:grid;place-items:center;margin-top:1px}
#guide .tip{border-inline-start:4px solid var(--grn);background:rgba(34,197,94,.1);padding:10px 14px;border-radius:8px;margin:12px 0}
#guide .ga{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px}
@media(max-width:760px){#guide .gw{grid-template-columns:1fr;gap:10px}#guide .gs{position:static;flex-direction:row;overflow-x:auto;padding-bottom:6px}#guide .gs button{white-space:nowrap;border:1px solid rgba(148,163,184,.4)}}`;
const gDone = () => { try { return JSON.parse(localStorage.getItem("guideDone") || "[]") } catch (_) { return [] } };
const closeGuide = () => { $("guide")?.remove(); document.body.style.overflow = "" };
function fillGuide() {
  const L = LANG === "ar" ? "ar" : "en", U = GUI[L], q = $("gq").value.trim().toLowerCase(), done = gDone(), all = GUIDE.filter(x => x.perm === "owner" ? me.owner : !x.perm || can(x.perm)), list = all.filter(x => !q || JSON.stringify(x[L]).toLowerCase().includes(q)), nd = all.filter(x => done.includes(x.id)).length;
  $("gp").style.width = (all.length ? Math.round(nd / all.length * 100) : 0) + "%";
  $("gs").innerHTML = list.map(x => `<button data-j="${x.id}"><span>${x.ic}</span><span>${x[L].t}</span>${done.includes(x.id) ? '<span style="margin-inline-start:auto;color:var(--grn)">✓</span>' : ""}</button>`).join("");
  $("gm").innerHTML = list.map(x => { const c = x[L], t = x.tab && document.querySelector(`[data-p="${x.tab}"]`), ok = t && !t.classList.contains("hidden"); return `<section class="gc" id="g-${x.id}"><div class="gt"><span class="gi">${x.ic}</span><h2>${c.t}</h2></div><p class="mut">${c.i}</p><ol>${c.s.map(z => `<li><span>${z}</span></li>`).join("")}</ol>${c.tip ? `<div class="tip"><b>${U.tip}</b> ${c.tip}</div>` : ""}<div class="ga">${ok ? `<button class="pri" data-o="${x.tab}">${U.open}</button>` : ""}<button class="lt" data-d="${x.id}">${done.includes(x.id) ? U.doneOk : U.done}</button></div></section>` }).join("") || `<p class="mut">${U.none}</p>`;
  $("gs").querySelectorAll("[data-j]").forEach(b => b.onclick = () => $("g-" + b.dataset.j).scrollIntoView({ behavior: "smooth", block: "start" }));
  $("gm").querySelectorAll("[data-o]").forEach(b => b.onclick = () => { closeGuide(); document.querySelector(`[data-p="${b.dataset.o}"]`).click() });
  $("gm").querySelectorAll("[data-d]").forEach(b => b.onclick = () => { const d = gDone(), i = d.indexOf(b.dataset.d); i < 0 ? d.push(b.dataset.d) : d.splice(i, 1); try { localStorage.setItem("guideDone", JSON.stringify(d)) } catch (_) { } fillGuide() })
}
function openGuide() {
  const U = GUI[LANG === "ar" ? "ar" : "en"]; let g = $("guide"); if (!g) { g = document.createElement("div"); g.id = "guide"; document.body.append(g) }
  g.innerHTML = `<div class="gh"><img src="icon-192.png" alt=""><b>${U.title}</b><input id="gq" placeholder="${U.search}" autocomplete="off"><button class="lt" id="gx">${U.close}</button></div><div class="gbar"><i id="gp"></i></div><div class="gw"><nav class="gs" id="gs"></nav><main id="gm"></main></div>`;
  document.body.style.overflow = "hidden"; $("gx").onclick = closeGuide; $("gq").oninput = fillGuide; fillGuide()
}
addEventListener("keydown", e => { if (!$("guide")) return; if (e.key === "Escape") closeGuide(); else if (e.key === "F2" || e.key === "F9") e.stopImmediatePropagation() }, true);
$("langBtn").addEventListener("click", () => { if ($("guide")) openGuide() });
$("logout").before(Object.assign(document.createElement("button"), { className: "lt", id: "guideBtn", textContent: "📖 Guide", onclick: openGuide }));

/* ---------- Reorder list: low-stock items with an editable order quantity, sent by WhatsApp ---------- */
$("scBtn").after(Object.assign(document.createElement("button"), { className: "lt", id: "roBtn", textContent: "🧾 Reorder list" }));
$("roBtn").onclick = () => {
  const lw = Number(S.set.low) || 0, low = S.products.filter(p => (Number(p.stock) || 0) <= lw).sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0));
  if (!low.length) return toast("Everything is well stocked 🎉");
  modal(`<h2>🧾 Reorder list</h2><p class="mut">Items at or below the low-stock level. Edit the quantity to order.</p><div style="max-height:46vh;overflow:auto"><table><thead><tr><th>Item</th><th>Stock</th><th>Order</th></tr></thead><tbody id="roT">${low.map(p => `<tr><td>${esc(p.emoji || "📦")} ${esc(p.name)}</td><td>${Number(p.stock) || 0}</td><td><input type="number" min="0" step="1" style="width:80px" data-k="${esc(p.k)}" value="${Math.max(1, lw * 2 - (Number(p.stock) || 0))}"></td></tr>`).join("")}</tbody></table></div><button class="grn full" id="roWa">💬 Send by WhatsApp</button><button class="lt full" id="roCp">Copy list</button>`);
  const text = () => `*${S.set.name}* — ${LANG === "ar" ? "طلب شراء" : "Purchase order"}\n` + [...$("roT").querySelectorAll("input")].filter(i => Number(i.value) >= 1).map(i => `• ${low.find(p => p.k === i.dataset.k).name} × ${Math.floor(Number(i.value))}`).join("\n");
  $("roWa").onclick = () => window.open("https://wa.me/?text=" + encodeURIComponent(text()), "_blank", "noopener");
  $("roCp").onclick = async () => { try { await navigator.clipboard.writeText(text()); toast("Copied.") } catch (_) { toast("Could not copy.", true) } }
};

/* ---------- Profit report: by product and by category, for the orders currently shown in the Orders tab ---------- */
$("csv").after(Object.assign(document.createElement("button"), { className: "lt", id: "prBtn", textContent: "📈 Profit report" }));
$("prBtn").onclick = () => {
  const P = {}, C = {}, rd = x => Math.round(x * 100) / 100;
  shown.filter(o => !o.voided).forEach(o => {
    const sub = (o.items || []).reduce((a, i) => a + Number(i.price || 0) * (Number(i.qty) || 0), 0), ratio = sub > 0 ? Number(o.total) / sub : 1;
    (o.items || []).forEach(i => { const q = Number(i.qty) || 0, r = P[i.name] ||= { n: i.name, q: 0, rev: 0, cost: 0, cat: (S.products.find(x => x.k === i.id) || {}).category || "—" }; r.q += q; r.rev += Number(i.price || 0) * q * ratio; r.cost += Number(i.cost || 0) * q })
  });
  const rows = Object.values(P).map(r => ({ ...r, pr: r.rev - r.cost })).sort((a, b) => b.pr - a.pr);
  if (!rows.length) return toast("No sales in this period.", true);
  rows.forEach(r => { const c = C[r.cat] ||= { n: r.cat, rev: 0, pr: 0 }; c.rev += r.rev; c.pr += r.pr });
  const mg = (p, r) => r > 0 ? Math.round(p / r * 100) + "%" : "—", cell = v => `"${String(v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
  modal(`<h2>📈 Profit report</h2><p class="mut">Based on the filters currently selected in Orders (voided sales excluded).</p><div style="max-height:56vh;overflow:auto"><h3>By category</h3><table><thead><tr><th>Category</th><th>Revenue</th><th>Profit</th></tr></thead><tbody>${Object.values(C).sort((a, b) => b.pr - a.pr).map(c => `<tr><td>${esc(c.n)}</td><td>${m(rd(c.rev))}</td><td>${m(rd(c.pr))} <small class="mut">${mg(c.pr, c.rev)}</small></td></tr>`).join("")}</tbody></table><h3>By product</h3><table><thead><tr><th>Item</th><th>Qty</th><th>Revenue</th><th>Profit</th></tr></thead><tbody>${rows.slice(0, 40).map(r => `<tr><td>${esc(r.n)}</td><td>${r.q}</td><td>${m(rd(r.rev))}</td><td style="color:${r.pr < 0 ? "var(--red)" : "inherit"}">${m(rd(r.pr))} <small class="mut">${mg(r.pr, r.rev)}</small></td></tr>`).join("")}</tbody></table></div><button class="lt full" id="prCsv">Export CSV</button>`);
  $("prCsv").onclick = () => { const t = "\ufeff" + [["Product", "Category", "Qty", "Revenue", "Cost", "Profit"], ...rows.map(r => [r.n, r.cat, r.q, rd(r.rev), rd(r.cost), rd(r.pr)])].map(l => l.map(cell).join(",")).join("\n"), a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([t], { type: "text/csv;charset=utf-8" })); a.download = "profit-report.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }
};

/* ---------- Expiry dates: flag expired / soon-to-expire products (30-day window) ---------- */
PAT.push([/^Expires in (\d+) days?$/, "ينتهي بعد $1 يوم"]);
const expDays = p => Math.round((new Date(p.expiry + "T00:00:00") - new Date(new Date().toDateString())) / 864e5);
const expLabel = d => d < 0 ? "Expired" : d === 0 ? "Expires today" : `Expires in ${d} day${d === 1 ? "" : "s"}`;
function expBadge(p) { if (!p.expiry) return ""; const d = expDays(p); return `<div style="font-size:11px;color:${d < 0 ? "var(--red)" : d <= 30 ? "#b45309" : "var(--mut)"}"><span>⏳</span> <span>${d <= 30 ? expLabel(d) : esc(p.expiry)}</span></div>` }
function expTag(p) { if (!p.expiry) return ""; const d = expDays(p); return d > 30 ? "" : `<div><span class="badge" style="background:${d < 0 ? "#fee2e2;color:#b91c1c" : "#fef3c7;color:#92400e"}">${expLabel(d)}</span></div>` }

/* =====================================================================
   Suppliers & purchases  +  Loyalty points
   ===================================================================== */
NAVP.suppliers = "products";
var LOY = { on: false, earn: 0, value: 0, min: 0 };
const ptsOf = id => Number((S.points || {})[id]) || 0, rd2 = x => Math.round(x * 100) / 100, byName = () => me.owner ? "Owner" : (me.name || "Staff");

/* ---- loyalty: checkout helpers ---- */
function lyHTML() { return LOY.on && S.customers.length ? `<div id="lyBox"><label>⭐ Loyalty customer (optional)</label><select id="lySel"><option value="">—</option>${S.customers.map(c => `<option value="${esc(c.k)}">${esc(c.name)} · ⭐ ${ptsOf(c.k)}</option>`).join("")}</select><div id="lyUseBox" class="hidden"><label>Redeem points</label><input id="lyUse" type="number" min="0" step="1" value="0"><div class="row"><span class="mut">Discount</span><b id="lyVal">—</b></div></div></div>` : "" }
function lyRed() {
  const sel = $("lySel"), cr = $("pay").value === "Credit"; if (!sel || !sel.value || cr) return { cid: sel && !cr ? sel.value : "", pts: 0, val: 0 };
  const have = ptsOf(sel.value), tg = totals().t, u = have >= LOY.min && LOY.value > 0 ? Math.max(0, Math.min(Math.floor(Number($("lyUse").value) || 0), have, Math.floor(tg / LOY.value + 1e-9))) : 0;
  return { cid: sel.value, pts: u, val: rd2(u * LOY.value) }
}
function lyUi(ly, net) {
  if ($("ckT")) { $("ckT").textContent = m(net); $("ckT2").textContent = m2(net) } const sel = $("lySel"); if (!sel) return;
  $("lyBox").classList.toggle("hidden", $("pay").value === "Credit"); $("lyUseBox").classList.toggle("hidden", !(sel.value && ptsOf(sel.value) >= LOY.min && LOY.value > 0)); $("lyVal").textContent = ly.val > 0 ? "− " + m(ly.val) : "—"
}
/* ---- loyalty: settings and manual adjustment (owner) ---- */
$("cuSearch").before(Object.assign(document.createElement("button"), { className: "lt hidden", id: "lyBtn", textContent: "⭐ Loyalty program", style: "margin-inline-end:8px" }));
$("lyBtn").onclick = () => {
  modal(`<h2>⭐ Loyalty program</h2><label class="chk"><input type="checkbox" id="lcOn" ${LOY.on ? "checked" : ""}> Enable loyalty points</label><label>Points earned per 1 spent</label><input id="lcE" type="number" min="0" step="any" value="${LOY.earn || 1}"><label>Value of 1 point</label><input id="lcV" type="number" min="0" step="any" value="${LOY.value || 0.01}"><label>Minimum points to redeem</label><input id="lcM" type="number" min="0" step="1" value="${LOY.min || 100}"><p class="mut" id="lcX"></p><button class="pri full" id="lcS">Save</button>`);
  const ex = () => { const e = Math.floor(100 * (Number($("lcE").value) || 0)); $("lcX").textContent = LANG === "ar" ? `مثال: شراء بـ 100 يمنح ${e} نقطة قيمتها ${m(rd2(e * (Number($("lcV").value) || 0)))}` : `Example: spending 100 earns ${e} points, worth ${m(rd2(e * (Number($("lcV").value) || 0)))}` };
  $("lcE").oninput = $("lcV").oninput = ex; ex();
  $("lcS").onclick = async () => { const c = { on: $("lcOn").checked, earn: Number($("lcE").value), value: Number($("lcV").value), min: Math.max(0, Math.floor(Number($("lcM").value) || 0)) }; if (!(c.earn >= 0) || !(c.value >= 0)) return toast("Enter a valid amount.", true); try { await set(ref(db, base + "/loyalty/config"), c); logA("Loyalty settings", c.on ? "on" : "off"); $("modal").classList.remove("open"); toast("Settings saved.") } catch (x) { toast(err(x), true) } }
};
$("cuTable").addEventListener("click", e => {
  const b = e.target.closest("[data-cy]"); if (!b) return; const c = S.customers.find(x => x.k === b.dataset.cy); if (!c) return;
  modal(`<h3>⭐ Points · ${esc(c.name)}</h3><label>New points balance</label><input id="apV" type="number" min="0" step="1" value="${ptsOf(c.k)}"><button class="pri full" id="apS">Save</button>`);
  $("apS").onclick = async () => { const v = Math.floor(Number($("apV").value)); if (!(v >= 0)) return toast("Enter a valid amount.", true); try { await set(ref(db, `${base}/points/${c.k}`), v); logA("Points adjusted", c.name + " → " + v); $("modal").classList.remove("open"); toast("Settings saved.") } catch (x) { toast(err(x), true) } }
});

/* ---- suppliers page ---- */
function rSup() {
  if (!$("spTable")) return; const SU = S.suppliers || [], PU = S.purchases || [], now = new Date(), mo = PU.filter(p => { const d = dt(p.date); return d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear() });
  $("spStats").innerHTML = [["We owe suppliers", m(SU.reduce((t, x) => t + Math.max(0, Number(x.balance) || 0), 0))], ["Suppliers", SU.length], ["Purchases this month", m(mo.reduce((t, p) => t + Number(p.total || 0), 0))]].map(([a, b]) => `<div class="stat"><small>${a}</small><b>${b}</b></div>`).join("");
  $("spTable").innerHTML = SU.map(x => `<tr><td><b>${esc(x.name)}</b>${x.note ? `<div class="mut" style="font-size:11px">${esc(x.note)}</div>` : ""}</td><td>${esc(x.phone || "—")}</td><td><b style="color:${Number(x.balance) > .005 ? "var(--red)" : "var(--grn)"}">${m(Number(x.balance) || 0)}</b></td><td><button class="pri" data-sr="${esc(x.k)}">📦 Receive goods</button> <button class="grn" data-sp="${esc(x.k)}">💵 Pay</button> <button class="lt" data-ss="${esc(x.k)}">Statement</button> <button class="lt" data-se="${esc(x.k)}">Edit</button></td></tr>`).join("") || '<tr><td colspan="4" class="mut">No suppliers yet.</td></tr>';
  $("puTable").innerHTML = [...PU].reverse().slice(0, 30).map(p => { const d = dt(p.date); return `<tr><td>${esc(d ? d.toLocaleDateString() : "—")}</td><td>${esc(p.supplierName)}</td><td>${Object.values(p.items || {}).length}</td><td>${m(p.total)}</td><td>${m(p.paid)}</td><td><button class="lt" data-pv="${esc(p.k)}">View</button></td></tr>` }).join("") || '<tr><td colspan="6" class="mut">No purchases yet.</td></tr>'
}
$("spForm").onsubmit = async ev => {
  ev.preventDefault(); const n = $("spName").value.trim(); if (!n) return toast("Enter the supplier name.", true);
  try { await set(push(ref(db, base + "/suppliers")), { name: n, phone: $("spPhone").value.trim(), note: $("spNote").value.trim(), balance: 0 }); ev.target.reset(); logA("Supplier added", n); toast("Supplier added.") } catch (x) { toast(err(x), true) }
};
$("p-suppliers").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const d = b.dataset; if (d.sr) recvGoods(d.sr); else if (d.sp) payMod(d.sp); else if (d.ss) supStmt(d.ss); else if (d.se) supEdit(d.se); else if (d.pv) purView(d.pv) });
const supOf = k => (S.suppliers || []).find(x => x.k === k);
function supEdit(k) {
  const x = supOf(k); if (!x) return;
  modal(`<h3>Edit · ${esc(x.name)}</h3><div class="fg"><div><label>Name</label><input id="seN" maxlength="100" value="${esc(x.name)}"></div><div><label>Phone (with country code)</label><input id="seP" maxlength="30" value="${esc(x.phone || "")}"></div><div><label>Note (optional)</label><input id="seT" maxlength="200" value="${esc(x.note || "")}"></div></div><button class="pri full" id="seS">Save changes</button>${me.owner && Math.abs(Number(x.balance) || 0) < .005 ? '<button class="red full" id="seD">Delete</button>' : ""}`);
  $("seS").onclick = async () => { const n = $("seN").value.trim(); if (!n) return toast("Enter the supplier name.", true); try { await update(ref(db, `${base}/suppliers/${k}`), { name: n, phone: $("seP").value.trim(), note: $("seT").value.trim() }); logA("Supplier edited", n); $("modal").classList.remove("open"); toast("Supplier updated.") } catch (z) { toast(err(z), true) } };
  if ($("seD")) $("seD").onclick = async () => { if (!cf("Delete this supplier?")) return; try { await remove(ref(db, `${base}/suppliers/${k}`)); logA("Supplier deleted", x.name); $("modal").classList.remove("open") } catch (z) { toast(err(z), true) } }
}
function recvGoods(sid) {
  const sup = supOf(sid); if (!sup) return; const L = [], tot = () => rd2(L.reduce((t, l) => t + l.qty * l.cost, 0));
  modal(`<h2>📦 Receive goods · ${esc(sup.name)}</h2><label>Product</label><select id="rgP">${S.products.map(p => `<option value="${esc(p.k)}">${esc(p.name)}</option>`).join("")}</select><div class="fg"><div><label>Qty</label><input id="rgQ" type="number" min="1" step="1" value="1"></div><div><label>Unit cost</label><input id="rgC" type="number" min="0" step="any"></div><button class="lt" id="rgA">Add line</button></div><div id="rgL" style="margin:10px 0"></div><div class="row"><b>Total</b><b id="rgT">—</b></div><label>Paid now</label><input id="rgD" type="number" min="0" step="any" value="0"><button class="grn full" id="rgGo">Save purchase</button>`);
  const pc = () => { const p = S.products.find(x => x.k === $("rgP").value); $("rgC").value = p ? Number(p.cost) || 0 : 0 }, draw = () => { $("rgL").innerHTML = L.map((l, i) => `<div class="row"><span>${esc(l.name)} <small class="mut">${l.qty} × ${m(l.cost)}</small></span><span><b>${m(rd2(l.qty * l.cost))}</b> <button class="red" data-x="${i}">✕</button></span></div>`).join(""); $("rgT").textContent = L.length ? m(tot()) : "—" };
  pc(); $("rgP").onchange = pc;
  $("rgA").onclick = () => { const p = S.products.find(x => x.k === $("rgP").value), q = Math.floor(Number($("rgQ").value)), c = Number($("rgC").value); if (!p || !(q >= 1) || !(c >= 0) || $("rgC").value === "") return toast("Check product details.", true); const e = L.find(l => l.id === p.k); if (e) { e.cost = rd2((e.qty * e.cost + q * c) / (e.qty + q)); e.qty += q } else L.push({ id: p.k, name: p.name, qty: q, cost: c }); draw() };
  $("rgL").onclick = e => { const b = e.target.closest("[data-x]"); if (b) { L.splice(+b.dataset.x, 1); draw() } };
  $("rgGo").onclick = async () => {
    if (!L.length) return toast("Add at least one item.", true); const total = tot(), paid = rd2(Number($("rgD").value) || 0); if (paid < 0 || paid > total + .005) return toast("Paid cannot exceed the total.", true);
    const u = {}, now = new Date().toISOString(); u[`${base}/purchases/${push(ref(db, base + "/purchases")).key}`] = { supplier: sup.k, supplierName: sup.name, date: now, items: L.map(l => ({ id: l.id, name: l.name, qty: l.qty, cost: l.cost })), total, paid, by: byName() };
    L.forEach(l => { const p = S.products.find(x => x.k === l.id); if (!p) return; const st = Number(p.stock) || 0, oc = Number(p.cost) || 0; u[`${base}/products/${p.k}/stock`] = st + l.qty; u[`${base}/products/${p.k}/cost`] = rd2((st * oc + l.qty * l.cost) / (st + l.qty)) });
    u[`${base}/suppliers/${sup.k}/balance`] = rd2((Number(sup.balance) || 0) + total - paid); $("rgGo").disabled = true;
    try { await update(ref(db), u); logA("Purchase", sup.name + " · " + m(total)); $("modal").classList.remove("open"); toast("Purchase saved.") } catch (x) { $("rgGo").disabled = false; toast(err(x), true) }
  }
}
function payMod(sid) {
  const x = supOf(sid); if (!x) return; modal(`<h3>Pay supplier · ${esc(x.name)}</h3><p class="mut">Balance: ${m(Number(x.balance) || 0)}</p><label>Amount</label><input id="spA" type="number" min=".01" step="any" value="${Math.max(0, Number(x.balance) || 0) || ""}"><label>Note (optional)</label><input id="spN" maxlength="200"><button class="grn full" id="spGo">Save</button>`);
  $("spGo").onclick = async () => {
    const a = rd2(Number($("spA").value)); if (!(a > 0)) return toast("Enter a valid amount.", true); const u = {}, note = $("spN").value.trim();
    u[`${base}/spayments/${push(ref(db, base + "/spayments")).key}`] = { supplier: x.k, supplierName: x.name, amount: a, date: new Date().toISOString(), by: byName(), ...(note ? { note } : {}) }; u[`${base}/suppliers/${x.k}/balance`] = rd2((Number(x.balance) || 0) - a); $("spGo").disabled = true;
    try { await update(ref(db), u); logA("Supplier payment", x.name + " · " + m(a)); $("modal").classList.remove("open"); toast("Payment saved.") } catch (z) { $("spGo").disabled = false; toast(err(z), true) }
  }
}
function supStmt(sid) {
  const x = supOf(sid); if (!x) return; const ev = [...(S.purchases || []).filter(p => p.supplier === sid).map(p => ({ d: p.date, a: "Purchase", v: Number(p.total) - Number(p.paid), t: `${m(p.total)} · ${Object.values(p.items || {}).length}` })), ...(S.spay || []).filter(p => p.supplier === sid).map(p => ({ d: p.date, a: "Payment", v: -Number(p.amount), t: m(p.amount) }))].sort((a, b) => String(b.d).localeCompare(String(a.d)));
  modal(`<h3>Statement · ${esc(x.name)}</h3><div class="row"><span class="mut">Balance</span><b style="color:${Number(x.balance) > .005 ? "var(--red)" : "var(--grn)"}">${m(Number(x.balance) || 0)}</b></div><p class="mut">Recent activity</p><div style="max-height:50vh;overflow:auto">${ev.map(e => { const d = dt(e.d); return `<div class="row"><span><b>${e.a}</b> <small class="mut">${esc(d ? d.toLocaleString() : "")}</small></span><span>${e.t}</span></div>` }).join("") || '<p class="mut">No activity yet.</p>'}</div>`)
}
function purView(pk) {
  const p = (S.purchases || []).find(x => x.k === pk); if (!p) return;
  modal(`<h3>${esc(p.supplierName)}</h3><p class="mut">${esc((dt(p.date) || new Date()).toLocaleString())} · ${esc(p.by || "")}</p><table style="min-width:0"><thead><tr><th>Item</th><th>Qty</th><th>Unit cost</th><th>Total</th></tr></thead><tbody>${Object.values(p.items || {}).map(i => `<tr><td>${esc(i.name)}</td><td>${Number(i.qty)}</td><td>${m(i.cost)}</td><td>${m(rd2(i.qty * i.cost))}</td></tr>`).join("")}</tbody></table><div class="row"><b>Total</b><b>${m(p.total)}</b></div><div class="row"><span class="mut">Paid</span><b>${m(p.paid)}</b></div>`)
}

/* =====================================================================
   Performance & resilience layer: built for long shifts, big catalogues and busy counters
   ===================================================================== */
var gridN = 60, ptN = 150, ordN = 200, cuN = 200, NET = true;
function debounce(f, ms) { let t = 0; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms) } }
function syncBadges() { const q = new Map(S.cart.map(i => [i.id, i.qty])); document.querySelectorAll("#pGrid [data-cb]").forEach(b => { const n = q.get(b.dataset.cb); b.style.display = n ? "inline-block" : "none"; if (n) b.textContent = "× " + n }) }
function rCart() { rCart0(); syncBadges() }
function moreRow(id, tb, total, lim, bump, redo) { if (total <= lim || tb.rows.length < lim) return; tb.insertAdjacentHTML("beforeend", `<tr><td colspan="9" style="text-align:center"><button class="lt" id="${id}"><span>Show more</span></button></td></tr>`); $(id).onclick = () => { bump(); redo() } }
function rPTable() { rPTable0(); moreRow("ptMore", $("pTable"), S.products.length, ptN, () => ptN += 150, rPTable) }
function rOrders() { rOrders0(); moreRow("ordMore", $("oTable"), shown.length, ordN, () => ordN += 200, rOrders) }
function rCust() { rCust0(); moreRow("cuMore", $("cuTable"), S.customers.length, cuN, () => cuN += 200, rCust) }
/* Data events arrive in bursts: draw at most once per 80 ms, and only the page that is on screen */
var _rt = 0;
function allNow() { rCart(); rReq(); const p = (document.querySelector(".page:not(.hidden)") || {}).id || ""; if (p === "p-home") rHome(); else if (p === "p-pos") { rCats(); rProducts() } else if (p === "p-customers") rCust(); else if (p === "p-products") rPTable(); else if (p === "p-orders") rOrders(); else if (p === "p-expenses") rExp(); else if (p === "p-staff") rStaff() }
function all() { if (_rt) return; _rt = setTimeout(() => { _rt = 0; allNow() }, 80) }
document.querySelectorAll(".nav button").forEach(b => b.addEventListener("click", () => { ordN = 200; ptN = 150; cuN = 200; allNow() }));
/* typing in search boxes redraws once the person pauses */
["fQ", "cuSearch"].forEach(id => { const el = $(id); let t = 0; el.addEventListener("input", e => { if (e.__d) return; e.stopImmediatePropagation(); clearTimeout(t); t = setTimeout(() => { const ev = new Event("input", { bubbles: true }); ev.__d = 1; el.dispatchEvent(ev) }, 160) }, true) });
/* connection indicator: a sale cannot be saved without a connection */
document.body.append(Object.assign(document.createElement("div"), { id: "netBar", className: "hidden", textContent: "⚠ Offline — reconnecting…" }));
var _nt = 0; onValue(ref(db, ".info/connected"), sn => { NET = sn.val() === true; clearTimeout(_nt); _nt = setTimeout(() => $("netBar").classList.toggle("hidden", NET), NET ? 0 : 2500) });
/* do not lose a sale in progress by closing the tab by mistake */
addEventListener("beforeunload", e => { if (S.cart && S.cart.length) { e.preventDefault(); e.returnValue = "" } });

/* =====================================================================
   Staff & payroll: a full page for the team, salaries and access.
   Salary payments are written to Expenses (category "Salaries") so profit stays honest.
   ===================================================================== */
NAVP.staff = "__owner";
{ const t = document.querySelector('[data-sec="team"]'); if (t) { t.removeAttribute("data-sec"); t.classList.remove("hidden"); $("sfTeam").append(t); $("tTable").closest(".panel").classList.add("hidden"); const tb = document.querySelector('#sTabs [data-s="team"]'); if (tb) tb.classList.add("hidden") } }
const ym = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
var sfMonth = ym(new Date());
const sfLabel = () => { const [y, mo] = sfMonth.split("-").map(Number); return new Date(y, mo - 1, 1).toLocaleDateString(LANG === "ar" ? "ar" : "en", { month: "long", year: "numeric" }) };
const sfCalc = x => { const pr = (S.payroll || []).filter(p => p.staff === x.k && p.month === sfMonth), sm = t => rd2(pr.filter(p => t.includes(p.type)).reduce((a, p) => a + Number(p.amount), 0)), salary = Number(x.salary) || 0, ded = sm(["deduction"]), paid = sm(["salary", "advance"]), bonus = sm(["bonus"]), due = Math.max(0, rd2(salary - ded)); return { salary, ded, paid, bonus, due, rem: Math.max(0, rd2(due - paid)), cash: rd2(paid + bonus) } };
const SF_G = ["linear-gradient(135deg,#3b82f6,#1d4ed8)", "linear-gradient(135deg,#22c55e,#15803d)", "linear-gradient(135deg,#f59e0b,#b45309)", "linear-gradient(135deg,#8b5cf6,#6d28d9)", "linear-gradient(135deg,#ec4899,#be185d)", "linear-gradient(135deg,#06b6d4,#0e7490)"];
const sfTypeLbl = t => ({ salary: "Salary payment", advance: "Advance", bonus: "Bonus", deduction: "Deduction (no cash)" })[t];
const sfTypeBadge = { salary: "background:#dbeafe;color:#1d4ed8", advance: "background:#fef3c7;color:#92400e", bonus: "background:#dcfce7;color:#166534", deduction: "background:#fee2e2;color:#b91c1c" };
function rStaff() {
  if (!$("sfGrid")) return; const ST = [...(S.staff || [])].sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0) || String(a.name).localeCompare(String(b.name))), act = ST.filter(x => x.active), C = x => sfCalc(x);
  $("sfMonth").textContent = sfLabel();
  $("sfStats").innerHTML = [["Active staff", `${act.length} / ${ST.length}`], ["Monthly payroll", m(act.reduce((t, x) => t + (Number(x.salary) || 0), 0))], ["Paid this month", m(rd2(ST.reduce((t, x) => t + C(x).cash, 0)))], ["Still to pay", m(rd2(act.reduce((t, x) => t + C(x).rem, 0)))]].map(([a, b]) => `<div class="stat"><small>${a}</small><b>${b}</b></div>`).join("") + '<div class="sf-note" style="grid-column:1/-1"><span>💡</span><span>Salaries you pay here are added to Expenses (category Salaries) automatically, so they reduce your profit.</span></div>';
  $("sfGrid").innerHTML = ST.map(x => { const c = C(x), pct = c.due > 0 ? Math.min(100, Math.round(c.paid / c.due * 100)) : 0, ini = String(x.name || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase(), g = SF_G[[...String(x.name)].reduce((a, ch) => a + ch.charCodeAt(0), 0) % SF_G.length];
    return `<div class="sf-card${x.active ? "" : " off"}"><div class="sf-h"><div class="sf-av" style="background:${g}">${esc(ini)}</div><div><b>${esc(x.name)}</b><div class="mut">${esc(x.jobTitle || "—")}</div><div class="mut" style="font-size:12px;overflow:hidden;text-overflow:ellipsis">${esc(x.email || "")}</div></div>${x.active ? '<span class="badge" style="background:#dcfce7;color:#166534">Active</span>' : '<span class="badge" style="background:#fee2e2;color:#b91c1c">Disabled</span>'}</div>
<div class="sf-sal"><div><small>Salary</small><b>${m(c.salary)}</b></div><div><small>Paid</small><b>${m(c.paid)}</b></div><div><small>Remaining</small><b style="color:${c.rem > 0 ? "var(--red)" : "var(--grn)"}">${m(c.rem)}</b></div></div>
<div class="sf-bar"><i style="width:${pct}%"></i></div>${c.ded || c.bonus ? `<div class="mut" style="font-size:12px">${c.ded ? `<span>Deductions</span> − ${m(c.ded)}  ` : ""}${c.bonus ? `<span>Bonus</span> + ${m(c.bonus)}` : ""}</div>` : ""}
<div class="sf-chips">${P.filter(k => x.perms && x.perms[k]).map(k => `<span class="badge">${PS[k]}</span>`).join("")}</div>
<div class="sf-btns"><button class="grn" data-sa="pay" data-k="${esc(x.k)}">💵 Pay salary</button><button class="lt" data-sa="slip" data-k="${esc(x.k)}">🧾 Payslip</button><button class="lt" data-sa="edit" data-k="${esc(x.k)}">✏️ Edit</button><button class="lt" data-sa="perm" data-k="${esc(x.k)}">🔑 Access</button><button class="lt" data-sa="more" data-k="${esc(x.k)}">⋯</button></div></div>` }).join("") || '<div class="sf-empty"><div class="big">👥</div><h3>No team members yet.</h3><p class="mut">Add your first team member to start tracking salaries.</p></div>';
  const H = (S.payroll || []).filter(p => p.month === sfMonth).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  $("sfHistN").textContent = H.length ? `${H.length} · ${sfLabel()}` : "";
  $("sfHist").innerHTML = H.map(p => { const d = dt(p.date); return `<tr><td>${esc(d ? d.toLocaleDateString() : "—")}</td><td><b>${esc(p.staffName)}</b>${p.note ? `<div class="mut" style="font-size:11px">${esc(p.note)}</div>` : ""}</td><td><span class="badge" style="${sfTypeBadge[p.type]}">${sfTypeLbl(p.type)}</span></td><td>${esc(p.month)}</td><td><b>${p.type === "deduction" ? "− " : ""}${m(p.amount)}</b></td><td><button class="lt" data-pd="${esc(p.k)}" aria-label="Delete">✕</button></td></tr>` }).join("") || '<tr><td colspan="6" class="mut">No payments this month.</td></tr>'
}
const sfStaff = k => (S.staff || []).find(x => x.k === k), tClick = (a, k) => { const b = document.querySelector(`#tTable [${a}="${CSS.escape(k)}"]`); if (b) b.click() };
$("sfPrev").onclick = () => { const [y, mo] = sfMonth.split("-").map(Number); sfMonth = ym(new Date(y, mo - 2, 1)); rStaff() };
$("sfNext").onclick = () => { const [y, mo] = sfMonth.split("-").map(Number); sfMonth = ym(new Date(y, mo, 1)); rStaff() };
$("sfAdd").onclick = () => { $("sfTeam").classList.toggle("hidden"); if (!$("sfTeam").classList.contains("hidden")) $("sfTeam").scrollIntoView({ behavior: "smooth", block: "start" }) };
$("langBtn").addEventListener("click", () => { if ($("sfGrid") && !$("p-staff").classList.contains("hidden")) rStaff() });
$("sfGrid").addEventListener("click", e => {
  const b = e.target.closest("[data-sa]"); if (!b) return; const k = b.dataset.k, x = sfStaff(k); if (!x) return;
  ({ pay: () => sfPay(x), slip: () => sfSlip(x), edit: () => sfEdit(x), perm: () => tClick("data-pe", k), more: () => sfMore(x) })[b.dataset.sa]()
});
function sfEdit(x) {
  modal(`<h3>✏️ ${esc(x.name)}</h3><div class="fg"><div><label>Job title</label><input id="seJ" maxlength="60" value="${esc(x.jobTitle || "")}"></div><div><label>Phone (with country code)</label><input id="seH" maxlength="30" value="${esc(x.phone || "")}"></div><div><label>Monthly salary</label><input id="seS" type="number" min="0" step="any" value="${Number(x.salary) || 0}"></div></div><button class="pri full" id="seG">Save changes</button>`);
  $("seG").onclick = async () => { const sal = Number($("seS").value); if (!(sal >= 0)) return toast("Enter a valid amount.", true); try { await update(ref(db, `${base}/staff/${x.k}`), { jobTitle: $("seJ").value.trim(), phone: $("seH").value.trim(), salary: rd2(sal) }); logA("Staff details", x.name + " · " + m(sal)); $("modal").classList.remove("open"); toast("Details saved.") } catch (z) { toast(err(z), true) } }
}
function sfMore(x) {
  modal(`<h3>${esc(x.name)}</h3><button class="lt full" id="mTg">${x.active ? "⏸ Disable" : "▶ Enable"}</button><button class="lt full" id="mRs">🔄 Reset password</button><button class="red full" id="mRm">🗑 Remove</button>`);
  $("mTg").onclick = () => { $("modal").classList.remove("open"); tClick("data-pt", x.k) }; $("mRs").onclick = () => { $("modal").classList.remove("open"); tClick("data-pr", x.k) }; $("mRm").onclick = () => { $("modal").classList.remove("open"); tClick("data-px", x.k) }
}
function sfPay(x) {
  const c = sfCalc(x), R = (a, b) => `<div class="row"><span class="mut">${a}</span><b>${b}</b></div>`;
  modal(`<h2>💵 ${esc(x.name)}</h2><p class="mut">${esc(sfLabel())}</p>${R("Salary", m(c.salary))}${R("Deductions", "− " + m(c.ded))}${R("Paid", m(c.paid))}${R("Remaining", m(c.rem))}<label>Type</label><select id="pyT"><option value="salary">Salary payment</option><option value="advance">Advance</option><option value="bonus">Bonus</option><option value="deduction">Deduction (no cash)</option></select><label>Amount</label><input id="pyA" type="number" min=".01" step="any" value="${c.rem || ""}"><label>Note (optional)</label><input id="pyN" maxlength="200"><p class="mut" id="pyH">Recorded in Expenses (Salaries).</p><button class="grn full" id="pyGo">Save</button>`);
  $("pyT").onchange = () => { const t = $("pyT").value; $("pyA").value = t === "salary" ? c.rem || "" : ""; $("pyH").textContent = t === "deduction" ? "No cash is paid: it reduces the salary due." : "Recorded in Expenses (Salaries)."; $("pyH").dataset.t = "" };
  $("pyGo").onclick = async () => {
    const t = $("pyT").value, a = rd2(Number($("pyA").value)); if (!(a > 0)) return toast("Enter a valid amount.", true);
    if (t === "salary" && a > c.rem + .005 && !cf("The amount exceeds the remaining salary. Continue?")) return;
    const u = {}, now = new Date().toISOString(), note = $("pyN").value.trim(), lb = { salary: LANG === "ar" ? "راتب" : "Salary", advance: LANG === "ar" ? "سلفة" : "Advance", bonus: LANG === "ar" ? "مكافأة" : "Bonus" }; let ek = "";
    if (t !== "deduction") { ek = push(ref(db, base + "/expenses")).key; u[`${base}/expenses/${ek}`] = { category: "Salaries", title: `${lb[t]} — ${x.name} (${sfMonth})`.slice(0, 120), amount: a, date: now } }
    u[`${base}/payroll/${push(ref(db, base + "/payroll")).key}`] = { staff: x.k, staffName: x.name, month: sfMonth, type: t, amount: a, date: now, by: "Owner", ...(note ? { note } : {}), ...(ek ? { exp: ek } : {}) }; $("pyGo").disabled = true;
    try { await update(ref(db), u); logA("Payroll", `${x.name} · ${t} · ${m(a)}`); $("modal").classList.remove("open"); toast("Payment saved.") } catch (z) { $("pyGo").disabled = false; toast(err(z), true) }
  }
}
$("sfHist").addEventListener("click", async e => {
  const b = e.target.closest("[data-pd]"); if (!b) return; const p = (S.payroll || []).find(x => x.k === b.dataset.pd); if (!p || !cf("Delete this payment? Its expense entry will be removed too.")) return;
  const u = { [`${base}/payroll/${p.k}`]: null }; if (p.exp) u[`${base}/expenses/${p.exp}`] = null;
  try { await update(ref(db), u); logA("Payroll deleted", p.staffName + " · " + m(p.amount)) } catch (z) { toast(err(z), true) }
});
$("sfCsv").onclick = () => { const q = v => `"${String(v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`, t = "\ufeff" + [["Date", "Employee", "Type", "Month", "Amount", "Note"], ...[...(S.payroll || [])].sort((a, b) => String(a.date).localeCompare(String(b.date))).map(p => [String(p.date).slice(0, 10), p.staffName, p.type, p.month, p.amount, p.note || ""])].map(l => l.map(q).join(",")).join("\n"), a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([t], { type: "text/csv;charset=utf-8" })); a.download = "payroll.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) };
function sfSlip(x) {
  const c = sfCalc(x), L = (a, b) => `<div class="s"><span>${a}</span><span>${b}</span></div>`, ar = LANG === "ar", mt = sfLabel(),
    body = `<div class="inv"><div class="hd"><h2>${esc(S.set.name)}</h2></div><div class="ti"><b>PAYSLIP</b><div>${esc(mt)}</div></div><div class="mt">${L("Employee", esc(x.name))}${x.jobTitle ? L("Job title", esc(x.jobTitle)) : ""}</div>${L("Base salary", m(c.salary))}${c.ded ? L("Deductions", "− " + m(c.ded)) : ""}${c.bonus ? L("Bonus", "+ " + m(c.bonus)) : ""}${L("Paid", m(c.paid))}<div class="s g"><span>Net paid</span><span>${m(c.cash)}</span></div>${L("Remaining", m(c.rem))}<div class="ft"><div style="margin-top:22px">${ar ? "توقيع الموظف" : "Employee signature"}: ____________</div><div style="margin-top:14px">${ar ? "توقيع المدير" : "Manager signature"}: ____________</div></div></div>`;
  modal(`<h2>🧾 ${esc(x.name)}</h2>${body}<button class="pri full" id="slP">🖨 Print</button><button class="grn full" id="slW">💬 Send by WhatsApp</button>`);
  $("slP").onclick = () => { const w = window.open("", "_blank", "width=720,height=900"); if (!w) return toast("Allow pop-ups to print.", true); wr(w, `<html><head><title>Payslip</title><style>${INV_CSS}${paperCSS()}</style></head><body>${body}</body></html>`); w.document.close() };
  $("slW").onclick = () => { const txt = [`*${S.set.name}* — ${ar ? "قسيمة راتب" : "Payslip"} ${mt}`, `${esc(x.name)}`, `${ar ? "الراتب الأساسي" : "Base salary"}: ${m(c.salary)}`, c.ded ? `${ar ? "الخصومات" : "Deductions"}: − ${m(c.ded)}` : "", c.bonus ? `${ar ? "مكافأة" : "Bonus"}: + ${m(c.bonus)}` : "", `*${ar ? "صافي المدفوع" : "Net paid"}: ${m(c.cash)}*`, `${ar ? "المتبقي" : "Remaining"}: ${m(c.rem)}`].filter(Boolean).join("\n"); window.open(`https://wa.me/${String(x.phone || "").replace(/\D/g, "")}?text=${encodeURIComponent(txt)}`, "_blank", "noopener") }
}
