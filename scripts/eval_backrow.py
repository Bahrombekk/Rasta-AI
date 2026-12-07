"""Orqa qator taxminini qo'lda sanalgan son bilan solishtirish: rasm bo'yicha usul va AI usuli.

Muzlatgich eshigini ochib, har bir mahsulotning haqiqiy sonini sanang va JSON yozing:

    {"photos": [
      {"image": "data/backrow/fridge1.jpg", "counts": {"chortoq_1l": 11, "Fuse Tea Romashka&Mango": 8}}
    ]}

counts kaliti — katalogdagi sku_id yoki mahsulot nomi. Faqat sanalgan mahsulotlar baholanadi.

    python scripts/eval_backrow.py --truth data/backrow/truth.json --depths 2,3,4
    # AI ham: kalit faqat muhit o'zgaruvchisidan olinadi (buyruq tarixida qolmasin)
    set RASTA_EVAL_AI_PROVIDER=gemini & set RASTA_EVAL_AI_KEY=... & python scripts/eval_backrow.py ... --ai

Har bir usul uchun: haqiqiy son oraliq ichida bo'lgan mahsulotlar ulushi va oraliq o'rtasining
o'rtacha xatosi (dona). "Faqat old qator" — hech qanday taxminsiz holat, solishtirish uchun.
"""
from __future__ import annotations

import argparse
import io
import json
import os
from pathlib import Path

import _bootstrap  # noqa: F401
import numpy as np
from PIL import Image, ImageOps

from rasta.backrow import estimate_back_rows
from rasta.config import Config


def load_like_server(path, max_side=2000):
    """Saytdagidek: EXIF bo'yicha buriladi va uzun tomoni 2000 px gacha kichraytiriladi."""
    with Image.open(path) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        if max(im.size) > max_side:
            im.thumbnail((max_side, max_side), Image.LANCZOS)
        return np.array(im)


def jpeg(image, max_side=1600) -> bytes:
    with Image.fromarray(image) as im, io.BytesIO() as buf:
        im.thumbnail((max_side, max_side))
        im.save(buf, "JPEG", quality=85)
        return buf.getvalue()


def score(rows):
    """rows — [(actual, low, high)] -> (oraliq ichida ulushi, o'rtacha xato)."""
    if not rows:
        return None, None
    inside = sum(low <= actual <= high for actual, low, high in rows) / len(rows)
    error = sum(abs(actual - (low + high) / 2) for actual, low, high in rows) / len(rows)
    return inside, error


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--truth", required=True, type=Path)
    ap.add_argument("--depths", default="3", help="rasm bo'yicha usul uchun sinaladigan chuqurliklar, masalan 2,3,4")
    ap.add_argument("--ai", action="store_true", help="AI usulini ham sinash (RASTA_EVAL_AI_* muhit o'zgaruvchilari)")
    ap.add_argument("--config", default=None)
    ap.add_argument("--set", action="append", default=[], help="config o'zgartirish a.b=v")
    args = ap.parse_args()

    truth = json.loads(args.truth.read_text(encoding="utf-8"))["photos"]
    depths = [int(d) for d in args.depths.split(",")]
    ai = None
    if args.ai:
        from rasta_backend.ai_assist import PROVIDERS, ai_estimate
        provider = os.environ.get("RASTA_EVAL_AI_PROVIDER", "gemini")
        key = os.environ.get("RASTA_EVAL_AI_KEY")
        if not key:
            raise SystemExit("RASTA_EVAL_AI_KEY o'rnatilmagan")
        ai = (provider, os.environ.get("RASTA_EVAL_AI_MODEL") or PROVIDERS[provider], key, ai_estimate)

    from rasta.pipeline import RastaPipeline
    pipe = RastaPipeline(Config.load(args.config).override(args.set))
    collected = {"front": [], "ai": [], **{f"depth{d}": [] for d in depths}}
    for photo in truth:
        image = load_like_server(photo["image"])
        result = pipe.analyze_image(image)
        estimates = {d: {r["sku_id"]: r for r in estimate_back_rows(result.detections, result.background, d)["products"]}
                     for d in depths}
        base = estimates[depths[0]]
        by_name = {r["name"].casefold(): sku for sku, r in base.items()}
        ai_rows = {}
        if ai is not None:
            listed = [{"sku_id": sku, "name": r["name"], "brand": r["brand"], "front": r["front"]} for sku, r in base.items()]
            ai_rows = {r["sku_id"]: r for r in ai[3](ai[0], ai[1], ai[2], jpeg(image), listed)["products"]}
        print(f"\n== {photo['image']}  (orqa bo'laklar: {sum(d.behind for d in result.background)})")
        print(f"{'mahsulot':36} {'haqiqiy':>7} {'old':>5} " + " ".join(f"{'chuq.' + str(d):>9}" for d in depths)
              + (f" {'AI':>9}" if ai else ""))
        for label, actual in photo["counts"].items():
            sku = label if label in base else by_name.get(label.casefold())
            row = base.get(sku) if sku else None
            front = row["front"] if row else 0
            collected["front"].append((actual, front, front))
            cells = []
            for d in depths:
                r = estimates[d].get(sku) if sku else None
                low, high = (r["min"], r["max"]) if r else (0, 0)
                collected[f"depth{d}"].append((actual, low, high))
                cells.append(f"{low:>4}-{high:<4}")
            if ai is not None:
                r = ai_rows.get(sku) if sku else None
                low, high = (r["min"], r["max"]) if r else (front, front)
                collected["ai"].append((actual, low, high))
                cells.append(f"{low:>4}-{high:<4}")
            name = row["name"] if row else f"{label} (tanilmadi)"
            print(f"{name[:36]:36} {actual:>7} {front:>5} " + " ".join(f"{c:>9}" for c in cells))

    print("\nUsul                     oraliq ichida   o'rtacha xato (dona)")
    for method, rows in collected.items():
        inside, error = score(rows)
        if inside is None:
            continue
        title = {"front": "Faqat old qator", "ai": "AI"}.get(method, f"Rasm bo'yicha, chuqurlik {method[5:]}")
        print(f"{title:24} {inside:>12.0%}   {error:>10.2f}")


if __name__ == "__main__":
    main()
