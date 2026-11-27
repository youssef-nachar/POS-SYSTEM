/* Edit your prices and WhatsApp number here */
const PRICE_M = 15, PRICE_Y = 150, SYM = "$";
const WA = ""; /* your WhatsApp number with country code, e.g. 96170123456 */

const $ = id => document.getElementById(id), all = s => [...document.querySelectorAll(s)];
const store = { get(k) { try { return localStorage.getItem(k) } catch (_) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (_) { } } };
const T = all("[data-ar]"); T.forEach(e => e.dataset.en = e.textContent);
let ar = false, yearly = false; const cart = new Map();

function receipt() {
  const ul = $("lines"); ul.textContent = ""; let total = 0;
  for (const [i, q] of cart) {
    const b = document.querySelector(`[data-i="${i}"]`), v = q * Number(b.dataset.price), li = document.createElement("li");
    total += v;
    for (const text of [b.querySelector(".nm").textContent + " × " + q, SYM + v.toFixed(2)]) li.appendChild(document.createElement("span")).textContent = text;
    ul.appendChild(li);
  }
  if (!cart.size) { const li = ul.appendChild(document.createElement("li")); li.className = "empty"; li.textContent = ar ? "السلة فارغة" : "Cart is empty" }
  $("sum").textContent = SYM + total.toFixed(2);
}
function pricing() {
  $("amount").textContent = SYM + (yearly ? PRICE_Y : PRICE_M);
  $("per").textContent = yearly ? (ar ? "/ سنوياً" : "/ year") : (ar ? "/ شهرياً" : "/ month");
  const s = PRICE_M * 12 - PRICE_Y;
  $("save").textContent = yearly && s > 0 ? (ar ? `توفّر ${SYM}${s} في السنة` : `You save ${SYM}${s} a year`) : "";
  $("bm").setAttribute("aria-pressed", String(!yearly)); $("by").setAttribute("aria-pressed", String(yearly));
}
function setLang(v) {
  ar = v; T.forEach(e => e.textContent = ar ? e.dataset.ar : e.dataset.en);
  document.documentElement.dir = ar ? "rtl" : "ltr"; document.documentElement.lang = ar ? "ar" : "en";
  $("lg").textContent = ar ? "English" : "العربية"; receipt(); pricing();
}

all("[data-i]").forEach(b => b.onclick = () => { cart.set(b.dataset.i, Math.min(99, (cart.get(b.dataset.i) || 0) + 1)); receipt() });
$("clear").onclick = () => { cart.clear(); receipt() };
all("[data-role]").forEach(b => b.onclick = () => {
  all("[data-role]").forEach(x => x.setAttribute("aria-selected", String(x === b)));
  all("#perms li").forEach((li, n) => li.classList.toggle("on", b.dataset.role[n] === "1"));
});
$("bm").onclick = () => { yearly = false; pricing() };
$("by").onclick = () => { yearly = true; pricing() };
$("lg").onclick = () => { setLang(!ar); store.set("lang", ar ? "ar" : "en") };
const dark = () => document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme:dark)").matches;
const th = store.get("theme"); if (th === "dark" || th === "light") document.documentElement.dataset.theme = th;
$("theme").onclick = () => { const v = dark() ? "light" : "dark"; document.documentElement.dataset.theme = v; store.set("theme", v) };
const closeMenu = () => { $("links").classList.remove("open"); $("menu").setAttribute("aria-expanded", "false") };
$("menu").onclick = () => $("menu").setAttribute("aria-expanded", String($("links").classList.toggle("open")));
all("#links a").forEach(a => a.addEventListener("click", closeMenu));
addEventListener("keydown", e => { if (e.key === "Escape") closeMenu() });
if (/^\d{6,15}$/.test(WA)) { $("wa").href = "https://wa.me/" + WA; $("wa").classList.remove("hidden") }
const saved = store.get("lang");
setLang(saved ? saved === "ar" : (navigator.language || "").startsWith("ar"));
