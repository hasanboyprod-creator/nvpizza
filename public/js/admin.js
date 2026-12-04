/* NVPizza — admin dashboard */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const fmt = n => Math.round(n).toLocaleString("ru-RU").replace(/ /g, " ") + " so'm";
  const short = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(".0", "") + " mln" : n >= 1e3 ? Math.round(n / 1e3) + " ming" : String(n);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const phone = d => `+998 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 7)} ${d.slice(7)}`;
  const dt = s => s.slice(0, 16).replace("T", " ");

  let token = sessionStorage.getItem("pz_admin") || "";
  let STATUSES = {}, orders = [], feedback = [], knownIds = null;
  let orderFilter = "all", fbFilter = "all";

  async function api(path, body) {
    const res = await fetch("/api/admin/" + path, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && path !== "login") { logout(); throw new Error("Sessiya tugadi"); }
    if (!res.ok) throw new Error(data.error || "Xato");
    return data;
  }

  function toast(t, err) {
    const el = document.createElement("div");
    el.className = "toast" + (err ? " err" : "");
    el.innerHTML = `<span class="ti">${err ? "!" : "✓"}</span><span>${esc(t)}</span>`;
    $("#toasts").appendChild(el);
    setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 400); }, 3000);
  }

  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [880, 1320].forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(.15, ctx.currentTime + i * .15);
        g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + i * .15 + .3);
        o.start(ctx.currentTime + i * .15); o.stop(ctx.currentTime + i * .15 + .3);
      });
    } catch (_e) { }
  }

  /* ---------- auth ---------- */
  $("#adminLogin").addEventListener("submit", async e => {
    e.preventDefault();
    try {
      const { token: t } = await api("login", { password: e.target.password.value });
      token = t; sessionStorage.setItem("pz_admin", t); start();
    } catch (err) { toast(err.message, true); }
  });
  function logout() { token = ""; sessionStorage.removeItem("pz_admin"); $("#app").classList.remove("show"); $("#loginScreen").style.display = ""; }
  $("#logoutBtn").addEventListener("click", logout);

  /* ---------- nav ---------- */
  const TITLES = { overview: "Umumiy ko'rinish", orders: "Buyurtmalar", customers: "Mijozlar", feedback: "Shikoyat va maqtovlar" };
  $$(".side [data-view]").forEach(b => b.addEventListener("click", () => {
    $$(".side [data-view]").forEach(x => x.classList.toggle("active", x === b));
    $$(".view").forEach(v => v.classList.toggle("show", v.id === "v-" + b.dataset.view));
    $("#viewTitle").textContent = TITLES[b.dataset.view];
    if (b.dataset.view === "customers") loadCustomers();
  }));

  /* ---------- overview ---------- */
  function renderStats(s) {
    const k = s.kpi;
    $("#kpis").innerHTML = [
      ["Bugungi buyurtmalar", k.todayOrders, `Bugungi tushum: ${fmt(k.todayRevenue)}`, "hot"],
      ["Umumiy tushum", short(k.revenue), `${k.totalOrders} ta buyurtma`],
      ["O'rtacha chek", short(k.avgCheck), "so'm"],
      ["Mijozlar", k.customers, `Reyting: ${k.rating || "—"} ★`],
    ].map(([a, b, c, cls]) => `<div class="kpi ${cls || ""}"><span>${a}</span><b>${b}</b><small>${esc(c)}</small></div>`).join("");
    const httpsSite = location.protocol === "https:";
    $("#tgInfo").innerHTML = (k.telegram ? `🤖 Telegram: <b>${k.telegram} ta admin chat</b> ulangan` :
      `🤖 Telegram ulanmagan.<br>Botga yozing: <b>/admin PAROL</b>`) +
      (httpsSite ? `<button class="btn btn-ghost btn-block" id="tgHook" style="--h:40px;margin-top:10px;font-size:13px">Botni shu saytga ulash</button>` : "") +
      (k.storage === "tmp" ? `<div style="color:#ff8f8f;margin-top:10px">⚠ Ma'lumotlar bazasi ulanmagan (Upstash Redis). Buyurtmalar vaqtincha saqlanmoqda!</div>` : "");
    const hook = $("#tgHook");
    if (hook) hook.onclick = async () => {
      hook.disabled = true;
      try { const r = await api("telegram", {}); toast("Telegram webhook ulandi: " + r.webhook); }
      catch (e) { toast(e.message, true); }
      hook.disabled = false;
    };
    drawChart(s.days);
    $("#revSum").textContent = fmt(s.days.reduce((a, d) => a + d.revenue, 0));
    bars("#topProducts", s.topProducts.map(([n, v]) => [n, v, v + " ta"]));
    bars("#regions", s.regions.map(([n, v]) => [n, v, v + " ta"]), true);
    bars("#fbBars", [["😍 Maqtovlar", k.praises, k.praises], ["😡 Shikoyatlar", k.complaints, k.complaints]], true);
    donut(s.sizes);
  }
  function bars(sel, rows, gold) {
    const max = Math.max(1, ...rows.map(r => r[1]));
    $(sel).innerHTML = rows.length ? rows.map(([n, v, l]) => `<div class="bar-row ${gold ? "gold" : ""}"><span>${esc(n)}</span><span>${l}</span><div class="track"><i data-w="${v / max * 100}"></i></div></div>`).join("")
      : `<p style="color:var(--dim);font-size:13px">Hozircha ma'lumot yo'q</p>`;
    requestAnimationFrame(() => $$(sel + " i").forEach(i => i.style.width = i.dataset.w + "%"));
  }
  function donut(sz) {
    const data = [["Kichik 25 sm", sz.S, "#ffbe3b"], ["O'rta 30 sm", sz.M, "#ff5a1f"], ["Katta 35 sm", sz.L, "#5fbf6a"]];
    const total = data.reduce((a, d) => a + d[1], 0);
    let off = 0; const C = 2 * Math.PI * 40;
    const arcs = total ? data.map(([, v, c]) => {
      const len = v / total * C; const s = `<circle cx="60" cy="60" r="40" fill="none" stroke="${c}" stroke-width="16" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 60 60)"/>`;
      off += len; return s;
    }).join("") : `<circle cx="60" cy="60" r="40" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="16"/>`;
    $("#donut").innerHTML = `<svg viewBox="0 0 120 120">${arcs}<text x="60" y="64" text-anchor="middle" fill="#f8efe4" font-size="18" font-weight="800">${total}</text></svg>
      <div class="legend">${data.map(([n, v, c]) => `<div><i style="background:${c}"></i>${n}: ${v}</div>`).join("")}</div>`;
  }
  function drawChart(days) {
    const el = $("#chart"), W = el.clientWidth || 600, H = 260, pad = { l: 10, r: 10, t: 20, b: 28 };
    const max = Math.max(1, ...days.map(d => d.revenue));
    const x = i => pad.l + i * (W - pad.l - pad.r) / (days.length - 1);
    const y = v => H - pad.b - v / max * (H - pad.t - pad.b);
    let line = "";
    days.forEach((d, i) => {
      if (!i) { line += `M${x(i)},${y(d.revenue)}`; return; }
      const cx = (x(i - 1) + x(i)) / 2;
      line += ` C${cx},${y(days[i - 1].revenue)} ${cx},${y(d.revenue)} ${x(i)},${y(d.revenue)}`;
    });
    const area = line + ` L${x(days.length - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z`;
    const labels = days.map((d, i) => i % 2 ? "" : `<text x="${x(i)}" y="${H - 6}" fill="#7d6b5c" font-size="11" text-anchor="middle">${d.date.slice(8)}.${d.date.slice(5, 7)}</text>`).join("");
    const grid = [0, .25, .5, .75, 1].map(k => `<line x1="0" x2="${W}" y1="${y(max * k)}" y2="${y(max * k)}" stroke="rgba(255,226,196,.06)"/>`).join("");
    const dots = days.map((d, i) => `<circle cx="${x(i)}" cy="${y(d.revenue)}" r="4" fill="#0d0907" stroke="#ff7a2f" stroke-width="2"/><rect x="${x(i) - 14}" y="0" width="28" height="${H}" fill="transparent" data-i="${i}"/>`).join("");
    el.innerHTML = `<div class="tip"></div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a1f" stop-opacity=".45"/><stop offset="1" stop-color="#ff5a1f" stop-opacity="0"/></linearGradient></defs>
      ${grid}<path d="${area}" fill="url(#ag)"/><path d="${line}" fill="none" stroke="#ff7a2f" stroke-width="3" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" to="0" dur="1.2s" fill="freeze"/></path>${dots}${labels}</svg>`;
    const tip = $(".tip", el);
    $$("rect", el).forEach(r => {
      r.addEventListener("mouseenter", () => {
        const d = days[+r.dataset.i];
        tip.innerHTML = `<b>${d.date}</b><br>${fmt(d.revenue)} · ${d.orders} ta`;
        tip.style.left = x(+r.dataset.i) + "px"; tip.style.top = y(d.revenue) + "px"; tip.style.opacity = 1;
      });
      r.addEventListener("mouseleave", () => tip.style.opacity = 0);
    });
  }

  /* ---------- orders ---------- */
  function renderOrderFilters() {
    const counts = { all: orders.length };
    orders.forEach(o => counts[o.status] = (counts[o.status] || 0) + 1);
    $("#orderFilters").innerHTML = [["all", "Barchasi"], ...Object.entries(STATUSES)].map(([k, v]) =>
      `<button data-f="${k}" class="${orderFilter === k ? "active" : ""}">${v} (${counts[k] || 0})</button>`).join("");
    const n = counts.new || 0;
    $("#newCnt").textContent = n; $("#newCnt").style.display = n ? "" : "none";
  }
  $("#orderFilters").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { orderFilter = b.dataset.f; renderOrders(); } });
  const PAY = { paid: ["done", "✓ Click: to'langan"], pending: ["new", "Click: kutilmoqda"], cancelled: ["cancelled", "Click: bekor qilindi"],
    expired: ["cancelled", "Click: muddati o'tdi"], mismatch: ["cancelled", "⚠ Summa mos emas"] };
  const payBadge = o => PAY[o.payStatus] ? `<div style="margin-top:6px"><span class="status ${PAY[o.payStatus][0]}">${PAY[o.payStatus][1]}${o.clicTx ? " · tx #" + esc(o.clicTx) : ""}</span></div>` : "";
  function renderOrders(freshIds = new Set()) {
    renderOrderFilters();
    const list = orders.filter(o => orderFilter === "all" || o.status === orderFilter);
    $("#ordersBody").innerHTML = list.map(o => `<tr class="${freshIds.has(o.id) ? "fresh" : ""}">
      <td><b>#${o.id}</b><div class="muted">${dt(o.created)}</div></td>
      <td><b>${esc(o.name)}</b><div class="muted">${phone(o.phone)}</div><div class="muted">${esc(o.payment)}</div></td>
      <td>${esc(o.region)}<div class="muted">${esc(o.address)}${o.landmark ? " · " + esc(o.landmark) : ""}</div>${o.comment ? `<div class="muted">💬 ${esc(o.comment)}</div>` : ""}</td>
      <td>${o.items.map(i => `<div>${esc(i.name)} <b>×${i.qty}</b></div>`).join("")}${o.discounts.map(d => `<div class="muted" style="color:#8fe39a">🎁 ${esc(d.title)}</div>`).join("")}</td>
      <td><b>${fmt(o.total)}</b><div class="muted">yetkazish: ${o.delivery ? fmt(o.delivery) : "bepul"}</div>${payBadge(o)}</td>
      <td><select class="select st-select" data-id="${o.id}">${Object.entries(STATUSES).map(([k, v]) => `<option value="${k}" ${k === o.status ? "selected" : ""}>${v}</option>`).join("")}</select></td>
    </tr>`).join("") || `<tr><td colspan="6" style="color:var(--dim);text-align:center;padding:40px">Buyurtmalar yo'q</td></tr>`;
  }
  $("#ordersBody").addEventListener("change", async e => {
    const s = e.target.closest(".st-select"); if (!s) return;
    try {
      await api("status", { id: +s.dataset.id, status: s.value });
      orders.find(o => o.id === +s.dataset.id).status = s.value;
      renderOrderFilters(); toast(`#${s.dataset.id}: ${STATUSES[s.value]}`);
    } catch (err) { toast(err.message, true); }
  });

  /* ---------- customers ---------- */
  async function loadCustomers() {
    const { customers } = await api("customers");
    $("#customersBody").innerHTML = customers.map(c => `<tr><td><b>${esc(c.name)}</b></td><td>${phone(c.phone)}</td><td>${c.orders}</td><td>${fmt(c.spent)}</td><td>🧩 ${c.pieces}/6</td><td>${c.rewards}</td><td class="muted">${dt(c.created)}</td></tr>`).join("")
      || `<tr><td colspan="7" style="color:var(--dim);text-align:center;padding:40px">Mijozlar yo'q</td></tr>`;
  }

  /* ---------- feedback ---------- */
  $("#fbFilters").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { fbFilter = b.dataset.f; renderFeedback(); } });
  function renderFeedback() {
    const c = feedback.filter(f => f.type === "complaint").length;
    $("#fbFilters").innerHTML = [["all", `Barchasi (${feedback.length})`], ["complaint", `😡 Shikoyatlar (${c})`], ["praise", `😍 Maqtovlar (${feedback.length - c})`]]
      .map(([k, v]) => `<button data-f="${k}" class="${fbFilter === k ? "active" : ""}">${v}</button>`).join("");
    const list = feedback.filter(f => fbFilter === "all" || f.type === fbFilter);
    $("#fbList").innerHTML = list.map(f => `<div class="fb-item ${f.type}"><header><span>${f.type === "complaint" ? "😡 Shikoyat" : "😍 Maqtov"} · ${esc(f.name)} · ${phone(f.phone)}${f.orderId ? " · #" + esc(f.orderId) : ""}</span>
      <span class="stars-s">${"★".repeat(f.rating)}${"☆".repeat(5 - f.rating)}</span></header><p>${esc(f.text)}</p><div class="muted" style="margin-top:8px;color:var(--dim);font-size:12px">${dt(f.created)}</div></div>`).join("")
      || `<p style="color:var(--dim);text-align:center;padding:40px">Fikrlar yo'q</p>`;
  }

  /* ---------- polling ---------- */
  async function refresh() {
    try {
      const [stats, o, f] = await Promise.all([api("stats"), api("orders"), api("feedback")]);
      STATUSES = o.statuses; orders = o.orders; feedback = f.feedback;
      const ids = new Set(orders.map(x => x.id));
      const fresh = new Set();
      if (knownIds) ids.forEach(id => !knownIds.has(id) && fresh.add(id));
      if (fresh.size) { beep(); toast(`🍕 ${fresh.size} ta yangi buyurtma!`); }
      knownIds = ids;
      renderStats(stats); renderOrders(fresh); renderFeedback();
    } catch (e) { /* ignore */ }
  }
  let timer;
  function start() {
    $("#loginScreen").style.display = "none"; $("#app").classList.add("show");
    refresh(); clearInterval(timer); timer = setInterval(refresh, 8000);
  }
  addEventListener("resize", () => refresh());
  if (token) start();
})();
