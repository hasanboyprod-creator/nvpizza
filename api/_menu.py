# -*- coding: utf-8 -*-
"""NVPizza — menyu va aksiyalar ma'lumotlari (narxlar so'mda)."""

SIZES = {
    "S": {"name": "Kichik", "cm": 25},
    "M": {"name": "O'rta", "cm": 30},
    "L": {"name": "Katta", "cm": 35},
}

CATEGORIES = [
    {"id": "pizza", "name": "Pizzalar"},
    {"id": "combo", "name": "Kombo"},
    {"id": "snack", "name": "Gazaklar"},
    {"id": "drink", "name": "Ichimliklar"},
    {"id": "sauce", "name": "Souslar"},
]

PRODUCTS = [
    # ---------------- PIZZALAR ----------------
    {"id": "pepperoni", "cat": "pizza", "name": "Pepperoni", "img": "pepperoni.jpg",
     "desc": "Achchiq pepperoni kolbasasi, mozzarella, firma tomat sousi",
     "prices": {"S": 59000, "M": 79000, "L": 99000}, "tags": ["hit"], "spicy": 1},
    {"id": "margarita", "cat": "pizza", "name": "Margarita", "img": "margarita.jpg",
     "desc": "Klassika: San-Marzano tomatlari, mozzarella, yangi rayhon",
     "prices": {"S": 49000, "M": 65000, "L": 85000}, "tags": ["veg"]},
    {"id": "four-cheese", "cat": "pizza", "name": "To'rt pishloq", "img": "four-cheese.jpg",
     "desc": "Mozzarella, chedder, parmezan va dor-blyu — cho'ziluvchan baxt",
     "prices": {"S": 62000, "M": 84000, "L": 105000}, "tags": ["hit", "veg"]},
    {"id": "bbq-chicken", "cat": "pizza", "name": "BBQ tovuq", "img": "bbq-chicken.jpg",
     "desc": "Dudlangan tovuq, qizil piyoz, BBQ sous, mozzarella",
     "prices": {"S": 58000, "M": 78000, "L": 98000}, "tags": ["new"]},
    {"id": "meat", "cat": "pizza", "name": "Go'shtli Mix", "img": "meat.jpg",
     "desc": "Mol go'shti, pepperoni, kurka vetchinasi, kolbasa, mozzarella",
     "prices": {"S": 69000, "M": 92000, "L": 115000}, "tags": ["hit"]},
    {"id": "four-seasons", "cat": "pizza", "name": "To'rt fasl", "img": "four-seasons.jpg",
     "desc": "To'rt xil ta'm bitta pizzada: vetchina, qo'ziqorin, zaytun, pomidor",
     "prices": {"S": 61000, "M": 82000, "L": 102000}, "tags": []},
    {"id": "ranch", "cat": "pizza", "name": "Ranch", "img": "ranch.jpg",
     "desc": "Tovuq, bolgar qalampiri, zaytun, ranch sous",
     "prices": {"S": 57000, "M": 76000, "L": 96000}, "tags": []},
    {"id": "mushroom", "cat": "pizza", "name": "Qo'ziqorinli", "img": "mushroom.jpg",
     "desc": "Shampinon, qaymoqli sous, mozzarella, trufel yog'i",
     "prices": {"S": 55000, "M": 73000, "L": 92000}, "tags": ["veg"]},
    {"id": "italian", "cat": "pizza", "name": "Italyancha", "img": "italian.jpg",
     "desc": "Salyami, qora zaytun, pomidor, oregano",
     "prices": {"S": 60000, "M": 80000, "L": 100000}, "tags": []},
    {"id": "capricciosa", "cat": "pizza", "name": "Kaprichoza", "img": "capricciosa.jpg",
     "desc": "Vetchina, artishok, pomidor, rayhon, mozzarella",
     "prices": {"S": 62000, "M": 83000, "L": 104000}, "tags": ["new"]},
    {"id": "spinach", "cat": "pizza", "name": "Ismaloq va Feta", "img": "spinach.jpg",
     "desc": "Yangi ismaloq, feta pishlog'i, sarimsoq, zaytun moyi",
     "prices": {"S": 54000, "M": 72000, "L": 90000}, "tags": ["veg"]},
    {"id": "arugula", "cat": "pizza", "name": "Rukkola va Parma", "img": "arugula.jpg",
     "desc": "Rukkola, parma vetchinasi, cherri pomidor, parmezan",
     "prices": {"S": 66000, "M": 88000, "L": 110000}, "tags": []},
    {"id": "diablo", "cat": "pizza", "name": "Diablo", "img": "diablo.jpg",
     "desc": "Halapenyo, achchiq kolbasa, chili sous — jasurlar uchun!",
     "prices": {"S": 60000, "M": 81000, "L": 101000}, "tags": [], "spicy": 3},

    # ---------------- KOMBO ----------------
    {"id": "combo-duo", "cat": "combo", "name": "Duo Kombo", "img": "combo.jpg",
     "desc": "O'rta pizza + fri + 2 ta Coca-Cola 0.5 + ketchup",
     "price": 115000, "old": 135000, "tags": ["hit"]},
    {"id": "combo-family", "cat": "combo", "name": "Oilaviy Kombo", "img": "four-seasons.jpg",
     "desc": "2 ta katta pizza + naggets + Coca-Cola 1.5 L + 2 sous",
     "price": 229000, "old": 275000, "tags": ["new"]},
    {"id": "combo-party", "cat": "combo", "name": "Party Kombo", "img": "meat.jpg",
     "desc": "3 ta katta pizza + 2 fri + qanotchalar + 2 ta Coca-Cola 1.5 L",
     "price": 359000, "old": 430000, "tags": []},

    # ---------------- GAZAKLAR ----------------
    {"id": "fries", "cat": "snack", "name": "Kartoshka fri", "img": "fries.jpg",
     "desc": "Tilla rang, qarsildoq fri, dengiz tuzi bilan", "price": 18000, "tags": ["hit"]},
    {"id": "fries-big", "cat": "snack", "name": "Fri Katta", "img": "fries-basket.jpg",
     "desc": "Katta porsiya fri — do'stlar bilan bo'lishish uchun", "price": 25000, "tags": []},
    {"id": "country", "cat": "snack", "name": "Qishloqcha kartoshka", "img": "country.jpg",
     "desc": "Ziravorli, po'stli kartoshka bo'laklari", "price": 22000, "tags": []},
    {"id": "nuggets", "cat": "snack", "name": "Naggets (9 dona)", "img": "nuggets.jpg",
     "desc": "Tovuq filesidan naggets, sous bilan", "price": 32000, "tags": ["new"]},
    {"id": "wings", "cat": "snack", "name": "BBQ qanotchalar (8 dona)", "img": "wings.jpg",
     "desc": "Pechda pishgan, glazurlangan tovuq qanotchalari", "price": 45000, "tags": []},

    # ---------------- ICHIMLIKLAR ----------------
    {"id": "cola", "cat": "drink", "name": "Coca-Cola 0.5 L", "img": "cola.jpg",
     "desc": "Muzdek Coca-Cola", "price": 9000, "tags": ["hit"]},
    {"id": "cola-1l", "cat": "drink", "name": "Coca-Cola 1.5 L", "img": "cola-1l.jpg",
     "desc": "Butun oila uchun", "price": 16000, "tags": []},
    {"id": "pepsi", "cat": "drink", "name": "Pepsi 0.5 L", "img": "pepsi.jpg",
     "desc": "Muzdek Pepsi", "price": 9000, "tags": []},
    {"id": "fanta", "cat": "drink", "name": "Fanta 0.5 L", "img": "fanta.jpg",
     "desc": "Apelsin ta'mli", "price": 9000, "tags": []},
    {"id": "sprite", "cat": "drink", "name": "Sprite 0.5 L", "img": "sprite.jpg",
     "desc": "Limon-laym ta'mli", "price": 9000, "tags": []},
    {"id": "juice", "cat": "drink", "name": "Apelsin sharbati", "img": "juice.jpg",
     "desc": "Yangi siqilgan, 0.4 L", "price": 22000, "tags": ["new"]},
    {"id": "mojito", "cat": "drink", "name": "Limonad Mojito", "img": "mojito.jpg",
     "desc": "Laym, yalpiz, gazli suv, 0.4 L", "price": 19000, "tags": []},
    {"id": "water", "cat": "drink", "name": "Mineral suv 0.5 L", "img": "water.jpg",
     "desc": "Gazsiz", "price": 5000, "tags": []},

    # ---------------- SOUSLAR ----------------
    {"id": "mayo", "cat": "sauce", "name": "Mayonez", "img": "mayo.jpg",
     "desc": "Klassik uy mayonezi, 40 g", "price": 4000, "tags": ["hit"]},
    {"id": "garlic", "cat": "sauce", "name": "Sarimsoqli sous", "img": "garlic.jpg",
     "desc": "Qaymoqli sarimsoq sousi, 40 g", "price": 5000, "tags": []},
    {"id": "ketchup", "cat": "sauce", "name": "Ketchup", "img": "ketchup.jpg",
     "desc": "Tomatli ketchup, 40 g", "price": 4000, "tags": []},
    {"id": "bbq", "cat": "sauce", "name": "Sous to'plami", "img": "bbq.jpg",
     "desc": "BBQ, pishloqli, chili, xantal — 4 x 25 g", "price": 12000, "tags": ["new"]},
]

PRODUCT_MAP = {p["id"]: p for p in PRODUCTS}

REGIONS = [
    {"id": "tashkent-city", "name": "Toshkent shahri", "fee": 15000, "eta": "30–45 daqiqa"},
    {"id": "tashkent", "name": "Toshkent viloyati", "fee": 20000, "eta": "45–60 daqiqa"},
    {"id": "andijan", "name": "Andijon viloyati", "fee": 20000, "eta": "40–60 daqiqa"},
    {"id": "bukhara", "name": "Buxoro viloyati", "fee": 20000, "eta": "40–60 daqiqa"},
    {"id": "fergana", "name": "Farg'ona viloyati", "fee": 20000, "eta": "40–60 daqiqa"},
    {"id": "jizzakh", "name": "Jizzax viloyati", "fee": 20000, "eta": "40–60 daqiqa"},
    {"id": "khorezm", "name": "Xorazm viloyati", "fee": 20000, "eta": "40–60 daqiqa"},
    {"id": "namangan", "name": "Namangan viloyati", "fee": 20000, "eta": "40–60 daqiqa"},
    {"id": "navoi", "name": "Navoiy viloyati", "fee": 20000, "eta": "40–60 daqiqa"},
    {"id": "kashkadarya", "name": "Qashqadaryo viloyati", "fee": 20000, "eta": "40–60 daqiqa"},
    {"id": "karakalpak", "name": "Qoraqalpog'iston Respublikasi", "fee": 25000, "eta": "50–70 daqiqa"},
    {"id": "samarkand", "name": "Samarqand viloyati", "fee": 20000, "eta": "40–60 daqiqa"},
    {"id": "syrdarya", "name": "Sirdaryo viloyati", "fee": 20000, "eta": "40–60 daqiqa"},
    {"id": "surkhandarya", "name": "Surxondaryo viloyati", "fee": 25000, "eta": "50–70 daqiqa"},
]
REGION_MAP = {r["id"]: r for r in REGIONS}

FREE_DELIVERY_FROM = 150000
FIRST_ORDER_DISCOUNT = 15  # %
PUZZLE_SIZE = 6            # 6 bo'lak = 1 bepul o'rta pizza
PROMO_CODES = {
    "SALOM10": {"percent": 10, "title": "Xush kelibsiz! -10%"},
    "PIZZA20": {"percent": 20, "title": "Maxsus chegirma -20%"},
}

PROMOTIONS = [
    {"id": "seven", "badge": "Har oyning 7-sanasi", "title": "1 + 1 o'rta pizzaga",
     "text": "Har oyning 7-kuni istalgan 2 ta o'rta (30 sm) pizza oling — arzonrog'i bepul!",
     "img": "pepperoni.jpg"},
    {"id": "puzzle", "badge": "Kupon-pazl", "title": "6 bo'lak = bepul pizza",
     "text": "Har bir buyurtma uchun 1 ta pazl bo'lagi. 6 tasini yig'ing va o'rta pizzani bepul oling.",
     "img": "four-cheese.jpg"},
    {"id": "first", "badge": "Yangi mijozlarga", "title": "Birinchi buyurtmaga -15%",
     "text": "Ilk buyurtmangizga avtomatik 15% chegirma beriladi.",
     "img": "margarita.jpg"},
    {"id": "delivery", "badge": "Butun O'zbekiston", "title": "150 000 so'mdan — bepul yetkazish",
     "text": "14 ta hudud bo'ylab tez yetkazib beramiz. 150 000 so'mdan yuqori buyurtmalarda yetkazish bepul.",
     "img": "combo.jpg"},
]
