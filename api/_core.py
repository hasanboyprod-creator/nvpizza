# -*- coding: utf-8 -*-
"""
NVPizza — umumiy backend mantig'i.

Ikki joyda ishlaydi:
  * kompyuterda  — server.py (ma'lumotlar data/db.json faylida)
  * Vercel'da    — api/index.py (ma'lumotlar Upstash Redis'da; KV_REST_API_URL/TOKEN)

Faqat Python standart kutubxonasi ishlatiladi.
"""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import ssl
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from html import escape

import _menu as M

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


# ================================================================== config
def _load_env():
    path = os.path.join(ROOT, ".env")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_env()
ON_VERCEL = bool(os.environ.get("VERCEL"))
BOT_TOKEN = os.environ.get("BOT_TOKEN", "")
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "")
ENV_CHAT_IDS = [c.strip() for c in os.environ.get("ADMIN_CHAT_IDS", "").split(",") if c.strip()]
CLIC_URL = os.environ.get("CLIC_URL", "").rstrip("/")
CLIC_API_KEY = os.environ.get("CLIC_API_KEY", "")
CLIC_ENABLED = bool(CLIC_URL and CLIC_API_KEY)
PUBLIC_URL = os.environ.get("PUBLIC_URL", "").rstrip("/")   # bo'sh bo'lsa so'rov manzilidan olinadi
REDIS_URL = (os.environ.get("KV_REST_API_URL") or os.environ.get("UPSTASH_REDIS_REST_URL") or "").rstrip("/")
REDIS_TOKEN = os.environ.get("KV_REST_API_TOKEN") or os.environ.get("UPSTASH_REDIS_REST_TOKEN") or ""
# Admin sessiyasi va Telegram webhook uchun imzo kaliti (parol + token'dan hosil bo'ladi)
SECRET = hashlib.sha256(f"nvpizza|{ADMIN_PASSWORD}|{BOT_TOKEN}".encode()).digest()
TG_WEBHOOK_SECRET = hashlib.sha256(SECRET + b"tg").hexdigest()[:48]

UZ_TZ = timezone(timedelta(hours=5))   # O'zbekiston vaqti (yozgi vaqt yo'q)


def now():
    return datetime.now(UZ_TZ).replace(tzinfo=None)


def make_ssl_context():
    try:
        import certifi  # type: ignore
        return ssl.create_default_context(cafile=certifi.where())
    except Exception:
        pass
    for path in ("/etc/ssl/cert.pem", "/etc/ssl/certs/ca-certificates.crt", "/etc/pki/tls/certs/ca-bundle.crt"):
        if os.path.exists(path):
            return ssl.create_default_context(cafile=path)
    return ssl.create_default_context()


SSL_CTX = make_ssl_context()


def http_json(url, body=None, headers=None, method=None, timeout=10):
    req = urllib.request.Request(url, method=method or ("POST" if body is not None else "GET"),
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **(headers or {})})
    ctx = SSL_CTX if url.startswith("https") else None
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as r:
        return json.loads(r.read().decode())


# ================================================================== storage
class FileStore:
    """Kompyuter uchun: hammasi bitta JSON faylda."""

    def __init__(self, path):
        self.path = path
        self.lock = threading.RLock()
        self.db = {"seq": 1000, "users": {}, "orders": [], "feedback": [], "admins": [], "tg_offset": 0, "claims": []}
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                self.db.update(json.load(f))

    def _save(self):
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(self.db, f, ensure_ascii=False, indent=1)
        os.replace(tmp, self.path)

    def get_user(self, phone):
        with self.lock:
            u = self.db["users"].get(phone)
            return json.loads(json.dumps(u)) if u else None

    def put_user(self, u):
        with self.lock:
            self.db["users"][u["phone"]] = u
            self._save()

    def all_users(self, limit=500):
        with self.lock:
            return list(self.db["users"].values())[-limit:]

    def next_id(self):
        with self.lock:
            self.db["seq"] += 1
            self._save()
            return self.db["seq"]

    def put_order(self, o):
        with self.lock:
            for i, x in enumerate(self.db["orders"]):
                if x["id"] == o["id"]:
                    self.db["orders"][i] = o
                    break
            else:
                self.db["orders"].append(o)
            self._save()

    def get_order(self, oid):
        with self.lock:
            o = next((x for x in self.db["orders"] if x["id"] == oid), None)
            return json.loads(json.dumps(o)) if o else None

    def recent_orders(self, n=300):
        with self.lock:
            return json.loads(json.dumps(self.db["orders"][-n:][::-1]))

    def add_feedback(self, f):
        with self.lock:
            self.db["feedback"].append(f)
            self._save()

    def recent_feedback(self, n=300):
        with self.lock:
            return list(self.db["feedback"][-n:][::-1])

    def admins(self):
        with self.lock:
            return list(self.db["admins"])

    def add_admin(self, chat):
        with self.lock:
            if chat not in self.db["admins"]:
                self.db["admins"].append(chat)
                self._save()

    def remove_admin(self, chat):
        with self.lock:
            if chat in self.db["admins"]:
                self.db["admins"].remove(chat)
                self._save()

    def claim(self, key):
        """Bir martalik amal uchun: birinchi chaqiruvda True, keyin False."""
        with self.lock:
            if key in self.db["claims"]:
                return False
            self.db["claims"].append(key)
            self._save()
            return True

    def meta(self, key, value=None):
        with self.lock:
            if value is None:
                return self.db.get(key)
            self.db[key] = value
            self._save()


class RedisStore:
    """Vercel uchun: Upstash Redis REST API (urllib orqali)."""

    def __init__(self, url, token):
        self.url, self.token = url, token

    def _cmd(self, *args):
        return http_json(self.url, list(map(str, args)), {"Authorization": "Bearer " + self.token})["result"]

    def _pipe(self, cmds):
        res = http_json(self.url + "/pipeline", [list(map(str, c)) for c in cmds],
                        {"Authorization": "Bearer " + self.token})
        return [r.get("result") for r in res]

    def _mget(self, keys):
        if not keys:
            return []
        return [json.loads(v) for v in self._cmd("MGET", *keys) if v]

    def get_user(self, phone):
        v = self._cmd("GET", f"user:{phone}")
        return json.loads(v) if v else None

    def put_user(self, u):
        self._pipe([["SET", f"user:{u['phone']}", json.dumps(u, ensure_ascii=False)], ["SADD", "users", u["phone"]]])

    def all_users(self, limit=500):
        phones = (self._cmd("SMEMBERS", "users") or [])[:limit]
        return self._mget([f"user:{p}" for p in phones])

    def next_id(self):
        return 1000 + int(self._cmd("INCR", "seq"))

    def put_order(self, o):
        res = self._pipe([["SET", f"order:{o['id']}", json.dumps(o, ensure_ascii=False)],
                          ["SADD", "order_ids", o["id"]]])
        if res[1] == 1:                       # yangi buyurtma — ro'yxat boshiga
            self._cmd("LPUSH", "orders", o["id"])

    def get_order(self, oid):
        v = self._cmd("GET", f"order:{oid}")
        return json.loads(v) if v else None

    def recent_orders(self, n=300):
        ids = self._cmd("LRANGE", "orders", 0, n - 1) or []
        return self._mget([f"order:{i}" for i in ids])

    def add_feedback(self, f):
        self._cmd("LPUSH", "feedback", json.dumps(f, ensure_ascii=False))

    def recent_feedback(self, n=300):
        return [json.loads(x) for x in (self._cmd("LRANGE", "feedback", 0, n - 1) or [])]

    def admins(self):
        return self._cmd("SMEMBERS", "admins") or []

    def add_admin(self, chat):
        self._cmd("SADD", "admins", chat)

    def remove_admin(self, chat):
        self._cmd("SREM", "admins", chat)

    def claim(self, key):
        return self._cmd("SET", f"claim:{key}", 1, "NX") == "OK"

    def meta(self, key, value=None):
        if value is None:
            v = self._cmd("GET", f"meta:{key}")
            return json.loads(v) if v else None
        self._cmd("SET", f"meta:{key}", json.dumps(value))


if REDIS_URL and REDIS_TOKEN:
    STORE = RedisStore(REDIS_URL, REDIS_TOKEN)
    STORAGE = "redis"
elif ON_VERCEL:
    # Vercel'da fayl tizimi vaqtinchalik — Redis ulanmaguncha ma'lumotlar /tmp da (o'chib ketadi!)
    STORE = FileStore("/tmp/nvpizza-db.json")
    STORAGE = "tmp"
else:
    STORE = FileStore(os.path.join(ROOT, "data", "db.json"))
    STORAGE = "file"


# ================================================================== helpers
class OrderError(Exception):
    pass


class PayError(Exception):
    pass


def fmt_sum(n):
    return f"{int(n):,}".replace(",", " ") + " so'm"


def clean_phone(p):
    digits = re.sub(r"\D", "", str(p or ""))
    if digits.startswith("998") and len(digits) == 12:
        digits = digits[3:]
    return digits if re.fullmatch(r"\d{9}", digits) else None


def pretty_phone(d):
    return f"+998 {d[0:2]} {d[2:5]} {d[5:7]} {d[7:9]}"


def clip(s, n):
    return str(s or "").strip()[:n]


def new_user(phone, name):
    return {"phone": phone, "name": name, "created": now().isoformat(timespec="seconds"),
            "pieces": 0, "totalPieces": 0, "rewards": 0, "orders": [], "history": []}


def public_order(o):
    out = {k: o.get(k) for k in ("id", "created", "status", "items", "total", "subtotal", "discounts",
                                  "delivery", "region", "address", "eta", "payment")}
    out["payStatus"] = o.get("payStatus", "offline")
    return out


def public_user(u):
    hist = [STORE.get_order(i) for i in u.get("history", [])[-10:][::-1]]
    return {
        "phone": u["phone"], "name": u["name"], "pieces": u.get("pieces", 0),
        "totalPieces": u.get("totalPieces", 0), "rewards": u.get("rewards", 0),
        "ordersCount": len(u.get("orders", [])),
        "orders": [public_order(o) for o in hist if o],
    }


def counted(o):
    """Statistika va tushumga kiradigan buyurtma: bekor qilinmagan va to'lov kutilmayotgan."""
    return o["status"] not in ("cancelled", "awaiting")


# ================================================================== pricing
def price_cart(items, region_id, user, promo_code="", use_puzzle=False, today=None):
    today = today or now()
    if not isinstance(items, list) or not items:
        raise OrderError("Savat bo'sh")
    if len(items) > 40:
        raise OrderError("Savatda juda ko'p mahsulot")

    lines, medium_units = [], []
    subtotal = 0
    for it in items:
        if not isinstance(it, dict):
            raise OrderError("Noto'g'ri ma'lumot")
        p = M.PRODUCT_MAP.get(str(it.get("id")))
        if not p:
            raise OrderError("Noma'lum mahsulot")
        try:
            qty = int(it.get("qty", 1))
        except (TypeError, ValueError):
            qty = 1
        qty = max(1, min(qty, 30))
        if p["cat"] == "pizza":
            size = it.get("size") if it.get("size") in M.SIZES else "M"
            crust = "Yupqa" if it.get("crust") == "thin" else "An'anaviy"
            unit = p["prices"][size]
            label = f'{p["name"]} · {M.SIZES[size]["name"]} {M.SIZES[size]["cm"]} sm · {crust} xamir'
            if size == "M":
                medium_units += [unit] * qty
        else:
            size, unit, label = None, p["price"], p["name"]
        total = unit * qty
        subtotal += total
        lines.append({"id": p["id"], "name": label, "size": size, "qty": qty, "unit": unit, "sum": total})

    discounts = []
    medium_units.sort(reverse=True)
    remaining_medium = list(medium_units)

    # 1) Har oyning 7-sanasi: o'rta pizzalarga 1+1 (har juftlikdan arzonrog'i bepul)
    if today.day == 7 and len(medium_units) >= 2:
        free = medium_units[1::2]
        remaining_medium = medium_units[0::2]
        discounts.append({"title": f"7-sana aksiyasi: 1+1 o'rta pizza ({len(free)} ta bepul)", "amount": sum(free)})

    # 2) Pazl kupon: 6 bo'lak = bitta o'rta pizza bepul
    if use_puzzle:
        if not user or user.get("pieces", 0) < M.PUZZLE_SIZE:
            raise OrderError("Bepul pizza uchun 6 ta pazl bo'lagi kerak")
        if not remaining_medium:
            raise OrderError("Pazl sovg'asidan foydalanish uchun savatga o'rta (30 sm) pizza qo'shing")
        discounts.append({"title": "Pazl sovg'asi: o'rta pizza bepul", "amount": max(remaining_medium)})

    # 3) Foizli chegirma: birinchi buyurtma yoki promokod (eng foydalisi)
    after = subtotal - sum(d["amount"] for d in discounts)
    best = None
    if user is None or not user.get("orders"):
        best = (M.FIRST_ORDER_DISCOUNT, f"Birinchi buyurtma -{M.FIRST_ORDER_DISCOUNT}%")
    code = clip(promo_code, 20).upper()
    if code:
        pc = M.PROMO_CODES.get(code)
        if not pc:
            raise OrderError("Promokod noto'g'ri")
        if not best or pc["percent"] > best[0]:
            best = (pc["percent"], f'Promokod {code}: -{pc["percent"]}%')
    if best and after > 0:
        discounts.append({"title": best[1], "amount": round(after * best[0] / 100 / 100) * 100})

    disc_total = sum(d["amount"] for d in discounts)
    after = max(0, subtotal - disc_total)
    region = M.REGION_MAP.get(region_id) or M.REGIONS[0]
    delivery = 0 if after >= M.FREE_DELIVERY_FROM else region["fee"]
    return {
        "items": lines, "subtotal": subtotal, "discounts": discounts, "discountTotal": disc_total,
        "delivery": delivery, "total": after + delivery, "region": region["name"], "eta": region["eta"],
        "freeDeliveryLeft": max(0, M.FREE_DELIVERY_FROM - after),
    }


# ================================================================== telegram
def tg_call(method, params, timeout=10):
    if not BOT_TOKEN:
        return None
    url = f"https://api.telegram.org/bot{BOT_TOKEN}/{method}"
    data = urllib.parse.urlencode(params).encode()
    try:
        with urllib.request.urlopen(url, data=data, timeout=timeout, context=SSL_CTX) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read().decode())
        except Exception:
            return {"ok": False, "description": str(e)}
    except Exception as e:
        print("[telegram]", method, "xato:", e)
        return None


def admin_chats():
    return list(dict.fromkeys(ENV_CHAT_IDS + [str(c) for c in STORE.admins()]))


def tg_broadcast(text):
    """Barcha admin chatlarga yuboradi. Serverless'da javobdan oldin tugashi uchun sinxron."""
    chats = admin_chats()
    if not chats:
        print("[telegram] Admin chat ulanmagan. Botga yozing: /admin <parol>")
        return
    for chat in chats:
        tg_call("sendMessage", {"chat_id": chat, "text": text, "parse_mode": "HTML",
                                "disable_web_page_preview": "true"}, timeout=8)


def tg_order_text(o):
    lines = [f"🍕 <b>YANGI BUYURTMA #{o['id']}</b>", ""]
    lines.append(f"👤 <b>{escape(o['name'])}</b>")
    lines.append(f"📞 {pretty_phone(o['phone'])}")
    lines.append(f"📍 {escape(o['region'])}, {escape(o['address'])}")
    if o.get("landmark"):
        lines.append(f"🧭 Mo'ljal: {escape(o['landmark'])}")
    if o.get("payStatus") == "paid":
        lines.append(f"💳 To'lov: {escape(o['payment'])} — ✅ <b>TO'LANGAN</b> (CLIC tranzaksiya #{o.get('clicTx') or '—'})")
    else:
        lines.append(f"💳 To'lov: {escape(o['payment'])} — yetkazganda olinadi")
    lines += ["", "<b>Tarkibi:</b>"]
    for it in o["items"]:
        lines.append(f"• {escape(it['name'])} × {it['qty']} = {fmt_sum(it['sum'])}")
    lines += ["", f"Mahsulotlar: {fmt_sum(o['subtotal'])}"]
    for d in o["discounts"]:
        lines.append(f"🎁 {escape(d['title'])}: −{fmt_sum(d['amount'])}")
    lines.append(f"🚚 Yetkazish: {'BEPUL' if o['delivery'] == 0 else fmt_sum(o['delivery'])}")
    lines.append(f"💰 <b>JAMI: {fmt_sum(o['total'])}</b>")
    if o.get("comment"):
        lines += ["", f"💬 Izoh: {escape(o['comment'])}"]
    lines += ["", f"🧩 Mijoz pazli: {o.get('piecesAfter', 0)}/{M.PUZZLE_SIZE}",
              f"🕒 {o['created'][:16].replace('T', ' ')}"]
    return "\n".join(lines)


def tg_feedback_text(f):
    head = "😡 <b>SHIKOYAT</b>" if f["type"] == "complaint" else "😍 <b>MAQTOV</b>"
    stars = "★" * f["rating"] + "☆" * (5 - f["rating"])
    lines = [head, "", f"👤 {escape(f['name'])}", f"📞 {pretty_phone(f['phone'])}", f"⭐️ {stars}"]
    if f.get("orderId"):
        lines.append(f"🧾 Buyurtma: #{escape(str(f['orderId']))}")
    lines += ["", f"💬 {escape(f['text'])}", "", f"🕒 {f['created'][:16].replace('T', ' ')}"]
    return "\n".join(lines)


def tg_today_stats():
    today = now().date().isoformat()
    orders = [o for o in STORE.recent_orders(500) if o["created"].startswith(today) and counted(o)]
    fb = [f for f in STORE.recent_feedback(300) if f["created"].startswith(today)]
    return (f"📊 <b>Bugungi statistika</b>\n\nBuyurtmalar: {len(orders)}\n"
            f"Tushum: {fmt_sum(sum(o['total'] for o in orders))}\n"
            f"Shikoyatlar: {sum(1 for f in fb if f['type'] == 'complaint')}\n"
            f"Maqtovlar: {sum(1 for f in fb if f['type'] == 'praise')}")


def tg_handle_update(upd):
    """Botga kelgan xabar (polling yoki webhook orqali)."""
    msg = upd.get("message") or {}
    text = (msg.get("text") or "").strip()
    chat_id = str((msg.get("chat") or {}).get("id", ""))
    if not chat_id or not text:
        return
    if text.startswith("/admin"):
        parts = text.split(maxsplit=1)
        if ADMIN_PASSWORD and len(parts) == 2 and hmac.compare_digest(parts[1].strip(), ADMIN_PASSWORD):
            STORE.add_admin(chat_id)
            tg_call("sendMessage", {"chat_id": chat_id, "parse_mode": "HTML", "text":
                    "✅ <b>Siz admin sifatida ulandingiz!</b>\n\nEndi barcha buyurtmalar, shikoyat va "
                    "maqtovlar shu chatga keladi.\n\n/stats — bugungi statistika\n/stop — xabarlarni o'chirish"})
        else:
            tg_call("sendMessage", {"chat_id": chat_id, "text": "❌ Parol noto'g'ri."})
    elif text == "/stop":
        STORE.remove_admin(chat_id)
        tg_call("sendMessage", {"chat_id": chat_id, "text": "🔕 Xabarlar o'chirildi."})
    elif text == "/stats" and chat_id in admin_chats():
        tg_call("sendMessage", {"chat_id": chat_id, "text": tg_today_stats(), "parse_mode": "HTML"})
    elif text.startswith("/start"):
        tg_call("sendMessage", {"chat_id": chat_id, "parse_mode": "HTML", "text":
                "🍕 <b>NVPizza</b> botiga xush kelibsiz!\n\nBuyurtma berish uchun saytimizga kiring. "
                "Siz administrator bo'lsangiz: <code>/admin PAROL</code>"})


# ================================================================== CLIC (Click) to'lov
def clic_call(method, path, body=None):
    if not CLIC_ENABLED:
        raise PayError("Click to'lovi sozlanmagan")
    try:
        return http_json(CLIC_URL + path, body, {"Authorization": "Bearer " + CLIC_API_KEY,
                                                  "Accept": "application/json"}, method=method)
    except urllib.error.HTTPError as e:
        try:
            err = json.loads(e.read().decode()).get("error", {})
        except Exception:
            err = {}
        print(f"[clic] {method} {path} -> {e.code} {err}")
        raise PayError(err.get("message") or f"Click xatosi ({e.code})")
    except Exception as e:
        print(f"[clic] {method} {path} ulanib bo'lmadi: {e}")
        raise PayError("Click to'lov tizimi bilan aloqa yo'q. Keyinroq urining yoki boshqa usulni tanlang")


def clic_order_id(order):
    """CLIC'dagi takrorlanmas buyurtma ID'si. Raqamga yaratilgan vaqt qo'shiladi: baza tozalansa yoki
    bir nechta nusxa (kompyuter + Vercel) ishlasa ham eski to'lov yangi buyurtmaga ulanib qolmaydi."""
    if not order.get("clicOrderId"):
        stamp = re.sub(r"\D", "", order["created"])[2:14]
        order["clicOrderId"] = f"nvpizza-{order['id']}-{stamp}-{secrets.token_hex(3)}"
    return order["clicOrderId"]


def clic_create_checkout(order, base_url):
    co = clic_call("POST", "/api/v1/checkouts", {
        "order_id": clic_order_id(order), "amount": int(order["total"]),
        "description": f"NVPizza buyurtma #{order['id']}",
        "return_url": f"{base_url}/pay/return?order={order['id']}", "expires_in": 1800,
    })["checkout"]
    if co["status"] not in ("pending", "paid"):
        raise PayError("To'lovni yaratib bo'lmadi")
    return co


def clic_sync(oid):
    """To'lov holatini CLIC API'dan tekshiradi (havoladagi status'ga ishonilmaydi).
    To'langan bo'lsa buyurtmani yakunlaydi. Yangilangan buyurtmani qaytaradi."""
    order = STORE.get_order(oid)
    if not order or order.get("payStatus") in (None, "offline", "paid") or not order.get("checkoutId"):
        return order
    co = clic_call("GET", f"/api/v1/checkouts/{order['checkoutId']}")["checkout"]
    if co["status"] == "paid":
        if int(round(float(co["amount"]))) != int(order["total"]) or co["order_id"] != order.get("clicOrderId"):
            print(f"[clic] DIQQAT: #{order['id']} summa/ID mos emas: {co}")
            order["payStatus"] = "mismatch"
            STORE.put_order(order)
            return order
        order["payStatus"] = "paid"
        order["paidAt"] = co.get("paid_at")
        order["clicTx"] = (co.get("transaction") or {}).get("id") or co.get("transaction_id")
        finalize_order(order)
        return STORE.get_order(oid)
    if co["status"] in ("cancelled", "expired") and order.get("payStatus") != co["status"]:
        order["payStatus"] = co["status"]
        STORE.put_order(order)
    return order


def finalize_order(order):
    """Buyurtmani oshxonaga yuboradi: pazl bo'lagi + Telegram. Faqat bir marta (claim orqali)."""
    if not STORE.claim(f"finalize:{order['id']}"):
        return
    user = STORE.get_user(order["phone"]) or new_user(order["phone"], order["name"])
    if order.get("usedPuzzle"):
        user["pieces"] = max(0, user.get("pieces", 0) - M.PUZZLE_SIZE)
        user["rewards"] = user.get("rewards", 0) + 1
    user["pieces"] = user.get("pieces", 0) + 1            # har bir buyurtma = 1 pazl bo'lagi
    user["totalPieces"] = user.get("totalPieces", 0) + 1
    user.setdefault("orders", [])
    if order["id"] not in user["orders"]:
        user["orders"].append(order["id"])
    STORE.put_user(user)
    order["piecesAfter"] = user["pieces"]
    order["status"] = "new"
    order["finalized"] = True
    STORE.put_order(order)
    tg_broadcast(tg_order_text(order))


def sync_pending(limit=10):
    """Kutilayotgan Click to'lovlarini tekshiradi (mijoz saytga qaytmagan holatlar uchun)."""
    if not CLIC_ENABLED:
        return
    cutoff = (now() - timedelta(hours=2)).isoformat()
    pending = [o["id"] for o in STORE.recent_orders(100)
               if o["status"] == "awaiting" and o.get("payStatus") == "pending" and o["created"] >= cutoff]
    for oid in pending[:limit]:
        try:
            clic_sync(oid)
        except PayError:
            pass


# ================================================================== admin auth (stateless)
def admin_token():
    exp = str(int(time.time()) + 12 * 3600)
    sig = hmac.new(SECRET, exp.encode(), hashlib.sha256).hexdigest()
    return base64.urlsafe_b64encode(f"{exp}.{sig}".encode()).decode()


def admin_ok(token):
    try:
        exp, sig = base64.urlsafe_b64decode(token.encode()).decode().split(".")
        good = hmac.new(SECRET, exp.encode(), hashlib.sha256).hexdigest()
        return hmac.compare_digest(sig, good) and int(exp) > time.time()
    except Exception:
        return False


# ================================================================== stats
STATUSES = {"awaiting": "To'lov kutilmoqda", "new": "Yangi", "cooking": "Tayyorlanmoqda",
            "delivering": "Yo'lda", "done": "Yetkazildi", "cancelled": "Bekor qilindi"}


def build_stats():
    orders = STORE.recent_orders(1000)
    feedback = STORE.recent_feedback(500)
    valid = [o for o in orders if counted(o)]
    today = now().date()
    days = []
    for i in range(13, -1, -1):
        d = (today - timedelta(days=i)).isoformat()
        day_orders = [o for o in valid if o["created"].startswith(d)]
        days.append({"date": d, "orders": len(day_orders), "revenue": sum(o["total"] for o in day_orders)})
    today_orders = [o for o in valid if o["created"].startswith(today.isoformat())]
    products, regions, sizes = {}, {}, {"S": 0, "M": 0, "L": 0}
    for o in valid:
        regions[o["region"]] = regions.get(o["region"], 0) + 1
        for it in o["items"]:
            base = M.PRODUCT_MAP.get(it["id"], {}).get("name", it["name"])
            products[base] = products.get(base, 0) + it["qty"]
            if it.get("size") in sizes:
                sizes[it["size"]] += it["qty"]
    revenue = sum(o["total"] for o in valid)
    ratings = [f["rating"] for f in feedback]
    return {
        "kpi": {
            "todayOrders": len(today_orders), "todayRevenue": sum(o["total"] for o in today_orders),
            "totalOrders": len(valid), "revenue": revenue,
            "avgCheck": round(revenue / len(valid)) if valid else 0,
            "customers": len(STORE.all_users(5000)),
            "rating": round(sum(ratings) / len(ratings), 1) if ratings else 0,
            "complaints": sum(1 for f in feedback if f["type"] == "complaint"),
            "praises": sum(1 for f in feedback if f["type"] == "praise"),
            "telegram": len(admin_chats()), "storage": STORAGE,
        },
        "days": days,
        "topProducts": sorted(products.items(), key=lambda x: -x[1])[:8],
        "regions": sorted(regions.items(), key=lambda x: -x[1]),
        "sizes": sizes,
    }


# ================================================================== request handling
class Response:
    def __init__(self, status=200, body=None, headers=None):
        self.status, self.headers = status, headers or {}
        if isinstance(body, (dict, list)):
            self.body = json.dumps(body, ensure_ascii=False).encode()
            self.headers.setdefault("Content-Type", "application/json; charset=utf-8")
            self.headers.setdefault("Cache-Control", "no-store")
        else:
            self.body = body or b""


def J(obj, status=200):
    return Response(status, obj)


def find_order(oid, phone):
    try:
        oid = int(oid)
    except (TypeError, ValueError):
        raise OrderError("Buyurtma topilmadi")
    phone = clean_phone(phone)
    o = STORE.get_order(oid)
    if not o or not phone or o["phone"] != phone:
        raise OrderError("Buyurtma topilmadi")
    return o


def user_payload(phone):
    return public_user(STORE.get_user(phone))


def handle(method, path, query, headers, raw_body, base_url):
    """Barcha API so'rovlari shu yerdan o'tadi. headers — kichik harfli kalitlar bilan dict."""
    q = {k: v[0] for k, v in urllib.parse.parse_qs(query).items()}
    base_url = PUBLIC_URL or base_url
    try:
        if method == "GET":
            return _get(path, q, headers, base_url)
        if method == "POST":
            if len(raw_body or b"") > 100_000:
                raise OrderError("So'rov juda katta")
            try:
                data = json.loads((raw_body or b"{}").decode() or "{}")
            except Exception:
                raise OrderError("Noto'g'ri ma'lumot")
            if path == "/api/telegram":          # Telegram webhook (data — Update obyekti)
                return _telegram_webhook(data, headers)
            if not isinstance(data, dict):
                raise OrderError("Noto'g'ri ma'lumot")
            return _post(path, data, headers, base_url)
        return J({"error": "Metod qo'llab-quvvatlanmaydi"}, 405)
    except (OrderError, PayError) as e:
        return J({"error": str(e)}, 400)


def _is_admin(headers):
    auth = headers.get("authorization", "")
    return auth.startswith("Bearer ") and admin_ok(auth[7:])


def _get(path, q, headers, base_url):
    if path == "/api/menu":
        return J({"sizes": M.SIZES, "categories": M.CATEGORIES, "products": M.PRODUCTS,
                  "regions": M.REGIONS, "promotions": M.PROMOTIONS, "puzzleSize": M.PUZZLE_SIZE,
                  "freeDeliveryFrom": M.FREE_DELIVERY_FROM, "firstOrderDiscount": M.FIRST_ORDER_DISCOUNT,
                  "serverDate": now().isoformat(), "clic": CLIC_ENABLED})
    if path == "/api/user":
        phone = clean_phone(q.get("phone"))
        u = STORE.get_user(phone) if phone else None
        return J({"user": public_user(u)}) if u else J({"error": "Foydalanuvchi topilmadi"}, 404)
    if path == "/api/order":
        try:
            o = find_order(q.get("id"), q.get("phone"))
        except OrderError as e:
            return J({"error": str(e)}, 404)
        if o.get("payStatus") == "pending":
            try:
                o = clic_sync(o["id"])
            except PayError:
                pass
        return J({"order": public_order(o), "user": user_payload(o["phone"])})
    if path == "/pay/return":
        try:
            oid = int(q.get("order", "0"))
            clic_sync(oid)
        except (ValueError, PayError):
            oid = 0
        return Response(303, b"", {"Location": f"/?payment={oid}"})
    if path.startswith("/api/admin/"):
        if not _is_admin(headers):
            return J({"error": "Ruxsat yo'q"}, 401)
        if path == "/api/admin/stats":
            return J(build_stats())
        if path == "/api/admin/orders":
            sync_pending()
            return J({"orders": STORE.recent_orders(300), "statuses": STATUSES})
        if path == "/api/admin/feedback":
            return J({"feedback": STORE.recent_feedback(300)})
        if path == "/api/admin/customers":
            orders = STORE.recent_orders(1000)
            out = []
            for u in sorted(STORE.all_users(1000), key=lambda u: -len(u.get("orders", []))):
                spent = sum(o["total"] for o in orders if o["phone"] == u["phone"] and counted(o))
                out.append({"name": u["name"], "phone": u["phone"], "orders": len(u.get("orders", [])),
                            "pieces": u.get("pieces", 0), "rewards": u.get("rewards", 0),
                            "spent": spent, "created": u["created"]})
            return J({"customers": out[:300]})
        if path == "/api/admin/telegram":
            info = tg_call("getWebhookInfo", {}) or {}
            return J({"webhook": (info.get("result") or {}).get("url", ""), "expected": f"{base_url}/api/telegram",
                      "chats": len(admin_chats())})
    return J({"error": "Topilmadi"}, 404)


def _post(path, data, headers, base_url):
    if path == "/api/login":
        phone = clean_phone(data.get("phone"))
        if not phone:
            raise OrderError("Telefon raqam 9 ta raqamdan iborat bo'lishi kerak")
        name = clip(data.get("name"), 40)
        u = STORE.get_user(phone)
        if not u:
            if len(name) < 2:
                raise OrderError("Ismingizni kiriting")
            u = new_user(phone, name)
            STORE.put_user(u)
        elif len(name) >= 2 and name != u["name"]:
            u["name"] = name
            STORE.put_user(u)
        return J({"user": public_user(u)})

    if path == "/api/quote":
        phone = clean_phone(data.get("phone"))
        user = STORE.get_user(phone) if phone else None
        return J(price_cart(data.get("items"), data.get("region"), user, data.get("promo", ""),
                            bool(data.get("usePuzzle"))))

    if path == "/api/order":
        return _create_order(data, base_url)

    if path == "/api/pay":
        o = find_order(data.get("id"), data.get("phone"))
        if o["status"] != "awaiting" or o.get("payStatus") == "paid":
            raise OrderError("Bu buyurtma allaqachon rasmiylashtirilgan")
        if data.get("method") == "cash":
            o["payment"], o["payStatus"] = "Naqd pul", "offline"
            STORE.put_order(o)
            finalize_order(o)
            o = STORE.get_order(o["id"])
            return J({"order": public_order(o), "user": user_payload(o["phone"])})
        o = clic_sync(o["id"])
        if o.get("payStatus") == "paid":
            return J({"order": public_order(o), "user": user_payload(o["phone"])})
        co = clic_create_checkout(o, base_url)
        o["checkoutId"], o["payStatus"] = co["id"], "pending"
        STORE.put_order(o)
        return J({"payUrl": co["pay_url"]})

    if path == "/api/feedback":
        phone = clean_phone(data.get("phone"))
        if not phone:
            raise OrderError("Telefon raqam 9 ta raqamdan iborat bo'lishi kerak")
        text = clip(data.get("text"), 1000)
        if len(text) < 3:
            raise OrderError("Fikringizni yozing")
        try:
            rating = max(1, min(5, int(data.get("rating", 5))))
        except (TypeError, ValueError):
            rating = 5
        fb = {"id": secrets.token_hex(4), "created": now().isoformat(timespec="seconds"),
              "type": "complaint" if data.get("type") == "complaint" else "praise",
              "name": clip(data.get("name"), 40) or "Mijoz", "phone": phone, "rating": rating,
              "text": text, "orderId": re.sub(r"\D", "", clip(data.get("orderId"), 10))}
        STORE.add_feedback(fb)
        tg_broadcast(tg_feedback_text(fb))
        return J({"ok": True})

    if path == "/api/admin/login":
        if ADMIN_PASSWORD and hmac.compare_digest(str(data.get("password", "")), ADMIN_PASSWORD):
            return J({"token": admin_token()})
        time.sleep(0.8)
        return J({"error": "Parol noto'g'ri"}, 401)

    if path.startswith("/api/admin/"):
        if not _is_admin(headers):
            return J({"error": "Ruxsat yo'q"}, 401)
        if path == "/api/admin/status":
            if data.get("status") not in STATUSES:
                raise OrderError("Noto'g'ri holat")
            o = STORE.get_order(data.get("id"))
            if not o:
                raise OrderError("Buyurtma topilmadi")
            o["status"] = data["status"]
            STORE.put_order(o)
            return J({"ok": True})
        if path == "/api/admin/telegram":
            # Telegram webhook'ni shu saytga ulaydi (Vercel uchun)
            if not base_url.startswith("https://"):
                raise OrderError("Webhook faqat https manzilda ishlaydi (Vercel'da bosing)")
            res = tg_call("setWebhook", {"url": f"{base_url}/api/telegram", "secret_token": TG_WEBHOOK_SECRET,
                                         "allowed_updates": json.dumps(["message"])}) or {}
            if not res.get("ok"):
                raise OrderError("Telegram: " + str(res.get("description", "xato")))
            return J({"ok": True, "webhook": f"{base_url}/api/telegram"})
    return J({"error": "Topilmadi"}, 404)


def _create_order(data, base_url):
    phone = clean_phone(data.get("phone"))
    if not phone:
        raise OrderError("Telefon raqam 9 ta raqamdan iborat bo'lishi kerak")
    name = clip(data.get("name"), 40)
    if len(name) < 2:
        raise OrderError("Ismingizni kiriting")
    address = clip(data.get("address"), 200)
    if len(address) < 5:
        raise OrderError("Manzilni to'liq kiriting")
    if data.get("region") not in M.REGION_MAP:
        raise OrderError("Hududni tanlang")
    method = data.get("payment") if data.get("payment") in ("cash", "card", "click") else "cash"
    if method == "click" and not CLIC_ENABLED:
        raise OrderError("Click to'lovi hozircha ulanmagan")
    payment = {"cash": "Naqd pul", "card": "Karta (kuryerga)", "click": "Click"}[method]

    user = STORE.get_user(phone) or new_user(phone, name)
    use_puzzle = bool(data.get("usePuzzle"))
    q = price_cart(data.get("items"), data["region"], user, data.get("promo", ""), use_puzzle)
    order = {
        "id": STORE.next_id(), "created": now().isoformat(timespec="seconds"),
        "status": "awaiting" if method == "click" else "new",
        "payStatus": "pending" if method == "click" else "offline",
        "phone": phone, "name": name, "regionId": data["region"], "address": address,
        "landmark": clip(data.get("landmark"), 120), "comment": clip(data.get("comment"), 300),
        "payment": payment, "usedPuzzle": use_puzzle, "piecesAfter": user.get("pieces", 0), **q,
    }
    pay_url = None
    if method == "click":
        co = clic_create_checkout(order, base_url)   # xato bo'lsa buyurtma saqlanmaydi
        order["checkoutId"] = co["id"]
        pay_url = co["pay_url"]
    user.setdefault("history", []).append(order["id"])
    user["history"] = user["history"][-50:]
    STORE.put_user(user)
    STORE.put_order(order)
    if method == "click":
        return J({"order": public_order(order), "payUrl": pay_url})
    finalize_order(order)
    return J({"order": public_order(STORE.get_order(order["id"])), "user": user_payload(phone)})


def _telegram_webhook(update, headers):
    if not hmac.compare_digest(headers.get("x-telegram-bot-api-secret-token", ""), TG_WEBHOOK_SECRET):
        return J({"error": "forbidden"}, 403)
    if isinstance(update, dict):
        tg_handle_update(update)
    return J({"ok": True})
