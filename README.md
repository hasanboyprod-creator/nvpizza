# 🍕 NVPizza — pizza yetkazib berish veb-ilovasi

O'tin pechida pishadigan pizzalar uchun premium dizayndagi sayt: menyu, aksiyalar, kupon-pazl,
Click (CLIC) orqali onlayn to'lov, admin dashboard va Telegram bot. Telefon uchun moslashtirilgan
(bosh ekranga ilova sifatida qo'shish mumkin).

Qo'shimcha kutubxona kerak emas — faqat Python 3 standart kutubxonasi.

---

## 1. Kompyuterda ishga tushirish

```bash
cp .env.example .env        # BOT_TOKEN va ADMIN_PASSWORD ni yozing
python3 server.py
```

| | Manzil |
|---|---|
| Sayt | http://localhost:8080 |
| Telefondan (shu Wi-Fi tarmog'ida) | `http://<kompyuter-IP>:8080` — server ishga tushganda konsolda chiqadi |
| Dashboard | http://localhost:8080/admin |

Ma'lumotlar `data/db.json` faylida saqlanadi.

## 2. Vercel'ga joylash

1. [vercel.com](https://vercel.com) → **Add New… → Project** → shu GitHub repozitoriyani tanlang → **Deploy**.
   (`vercel.json` hammasini sozlaydi: `public/` — sayt, `api/index.py` — backend.)
2. **Ma'lumotlar bazasi:** Project → **Storage** → **Upstash for Redis** (bepul) → loyihaga ulang.
   `KV_REST_API_URL` va `KV_REST_API_TOKEN` avtomatik qo'shiladi.
   ⚠️ Busiz Vercel'da buyurtmalar saqlanmaydi (dashboard ogohlantiradi).
3. **Settings → Environment Variables:** `BOT_TOKEN`, `ADMIN_PASSWORD` (ixtiyoriy: `ADMIN_CHAT_IDS`).
4. **Redeploy** qiling.
5. `https://<loyiha>.vercel.app/admin` ga kiring → chap pastda **«Botni shu saytga ulash»** —
   Telegram webhook ulanadi. Keyin botga `/admin PAROL` yozing.

> Vercel'da Telegram webhook ishlaydi. Webhook ulangach, kompyuterdagi server botga kelgan buyruqlarni
> qabul qilmaydi (lekin xabar yuborishda davom etadi). Ikkala joyda ham xabar olish uchun chat ID'ni
> `ADMIN_CHAT_IDS` ga yozing.

### Click (CLIC) Vercel'da

Vercel internetdagi server — u sizning kompyuteringizdagi `127.0.0.1:5000` ga ulana olmaydi.
Vercel'da Click ishlashi uchun CLIC tizimi ham internetda (https) joylashgan bo'lishi kerak, keyin
`CLIC_URL` va `CLIC_API_KEY` ni Vercel o'zgaruvchilariga yozing. Ular bo'sh bo'lsa, Click tugmasi
avtomatik yashiriladi va sayt naqd/karta bilan ishlayveradi.

## 3. Telegram bot

Botga `/admin PAROL` yozing (`ADMIN_PASSWORD`). Shu chatga keladi: 🍕 buyurtmalar, 😡 shikoyatlar, 😍 maqtovlar.
Buyruqlar: `/stats` — bugungi statistika, `/stop` — xabarlarni o'chirish.

## 4. Click to'lovi (CLIC tizimi — `clic_system`)

1. Mijoz «Click · onlayn» ni tanlaydi → NVPizza CLIC'da to'lov yaratadi (`POST /api/v1/checkouts`),
   buyurtma «To'lov kutilmoqda» holatida saqlanadi.
2. Mijoz CLIC sahifasida hisobiga kiradi va parol bilan tasdiqlaydi.
3. Qaytganda NVPizza natijani **CLIC API orqali o'zi tekshiradi** (havoladagi `status` ga ishonilmaydi),
   summa va buyurtma ID'sini solishtiradi.
4. Faqat to'langandan keyin buyurtma oshxonaga o'tadi (Telegram: «✅ TO'LANGAN»), pazl bo'lagi beriladi.
5. Bekor qilinsa / muddati o'tsa — «Qayta to'lash» yoki «Naqd to'layman».
6. Mijoz saytga qaytmasa ham kutilayotgan to'lovlar avtomatik tekshiriladi.

Kompyuterda telefondan Click bilan sinash uchun CLIC'ni tarmoqda ochiq ishga tushiring:

```bash
cd ~/clic_system
PUBLIC_URL=http://<kompyuter-IP>:5000 ./venv/bin/python -c "import app; app.app.run(host='0.0.0.0', port=5000)"
```

## Imkoniyatlar

| Bo'lim | Tavsif |
|---|---|
| Menyu | 13 xil pizza (25/30/35 sm, 2 xil xamir), kombo, fri, naggets, qanotchalar, Coca-Cola, Pepsi, Fanta, Sprite, sharbat, mayonez, ketchup, souslar |
| 7-sana aksiyasi | Har oyning 7-kuni (Toshkent vaqti) o'rta pizzalarga 1+1, teskari sanoq |
| Kupon-pazl | Har bir buyurtma = 1 bo'lak, 6 bo'lak = bepul o'rta pizza |
| Chegirmalar | Birinchi buyurtma −15%, `SALOM10`, `PIZZA20`, 150 000 so'mdan bepul yetkazish |
| Yetkazish | 14 hudud, har biri uchun narx va vaqt |
| Kirish | Telefon raqam: +998 dan keyin aynan 9 ta raqam |
| Fikr | Maqtov/shikoyat + baho → Telegram |
| Dashboard | KPI, 14 kunlik tushum grafigi, top mahsulotlar, hududlar, buyurtma va to'lov holatlari, mijozlar, fikrlar |
| Telefon | Pastdan chiqadigan oynalar, «orqaga» tugmasi oynani yopadi, iOS zoom'siz maydonlar, xavfsiz hudud (notch), bosh ekranga qo'shish |

## Tuzilma

```
public/            sayt (index.html, admin.html, css, js, img, manifest)
api/index.py       Vercel serverless funksiyasi
api/_core.py       barcha backend mantiq (narx, buyurtma, Telegram, CLIC, saqlash)
api/_menu.py       menyu, narxlar, hududlar, aksiyalar — narxlarni shu yerda o'zgartiring
server.py          kompyuterda ishga tushirish
vercel.json        Vercel sozlamalari
.env.example       sozlamalar namunasi (.env git'ga tushmaydi)
```

Rasmlar: Unsplash (bepul litsenziya).
