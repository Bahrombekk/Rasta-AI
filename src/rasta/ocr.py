"""Yorliqdagi yozuv bo'yicha aniqlashtirish (OCR).

Vektor qidiruv brendni topib, lekin ikki ta'm/hajm orasida ikkilanganda ("brend darajasida")
yoki "o'xshaydi, rangi farq qiladi" (variant) deganda, qutidagi yozuv o'qiladi va katalog
NOMIdagi so'zlar bilan solishtiriladi: "shaftoli", "ORANGE & MANGO", "0,5L".

Qoida ataylab ehtiyotkor: noma'lum quti yozuvning o'zi bilan tanilmaydi, ikki mahsulotga
birdek mos kelgan yozuv e'tiborga olinmaydi. O'lchovlar: BENCHMARK.md 11f.

Ikkinchi vazifa — tekshirish: tanilgan qutining yozuvi shu mahsulotning katalogdagi namuna
rasmida o'qilgan yozuv bilan solishtiriladi. Qutida yirik va aniq boshqa so'z turgan,
mahsulotning o'z so'zlaridan esa birortasi ham o'qilmagan bo'lsa («Florida» qadog'i
«Cookies» deb tanilgan), moslik bekor qilinadi. Nom bilan emas, namunadagi yozuv bilan
solishtiriladi: katalog nomi qadoqdagi yozuvdan farq qilishi mumkin, OCR'ning bir xil
xatosi esa ikkala tomonda takrorlanadi. O'lchovlar: BENCHMARK.md 11g.

Matnni alohida xizmat o'qiydi (ocr/ — PaddleOCR o'z konteynerida); manzili `RASTA_OCR_URL`
yoki `ocr.url`. Manzil berilmagan bo'lsa yoki xizmat javob bermasa, tahlil OCR'siz davom etadi.
"""
from __future__ import annotations

import io
import os
import re
import sys
from dataclasses import replace
from difflib import SequenceMatcher
from typing import Optional

import numpy as np

from .types import Match

# ---- Matnni solishtirish -----------------------------------------------------

_CYR = dict(zip("абвгдеёжзийклмнопрстуфхцчшщъыьэюя",
                ["a", "b", "v", "g", "d", "e", "e", "j", "z", "i", "y", "k", "l", "m", "n", "o", "p", "r", "s",
                 "t", "u", "f", "x", "ts", "ch", "sh", "sh", "", "i", "", "e", "yu", "ya"]))
# Ko'rinishi bir xil harflar: OCR kirillcha so'zni ko'pincha lotin harflari bilan qaytaradi
_LOOK = dict(zip("авекмнорстух", "abekmhopctyx"))
_APOS = str.maketrans({"ʻ": "'", "ʼ": "'", "’": "'", "‘": "'", "`": "'"})


def _translit(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", "".join(_CYR.get(ch, ch) for ch in s.lower())).strip()


def _skeleton(s: str) -> str:
    return re.sub(r"[^a-zа-я0-9]+", " ", "".join(_LOOK.get(ch, ch) for ch in s.lower())).strip()


# Bir ma'noli so'zlar (o'zbekcha / ruscha / inglizcha): yorliq tili katalog nomidan farq qilishi mumkin
_SYNONYMS = [
    ("shaftoli", "персик", "peach"), ("olma", "яблоко", "apple"), ("nok", "груша", "pear"),
    ("malina", "малина", "raspberry"), ("qulupnay", "клубника", "strawberry"),
    ("banan", "банан", "banana"), ("kivi", "kiwi", "киви"), ("apelsin", "апельсин", "orange"),
    ("mango", "манго"), ("anor", "гранат", "pomegranate"), ("limon", "лимон", "lemon"),
    ("laym", "лайм", "lime"), ("olcha", "вишня", "cherry"), ("gilos", "черешня"),
    ("uzum", "виноград", "grape"), ("o'rik", "абрикос", "apricot"), ("ananas", "ананас", "pineapple"),
    ("tarvuz", "арбуз", "watermelon"), ("qovun", "дыня", "melon"), ("greypfrut", "грейпфрут", "grapefruit"),
    ("mandarin", "мандарин", "tangerine"), ("smorodina", "смородина", "currant"),
    ("pomidor", "томат", "tomato"), ("sabzi", "морковь", "carrot"), ("yalpiz", "мята", "mint"),
    ("shokolad", "шоколад", "chocolate"), ("vanil", "ваниль", "vanilla"), ("karamel", "карамель", "caramel"),
    ("yong'oq", "орех", "nut"), ("asal", "мёд", "мед", "honey"), ("sut", "молоко", "milk"),
    ("o'rmon", "лесные", "лесная", "forest"), ("mevalari", "ягоды", "berries"),
    ("multifrukt", "мультифрукт", "multifruit"), ("tropik", "тропик", "tropic", "tropical"),
    ("moxito", "мохито", "mojito", "mohito"),
    ("gazsiz", "негазированная", "still"), ("gazli", "газированная", "sparkling"),
]
_SYN = {w: group for group in _SYNONYMS for w in group}
_FLAVORS = {_translit(word.replace("'", "")): group[0] for group in _SYNONYMS
            if group[0] not in ("gazli", "gazsiz") for word in group}
_FLAVORS.update({_translit(word): flavor for word, flavor in {
    "яблочный": "olma", "гранатовый": "anor", "вишнёвый": "olcha",
    "персиковый": "shaftoli", "ананасовый": "ananas", "томатный": "pomidor",
    "арбузом": "tarvuz", "виноградный": "uzum", "смородиной": "smorodina",
}.items()})
_FLAVOR_LABEL_WORDS = {"and", "va", "bilan", "s", "c", "so", "myakotyu", "sok", "nektar", "vkus", "vkusom"}
_STOP = {"va", "and", "bilan", "the", "new", "pet", "ta'mi", "ta'mli", "vkus", "вкус", "со", "вкусом", "dona", "шт"}
_UNIT = re.compile(r"(?<![0-9a-zа-я])(\d+(?:[.,]\d+)?)\s*(ml|мл|l|л|g|gr|г|гр|kg|кг)(?![a-zа-я])")


def name_volume(name: str) -> Optional[int]:
    """Katalog nomidagi hajm, millilitrda: "1.25L" -> 1250, "0,5 л" -> 500, "330 ml" -> 330."""
    for value, unit in _UNIT.findall(name.lower()):
        if unit in ("l", "л"):
            return int(round(float(value.replace(",", ".")) * 1000))
        if unit in ("ml", "мл"):
            return int(round(float(value.replace(",", "."))))
    return None


def read_volume(text: str) -> Optional[int]:
    """Yorliqdan o'qilgan hajm (ml). OCR chalkashliklariga chidamli: "1,25t", "1,251", "0.S1"."""
    s = text.lower().replace("о", "0")
    m = re.search(r"(?<![0-9])([0-9])\s?[.,]\s?([0-9s]{1,2})\s?[lл1t:|]", s)
    if m:
        return int(round(float(f"{m.group(1)}.{m.group(2).replace('s', '5')}") * 1000))
    m = re.search(r"(?<![0-9])([0-9]{3,4})\s?(?:ml|мл)", s)
    return int(m.group(1)) if m else None


def keywords(name: str, brand: Optional[str] = None) -> list[str]:
    """Katalog nomidagi ajratuvchi so'zlar: brend, hajm va yordamchi so'zlarsiz."""
    text = _UNIT.sub(" ", name.lower().translate(_APOS))
    skip = set(re.findall(r"[a-zа-яё']+", (brand or "").lower().translate(_APOS))) | _STOP
    out = []
    for w in re.findall(r"[a-zа-яё']+", text):
        w = w.strip("'")
        if len(w) >= 3 and w not in skip and w not in out:
            out.append(w)
    return out


def _hit(word: str, tokens: list[str]) -> bool:
    """So'z o'qilgan matnda bormi: to'liq (taxminiy) yoki kesilgan ("shaft…", "…ranate")."""
    for norm in (_translit, _skeleton):
        k = norm(word).replace(" ", "")
        if len(k) < 3:
            continue
        for raw in tokens:
            for t in norm(raw).split():
                if len(t) < 3:
                    continue
                if abs(len(t) - len(k)) <= 1 and SequenceMatcher(None, k, t).ratio() >= 0.75:
                    return True
                if len(t) >= 5 and len(k) > len(t) and (
                        (k.startswith(t[:5]) and SequenceMatcher(None, k[:len(t)], t).ratio() >= 0.8)
                        or k.endswith(t)):
                    return True
    return False


def choose(texts, options: dict[str, tuple[str, Optional[str]]], *, min_conf: float = 0.5,
           edge: float = 0.03) -> Optional[tuple[str, str]]:
    """O'qilgan yozuv bo'yicha nomzodlardan bittasini tanlash.

    texts: [(matn, ishonch, x1, x2)] — x1, x2 matnning chap/o'ng cheti, quti eniga nisbatan;
    options: {sku_id: (nom, brend)} — bitta brend ichidagi nomzodlar.
    -> (sku_id, asos bo'lgan so'z) yoki None (yozuv o'qilmadi yoki bir ma'noli emas).
    """
    # Quti chetiga tegib turgan matn qo'shni mahsulotniki bo'lishi mumkin ("…ANGO") — tashlanadi
    tokens = [str(t[0]) for t in texts
              if float(t[1]) >= min_conf and (len(t) < 4 or (float(t[2]) > edge and float(t[3]) < 1 - edge))]
    if not tokens or len(options) < 2:
        return None
    words = {sku: keywords(name, brand) for sku, (name, brand) in options.items()}
    hits = {sku: [w for w in ws if any(_hit(v, tokens) for v in _SYN.get(w, (w,)))]
            for sku, ws in words.items()}
    best = max(len(h) for h in hits.values())
    seen = None
    for t in tokens:
        seen = seen or read_volume(t + " ")
    volumes = {sku: name_volume(options[sku][0]) for sku in options}
    if best:
        top = [sku for sku, h in hits.items() if len(h) == best]
        word = hits[top[0]][0]
    elif len({tuple(sorted(ws)) for ws in words.values()}) == 1:
        top, word = list(options), ""           # faqat hajmi bilan farq qiladigan egizaklar
    else:
        return None
    if len(top) > 1:
        # Bir xil ta'm, har xil hajm: yorliqdagi hajm hal qiladi
        if seen is None or len({tuple(sorted(words[s])) for s in top}) != 1:
            return None
        top = [s for s in top if volumes[s] == seen]
        if len(top) != 1:
            return None
        return top[0], f"{seen / 1000:g} L" if seen >= 1000 else f"{seen} ml"
    sku = top[0]
    if seen is not None and volumes[sku] is not None and volumes[sku] != seen:
        return None                             # ta'm mos, hajm boshqa — bu boshqa mahsulot
    return sku, word


# ---- Tanilgan qutini tekshirish ----------------------------------------------

def _words(text: str) -> list[str]:
    return [w.strip("'") for w in re.findall(r"[a-zа-яё']+", str(text).lower().translate(_APOS))]


def _flavor_tokens(text: str) -> list[str]:
    return _translit(text.translate(_APOS).replace("'", "")).split()


_FLAVOR_WORDS = sorted({word for group in _SYNONYMS if group[0] not in ("gazli", "gazsiz") for word in group})


def _is_flavour_text(text: str) -> bool:
    """Qatorda ta'm (meva) so'zi bormi — OCR xatosi bilan o'qilgan bo'lsa ham («AHAHAC» = «ананас»)."""
    return any(_hit(word, [str(text)]) for word in _FLAVOR_WORDS)


def _flavors(text: str) -> set[str]:
    return {_FLAVORS[token] for token in _flavor_tokens(text)
            if token in _FLAVORS}


def variant_difference(texts, name: str, brand: Optional[str], *, strong: float,
                       big: float) -> tuple[str, str] | None:
    """Compare clearly printed flavor or volume against the catalog SKU name."""
    expected_ml = name_volume(name)
    expected_flavors = _flavors(" ".join(keywords(name, brand)))
    ignored_words = _FLAVOR_LABEL_WORDS | set(_flavor_tokens(brand or ""))
    volumes = set()
    flavors = set()
    flavor_words = []
    for line in texts:
        if (len(line) < 5 or float(line[1]) < strong or float(line[2]) <= 0.03
                or float(line[3]) >= 0.97):
            continue
        text = str(line[0]).strip()
        size = float(line[4])
        if expected_ml is not None and size >= big / 2 and _UNIT.fullmatch(text.lower()):
            ml = name_volume(text)
            if ml is not None:
                volumes.add(ml)
        if expected_flavors and size >= big:
            tokens = set(_flavor_tokens(text)) - ignored_words
            if tokens and tokens <= _FLAVORS.keys():
                flavors.update(_FLAVORS[token] for token in tokens)
                flavor_words.append(text)
    if flavors and flavors.isdisjoint(expected_flavors):
        return "flavor", " · ".join(dict.fromkeys(flavor_words))
    if len(volumes) == 1 and expected_ml not in volumes:
        ml = next(iter(volumes))
        return "volume", f"{ml / 1000:g} L" if ml >= 1000 else f"{ml} ml"
    return None


def label_words(readings, *, min_conf: float = 0.8, min_size: float = 0.05, limit: int = 60) -> list[str]:
    """Namuna rasmlarida o'qilgan so'zlar — mahsulotning "o'z yozuvi" (katalogda saqlanadi).
    readings: har rasm uchun [(matn, ishonch, x1, x2, harf o'lchami)]. Faqat yirik yozuv olinadi:
    mayda bosma («CERTIFIED», tarkib, manzil) ko'p qadoqda bor va mahsulotni ajratmaydi."""
    out: list[str] = []
    for texts in readings or []:
        for t in texts or []:
            if float(t[1]) < min_conf or (len(t) > 4 and float(t[4]) < min_size):
                continue
            for w in _words(t[0]):
                if len(w) >= 3 and w not in _STOP and w not in out:
                    out.append(w)
    return out[:limit]


def _near(word: str, token: str, ratio: float = 0.7) -> bool:
    """Token mahsulotning o'z so'ziga yaqinmi (OCR xatosi bilan o'qilgan bo'lishi mumkin).
    Qisqa so'zda (≤4 harf) bitta harf xatosi ham yaqin hisoblanadi: «haw» ~ «Hau»."""
    for norm in (_translit, _skeleton):
        k = norm(word).replace(" ", "")
        if len(k) < 3:
            continue
        for t in norm(token).split():
            if len(t) < 3:
                continue
            if SequenceMatcher(None, k, t).ratio() >= (0.65 if max(len(k), len(t)) <= 4 else ratio):
                return True
    return False


_GENERIC_TITLES = {"new", "bio", "eco", "pet", "max", "pro", "top", "zero", "free", "light", "mini", "maxi"}


def alpha_text(text) -> str:
    return re.sub(r"[^a-zа-яё]", "", str(text).lower())


def judge(texts, own: list[str], brand: Optional[str] = None, *, min_conf: float = 0.5,
          strong: float = 0.9, big: float = 0.05, letters: int = 5,
          dominant: float = 0.25, dominant_conf: float = 0.85, neutral=()) -> tuple[str, str]:
    """Qutidagi yozuv mahsulotning o'z so'zlariga mos keladimi.

    texts: [(matn, ishonch, x1, x2, harf o'lchami)]; own: namunadagi so'zlar + nom + brend.
    -> ("support", so'z)     o'z so'zi o'qildi
       ("brand", so'z)       faqat brend so'zi o'qildi, yonida yirik begona so'z bor
       ("contradict", so'z)  o'z so'zi yo'q, yirik va aniq begona so'z bor
       ("silent", "")        aniq narsa o'qilmadi — qaror o'zgarmaydi
    Begona yozuv: ishonchi `strong` dan, harfi quti kichik tomonining `big` ulushidan kam emas
    (brend nomi yirik yoziladi, tarkib va belgilar mayda) va mahsulotning o'z so'zlariga
    o'xshamaydigan matn. Bitta 4+ harfli so'z yoki bir necha yirik parchaning jami `letters`
    harfi yetarli: OCR bukilgan shishadagi «Наш сад» ni «Hau» + «cag» deb ikki qisqa parcha
    qilib o'qiydi. Qutidagi eng yirik yozuv (harfi kichik tomonning `dominant` ulushidan kam emas —
    odatda brend nomi) mahsulotning o'z so'ziga o'xshamasa, u qisqa («mic», qo'shni to'sib turgan
    «Micco») va ishonchi biroz past (`dominant_conf`) bo'lsa ham begona hisoblanadi.
    `neutral` — mahsulotga mos deb tasdiqlangan qutilarda takrorlanadigan so'zlar (ishlab chiquvchi nomi):
    ular begona hisoblanmaydi, lekin mos kelishning dalili ham emas.
    """
    tokens = [str(t[0]) for t in texts if float(t[1]) >= min_conf]
    if not tokens or not own:
        return "silent", ""
    spoken = lambda w: _SYN.get(w, (w,))                      # noqa: E731
    hit = [w for w in own if any(_hit(v, tokens) for v in spoken(w))]
    alien = []
    title = False
    # Kirill harfli nomda («Наш сад») OCR brendni lotin harflari bilan buzib o'qiydi («Hau», «cag»): sarlavha qoidasi
    # u yerda to'g'ri qutini ham rad etardi. Umumiy so'zlar («new», «bio») ham sarlavha emas.
    if any(re.search(r"[а-яё]", str(w)) for w in own):
        dominant = 0.0
    for t in texts:
        size = float(t[4]) if len(t) > 4 else 0.0
        count = len(re.sub(r"[^a-zа-яё]", "", str(t[0]).lower()))
        if (count < 2 or alpha_text(t[0]) in _GENERIC_TITLES
                or any(_near(v, str(t[0])) for w in list(own) + list(neutral) for v in spoken(w))):
            continue
        if float(t[1]) >= strong and size >= big:
            alien.append((size, str(t[0]), count))
        if dominant and float(t[1]) >= dominant_conf and size >= dominant and count >= 3:
            title = True
            if not any(a[1] == str(t[0]) for a in alien):
                alien.append((size, str(t[0]), count))
    foreign = title or any(c >= 4 for _, _, c in alien) or sum(c for _, _, c in alien) >= letters
    word = max(alien)[1] if alien else ""
    if hit:
        marks = set(_words(brand or ""))
        if marks and foreign and all(w in marks for w in hit):
            return "brand", word
        return "support", hit[0]
    return ("contradict", word) if foreign else ("silent", "")


# ---- Xizmat mijozi -----------------------------------------------------------

class RemoteLabelReader:
    """OCR xizmati (ocr/) mijozi. Xatoda None qaytaradi — tahlil OCR'siz davom etadi.

    Rasmlar kichik to'plamlarda yuboriladi: band protsessorda bitta yirik qutini o'qish
    10 soniyagacha cho'ziladi, 12 tasi bitta so'rovda vaqt chegarasidan oshib, hammasi
    yo'qolardi. `budget` — bir chaqiruvga ajratilgan umumiy vaqt; tugagach qolgan rasmlar
    o'qilmagan ([]) deb qaytadi."""

    def __init__(self, url: str, token: Optional[str] = None, timeout: float = 60.0,
                 batch: int = 4, budget: float = 60.0):
        import requests
        self.url = url.rstrip("/")
        self.timeout = timeout
        self.batch = max(1, int(batch))
        self.budget = budget
        self.session = requests.Session()
        self.session.headers["X-Rasta-AI-Token"] = token or os.environ.get("RASTA_AI_TOKEN", "")
        self._warned = False
        self.failed = False                      # oxirgi o'qishda xizmat javob bermadimi
        self.outdated = False                    # xizmat eski versiyada (harf o'lchamini qaytarmaydi)

    def ready(self) -> bool:
        try:
            return self.session.get(self.url + "/ready", timeout=(2, 3)).ok
        except Exception:
            return False

    def read(self, crops: list[np.ndarray]) -> Optional[list[list]]:
        import time
        from PIL import Image
        results: list[list] = []
        started = time.monotonic()
        for k in range(0, len(crops), self.batch):
            left = self.budget - (time.monotonic() - started)
            if left <= 1:
                break
            files = []
            for i, crop in enumerate(crops[k:k + self.batch]):
                buf = io.BytesIO()
                Image.fromarray(crop).save(buf, "JPEG", quality=92)
                files.append(("images", (f"{i}.jpg", buf.getvalue(), "image/jpeg")))
            try:
                r = self.session.post(self.url + "/read", files=files, timeout=(2, min(self.timeout, left)))
                r.raise_for_status()
                part = r.json()["results"]
                if len(part) != len(files):
                    raise ValueError("javob uzunligi mos emas")
                results.extend(part)
                self._warned = False
                self.failed = False
                rows = [row for texts in part for row in texts]
                if rows:                                   # eski xizmat 4 ustun qaytaradi, yangisi 5 ta
                    self.outdated = any(len(row) < 5 for row in rows)
            except Exception as error:               # tarmoq, vaqt tugashi, noto'g'ri javob
                self.failed = True
                if not self._warned:
                    print(f"[rasta] OCR xizmati javob bermadi ({type(error).__name__}) — yozuvsiz davom etiladi",
                          file=sys.stderr)
                    self._warned = True
                if not results:
                    return None
                break
        return results + [[] for _ in range(len(crops) - len(results))]


def build_label_reader(cfg):
    url = os.environ.get("RASTA_OCR_URL") or cfg.get("ocr.url")
    if not url:
        return None
    return RemoteLabelReader(str(url), timeout=float(cfg.get("ocr.timeout", 60)),
                             budget=float(cfg.get("ocr.budget", 60)))


# ---- Tahlilga qo'llash ---------------------------------------------------------

def label_crop(image: np.ndarray, box, scale: float = 1.0, pad: float = 0.04,
               min_long: int = 1500, max_long: int = 2600) -> np.ndarray:
    """Quti atrofidan (4% chet bilan) kesilgan, o'qish uchun qulay o'lchamga keltirilgan rasm.
    Kichik qutilar kattalashtiriladi (2000 px li ish rasmida matn 3 baravar kattalashtirilganda
    yaxshiroq o'qiladi: 7/34 -> 12/34), juda kattalari kichraytiriladi."""
    from PIL import Image
    h, w = image.shape[:2]
    px, py = pad * box.width * scale, pad * box.height * scale
    x1, y1 = max(0, int(box.x1 * scale - px)), max(0, int(box.y1 * scale - py))
    x2, y2 = min(w, int(box.x2 * scale + px) + 1), min(h, int(box.y2 * scale + py) + 1)
    crop = image[y1:y2, x1:x2]
    long = max(crop.shape[:2])
    k = min(3.0, min_long / long) if long < min_long else (max_long / long if long > max_long else 1.0)
    if abs(k - 1.0) > 0.05 and min(crop.shape[:2]) > 0:
        size = (max(1, round(crop.shape[1] * k)), max(1, round(crop.shape[0] * k)))
        crop = np.asarray(Image.fromarray(crop).resize(size, Image.LANCZOS))
    return np.ascontiguousarray(crop)


def refine_with_text(detections, image: np.ndarray, reader, catalog, *, hires=None,
                     max_boxes: int = 12, min_conf: float = 0.5) -> int:
    """Brend darajasida / variant deb qolgan qutilarni yorliq yozuvi bo'yicha SKU'ga ko'tarish.
    hires — asl o'lchamdagi rasm yoki uni qaytaradigan funksiya (faqat kerak bo'lganda chaqiriladi).
    -> nechta quti aniqlashtirildi."""
    todo = [d for d in detections
            if d.match is not None and not d.match.is_known and d.match.level in ("brand", "variant")
            and d.match.candidates]
    if not todo:
        return 0
    info = catalog.sku_info()
    jobs = []
    for d in sorted(todo, key=lambda d: -d.box.area):
        m = d.match
        brand = m.brand or (info.get(m.candidates[0].get("sku_id")) or {}).get("brand")
        near = [c.get("sku_id") for c in m.candidates if not c.get("brand_reference")]
        # Nomzodlar: shu brendning katalogdagi mahsulotlari, lekin faqat ko'rinishi bo'yicha
        # ham yaqin bo'lganlari (top-k ichida) — yozuvning o'zi yetarli dalil emas.
        options = {s: (info[s]["name"], info[s].get("brand")) for s in near
                   if s in info and (brand is None or _translit(info[s].get("brand") or "") == _translit(brand))}
        if len(options) >= 2:
            jobs.append((d, options))
    jobs = jobs[:max_boxes]
    if not jobs:
        return 0
    source, scale = image, 1.0
    big = hires() if callable(hires) else hires
    if big is not None and big.shape[1] > image.shape[1]:
        source, scale = big, big.shape[1] / image.shape[1]
    results = reader.read([label_crop(source, d.box, scale) for d, _ in jobs])
    if results is None:
        return 0
    fixed = 0
    for (d, options), texts in zip(jobs, results):
        picked = choose(texts, options, min_conf=min_conf)
        if picked is None:
            continue
        sku, word = picked
        m = d.match
        cand = next(c for c in m.candidates if c.get("sku_id") == sku)
        d.match = replace(m, sku_id=sku, name=options[sku][0], is_known=True, level="sku",
                          brand=options[sku][1] or m.brand, score=float(cand.get("score", m.score)),
                          text=word)
        fixed += 1
    return fixed


def verify_with_text(detections, image: np.ndarray, reader, catalog, *, hires=None,
                     max_boxes: int = 12, min_conf: float = 0.5, strong: float = 0.9,
                     big: float = 0.05, letters: int = 5, risky=None, words_for=None,
                     max_fill: int = 3) -> int:
    """Tanilgan qutilarni yorliq yozuvi bilan tekshirish: qadoqda aniq boshqa so'z turgan
    bo'lsa, moslik bekor qilinadi (yoki faqat brend darajasida qoldiriladi).

    Eng past balli qutilardan boshlanadi (noto'g'ri mosliklar o'sha yerda to'planadi) va
    `max_boxes` bilan cheklanadi. `risky(match)` chegaraga yaqin mosliklarni tanlaydi.
    Nomi aniq ta’mni bildiradigan SKU ham tekshiriladi: bir brendning ikki qadoq dizayni
    bir-biriga juda o‘xshashi mumkin.
    `words_for(sku)` berilsa, namuna yozuvi hali saqlanmagan mahsulotlar uchun u chaqiriladi
    (saqlangan rasmlardan o'qib katalogga yozadi) — bir tahlilda eng ko'pi `max_fill` ta mahsulot:
    eski mahsulotlarni qo'lda qayta o'rgatish shart emas.
    -> nechta qutining qarori o'zgardi."""
    info = None
    jobs = []
    filled = 0
    pending = []
    for d in detections:
        match = d.match
        if match is None or match.text is not None:
            continue
        if match.is_known and match.sku_id:
            named_flavor = _flavors(" ".join(keywords(match.name or "", match.brand)))
            if named_flavor or risky is None or risky(match):
                pending.append((d, match.sku_id))
        elif match.level == "variant" and len(match.candidates) == 1:
            sku = match.candidates[0].get("sku_id")
            if sku:
                pending.append((d, sku))
    for d, sku in sorted(pending, key=lambda item: (not item[0].match.is_known, item[0].match.score)):
        if len(jobs) >= max_boxes:
            break
        if info is None:
            info = catalog.sku_info()
        entry = info.get(sku) or {}
        if d.match.is_known and not entry.get("words") and words_for is not None and filled < max_fill and entry:
            filled += 1
            got = words_for(sku)
            if got:
                entry = {**entry, "words": got}
                info[sku] = entry         # shu tahlildagi boshqa qutilar ham foydalansin
        name, brand = entry.get("name") or "", entry.get("brand")
        own = []
        if d.match.is_known and entry.get("words"):
            own = list(dict.fromkeys(list(entry["words"]) + keywords(name)
                                     + [w for w in _words(brand or "") if len(w) >= 3]))
        if own or name_volume(name) is not None or _flavors(" ".join(keywords(name, brand))):
            jobs.append((d, own, brand, name))
    if not jobs:
        return 0
    source, scale = image, 1.0
    big_image = hires() if callable(hires) else hires
    if big_image is not None and big_image.shape[1] > image.shape[1]:
        source, scale = big_image, big_image.shape[1] / image.shape[1]
    # O'rta o'lcham (1400-1800 px): kichik crop'da (700-900) bukilgan shishadagi yozuv o'qilmay qoladi,
    # 1500-2600 px da esa 2 baravar sekin va kam ham o'qiydi (BENCHMARK.md 11g)
    results = reader.read([label_crop(source, d.box, scale, min_long=1400, max_long=1800) for d, *_ in jobs])
    if results is None:
        return 0
    changed = 0
    prepared = []
    for (d, own, brand, name), texts in zip(jobs, results):
        family = bool(d.match.is_known and d.match.family)
        # Brendning barcha ta'mlari bitta yozuv bilan yuritilsa, ta'm so'zi begona emas; sarlavha qoidasi ham
        # o'chadi (brendning o'zi yirik yoziladi va tez-tez noto'g'ri o'qiladi: «LSI» = «Bliss»)
        view = [t for t in texts if not _is_flavour_text(t[0])] if family else texts
        difference = variant_difference(texts, name, brand, strong=strong, big=big)
        prepared.append([d, own, brand, name, texts, view, family, difference, None])

    def judged(item, extra=()):
        d, own, brand, _, _, view, family, _, _ = item
        return judge(view, own, brand, min_conf=min_conf, strong=strong, big=big, letters=letters,
                     neutral=extra, **({"dominant": 0.0} if family else {}))

    # 1-o'tish: yozuvi mahsulotga mos deb tasdiqlangan qutilar. Ularning hammasida takrorlanadigan yirik so'z
    # (ishlab chiqaruvchi nomi: «AGROMIR») shu mahsulotning o'z so'zi — boshqa qutilarda uni begona deb bo'lmaydi.
    shared: dict[str, dict[str, int]] = {}
    for item in prepared:
        d, own, brand, _, _, view, _, difference, _ = item
        if difference is not None or not d.match.is_known:
            continue
        item[8] = judged(item)
        if item[8][0] == "brand" and item[6]:                  # umumiy brend yozuvi: brend so'zi o'qilgan — mos
            item[8] = ("support", brand or item[8][1])
        if item[8][0] == "support":
            seen = {w for t in view if float(t[1]) >= strong and (len(t) < 5 or float(t[4]) >= big)
                    for w in _words(t[0]) if len(w) >= 4}
            counts = shared.setdefault(d.match.sku_id, {})
            for w in seen:
                counts[w] = counts.get(w, 0) + 1

    for item in prepared:
        d, own, brand, name, texts, view, family, difference, verdict = item
        if difference is not None:
            kind, evidence = difference
            brand_text = _translit(brand or "")
            brand_seen = brand_text and any(
                len(t) >= 4 and float(t[1]) >= min_conf and float(t[2]) > 0.03 and float(t[3]) < 0.97
                and f" {brand_text} " in f" {_translit(str(t[0]))} "
                for t in texts
            )
            level = "brand" if brand_seen else ("variant" if not d.match.is_known else None)
            d.match = replace(d.match, is_known=False, level=level,
                              brand=brand if brand_seen else d.match.brand if level == "variant" else None,
                              mismatch=evidence,
                              mismatch_kind=kind)
            changed += 1
            continue
        if not d.match.is_known:
            continue
        extra = [w for w, c in shared.get(d.match.sku_id, {}).items() if c >= 2]
        if verdict[0] in ("contradict", "brand") and extra:
            verdict = judged(item, extra)
        verdict, word = verdict
        if verdict == "brand" and family:
            verdict, word = "support", brand or word
        if verdict == "support" and not word:
            word = own[0] if own else ""
        if verdict == "contradict":
            d.match = replace(d.match, is_known=False, level=None, mismatch=word)
        elif verdict == "brand":
            d.match = replace(d.match, is_known=False, level="brand", brand=brand, mismatch=word)
        else:
            d.match = replace(d.match, checked=f"support:{word}" if verdict == "support" else "silent")
            continue
        changed += 1
    return changed


def brand_from_text(texts, brands, *, strong: float = 0.85, big: float = 0.04, edge: float = 0.03):
    """Katalogdagi brendlardan qaysi biri qutida yirik va aniq yozilgan.

    texts: [(matn, ishonch, x1, x2, harf o'lchami)]; brands: katalogdagi brend nomlari.
    -> brend nomi (aynan bitta brend topilsa) yoki None. Brendning eng uzun so'zi, ko'p so'zli
    nomda esa so'zlarning kamida yarmi o'qilgan bo'lishi kerak; quti chetiga tegib turgan matn
    (qo'shni qadoqniki) hisobga olinmaydi."""
    lines = [str(t[0]) for t in texts
             if float(t[1]) >= strong and (len(t) < 5 or float(t[4]) >= big)
             and (len(t) < 4 or (float(t[2]) > edge and float(t[3]) < 1 - edge))]
    found = []
    for brand in brands:
        words = [w for w in _words(brand) if len(w) >= 3]
        if not words:
            continue
        hits = [w for w in words if any(_hit(w, [line]) for line in lines)]
        if max(words, key=len) in hits and 2 * len(hits) >= len(words):
            found.append(brand)
    return found[0] if len(found) == 1 else None


def brand_among(texts, brands, *, min_conf: float = 0.5, edge: float = 0.03):
    """Bir nechta ANIQ nomzod brenddan qaysi biri qutida yozilgan — xira o'qilgan matn bilan ham.

    `brand_from_text` butun katalog bo'yicha qidiradi, shuning uchun aniq va yirik yozuv talab qiladi.
    Bu yerda tanlov tor: ko'rinishi bo'yicha deyarli teng ball olgan 2-3 brend. Shuncha tor tanlovda
    «tuse» (0.79) ham «Fuse» ekanini ko'rsatadi. Brendning asosiy (eng uzun, 4+ harfli) so'zi
    o'qilgan matnga yaqin bo'lishi kerak; aynan bitta brend mos kelsa — o'sha, aks holda None."""
    lines = [str(t[0]) for t in texts
             if float(t[1]) >= min_conf and (len(t) < 4 or (float(t[2]) > edge and float(t[3]) < 1 - edge))]
    found = []
    for brand in brands:
        words = [w for w in _words(brand) if len(w) >= 4]
        if words and any(_near(max(words, key=len), line) for line in lines):
            found.append(brand)
    return found[0] if len(found) == 1 else None


def _tied_brands(match, margin: float) -> list[str]:
    """Eng yaqin nomzoddan `margin` ichida qolgan nomzodlarning brendlari (kamida ikkita har xil bo'lsa)."""
    if match is None or not match.candidates or margin <= 0:
        return []
    top = float(match.candidates[0].get("score", 0.0))
    brands = []
    for c in match.candidates:
        brand = (c.get("brand") or "").strip()
        if brand and top - float(c.get("score", 0.0)) < margin and _translit(brand) not in map(_translit, brands):
            brands.append(brand)
    return brands if len(brands) >= 2 else []


def count_brands_with_text(detections, image: np.ndarray, reader, catalog, *, hires=None,
                           max_boxes: int = 24, strong: float = 0.85, big: float = 0.04,
                           tie_margin: float = 0.0, tie_conf: float = 0.5) -> int:
    """Tanilmagan qutilarni brend bo'yicha sanash: qutida katalogdagi brend nomi yozilgan bo'lsa, quti shu
    brendga qo'shiladi (SKU yoki ta'mi noma'lum qoladi). Avval brend bo'yicha sanaladi, keyin ta'm ajratiladi.

    Faqat hech qanday brendga bog'lanmagan qutilar o'qiladi, kattalari birinchi. Yozuv tekshiruvi boshqa
    ta'm yoki hajm deb rad etgan quti ham kiradi (brendi bir xil), boshqa mahsulot deb rad etgani esa — yo'q. Natija: `level="brand"`, `checked="brand:<brend>"`; bunday quti klaster orqali brendni
    tasdiqlashda tayanch (anchor) bo'ladi. tie_margin > 0 bo'lsa: ko'rinishi bo'yicha ikki brend orasida qolgan
    (ballari tie_margin ichida) qutida shu brendlardan biri xiraroq o'qilgan bo'lsa ham (ishonch >= tie_conf) qabul
    qilinadi. -> nechta quti brendga qo'shildi."""
    brands = sorted({(entry.get("brand") or "").strip() for entry in catalog.sku_info().values()} - {""})
    if not brands:
        return 0
    heights = [d.box.height for d in detections if d.box.height > 0]
    typical = float(np.median(heights)) if heights else 0.0
    todo = [d for d in detections
            if (d.match is None or (not d.match.is_known and d.match.level is None
                                    and (d.match.mismatch is None or d.match.mismatch_kind in ("flavor", "volume"))))
            and d.box.height >= 0.6 * typical]
    todo = sorted(todo, key=lambda d: -d.box.area)[:max_boxes]
    if not todo:
        return 0
    source, scale = image, 1.0
    big_image = hires() if callable(hires) else hires
    if big_image is not None and big_image.shape[1] > image.shape[1]:
        source, scale = big_image, big_image.shape[1] / image.shape[1]
    results = reader.read([label_crop(source, d.box, scale, min_long=1400, max_long=1800) for d in todo])
    if results is None:
        return 0
    counted = 0
    for d, texts in zip(todo, results):
        brand = brand_from_text(texts, brands, strong=strong, big=big)
        if brand is None:
            # ikki brend orasida qolgan quti: tanlov tor, xira o'qilgan yozuv ham hal qiladi
            tied = _tied_brands(d.match, tie_margin)
            brand = brand_among(texts, tied, min_conf=tie_conf) if tied else None
        if brand is None:
            continue
        base = d.match if d.match is not None else Match(None, None, 0.0, 0.0, False, [])
        d.match = replace(base, brand=brand, level="brand", checked=f"brand:{brand}")
        counted += 1
    return counted

