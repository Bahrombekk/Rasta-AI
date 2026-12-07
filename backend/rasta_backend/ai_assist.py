"""AI yordamchi: javondagi noaniq qutini pullik AI'dan (Gemini) "katalogdagi qaysi mahsulot?" deb so'rash.

Kalit va limit super admin panelidan saqlanadi (platform_settings), har bir korxona uchun alohida
yoqiladi (organization_ai, standart — o'chiq: yoqilganda o'sha korxonaning javon rasmlari AI
provayderiga yuboriladi). AI javobi faqat taklif: katalogga inson tasdiqlagandan keyin qo'shiladi.
"""
from __future__ import annotations

import base64
from datetime import datetime, timedelta, timezone
import json
import os
import time

import requests

TASHKENT = timezone(timedelta(hours=5))

PROVIDERS = {"gemini"}
DEFAULT_MODEL = "gemini-2.5-flash"
DEFAULT_DAILY_LIMIT = 500        # korxona bo'yicha bir kunda AI'ga yuboriladigan qutilar soni
MAX_IMAGES = 12                  # bitta so'rovdagi qutilar
MAX_CATALOG = 2000               # AI'ga ko'rsatiladigan katalog mahsulotlari
# RASTA_GEMINI_URL — faqat lokal sinov uchun (soxta server); prodda o'rnatilmaydi
GEMINI_URL = os.environ.get("RASTA_GEMINI_URL", "https://generativelanguage.googleapis.com/v1beta") + "/models/{model}"
TIMEOUT = 60

PROMPT = """You identify retail products in cropped photos taken from store shelves and fridges.
The photos are numbered 1..{count} in the order given.
The store's catalog is listed below, one product per line as "code | brand | name".

For EVERY photo return one item:
- image: the photo number.
- product: the catalog code (for example P12) ONLY if the photo clearly shows that exact catalog product:
  same brand, and the same flavour/variant and pack size where they are visible. If the brand matches
  but the flavour or size differs or cannot be seen, or the product is not in the catalog, return "".
- brand, name: what is written on the package itself (keep the package's own language and script,
  add flavour and size if visible). Return "" when it cannot be read.
- confidence: "high", "medium" or "low".

Catalog:
{catalog}"""

SCHEMA = {
    "type": "OBJECT",
    "properties": {"items": {"type": "ARRAY", "items": {
        "type": "OBJECT",
        "properties": {
            "image": {"type": "INTEGER"},
            "product": {"type": "STRING"},
            "brand": {"type": "STRING"},
            "name": {"type": "STRING"},
            "confidence": {"type": "STRING", "enum": ["high", "medium", "low"]},
        },
        "required": ["image", "product", "brand", "name", "confidence"],
    }}},
    "required": ["items"],
}


class AiError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def mask(key: str) -> str:
    return f"{key[:4]}…{key[-4:]}" if len(key) > 12 else "••••"


def post_json(url: str, key: str, body: dict | None = None) -> dict:
    """AI provayderiga so'rov (testlarda almashtiriladi). body=None — GET (kalitni tekshirish)."""
    headers = {"x-goog-api-key": key}
    try:
        if body is None:
            response = requests.get(url, headers=headers, timeout=TIMEOUT)
        else:
            response = requests.post(url, headers=headers, json=body, timeout=TIMEOUT)
    except requests.Timeout as exc:
        raise AiError(504, "AI xizmati javob bermadi. Birozdan keyin qayta urinib ko‘ring.") from exc
    except requests.RequestException as exc:
        raise AiError(502, "AI xizmatiga ulanib bo‘lmadi.") from exc
    if response.status_code in (400, 401, 403) and "API key" in response.text:
        raise AiError(502, "AI kaliti noto‘g‘ri yoki unga ruxsat berilmagan.")
    if response.status_code == 404:
        raise AiError(502, "AI modeli topilmadi. Sozlamalardagi model nomini tekshiring.")
    if response.status_code == 429:
        raise AiError(429, "AI provayderi limiti tugadi. Birozdan keyin qayta urinib ko‘ring.")
    if response.status_code >= 400:
        raise AiError(502, "AI xizmati xato qaytardi.")
    try:
        return response.json()
    except ValueError as exc:
        raise AiError(502, "AI xizmati noto‘g‘ri javob qaytardi.") from exc


class AiAssistant:
    def __init__(self, db):
        self.db = db

    # ---------- sozlamalar (super admin) ----------
    def _settings(self) -> dict:
        with self.db() as db:
            row = db.execute("SELECT value FROM platform_settings WHERE name='ai'").fetchone()
        return json.loads(row["value"]) if row else {}

    def settings(self) -> dict:
        """Brauzerga qaytariladigan ko'rinish: kalitning o'zi hech qachon qaytarilmaydi."""
        stored = self._settings()
        key = stored.get("key") or ""
        return {"provider": stored.get("provider", "gemini"), "model": stored.get("model", DEFAULT_MODEL),
                "daily_limit": stored.get("daily_limit", DEFAULT_DAILY_LIMIT),
                "configured": bool(key), "key_hint": mask(key) if key else ""}

    def save_settings(self, provider, model, daily_limit, key, actor_id):
        """key=None — eski kalit qoladi, "" — kalit o'chiriladi."""
        if provider not in PROVIDERS:
            raise ValueError("Noto‘g‘ri AI provayderi.")
        model = (model or "").strip() or DEFAULT_MODEL
        if len(model) > 80 or not all(ch.isalnum() or ch in "-._" for ch in model):
            raise ValueError("Model nomi noto‘g‘ri.")
        stored = self._settings()
        if key is not None:
            key = key.strip()
            if key and (len(key) > 200 or not key.isprintable() or " " in key):
                raise ValueError("AI kaliti noto‘g‘ri.")
            stored["key"] = key
        stored.update(provider=provider, model=model, daily_limit=int(daily_limit))
        with self.db() as db:
            db.execute("DELETE FROM platform_settings WHERE name='ai'")
            db.execute("INSERT INTO platform_settings(name,value,updated,updated_by) VALUES('ai',?,?,?)",
                       (json.dumps(stored), int(time.time()), actor_id))
        return self.settings()

    def check_key(self):
        stored = self._settings()
        if not stored.get("key"):
            raise AiError(400, "AI kaliti kiritilmagan.")
        post_json(GEMINI_URL.format(model=stored.get("model", DEFAULT_MODEL)), stored["key"])
        return {"ok": True}

    # ---------- korxonalar ----------
    def organization_flags(self) -> dict[int, bool]:
        with self.db() as db:
            return {row["org_id"]: bool(row["enabled"]) for row in db.execute("SELECT org_id, enabled FROM organization_ai")}

    def set_enabled(self, org_id, enabled):
        with self.db() as db:
            db.write_lock()
            db.execute("DELETE FROM organization_ai WHERE org_id=?", (org_id,))
            db.execute("INSERT INTO organization_ai(org_id,enabled,updated) VALUES(?,?,?)",
                       (org_id, int(enabled), int(time.time())))

    @staticmethod
    def _today():
        return datetime.now(TASHKENT).strftime("%Y-%m-%d")

    def status(self, org_id) -> dict:
        """Korxona uchun: AI yordamchi ishlaydimi va bugun qancha qoldi."""
        stored = self._settings()
        enabled = bool(stored.get("key")) and self.organization_flags().get(org_id, False)
        limit = int(stored.get("daily_limit", DEFAULT_DAILY_LIMIT))
        with self.db() as db:
            row = db.execute("SELECT images FROM ai_usage WHERE org_id=? AND day=?", (org_id, self._today())).fetchone()
        used = row["images"] if row else 0
        return {"enabled": enabled, "limit": limit, "used": used, "left": max(0, limit - used)}

    def _record_usage(self, org_id, images):
        with self.db() as db:
            db.write_lock()
            db.execute("""INSERT INTO ai_usage(org_id,day,images) VALUES(?,?,?)
                          ON CONFLICT(org_id,day) DO UPDATE SET images=ai_usage.images+excluded.images""",
                       (org_id, self._today(), images))

    # ---------- taklif ----------
    def suggest(self, org_id, crops: list[bytes], catalog: list[dict]) -> list[dict]:
        """crops — JPEG baytlari, catalog — [{sku_id, name, brand}]. Har bir quti uchun taklif qaytaradi."""
        if not crops:
            raise AiError(400, "Kamida bitta mahsulotni tanlang")
        if len(crops) > MAX_IMAGES:
            raise AiError(400, f"AI'ga bir martada ko‘pi bilan {MAX_IMAGES} ta quti yuboriladi.")
        stored = self._settings()
        if not stored.get("key") or not self.organization_flags().get(org_id, False):
            raise AiError(403, "AI yordamchi bu korxona uchun yoqilmagan.")
        state = self.status(org_id)
        if state["used"] + len(crops) > state["limit"]:
            raise AiError(429, "Bugungi AI limiti tugadi. Ertaga qayta urinib ko‘ring.")
        codes = {f"P{i + 1}": product for i, product in enumerate(catalog[:MAX_CATALOG])}
        lines = "\n".join(f"{code} | {(p.get('brand') or '-')[:60]} | {p['name'][:120]}" for code, p in codes.items())
        parts = [{"text": PROMPT.format(count=len(crops), catalog=lines or "(empty)")}]
        for crop in crops:
            parts.append({"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(crop).decode()}})
        body = {"contents": [{"role": "user", "parts": parts}],
                "generationConfig": {"temperature": 0, "responseMimeType": "application/json", "responseSchema": SCHEMA}}
        data = post_json(GEMINI_URL.format(model=stored.get("model", DEFAULT_MODEL)) + ":generateContent", stored["key"], body)
        try:
            text = "".join(part.get("text", "") for part in data["candidates"][0]["content"]["parts"])
            items = json.loads(text)["items"]
        except (KeyError, IndexError, TypeError, ValueError) as exc:
            raise AiError(502, "AI xizmati noto‘g‘ri javob qaytardi.") from exc
        self._record_usage(org_id, len(crops))
        out = [{"sku_id": None, "name": "", "brand": "", "ai_name": "", "ai_brand": "", "confidence": "low"}
               for _ in crops]
        for item in items if isinstance(items, list) else []:
            if not isinstance(item, dict) or not isinstance(item.get("image"), int) or not 1 <= item["image"] <= len(crops):
                continue
            product = codes.get(str(item.get("product") or "").strip())
            confidence = item.get("confidence") if item.get("confidence") in ("high", "medium", "low") else "low"
            out[item["image"] - 1] = {
                "sku_id": product["sku_id"] if product else None,
                "name": product["name"] if product else "",
                "brand": (product.get("brand") or "") if product else "",
                "ai_name": str(item.get("name") or "")[:120], "ai_brand": str(item.get("brand") or "")[:60],
                "confidence": confidence,
            }
        return out
