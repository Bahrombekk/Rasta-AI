"""AI yordamchi: javondagi noaniq qutini pullik AI'dan "katalogdagi qaysi mahsulot?" deb so'rash.

Provayder (Gemini, Claude yoki GPT), kalit va limit super admin panelidan saqlanadi (platform_settings),
har bir korxona uchun alohida yoqiladi (organization_ai, standart — o'chiq: yoqilganda o'sha
korxonaning javon rasmlari tanlangan AI provayderiga yuboriladi). AI javobi faqat taklif: katalogga
inson tasdiqlagandan keyin qo'shiladi.
"""
from __future__ import annotations

import base64
from datetime import datetime, timedelta, timezone
import json
import os
import time

import requests

TASHKENT = timezone(timedelta(hours=5))

# Har bir provayder uchun standart model (super admin o'zgartira oladi)
PROVIDERS = {
    "gemini": "gemini-2.5-flash",
    "claude": "claude-opus-5-5",
    "openai": "gpt-4.1-mini",
}
DEFAULT_PROVIDER = "gemini"
DEFAULT_DAILY_LIMIT = 500        # korxona bo'yicha bir kunda AI'ga yuboriladigan qutilar soni
MAX_IMAGES = 12                  # bitta so'rovdagi qutilar
MAX_CATALOG = 2000               # AI'ga ko'rsatiladigan katalog mahsulotlari
TIMEOUT = 60
# Faqat lokal sinov uchun (soxta server); prodda o'rnatilmaydi
GEMINI_URL = os.environ.get("RASTA_GEMINI_URL", "https://generativelanguage.googleapis.com/v1beta")
OPENAI_URL = os.environ.get("RASTA_OPENAI_URL", "https://api.openai.com/v1")
CLAUDE_URL = os.environ.get("RASTA_CLAUDE_URL") or None
# Rad etilgan so'rov boshqa Claude modelida qayta bajariladi (server tomonidagi fallback)
CLAUDE_FALLBACK_MODELS = {"claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-fable-5-1"}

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

ITEM_FIELDS = ["image", "product", "brand", "name", "confidence"]
# Claude va GPT uchun JSON Schema
JSON_SCHEMA = {
    "type": "object",
    "properties": {"items": {"type": "array", "items": {
        "type": "object",
        "properties": {
            "image": {"type": "integer"},
            "product": {"type": "string"},
            "brand": {"type": "string"},
            "name": {"type": "string"},
            "confidence": {"type": "string", "enum": ["high", "medium", "low"]},
        },
        "required": ITEM_FIELDS,
        "additionalProperties": False,
    }}},
    "required": ["items"],
    "additionalProperties": False,
}
# Gemini o'z sxema formatini ishlatadi
GEMINI_SCHEMA = {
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
        "required": ITEM_FIELDS,
    }}},
    "required": ["items"],
}


class AiError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


KEY_ERROR = "AI kaliti noto‘g‘ri yoki unga ruxsat berilmagan."
MODEL_ERROR = "AI modeli topilmadi. Sozlamalardagi model nomini tekshiring."
LIMIT_ERROR = "AI provayderi limiti tugadi. Birozdan keyin qayta urinib ko‘ring."
TIMEOUT_ERROR = "AI xizmati javob bermadi. Birozdan keyin qayta urinib ko‘ring."
CONNECT_ERROR = "AI xizmatiga ulanib bo‘lmadi."
FAILED_ERROR = "AI xizmati xato qaytardi."
INVALID_ERROR = "AI xizmati noto‘g‘ri javob qaytardi."


def mask(key: str) -> str:
    return f"{key[:4]}…{key[-4:]}" if len(key) > 12 else "••••"


def post_json(url: str, headers: dict, body: dict | None = None) -> dict:
    """Gemini va GPT uchun HTTP so'rov. body=None — GET (kalitni tekshirish)."""
    try:
        if body is None:
            response = requests.get(url, headers=headers, timeout=TIMEOUT)
        else:
            response = requests.post(url, headers=headers, json=body, timeout=TIMEOUT)
    except requests.Timeout as exc:
        raise AiError(504, TIMEOUT_ERROR) from exc
    except requests.RequestException as exc:
        raise AiError(502, CONNECT_ERROR) from exc
    if response.status_code in (401, 403) or response.status_code == 400 and "API key" in response.text:
        raise AiError(502, KEY_ERROR)
    if response.status_code == 404:
        raise AiError(502, MODEL_ERROR)
    if response.status_code == 429:
        raise AiError(429, LIMIT_ERROR)
    if response.status_code >= 400:
        raise AiError(502, FAILED_ERROR)
    try:
        return response.json()
    except ValueError as exc:
        raise AiError(502, INVALID_ERROR) from exc


def _b64(crop: bytes) -> str:
    return base64.b64encode(crop).decode()


# ---------- provayderlar ----------
def _gemini(model, key, prompt, crops):
    url = f"{GEMINI_URL}/models/{model}"
    headers = {"x-goog-api-key": key}
    if prompt is None:
        post_json(url, headers)
        return ""
    parts = [{"text": prompt}] + [{"inline_data": {"mime_type": "image/jpeg", "data": _b64(c)}} for c in crops]
    body = {"contents": [{"role": "user", "parts": parts}],
            "generationConfig": {"temperature": 0, "responseMimeType": "application/json",
                                 "responseSchema": GEMINI_SCHEMA}}
    data = post_json(url + ":generateContent", headers, body)
    try:
        return "".join(part.get("text", "") for part in data["candidates"][0]["content"]["parts"])
    except (KeyError, IndexError, TypeError) as exc:
        raise AiError(502, INVALID_ERROR) from exc


def _openai(model, key, prompt, crops):
    headers = {"Authorization": f"Bearer {key}"}
    if prompt is None:
        post_json(f"{OPENAI_URL}/models/{model}", headers)
        return ""
    content = [{"type": "text", "text": prompt}] + [
        {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{_b64(c)}"}} for c in crops]
    body = {"model": model, "messages": [{"role": "user", "content": content}],
            "response_format": {"type": "json_schema",
                                "json_schema": {"name": "shelf_products", "strict": True, "schema": JSON_SCHEMA}}}
    data = post_json(f"{OPENAI_URL}/chat/completions", headers, body)
    try:
        message = data["choices"][0]["message"]
    except (KeyError, IndexError, TypeError) as exc:
        raise AiError(502, INVALID_ERROR) from exc
    if message.get("refusal"):
        raise AiError(502, "AI so‘rovni rad etdi.")
    return message.get("content") or ""


def _claude(model, key, prompt, crops):
    import anthropic

    client = anthropic.Anthropic(api_key=key, base_url=CLAUDE_URL, timeout=TIMEOUT, max_retries=1)
    try:
        if prompt is None:
            client.models.retrieve(model)
            return ""
        content = [{"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": _b64(c)}}
                   for c in crops] + [{"type": "text", "text": prompt}]
        extra = {}
        if model in CLAUDE_FALLBACK_MODELS:
            extra = {"betas": ["server-side-fallback-2026-07-01"], "fallbacks": "default"}
        output_config = {"format": {"type": "json_schema", "schema": JSON_SCHEMA}}
        if not model.startswith(("claude-haiku-4", "claude-sonnet-4-5", "claude-3")):
            output_config["effort"] = "low"          # oddiy tanish vazifasi: chuqur fikrlash shart emas
        response = client.beta.messages.create(
            model=model, max_tokens=4096, output_config=output_config,
            messages=[{"role": "user", "content": content}], **extra)
    except (anthropic.AuthenticationError, anthropic.PermissionDeniedError) as exc:
        raise AiError(502, KEY_ERROR) from exc
    except anthropic.NotFoundError as exc:
        raise AiError(502, MODEL_ERROR) from exc
    except anthropic.RateLimitError as exc:
        raise AiError(429, LIMIT_ERROR) from exc
    except anthropic.APITimeoutError as exc:
        raise AiError(504, TIMEOUT_ERROR) from exc
    except anthropic.APIConnectionError as exc:
        raise AiError(502, CONNECT_ERROR) from exc
    except anthropic.APIStatusError as exc:
        raise AiError(502, FAILED_ERROR) from exc
    if response.stop_reason == "refusal":
        raise AiError(502, "AI so‘rovni rad etdi.")
    return "".join(block.text for block in response.content if block.type == "text")


CALLERS = {"gemini": _gemini, "claude": _claude, "openai": _openai}


def ask_model(provider, model, key, prompt=None, crops=()):
    """Provayderga so'rov: prompt=None — faqat kalit va modelni tekshirish. JSON matnini qaytaradi."""
    return CALLERS[provider](model, key, prompt, list(crops))


class AiAssistant:
    def __init__(self, db):
        self.db = db

    # ---------- sozlamalar (super admin) ----------
    def _settings(self) -> dict:
        with self.db() as db:
            row = db.execute("SELECT value FROM platform_settings WHERE name='ai'").fetchone()
        return json.loads(row["value"]) if row else {}

    @staticmethod
    def _active(stored):
        provider = stored.get("provider", DEFAULT_PROVIDER)
        return (provider, stored.get("models", {}).get(provider) or PROVIDERS[provider],
                stored.get("keys", {}).get(provider) or "")

    def settings(self) -> dict:
        """Brauzerga qaytariladigan ko'rinish: kalitlarning o'zi hech qachon qaytarilmaydi."""
        stored = self._settings()
        provider, model, key = self._active(stored)
        keys, models = stored.get("keys", {}), stored.get("models", {})
        return {"provider": provider, "model": model, "daily_limit": stored.get("daily_limit", DEFAULT_DAILY_LIMIT),
                "configured": bool(key), "key_hint": mask(key) if key else "",
                "providers": {name: {"default_model": default, "model": models.get(name) or default,
                                     "configured": bool(keys.get(name)),
                                     "key_hint": mask(keys[name]) if keys.get(name) else ""}
                              for name, default in PROVIDERS.items()}}

    def save_settings(self, provider, model, daily_limit, key, actor_id, organizations=None):
        """key=None — eski kalit qoladi, "" — kalit o'chiriladi. organizations — AI yoqiladigan korxonalar
        (None — o'zgarmaydi)."""
        if provider not in PROVIDERS:
            raise ValueError("Noto‘g‘ri AI provayderi.")
        stored = self._settings()
        model = (model or "").strip() or stored.get("models", {}).get(provider) or PROVIDERS[provider]
        if len(model) > 80 or not all(ch.isalnum() or ch in "-._" for ch in model):
            raise ValueError("Model nomi noto‘g‘ri.")
        if key is not None:
            key = key.strip()
            if key and (len(key) > 300 or not key.isprintable() or " " in key):
                raise ValueError("AI kaliti noto‘g‘ri.")
            stored.setdefault("keys", {})[provider] = key
        stored.setdefault("models", {})[provider] = model
        stored.update(provider=provider, daily_limit=int(daily_limit))
        with self.db() as db:
            db.write_lock()
            db.execute("DELETE FROM platform_settings WHERE name='ai'")
            db.execute("INSERT INTO platform_settings(name,value,updated,updated_by) VALUES('ai',?,?,?)",
                       (json.dumps(stored), int(time.time()), actor_id))
            if organizations is not None:
                wanted = set(organizations)
                existing = {row["id"] for row in db.execute("SELECT id FROM organizations")}
                now = int(time.time())
                for org_id in existing:
                    db.execute("DELETE FROM organization_ai WHERE org_id=?", (org_id,))
                    db.execute("INSERT INTO organization_ai(org_id,enabled,updated) VALUES(?,?,?)",
                               (org_id, int(org_id in wanted), now))
        return self.settings()

    def check_key(self):
        provider, model, key = self._active(self._settings())
        if not key:
            raise AiError(400, "AI kaliti kiritilmagan.")
        ask_model(provider, model, key)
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
        enabled = bool(self._active(stored)[2]) and self.organization_flags().get(org_id, False)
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
        provider, model, key = self._active(stored)
        if not key or not self.organization_flags().get(org_id, False):
            raise AiError(403, "AI yordamchi bu korxona uchun yoqilmagan.")
        state = self.status(org_id)
        if state["used"] + len(crops) > state["limit"]:
            raise AiError(429, "Bugungi AI limiti tugadi. Ertaga qayta urinib ko‘ring.")
        codes = {f"P{i + 1}": product for i, product in enumerate(catalog[:MAX_CATALOG])}
        lines = "\n".join(f"{code} | {(p.get('brand') or '-')[:60]} | {p['name'][:120]}" for code, p in codes.items())
        text = ask_model(provider, model, key, PROMPT.format(count=len(crops), catalog=lines or "(empty)"), crops)
        try:
            items = json.loads(text)["items"]
        except (KeyError, TypeError, ValueError) as exc:
            raise AiError(502, INVALID_ERROR) from exc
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
