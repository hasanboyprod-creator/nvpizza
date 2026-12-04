/* =========================================================
   PIZZA UZ — frontend
   ========================================================= */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const fmt = n => Math.round(n).toLocaleString("ru-RU").replace(/ /g, " ") + " so'm";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const IMG = f => "img/" + f;
  // Safari maxfiy rejimi va to'lgan xotira localStorage'da xato beradi — ilova to'xtab qolmasin
  const store = {
    get(k, def) { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (_e) { return def; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_e) { } },
    del(k) { try { localStorage.removeItem(k); } catch (_e) { } },
  };
  const isMobile = () => matchMedia("(max-width: 900px)").matches;

  const state = {
    menu: null,
    cart: (() => { const c = store.get("pz_cart", []); return Array.isArray(c) ? c.filter(i => i && i.id && i.qty > 0) : []; })(),
    user: null,
    phone: (() => { const p = String(store.get("pz_phone", "") || ""); return /^\d{9}$/.test(p) ? p : ""; })(),
    serverOffset: 0,
    promo: "",
    usePuzzle: false,
    lastQuote: null,
  };

  /* ---------------- API ---------------- */
  async function api(path, body) {
    let res;
    try {
      res = await fetch("/api/" + path, body ? {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      } : { cache: "no-store" });
    } catch (_e) {
      throw new Error("Internet aloqasi yo'q. Qayta urinib ko'ring");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Server xatosi");
    return data;
  }

  /* ---------------- phone ---------------- */
  const digits = v => String(v || "").replace(/\D/g, "").replace(/^998(?=\d{9})/, "").slice(0, 9);
  const fmtPhone = d => [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(" ");
  const prettyPhone = d => "+998 " + fmtPhone(d);
  function bindPhone(input) {
    const ok = input.parentElement.querySelector(".ok");
    const upd = () => {
      const d = digits(input.value);
      input.value = fmtPhone(d);
      ok && ok.classList.toggle("show", d.length === 9);
      input.classList.remove("err");
    };
    input.addEventListener("input", upd);
    input.addEventListener("paste", () => setTimeout(upd));
    input.maxLength = 12;
    input.setPhone = d => { input.value = fmtPhone(digits(d)); upd(); };
  }
  function checkPhone(input) {
    const d = digits(input.value);
    if (d.length !== 9) {
      input.classList.remove("err"); void input.offsetWidth; input.classList.add("err");
      toast("Telefon raqam 9 ta raqamdan iborat bo'lishi kerak", { err: true });
      return null;
    }
    return d;
  }

  /* ---------------- toast ---------------- */
  function toast(text, { img, err } = {}) {
    const el = document.createElement("div");
    el.className = "toast" + (err ? " err" : "");
    el.innerHTML = (img ? `<img src="${img}" alt="">` : `<span class="ti">${err ? "!" : "✓"}</span>`) + `<span>${esc(text)}</span>`;
    $("#toasts").appendChild(el);
    setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 400); }, 2600);
  }

  /* ---------------- overlays ---------------- */
  // Oyna ochilganda tarixga bitta yozuv qo'shiladi: telefonning "orqaga" tugmasi saytdan chiqmasdan oynani yopadi
  let openStack = [], historyPushed = false, selfBack = false;
  function open(el) {
    if (openStack.includes(el)) return;
    openStack.push(el);
    el.classList.add("open"); $("#overlay").classList.add("open"); document.body.classList.add("lock");
    if (!historyPushed) { try { history.pushState({ nvModal: true }, ""); historyPushed = true; } catch (_e) { } }
  }
  function realClose(el) {
    el.classList.remove("open");
    openStack = openStack.filter(x => x !== el);
    if (!openStack.length) { $("#overlay").classList.remove("open"); document.body.classList.remove("lock"); }
  }
  function close(el) {
    el = el || openStack[openStack.length - 1];
    if (!el || !openStack.includes(el)) return;
    realClose(el);
    // bir oynadan boshqasiga o'tishda (savat → rasmiylashtirish) tarixni tegmaymiz
    setTimeout(() => {
      if (!openStack.length && historyPushed) { historyPushed = false; selfBack = true; history.back(); }
    }, 0);
  }
  addEventListener("popstate", () => {
    if (selfBack) { selfBack = false; return; }
    if (!historyPushed) return;
    historyPushed = false;
    const top = openStack[openStack.length - 1];
    if (top) realClose(top);
    if (openStack.length) { try { history.pushState({ nvModal: true }, ""); historyPushed = true; } catch (_e) { } }
  });
  const goMenu = () => setTimeout(() => $("#menu").scrollIntoView({ behavior: "smooth" }), 60);
  $("#overlay").addEventListener("click", () => close());
  document.addEventListener("keydown", e => e.key === "Escape" && close());
  $$("[data-close]").forEach(b => b.addEventListener("click", () => close(b.closest(".modal, .drawer"))));

  /* ---------------- date / 7th promo ---------------- */
  const serverNow = () => new Date(Date.now() + state.serverOffset);
  const isSeventh = () => serverNow().getDate() === 7;

  function renderSeven() {
    const box = $("#sevenState");
    const tick = () => {
      const now = serverNow();
      let target, live = now.getDate() === 7;
      if (live) target = new Date(now.getFullYear(), now.getMonth(), 8);
      else {
        target = new Date(now.getFullYear(), now.getMonth(), 7);
        if (now.getDate() > 7) target = new Date(now.getFullYear(), now.getMonth() + 1, 7);
      }
      let s = Math.max(0, Math.floor((target - now) / 1000));
      const d = Math.floor(s / 86400); s %= 86400;
      const h = Math.floor(s / 3600); s %= 3600;
      const m = Math.floor(s / 60); s %= 60;
      const p = n => String(n).padStart(2, "0");
      box.innerHTML = (live ? `<div class="live-pill" style="margin-bottom:16px">AKSIYA HOZIR FAOL · tugashiga</div>` :
        `<div style="color:var(--muted);margin-bottom:12px;font-weight:700">Keyingi aksiyagacha:</div>`) +
        `<div class="countdown">${live ? "" : `<div><b>${d}</b><span>kun</span></div>`}<div><b>${p(h)}</b><span>soat</span></div><div><b>${p(m)}</b><span>daqiqa</span></div><div><b>${p(s)}</b><span>soniya</span></div></div>`;
    };
    tick(); setInterval(tick, 1000);
  }

  /* ---------------- render: promos, marquee, regions ---------------- */
  function renderStatic() {
    const m = state.menu;
    $("#promoGrid").innerHTML = m.promotions.map((p, i) => `
      <article class="promo-card" data-reveal style="transition-delay:${i * .08}s">
        <img src="${IMG(p.img)}" alt="" loading="lazy">
        <span class="tag">${esc(p.badge)}</span>
        <h4>${esc(p.title)}</h4><p>${esc(p.text)}</p>
      </article>`).join("");
    const words = ["Har oyning 7-sanasi 1+1", "O'tin pechida pishgan", "6 ta pazl = bepul pizza", "Butun O'zbekiston bo'ylab",
      "Birinchi buyurtmaga −15%", "Muzdek Coca-Cola", "Qarsildoq fri"];
    const row = words.map(w => `<span>${esc(w)}</span>`).join("");
    $("#marquee").innerHTML = row + row;
    $("#regionsList").innerHTML = m.regions.map(r => `<span>${esc(r.name)}</span>`).join("");
    $("#coRegion").innerHTML = `<option value="">Hududni tanlang</option>` + m.regions.map(r =>
      `<option value="${r.id}">${esc(r.name)} — ${fmt(r.fee)}</option>`).join("");
    $("#year").textContent = new Date().getFullYear();
  }

  /* ---------------- menu ---------------- */
  const tagChip = t => ({ hit: `<span class="chip hit">🔥 Hit</span>`, new: `<span class="chip new">Yangi</span>`, veg: `<span class="chip veg">Vegetarian</span>` }[t] || "");
  const minPrice = p => p.prices ? Math.min(...Object.values(p.prices)) : p.price;

  function renderMenu() {
    const m = state.menu;
    const tabs = $("#tabs");
    tabs.insertAdjacentHTML("beforeend", m.categories.map((c, i) => `<button data-cat="${c.id}" class="${i ? "" : "active"}">${esc(c.name)}</button>`).join(""));
    $("#menuBody").innerHTML = m.categories.map(c => {
      const items = m.products.filter(p => p.cat === c.id);
      return `<div class="cat-block" id="cat-${c.id}" data-cat="${c.id}">
        <div class="cat-title" data-reveal><h3>${esc(c.name)}</h3><span>${items.length}</span></div>
        <div class="grid">${items.map((p, i) => cardHTML(p, i)).join("")}</div></div>`;
    }).join("");
    moveTabPill(tabs.querySelector("button.active"));

    tabs.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      const target = $("#cat-" + b.dataset.cat);
      window.scrollTo({ top: target.getBoundingClientRect().top + scrollY - (isMobile() ? 136 : 170), behavior: "smooth" });
    });
    // active tab on scroll
    if (!("IntersectionObserver" in window) || typeof IntersectionObserver !== "function") return;
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting) {
          const b = tabs.querySelector(`[data-cat="${en.target.dataset.cat}"]`);
          $$("button", tabs).forEach(x => x.classList.toggle("active", x === b));
          moveTabPill(b);
        }
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    $$(".cat-block").forEach(b => io.observe(b));

    $("#menuBody").addEventListener("click", e => {
      const card = e.target.closest(".card"); if (!card) return;
      const p = m.products.find(x => x.id === card.dataset.id);
      if (p.cat === "pizza" || e.target.closest(".media")) openProduct(p);
      else if (e.target.closest(".add-btn")) { addToCart(p.id, null, "classic", 1); flyToCart(card.querySelector("img")); }
    });

    $("#search").addEventListener("input", e => {
      const q = e.target.value.trim().toLowerCase();
      let any = false;
      $$(".cat-block").forEach(block => {
        let vis = 0;
        $$(".card", block).forEach(c => {
          const p = m.products.find(x => x.id === c.dataset.id);
          const show = !q || (p.name + " " + p.desc).toLowerCase().includes(q);
          c.style.display = show ? "" : "none"; vis += show;
        });
        block.style.display = vis ? "" : "none"; if (vis > 0) any = true;
      });
      $("#emptySearch").style.display = any ? "none" : "block";
    });
    bindTilt();
  }

  function cardHTML(p, i) {
    const isPizza = p.cat === "pizza";
    const tags = (p.tags || []).map(tagChip).join("") + (p.spicy ? `<span class="chip spicy">${"🌶".repeat(p.spicy)}</span>` : "") +
      (p.old ? `<span class="chip sale">−${Math.round((1 - p.price / p.old) * 100)}%</span>` : "");
    const price = isPizza ? `<div class="price"><small>dan </small>${fmt(minPrice(p))}</div>`
      : `<div class="price">${p.old ? `<s>${fmt(p.old)}</s>` : ""}${fmt(p.price)}</div>`;
    return `<article class="card ${isPizza ? "is-pizza" : ""}" data-id="${p.id}" style="animation-delay:${(i % 4) * .07}s">
      <div class="tags">${tags}</div>
      <div class="media"><img src="${IMG(p.img)}" alt="${esc(p.name)}" loading="lazy"></div>
      <div class="body"><h4>${esc(p.name)}</h4><p>${esc(p.desc)}</p>
        <div class="foot">${price}<button class="add-btn">${isPizza ? "Tanlash" : `<svg><use href="#i-plus"/></svg>Qo'shish`}</button></div>
      </div></article>`;
  }

  function moveTabPill(b) {
    if (!b) return;
    const pill = $("#tabs .pill");
    pill.style.left = b.offsetLeft + "px"; pill.style.width = b.offsetWidth + "px";
    const tabs = $("#tabs");
    if (tabs.scrollWidth > tabs.clientWidth) tabs.scrollTo({ left: b.offsetLeft - (tabs.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
  }

  function bindTilt() {
    if (matchMedia("(hover: none)").matches) return;
    $("#menuBody").addEventListener("mousemove", e => {
      const card = e.target.closest(".card"); if (!card) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      card.style.transform = `perspective(900px) rotateX(${-y * 7}deg) rotateY(${x * 7}deg) translateY(-6px)`;
    });
    $("#menuBody").addEventListener("mouseout", e => {
      const card = e.target.closest(".card");
      if (card && !card.contains(e.relatedTarget)) card.style.transform = "";
    });
  }

  /* ---------------- product modal ---------------- */
  const pm = { p: null, size: "M", crust: "classic", qty: 1 };
  const SCALE = { S: .78, M: .89, L: 1 };
  function openProduct(p) {
    Object.assign(pm, { p, size: "M", crust: "classic", qty: 1 });
    const isPizza = p.cat === "pizza";
    $("#pmImg").src = IMG(p.img); $("#pmImg").alt = p.name;
    $("#pmName").textContent = p.name; $("#pmDesc").textContent = p.desc;
    $("#pmTags").innerHTML = (p.tags || []).map(tagChip).join("");
    $("#pmVisual").classList.toggle("not-pizza", !isPizza);
    $("#pmOptions").style.display = isPizza ? "" : "none";
    $("#pmCm").style.display = isPizza ? "" : "none";
    if (isPizza) {
      const sizes = state.menu.sizes;
      $("#pmSizes").innerHTML = `<span class="pill"></span>` + Object.keys(sizes).map(k =>
        `<button data-s="${k}">${k === "M" && isSeventh() ? `<span class="promo-dot">1+1</span>` : ""}<b>${sizes[k].name}</b><small>${sizes[k].cm} sm · ${fmt(p.prices[k])}</small></button>`).join("");
      $("#pmSevenNote").textContent = isSeventh() ? "Bugun o'rta pizzaga 1+1!" : "";
      setCrust("classic");
    }
    updatePm(true);
    open($("#productModal"));
  }
  function updatePm(instant) {
    const p = pm.p, isPizza = p.cat === "pizza";
    if (isPizza) {
      const keys = Object.keys(state.menu.sizes), idx = keys.indexOf(pm.size);
      $$("#pmSizes button").forEach(b => b.classList.toggle("active", b.dataset.s === pm.size));
      $("#pmSizes .pill").style.transform = `translateX(${idx * 100}%)`;
      $("#pmImg").style.transform = `scale(${SCALE[pm.size]}) rotate(${idx * 60}deg)`;
      $("#pmVisual .board").style.transform = `scale(${.86 + SCALE[pm.size] * .14})`;
      $("#pmCm").textContent = `⌀ ${state.menu.sizes[pm.size].cm} sm`;
    } else $("#pmImg").style.transform = "";
    $("#pmQty").textContent = pm.qty;
    const unit = isPizza ? p.prices[pm.size] : p.price;
    const el = $("#pmPrice");
    el.textContent = fmt(unit * pm.qty);
    if (!instant) { el.classList.add("tick"); setTimeout(() => el.classList.remove("tick"), 250); }
  }
  function setCrust(c) {
    pm.crust = c;
    $("#pmCrust").dataset.v = c === "thin" ? 1 : 0;
    $$("#pmCrust button").forEach(b => b.classList.toggle("active", b.dataset.c === c));
  }
  $("#pmSizes").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { pm.size = b.dataset.s; updatePm(); } });
  $("#pmCrust").addEventListener("click", e => { const b = e.target.closest("button"); if (b) setCrust(b.dataset.c); });
  $("#productModal .qty").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    pm.qty = Math.max(1, Math.min(20, pm.qty + +b.dataset.q)); updatePm();
  });
  $("#pmAdd").addEventListener("click", () => {
    const isPizza = pm.p.cat === "pizza";
    addToCart(pm.p.id, isPizza ? pm.size : null, pm.crust, pm.qty);
    flyToCart($("#pmImg"));
    close($("#productModal"));
  });

  /* ---------------- cart ---------------- */
  const keyOf = (id, size, crust) => [id, size || "", size ? crust : ""].join("|");
  function saveCart() { store.set("pz_cart", state.cart); renderCartBadge(); }
  function addToCart(id, size, crust, qty) {
    const k = keyOf(id, size, crust);
    const ex = state.cart.find(i => i.key === k);
    if (ex) ex.qty = Math.min(30, ex.qty + qty);
    else state.cart.push({ key: k, id, size, crust: size ? crust : null, qty });
    saveCart();
    const p = state.menu.products.find(x => x.id === id);
    toast(`${p.name}${size ? " · " + state.menu.sizes[size].name : ""} savatga qo'shildi`, { img: IMG(p.img) });
    if ($("#cartDrawer").classList.contains("open")) renderCart();
  }
  function unitPrice(i) { const p = state.menu.products.find(x => x.id === i.id); return i.size ? p.prices[i.size] : p.price; }
  const cartCount = () => state.cart.reduce((s, i) => s + i.qty, 0);
  const cartSum = () => state.cart.reduce((s, i) => s + unitPrice(i) * i.qty, 0);

  function renderCartBadge() {
    const n = cartCount();
    const b = $("#cartBadge");
    b.textContent = n; b.classList.toggle("show", n > 0);
    $("#mobileCartCount").textContent = n; $("#mobileCartSum").textContent = fmt(cartSum());
    $("#mobileCart").classList.toggle("show", n > 0);
  }

  function flyToCart(img) {
    if (!img) return;
    const target = $("#cartBtn").getBoundingClientRect();
    const r = img.getBoundingClientRect();
    const f = document.createElement("img");
    f.src = img.src; f.className = "fly";
    const size = Math.min(r.width, 160);
    Object.assign(f.style, { width: size + "px", height: size + "px", left: r.left + (r.width - size) / 2 + "px", top: r.top + (r.height - size) / 2 + "px" });
    document.body.appendChild(f);
    const dx = target.left + target.width / 2 - (r.left + r.width / 2);
    const dy = target.top + target.height / 2 - (r.top + r.height / 2);
    f.animate([
      { transform: "translate(0,0) scale(1) rotate(0)", opacity: 1 },
      { transform: `translate(${dx * .45}px, ${dy * .45 - 120}px) scale(.6) rotate(180deg)`, opacity: 1, offset: .5 },
      { transform: `translate(${dx}px, ${dy}px) scale(.12) rotate(360deg)`, opacity: .6 },
    ], { duration: 900, easing: "cubic-bezier(.5,0,.3,1)" }).onfinish = () => {
      f.remove();
      const btn = $("#cartBtn"); btn.classList.remove("bump"); void btn.offsetWidth; btn.classList.add("bump");
    };
  }

  async function quote(extra = {}) {
    if (!state.cart.length) return null;
    try {
      const q = await api("quote", {
        items: state.cart, phone: (state.user && state.user.phone) || "", promo: state.promo, usePuzzle: state.usePuzzle, ...extra,
      });
      state.lastQuote = q; return q;
    } catch (e) {
      if (state.promo && /Promokod/.test(e.message)) { state.promo = ""; toast(e.message, { err: true }); return quote(extra); }
      if (state.usePuzzle) { state.usePuzzle = false; toast(e.message, { err: true }); return quote(extra); }
      return null;
    }
  }

  function totalsHTML(q) {
    if (!q) return "";
    return `<div><span>Mahsulotlar</span><span>${fmt(q.subtotal)}</span></div>` +
      q.discounts.map(d => `<div class="disc"><span>🎁 ${esc(d.title)}</span><span>−${fmt(d.amount)}</span></div>`).join("") +
      `<div><span>Yetkazib berish</span><span>${q.delivery ? fmt(q.delivery) : "Bepul"}</span></div>` +
      `<div class="grand"><span>Jami</span><span>${fmt(q.total)}</span></div>`;
  }

  async function renderCart() {
    const body = $("#cartBody"), foot = $("#cartFoot");
    if (!state.cart.length) {
      body.innerHTML = `<div class="cart-empty"><img src="img/margarita.jpg" alt=""><h4 style="font-size:22px;margin-bottom:8px;color:var(--text)">Savat hozircha bo'sh</h4><p>Mazali narsa qo'shing — pech allaqachon qizigan!</p></div>`;
      foot.innerHTML = `<button class="btn btn-primary btn-block" data-go-menu>Menyuga o'tish</button>`;
      foot.querySelector("[data-go-menu]").onclick = () => { close($("#cartDrawer")); goMenu(); };
      return;
    }
    const m = state.menu;
    const items = state.cart.map((i, idx) => {
      const p = m.products.find(x => x.id === i.id);
      const meta = i.size ? `${m.sizes[i.size].name} · ${m.sizes[i.size].cm} sm · ${i.crust === "thin" ? "Yupqa" : "An'anaviy"}` : esc(p.desc);
      return `<div class="cart-item ${i.size ? "pz" : ""}"><img src="${IMG(p.img)}" alt="">
        <div><h5>${esc(p.name)}</h5><div class="meta">${meta}</div>
          <div class="qty sm" data-idx="${idx}"><button data-q="-1">−</button><span>${i.qty}</span><button data-q="1">+</button></div></div>
        <div class="sum">${fmt(unitPrice(i) * i.qty)}<button class="rm" data-rm="${idx}">O'chirish</button></div></div>`;
    }).join("");
    const inCart = new Set(state.cart.map(i => i.id));
    const ups = ["cola", "fries", "mayo", "garlic", "fanta", "ketchup", "nuggets", "sprite"].filter(id => !inCart.has(id)).slice(0, 6)
      .map(id => m.products.find(p => p.id === id));
    body.innerHTML = `<div class="free-bar" id="freeBar"></div>${items}
      ${ups.length ? `<div class="upsell"><h6>Pizzaga qo'shing</h6><div class="upsell-row">${ups.map(p =>
        `<button class="upsell-item" data-up="${p.id}"><img src="${IMG(p.img)}" alt=""><b>${esc(p.name)}</b><span>+ ${fmt(p.price)}</span></button>`).join("")}</div></div>` : ""}`;
    foot.innerHTML = `<div class="totals" id="cartTotals"><div><span>Hisoblanmoqda…</span></div></div>
      <button class="btn btn-primary btn-block" id="toCheckout">Rasmiylashtirish <svg width="18" height="18"><use href="#i-arrow"/></svg></button>`;
    $("#toCheckout").onclick = openCheckout;
    const q = await quote();
    if (!q || !$("#cartTotals")) return;
    $("#cartTotals").innerHTML = totalsHTML(q);
    const after = q.subtotal - q.discountTotal;
    const pct = Math.min(100, after / m.freeDeliveryFrom * 100);
    $("#freeBar").innerHTML = (q.freeDeliveryLeft > 0
      ? `🚚 Bepul yetkazish uchun yana <b>${fmt(q.freeDeliveryLeft)}</b>`
      : `🎉 <b>Yetkazib berish bepul!</b>`) + `<div class="progress"><i style="width:${pct}%"></i></div>`;
  }

  $("#cartBody").addEventListener("click", e => {
    const qb = e.target.closest(".qty button");
    if (qb) {
      const idx = +qb.parentElement.dataset.idx;
      state.cart[idx].qty += +qb.dataset.q;
      if (state.cart[idx].qty < 1) state.cart.splice(idx, 1);
      saveCart(); return renderCart();
    }
    const rm = e.target.closest("[data-rm]");
    if (rm) { state.cart.splice(+rm.dataset.rm, 1); saveCart(); return renderCart(); }
    const up = e.target.closest("[data-up]");
    if (up) addToCart(up.dataset.up, null, null, 1);
  });
  const openCart = () => { renderCart(); open($("#cartDrawer")); };
  $("#cartBtn").addEventListener("click", openCart);
  $("#mobileCartBtn").addEventListener("click", openCart);

  /* ---------------- auth / profile ---------------- */
  async function loadUser() {
    if (!state.phone) return renderUser();
    try { state.user = (await api("user?phone=" + state.phone)).user; }
    catch (_e) { state.user = null; }
    renderUser();
  }
  function setUser(u) {
    state.user = u; state.phone = u.phone; store.set("pz_phone", u.phone); renderUser();
  }
  function renderUser(animate) {
    const u = state.user;
    $("#profileLbl").textContent = u ? u.name.split(" ")[0] : "Kirish";
    const b = $("#pieceBadge");
    b.textContent = "🧩" + (u ? u.pieces : 0);
    b.classList.toggle("show", !!u);
    const n = u ? Math.min(u.pieces, 6) : 0;
    $("#puzzleSvg").innerHTML = renderPuzzle(n, { animateLast: animate });
    $("#puzzleCount").textContent = n;
    $("#puzzleProgress").style.width = (n / 6 * 100) + "%";
    $("#rewardReady").classList.toggle("show", !!u && u.pieces >= 6);
    $("#puzzleCta").textContent = u ? "Buyurtma berib bo'lak yig'ish" : "Kirish va yig'ishni boshlash";
  }
  $("#puzzleCta").addEventListener("click", () => state.user ? goMenu() : openLogin());
  $("#profileBtn").addEventListener("click", () => state.user ? openProfile() : openLogin());

  let afterLogin = null;
  function openLogin(cb) {
    afterLogin = cb || null;
    const f = $("#loginForm");
    if (state.phone) f.phone.setPhone(state.phone);
    open($("#loginModal"));
    setTimeout(() => (f.name.value ? f.phone : f.name).focus(), 350);
  }
  $("#loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, phone = checkPhone(f.phone);
    if (!phone) return;
    if (f.name.value.trim().length < 2) { f.name.classList.add("err"); return toast("Ismingizni kiriting", { err: true }); }
    const btn = f.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const { user } = await api("login", { phone, name: f.name.value.trim() });
      setUser(user); close($("#loginModal"));
      toast(`Xush kelibsiz, ${user.name}! 🧩 ${user.pieces}/6`);
      afterLogin && afterLogin();
    } catch (err) { toast(err.message, { err: true }); }
    btn.disabled = false;
  });

  const STATUS = { awaiting: "To'lov kutilmoqda", new: "Yangi", cooking: "Tayyorlanmoqda", delivering: "Yo'lda", done: "Yetkazildi", cancelled: "Bekor qilindi" };
  async function openProfile() {
    await loadUser();
    const u = state.user; if (!u) return openLogin();
    $("#profileBody").innerHTML = `
      <h3>Salom, ${esc(u.name)}!</h3><p class="sub">${prettyPhone(u.phone)} · ${u.ordersCount} ta buyurtma · ${u.rewards} ta bepul pizza olingan</p>
      <div class="puzzle-board" style="padding:24px">${renderPuzzle(Math.min(u.pieces, 6))}
        <div class="puzzle-meta"><div class="progress"><i style="width:${Math.min(u.pieces, 6) / 6 * 100}%"></i></div><div class="puzzle-count">${Math.min(u.pieces, 6)}<small>/6</small></div></div>
        ${u.pieces >= 6 ? `<div class="reward-ready show">🎉 Pazl to'ldi! Rasmiylashtirishda «Bepul pizza»ni yoqing.</div>` : ""}
      </div>
      <h4 style="margin-top:26px;font-size:18px">Buyurtmalar tarixi</h4>
      <div class="orders-list">${u.orders.length ? u.orders.map(o => `
        <div class="order-row"><header><span>#${o.id} · ${fmt(o.total)}</span><span class="status ${o.status}">${STATUS[o.status]}</span></header>
        <p>${o.created.slice(0, 16).replace("T", " ")} · ${esc(o.items.map(i => i.name.split(" · ")[0] + " ×" + i.qty).join(", "))}</p></div>`).join("")
        : `<p style="color:var(--muted)">Hali buyurtma yo'q</p>`}</div>
      <div style="display:flex;gap:10px;margin-top:24px"><button class="btn btn-primary" data-pclose style="flex:1">Buyurtma berish</button><button class="btn btn-ghost" id="logout">Chiqish</button></div>`;
    $("#profileBody [data-pclose]").onclick = () => { close($("#profileModal")); goMenu(); };
    $("#logout").onclick = () => {
      store.del("pz_phone"); state.user = null; state.phone = ""; renderUser(); close($("#profileModal")); toast("Hisobdan chiqdingiz");
    };
    open($("#profileModal"));
  }

  /* ---------------- checkout ---------------- */
  async function openCheckout() {
    if (!state.cart.length) return;
    if (!state.user) return openLogin(openCheckout);
    const f = $("#coForm");
    f.name.value = f.name.value || state.user.name;
    f.phone.setPhone(state.user.phone);
    const saved = store.get("pz_addr", {}) || {};
    if (saved.region && !f.region.value) f.region.value = saved.region;
    if (saved.address && !f.address.value) f.address.value = saved.address;
    if (saved.landmark && !f.landmark.value) f.landmark.value = saved.landmark;
    $("#coPromo").value = state.promo;
    close($("#cartDrawer"));
    open($("#checkoutModal"));
    refreshCheckout();
  }
  async function refreshCheckout() {
    const f = $("#coForm"), m = state.menu;
    const u = state.user;
    $("#coPuzzle").innerHTML = u && u.pieces >= 6 ? `<label class="toggle-row"><div><b>🧩 Bepul o'rta pizza</b><div class="hint">Pazlingiz to'lgan — savatdagi o'rta pizza bepul</div></div>
      <span class="switch"><input type="checkbox" id="coUsePuzzle" ${state.usePuzzle ? "checked" : ""}><i></i></span></label>` : "";
    const sw = $("#coUsePuzzle");
    if (sw) sw.onchange = () => { state.usePuzzle = sw.checked; refreshCheckout(); };
    $("#coItems").innerHTML = state.cart.map(i => {
      const p = m.products.find(x => x.id === i.id);
      return `<div><span>${esc(p.name)}${i.size ? ` · ${m.sizes[i.size].cm} sm` : ""} × ${i.qty}</span><b>${fmt(unitPrice(i) * i.qty)}</b></div>`;
    }).join("");
    const q = await quote({ region: f.region.value });
    if (!q) return;
    if (sw) sw.checked = state.usePuzzle;
    $("#coTotals").innerHTML = totalsHTML(q);
    const region = m.regions.find(r => r.id === f.region.value);
    $("#coEta").style.display = region ? "" : "none";
    if (region) $("#coEta span").textContent = `${region.name}: taxminan ${region.eta}`;
  }
  $("#coRegion").addEventListener("change", refreshCheckout);
  $("#coPromoBtn").addEventListener("click", async () => {
    state.promo = $("#coPromo").value.trim().toUpperCase();
    await refreshCheckout();
    if (state.promo) toast("Promokod qo'llandi: " + state.promo);
  });
  $("#coSubmit").addEventListener("click", async () => {
    const f = $("#coForm");
    const phone = checkPhone(f.phone); if (!phone) return;
    const need = [["name", 2, "Ismingizni kiriting"], ["region", 1, "Hududni tanlang"], ["address", 5, "Manzilni to'liq kiriting"]];
    for (const [n, len, msg] of need) {
      if (f[n].value.trim().length < len) { f[n].classList.add("err"); f[n].focus(); setTimeout(() => f[n].classList.remove("err"), 600); return toast(msg, { err: true }); }
    }
    const btn = $("#coSubmit");
    btn.disabled = true; btn.innerHTML = `<span class="spin"></span> Yuborilmoqda…`;
    try {
      const payload = {
        items: state.cart, phone, name: f.name.value.trim(), region: f.region.value, address: f.address.value.trim(),
        landmark: f.landmark.value.trim(), comment: f.comment.value.trim(), payment: f.payment.value,
        promo: state.promo, usePuzzle: state.usePuzzle,
      };
      const { order, user, payUrl } = await api("order", payload);
      store.set("pz_addr", { region: payload.region, address: payload.address, landmark: payload.landmark });
      state.cart = []; state.promo = ""; state.usePuzzle = false; saveCart();
      f.comment.value = "";
      if (payUrl) {                       // Click: CLIC to'lov sahifasiga o'tamiz
        btn.innerHTML = `<span class="spin"></span> Click'ga o'tilmoqda…`;
        toast(`Buyurtma #${order.id}: Click to'lov sahifasiga o'tilmoqda…`);
        setTimeout(() => location.href = payUrl, 700);
        return;
      }
      setUser(user);
      close($("#checkoutModal"));
      showSuccess(order, user);
    } catch (err) { toast(err.message, { err: true }); }
    btn.disabled = false; btn.textContent = "Buyurtma berish";
  });

  function showSuccess(order, user) {
    const n = Math.min(user.pieces, 6);
    $("#successBody").innerHTML = `
      <svg class="check" viewBox="0 0 110 110"><circle cx="55" cy="55" r="52"/><path d="M32 57l15 15 32-34"/></svg>
      ${order.payStatus === "paid" ? `<div class="paid-pill">✓ Click orqali to'landi</div>` : ""}
      <h3>Buyurtma qabul qilindi!</h3>
      <div class="oid">#${order.id} · ${fmt(order.total)}</div>
      <p style="color:var(--muted);margin-bottom:10px">${esc(order.region)} · taxminan <b style="color:var(--text)">${esc(order.eta)}</b></p>
      <p style="font-weight:800;margin-top:20px">+1 pazl bo'lagi! 🧩 ${n}/6</p>
      <div class="mini-puzzle puzzle-board" style="padding:16px">${renderPuzzle(n, { animateLast: true, delay: 1 })}</div>
      ${user.pieces >= 6 ? `<p style="color:var(--cheese);font-weight:800;margin-bottom:16px">🎉 Pazl to'ldi! Keyingi o'rta pizza — bepul!</p>` : `<p style="color:var(--muted);margin-bottom:16px">Bepul pizzagacha yana ${6 - n} ta buyurtma</p>`}
      <button class="btn btn-primary btn-block" data-close-s>Ajoyib!</button>`;
    $("#successBody [data-close-s]").onclick = () => close($("#successModal"));
    open($("#successModal"));
    confetti();
    renderUser(true);
  }

  /* ---------------- Click (CLIC) to'lovdan qaytish ---------------- */
  async function handlePaymentReturn() {
    const params = new URLSearchParams(location.search);
    const id = params.get("payment");
    if (!id) return;
    history.replaceState(null, "", location.pathname + location.hash);
    if (!state.phone) return;
    const body = $("#successBody");
    body.innerHTML = `<div class="pay-wait"><div class="spin-big"></div><h3>To'lov tekshirilmoqda…</h3><p class="sub">Click tizimidan javob kutilmoqda</p></div>`;
    open($("#successModal"));
    let data;
    for (let i = 0; i < 4; i++) {               // CLIC javobi kechiksa bir necha marta so'raymiz
      try { data = await api(`order?id=${encodeURIComponent(id)}&phone=${state.phone}`); } catch (e) { data = null; break; }
      if (data.order.payStatus !== "pending") break;
      await new Promise(r => setTimeout(r, 1500));
    }
    if (!data) { close($("#successModal")); return toast("Buyurtma topilmadi", { err: true }); }
    const { order, user } = data;
    if (order.status !== "awaiting") { close($("#successModal")); setUser(user); return showSuccess(order, user); }
    showPayFailed(order);
  }

  function showPayFailed(order) {
    const why = { cancelled: "To'lov bekor qilindi", expired: "To'lov muddati tugadi", pending: "To'lov hali tasdiqlanmadi", mismatch: "To'lov summasi mos kelmadi — operator bog'lanadi" }[order.payStatus] || "To'lov amalga oshmadi";
    $("#successBody").innerHTML = `<div class="pay-fail">
      <div class="ico-x">!</div>
      <h3>${why}</h3>
      <div class="oid">#${order.id} · ${fmt(order.total)}</div>
      <p style="color:var(--muted);margin-bottom:24px">Buyurtmangiz saqlangan. Qayta to'lashingiz yoki yetkazib berganda naqd to'lashingiz mumkin.</p>
      <button class="btn btn-primary btn-block" data-retry>Click orqali qayta to'lash</button>
      <button class="btn btn-ghost btn-block" style="margin-top:10px" data-cash>Naqd to'layman</button></div>`;
    open($("#successModal"));
    const retry = $("#successBody [data-retry]"), cash = $("#successBody [data-cash]");
    retry.onclick = async () => {
      retry.disabled = true; retry.innerHTML = `<span class="spin"></span> Click'ga o'tilmoqda…`;
      try {
        const r = await api("pay", { id: order.id, phone: state.phone });
        if (r.payUrl) return location.href = r.payUrl;
        close($("#successModal")); setUser(r.user); showSuccess(r.order, r.user);
      } catch (e) { toast(e.message, { err: true }); retry.disabled = false; retry.textContent = "Click orqali qayta to'lash"; }
    };
    cash.onclick = async () => {
      cash.disabled = true;
      try {
        const r = await api("pay", { id: order.id, phone: state.phone, method: "cash" });
        close($("#successModal")); setUser(r.user); setTimeout(() => showSuccess(r.order, r.user), 300);
      } catch (e) { toast(e.message, { err: true }); cash.disabled = false; }
    };
  }

  /* ---------------- feedback ---------------- */
  function initFeedback() {
    const f = $("#fbForm");
    let type = "praise", rating = 5;
    const seg = $("#fbSeg");
    seg.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      type = b.dataset.t;
      seg.dataset.v = type === "complaint" ? 1 : 0;
      seg.classList.toggle("complaint", type === "complaint");
      $$("button", seg).forEach(x => x.classList.toggle("active", x === b));
      f.text.placeholder = type === "complaint" ? "Nima bo'ldi? Buyurtma raqamini ham yozing — tezda hal qilamiz." : "Nima yoqdi? Rahmat aytamiz!";
      if (type === "complaint" && rating > 2) setRating(2); else if (type === "praise" && rating < 4) setRating(5);
    });
    const stars = $("#stars");
    stars.innerHTML = [1, 2, 3, 4, 5].map(i => `<button type="button" data-r="${i}" aria-label="${i}"><svg><use href="#i-star"/></svg></button>`).join("");
    const setRating = r => { rating = r; $$("button", stars).forEach(b => b.classList.toggle("on", +b.dataset.r <= r)); };
    setRating(5);
    stars.addEventListener("click", e => { const b = e.target.closest("button"); if (b) setRating(+b.dataset.r); });
    f.addEventListener("submit", async e => {
      e.preventDefault();
      const phone = checkPhone(f.phone); if (!phone) return;
      if (f.text.value.trim().length < 3) { f.text.classList.add("err"); return toast("Xabar yozing", { err: true }); }
      const btn = f.querySelector("[type=submit]"); btn.disabled = true;
      try {
        await api("feedback", { type, rating, phone, name: f.name.value.trim(), text: f.text.value.trim(), orderId: f.orderId.value.replace(/\D/g, "") });
        f.text.value = ""; f.orderId.value = "";
        toast(type === "complaint" ? "Shikoyatingiz qabul qilindi. Tez orada bog'lanamiz!" : "Rahmat! Fikringiz biz uchun juda qadrli ❤️");
        if (type === "praise") confetti(80);
      } catch (err) { toast(err.message, { err: true }); }
      btn.disabled = false;
    });
  }

  /* ---------------- effects ---------------- */
  // Animatsiya faqat bezak: brauzer qo'llamasa yoki xato bo'lsa ham hamma narsa ko'rinadi
  function reveal() {
    const els = $$("[data-reveal]");
    const showAll = () => els.forEach(el => el.classList.add("in"));
    if (!("IntersectionObserver" in window)) return showAll();
    try {
      const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .05 });
      document.documentElement.classList.add("js-reveal");
      els.forEach(el => io.observe(el));
      setTimeout(() => els.forEach(el => { if (el.getBoundingClientRect().top < innerHeight * 1.5) el.classList.add("in"); }), 1500);
    } catch (_e) { showAll(); }
  }
  function counters() {
    $$("[data-count]").forEach(el => {
      const end = +el.dataset.count, dec = +(el.dataset.dec || 0), t0 = performance.now() + 900;
      const step = t => {
        const k = Math.min(1, Math.max(0, (t - t0) / 1600)), e = 1 - Math.pow(1 - k, 4);
        el.textContent = (end * e).toFixed(dec);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }
  function headerScroll() {
    const h = $("#header"), hv = $("#heroVisual");
    let ticking = false;
    addEventListener("scroll", () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => {
        h.classList.toggle("scrolled", scrollY > 30);
        if (scrollY < innerHeight) hv.style.transform = `translateY(${scrollY * .18}px) rotate(${scrollY * .03}deg)`;
        ticking = false;
      });
    }, { passive: true });
  }
  function heroParallax() {
    if (matchMedia("(hover: none)").matches) return;
    const hv = $("#heroVisual");
    $(".hero").addEventListener("mousemove", e => {
      const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
      $$(".orbit, .leaf, .tomato, .price-seal", hv).forEach((el, i) => {
        const d = (i % 3 + 1) * 10;
        el.style.translate = `${x * d}px ${y * d}px`;
      });
    });
  }

  function confetti(count = isMobile() ? 90 : 160) {
    const c = $("#confetti"), ctx = c.getContext("2d");
    c.width = innerWidth; c.height = innerHeight;
    const colors = ["#ff5a1f", "#ffbe3b", "#5fbf6a", "#fff", "#ff7a2f", "#d7261e"];
    const parts = Array.from({ length: count }, () => ({
      x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * .45,
      vx: (Math.random() - .5) * 18, vy: -Math.random() * 18 - 6, r: Math.random() * 6 + 4,
      c: colors[Math.random() * colors.length | 0], a: Math.random() * 6, va: (Math.random() - .5) * .4, round: Math.random() > .5,
    }));
    let frames = 0;
    (function loop() {
      ctx.clearRect(0, 0, c.width, c.height);
      parts.forEach(p => {
        p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.r / 2, 0, 7); ctx.fill(); } else ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
        ctx.restore();
      });
      if (++frames < 200) requestAnimationFrame(loop); else ctx.clearRect(0, 0, c.width, c.height);
    })();
  }

  /* ---------------- init ---------------- */
  async function init() {
    $$("[data-phone]").forEach(bindPhone);
    headerScroll(); heroParallax(); initFeedback();
    for (let attempt = 0; attempt < 3 && !state.menu; attempt++) {
      try { state.menu = await api("menu"); }
      catch (_e) { await new Promise(r => setTimeout(r, 1200 * (attempt + 1))); }
    }
    if (!state.menu) {
      $("#preloader").classList.add("done");
      $("#menuBody").innerHTML = `<div style="text-align:center;padding:40px 10px;color:var(--muted)">
        <p style="margin-bottom:18px">Menyuni yuklab bo'lmadi. Internet aloqasini tekshiring.</p>
        <button class="btn btn-primary" onclick="location.reload()">Qayta yuklash</button></div>`;
      return;
    }
    state.serverOffset = new Date(state.menu.serverDate) - Date.now() || 0;
    // drop cart items that no longer exist
    state.cart = state.cart.filter(i => state.menu.products.some(p => p.id === i.id));
    // har bir bosqich alohida: bittasidagi xato qolganlarini (va mahsulotlarni) to'xtatmasin
    const step = (name, fn) => { try { return fn(); } catch (e) { console.error("[NVPizza] " + name, e); } };
    step("static", renderStatic); step("menu", renderMenu); step("seven", renderSeven); step("cart", renderCartBadge);
    step("clic", () => { if (!state.menu.clic && $("#clickOpt")) $("#clickOpt").remove(); });
    step("reveal", reveal);
    setTimeout(() => { $("#preloader").classList.add("done"); step("counters", counters); }, 500);
    try { await loadUser(); } catch (e) { console.error(e); }
    step("payment", handlePaymentReturn);
    step("feedback", () => { if (state.user) { $("#fbForm").name.value = state.user.name; $("#fbForm").phone.setPhone(state.user.phone); } });
    addEventListener("resize", () => moveTabPill($("#tabs button.active")));
  }
  init().catch(e => { console.error(e); $("#preloader").classList.add("done"); });
})();
