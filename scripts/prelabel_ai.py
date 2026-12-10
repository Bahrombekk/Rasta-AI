"""Belgilash uchun qoralama: bizning detektor + Gemini, labelImg (YOLO) papkasiga.

Har bir rasmda old qatordagi mahsulotlarni ikkala manba alohida topadi va qutilar solishtiriladi:
  0 product  — ikkalasi ham topgan (IoU >= --iou): deyarli aniq to'g'ri, quti ikkalasining o'rtachasi;
  2 tekshir  — faqat bittasi topgan: labelImg'da "product" ga o'zgartiring yoki o'chiring.
(1 empty — javondagi bo'sh joy, avvalgidek qo'lda chiziladi.) Orqa qatordagi bo'laklar belgilanmaydi.

    python scripts/make_fridge_batch.py --n 100 --list data/label_batches/f3.txt --quality \\
        --exclude data/label_batches/f1.txt data/label_batches/f2.txt data/label_batches/_rejected_f2.txt
    python scripts/prelabel_ai.py --list data/label_batches/f3.txt --out data/label_f3
    # qoralama sifatini qo'lda belgilangan to'plamda o'lchash (hech narsa yozilmaydi):
    python scripts/prelabel_ai.py --check data/label_f2 --n 20

Gemini kaliti: data/gemini_key.txt (git'ga tushmaydi) yoki RASTA_GEMINI_KEY muhit o'zgaruvchisi.
Mavjud .txt fayllar ustidan yozilmaydi (tuzatilgan belgilar saqlanadi); --force bilan yoziladi.
labelImg: Open Dir -> <out>/images, Change Save Dir -> <out>/labels, "YOLO" formati.
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import os
import random
import shutil
import time
from pathlib import Path

import _bootstrap  # noqa: F401
import numpy as np
import requests
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CLASSES = "product\nempty\ntekshir\n"
PROMPT = """Detect every retail product (bottle, can, box, pack) standing in the FRONT row of this store shelf
or fridge photo. Draw one box per product unit that faces the camera. Do NOT box products only partly visible
behind the front row (necks or caps peeking out behind), price tags, shelf edges, posters or the fridge itself.
Return box_2d as [ymin, xmin, ymax, xmax] normalised to 0-1000, and a short label (brand and product if readable)."""
SCHEMA = {"type": "ARRAY", "items": {"type": "OBJECT", "properties": {
    "box_2d": {"type": "ARRAY", "items": {"type": "INTEGER"}}, "label": {"type": "STRING"}},
    "required": ["box_2d", "label"]}}


def gemini_key():
    key = os.environ.get("RASTA_GEMINI_KEY")
    path = ROOT / "data" / "gemini_key.txt"
    if not key and path.exists():
        key = path.read_text(encoding="utf-8-sig").strip()
    if not key:
        raise SystemExit("Gemini kaliti yo'q: data/gemini_key.txt yoki RASTA_GEMINI_KEY")
    return key


def gemini_boxes(image: Image.Image, key: str, model: str) -> tuple[list, dict]:
    buf = io.BytesIO()
    image.save(buf, "JPEG", quality=90)
    body = {"contents": [{"role": "user", "parts": [
        {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(buf.getvalue()).decode()}},
        {"text": PROMPT}]}],
        "generationConfig": {"temperature": 0, "responseMimeType": "application/json", "responseSchema": SCHEMA}}
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    for attempt in range(6):
        r = requests.post(url, headers={"x-goog-api-key": key}, json=body, timeout=180)
        if r.status_code not in (429, 500, 503):
            break
        time.sleep(5 * (attempt + 1))                     # vaqtinchalik band/limit
    if r.status_code != 200:
        raise SystemExit(f"Gemini {r.status_code}: {r.text[:300]}")
    data = r.json()
    try:
        items = json.loads("".join(p.get("text", "") for p in data["candidates"][0]["content"]["parts"]))
    except (KeyError, IndexError, ValueError):
        items = []
    w, h = image.size
    boxes = []
    for item in items if isinstance(items, list) else []:
        b = item.get("box_2d") if isinstance(item, dict) else None
        if isinstance(b, list) and len(b) == 4 and all(isinstance(v, (int, float)) for v in b):
            y0, x0, y1, x1 = b
            box = (x0 * w / 1000, y0 * h / 1000, x1 * w / 1000, y1 * h / 1000)
            if box[2] - box[0] > 2 and box[3] - box[1] > 2:
                boxes.append(box)
    return boxes, data.get("usageMetadata", {})


def iou(a, b):
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union > 0 else 0.0


def pair_up(a: list, b: list, thr: float):
    """Eng katta IoU bo'yicha juftlash: (juftlar, a'ning yolg'izlari, b'ning yolg'izlari)."""
    order = sorted(((iou(p, q), i, j) for i, p in enumerate(a) for j, q in enumerate(b)), reverse=True)
    used_a, used_b, pairs = set(), set(), []
    for v, i, j in order:
        if v < thr:
            break
        if i not in used_a and j not in used_b:
            used_a.add(i); used_b.add(j); pairs.append((i, j))
    return pairs, [i for i in range(len(a)) if i not in used_a], [j for j in range(len(b)) if j not in used_b]


def draft(image: Image.Image, pipe, key, model, thr):
    """[(sinf, quti)] — 0 product (ikkalasi topgan), 2 tekshir (bittasi topgan)."""
    ours = [(d.box.x1, d.box.y1, d.box.x2, d.box.y2) for d in pipe.analyze_image(np.array(image)).detections]
    theirs, usage = gemini_boxes(image, key, model)
    pairs, only_ours, only_theirs = pair_up(ours, theirs, thr)
    rows = [(0, tuple((u + v) / 2 for u, v in zip(ours[i], theirs[j]))) for i, j in pairs]
    rows += [(2, ours[i]) for i in only_ours] + [(2, theirs[j]) for j in only_theirs]
    return rows, usage


def yolo_line(cls, box, w, h):
    x0, y0, x1, y1 = max(0, box[0]), max(0, box[1]), min(w, box[2]), min(h, box[3])
    return f"{cls} {(x0 + x1) / 2 / w:.6f} {(y0 + y1) / 2 / h:.6f} {(x1 - x0) / w:.6f} {(y1 - y0) / h:.6f}"


def read_yolo(path: Path, w, h, cls=0):
    out = []
    for line in path.read_text().splitlines():
        p = line.split()
        if len(p) == 5 and int(p[0]) == cls:
            cx, cy, bw, bh = map(float, p[1:])
            out.append(((cx - bw / 2) * w, (cy - bh / 2) * h, (cx + bw / 2) * w, (cy + bh / 2) * h))
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--list", help="belgilanadigan rasmlar ro'yxati (data/label_batches/*.txt)")
    ap.add_argument("--out", help="labelImg papkasi (images/, labels/)")
    ap.add_argument("--check", help="qo'lda belgilangan papka: qoralama sifatini o'lchash")
    ap.add_argument("--n", type=int, default=20, help="--check uchun rasmlar soni")
    ap.add_argument("--model", default="gemini-3.5-flash-lite")
    ap.add_argument("--iou", type=float, default=0.5)
    ap.add_argument("--price-in", type=float, default=0.30, help="$ / 1M kirish tokeni (narx sahifasidan)")
    ap.add_argument("--price-out", type=float, default=2.50, help="$ / 1M chiqish tokeni")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--set", action="append", default=[], help="config o'zgartirish a.b=v")
    args = ap.parse_args()
    if not args.check and not (args.list and args.out):
        ap.error("--list va --out (yoki --check) kerak")

    from rasta.config import Config
    from rasta.pipeline import RastaPipeline
    key = gemini_key()
    pipe = RastaPipeline(Config.load().override(args.set))
    cost = 0.0

    def spend(usage):
        nonlocal cost
        cost += usage.get("promptTokenCount", 0) * args.price_in / 1e6
        cost += (usage.get("candidatesTokenCount", 0) + usage.get("thoughtsTokenCount", 0)) * args.price_out / 1e6

    if args.check:
        folder = ROOT / args.check
        pairs = [(folder / "images" / (p.stem + ".jpg"), p) for p in sorted((folder / "labels").glob("*.txt"))
                 if p.name != "classes.txt" and p.stat().st_size > 0 and (folder / "images" / (p.stem + ".jpg")).exists()]
        random.Random(11).shuffle(pairs)
        sure_ok = sure = check_n = truth_n = covered = 0
        for img_path, lab in pairs[:args.n]:
            image = Image.open(img_path).convert("RGB")
            w, h = image.size
            truth = read_yolo(lab, w, h)
            rows, usage = draft(image, pipe, key, args.model, args.iou)
            spend(usage)
            sure_boxes = [b for c, b in rows if c == 0]
            check_boxes = [b for c, b in rows if c == 2]
            ok, _, missed = pair_up(sure_boxes, truth, args.iou)
            ok_check, _, _ = pair_up(check_boxes, [truth[j] for j in missed], args.iou)
            sure_ok += len(ok); sure += len(sure_boxes); check_n += len(check_boxes)
            truth_n += len(truth); covered += len(ok) + len(ok_check)
            print(f"{img_path.name[:40]:40} haqiqiy {len(truth):3}  product {len(sure_boxes):3} (to'g'ri {len(ok):3})"
                  f"  tekshir {len(check_boxes):3}", flush=True)
        print(f"\n'product' qutilarining to'g'risi: {sure_ok}/{sure} = {sure_ok / max(sure, 1):.1%}")
        print(f"haqiqiy tovarlardan 'product' bilan qoplangani: {sure_ok}/{truth_n} = {sure_ok / max(truth_n, 1):.1%}")
        print(f"'product' + 'tekshir' bilan qoplangani: {covered}/{truth_n} = {covered / max(truth_n, 1):.1%}")
        print(f"rasm boshiga tekshiriladigan quti: {check_n / max(len(pairs[:args.n]), 1):.1f}   Gemini narxi: ${cost:.3f}")
        return

    out = ROOT / args.out
    (out / "images").mkdir(parents=True, exist_ok=True)
    (out / "labels").mkdir(parents=True, exist_ok=True)
    (out / "labels" / "classes.txt").write_text(CLASSES, encoding="utf-8")
    log = {}
    for rel in [line.strip() for line in (ROOT / args.list).read_text(encoding="utf-8").splitlines() if line.strip()]:
        src = ROOT / rel
        lab = out / "labels" / (src.stem + ".txt")
        if lab.exists() and not args.force:
            continue
        dst = out / "images" / src.name
        if not dst.exists():
            shutil.copy2(src, dst)
        image = Image.open(src).convert("RGB")
        w, h = image.size
        rows, usage = draft(image, pipe, key, args.model, args.iou)
        spend(usage)
        lab.write_text("".join(yolo_line(c, b, w, h) + "\n" for c, b in rows), encoding="utf-8")
        log[src.name] = {"product": sum(c == 0 for c, _ in rows), "tekshir": sum(c == 2 for c, _ in rows)}
        print(f"{src.name[:40]:40} product {log[src.name]['product']:3}  tekshir {log[src.name]['tekshir']:3}", flush=True)
    (out / "prelabel.json").write_text(json.dumps({"model": args.model, "iou": args.iou, "images": log}, indent=1),
                                       encoding="utf-8")
    total_check = sum(v["tekshir"] for v in log.values())
    print(f"\n{len(log)} rasm -> {out}; tekshiriladigan qutilar: {total_check}; Gemini narxi: ${cost:.3f}")


if __name__ == "__main__":
    main()
