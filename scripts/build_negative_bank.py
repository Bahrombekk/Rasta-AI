""""Boshqa mahsulotlar" bazasi (negative bank) — open-set tanishni kuchaytirish uchun.

Katalog kichik bo'lsa, har qanday shisha katalogdagi eng yaqin SKU'ga "yopishadi"
(masalan bitta "Черноголовка" katalogida Lipton, Sprite, Pepsi shishalari ham shu nom
bilan tanilgan). Bu baza — foto arxividan (scripts/build_catalog_candidates.py)
olingan minglab REAL mahsulot klasterlarining markazlari. Tanishda so'rov ham
katalogga, ham shu bazaga solishtiriladi: bazadagi biror mahsulotga ko'proq o'xshasa
— "noma'lum". Katalogdagi SKU'ning o'ziga o'xshash klasterlar avtomatik chiqariladi.

  python scripts/build_negative_bank.py --build data/catalog_build_full
Natija: models/negatives/aptash_v1.npz

Embedder almashtirilganda shard'lardagi eski vektorlar yaramaydi — klaster a'zolari
arxiv rasmlaridan qayta kesilib, joriy embedder bilan qayta hisoblanadi:
  python scripts/build_negative_bank.py --reembed --out models/negatives/aptash_v2.npz
"""
import argparse
import json

import _bootstrap  # noqa: F401

import numpy as np

import build_catalog_candidates as B
from rasta.config import ROOT, Config


def reembed(D, keep, cfg, archive):
    """keep (bool) bilan belgilangan crop'larni arxiv rasmlaridan qayta kesib, joriy
    embedder bilan vektorlarini qaytaradi (D["emb"] bilan bir xil tartibda, qolganlari 0)."""
    import time
    from concurrent.futures import ThreadPoolExecutor

    from rasta.config import resolve_device
    from types import SimpleNamespace
    from rasta.embedder import build_embedder, crop_boxes
    from rasta.imageio import load_image

    images = json.loads((B.OUT / "images.json").read_text())
    emb = build_embedder(cfg, resolve_device(cfg.get("device", "auto")))
    out = np.zeros((len(keep), emb.dim), np.float16)
    order = np.flatnonzero(keep)
    by_img = {}
    for i in order:
        by_img.setdefault(int(D["img"][i]), []).append(int(i))

    def load(item):
        k, rows = item
        m, name = images[k]
        try:
            img = load_image(archive / m / name)
        except Exception:
            return rows, None
        boxes = [SimpleNamespace(**dict(zip(("x1", "y1", "x2", "y2"), D["box"][i].tolist()))) for i in rows]
        return rows, [c.copy() for c in crop_boxes(img, boxes)]

    t0, done, missing, buf_i, buf_c = time.time(), 0, 0, [], []

    def flush():
        if buf_i:
            out[buf_i] = emb.embed(buf_c).astype(np.float16)
            buf_i.clear(); buf_c.clear()

    with ThreadPoolExecutor(8) as ex:
        for n, (rows, crops) in enumerate(ex.map(load, by_img.items())):
            if crops is None:
                missing += len(rows)
                continue
            buf_i += rows; buf_c += crops; done += len(rows)
            if len(buf_i) >= 512:
                flush()
            if n % 2000 == 0:
                print(f"  reembed {n}/{len(by_img)} rasm, {done} crop, {time.time() - t0:.0f}s", flush=True)
    flush()
    if missing:
        print(f"[!] {missing} crop'ning rasmi topilmadi — klaster markaziga kirmaydi")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--build", default="data/catalog_build_full")
    ap.add_argument("--min-size", type=int, default=8)
    ap.add_argument("--out", default="models/negatives/aptash_v1.npz")
    ap.add_argument("--reembed", action="store_true",
                    help="vektorlarni shard'dan olmay, arxiv rasmlaridan joriy embedder bilan qayta hisoblash")
    ap.add_argument("--archive", default=str(B.APT), help="foto arxivi papkasi (--reembed uchun)")
    ap.add_argument("--set", action="append", default=[], help="config ustidan yozish: kalit=qiymat")
    args = ap.parse_args()
    from pathlib import Path
    cfg = Config.load().override(args.set)

    B.OUT = ROOT / args.build
    D = B.load_shards()
    labels = np.load(B.OUT / "labels.npy")
    col = D["color"].astype(np.float32)
    cids = [c for c in np.unique(labels) if c >= 0 and (labels == c).sum() >= args.min_size]
    if args.reembed:
        emb = reembed(D, np.isin(labels, cids), cfg, Path(args.archive))
        valid = np.abs(emb).sum(1) > 0
    else:
        emb = D["emb"]
        valid = np.ones(len(labels), bool)
    E, C, A, S = [], [], [], []
    for c in cids:
        m = (labels == c) & valid
        if not m.any():
            continue
        e = emb[m].astype(np.float32).mean(0); E.append(e / np.linalg.norm(e))
        k = col[m].mean(0); C.append(k / np.linalg.norm(k))
        A.append(float(np.median(D["aspect"][m])))
        S.append(int(m.sum()))
    out = ROOT / args.out
    out.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(out, emb=np.stack(E).astype(np.float16), color=np.stack(C).astype(np.float16),
                        aspect=np.array(A, np.float32), size=np.array(S, np.int32),
                        embedder=str(cfg.get("embedder.model")))
    print(f"[✓] {len(E)} ta mahsulot klasteri -> {out} ({out.stat().st_size / 1e6:.1f} MB), "
          f"embedder: {cfg.get('embedder.model')}")


if __name__ == "__main__":
    main()
