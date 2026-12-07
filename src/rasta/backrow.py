"""Orqa qator taxmini (rasm bo'yicha, AI'siz).

Muzlatgich va javonda old qatordagi mahsulot ortida yana shu mahsulot turadi, lekin rasmda faqat
uning bo'yni yoki qopqog'i ko'rinadi. Detektor bunday bo'laklarni topadi; pipeline ularni
"orqa qator" deb belgilaydi (Detection.behind) va sanamaydi. Bu yerda har bir bo'lak eng yaqin old
mahsulotga (ustunga) yoziladi:

  kamida  = old qatordagi soni + ortida ko'ringan bo'laklar
  ko'pi   = old soni + ortida bo'lak ko'ringan ustunlar × (chuqurlik − 1)

Chuqurlik (config: backrow.depth) — bitta ustunda ketma-ket nechta dona turishi; qo'lda sanalgan
muzlatgichlar bilan sozlanadi (scripts/eval_backrow.py). Bu taxmin: aniq son o'zgarmaydi.
"""
from __future__ import annotations

from collections import defaultdict

from .types import Detection


def _owner(piece: Detection, fronts: list[Detection]) -> Detection | None:
    """Bo'lak qaysi old mahsulot ortida: x-markazi uning eni ichida va u mahsulot tepasiga yaqin."""
    cx = (piece.box.x1 + piece.box.x2) / 2
    best, distance = None, float("inf")
    for front in fronts:
        b = front.box
        h = b.y2 - b.y1
        if not b.x1 <= cx <= b.x2:
            continue
        # bo'lakning pastki cheti old mahsulotning yuqori yarmida yoki biroz tepasida bo'lishi kerak
        if not (b.y1 - 0.6 * h <= piece.box.y2 <= b.y1 + 0.5 * h):
            continue
        d = abs(cx - (b.x1 + b.x2) / 2)
        if d < distance:
            best, distance = front, d
    return best


def estimate_back_rows(detections: list[Detection], background: list[Detection], depth: int = 3) -> dict:
    depth = max(1, int(depth))
    fronts = [d for d in detections if d.match is not None and d.match.is_known]
    rows: dict[str, dict] = {}
    for d in fronts:
        row = rows.setdefault(d.match.sku_id, {"sku_id": d.match.sku_id, "name": d.match.name,
                                               "brand": d.match.brand, "front": 0, "behind_seen": 0})
        row["front"] += 1
    pieces = [d for d in background if d.behind]
    columns: dict[str, set[int]] = defaultdict(set)
    assigned = 0
    for piece in pieces:
        owner = _owner(piece, [d for d in detections if d.match is not None])
        if owner is None or not owner.match.is_known:
            continue
        sku = owner.match.sku_id
        rows[sku]["behind_seen"] += 1
        columns[sku].add(id(owner))
        assigned += 1
    products = []
    for sku, row in rows.items():
        seen = row["front"] + row["behind_seen"]
        upper = row["front"] + len(columns[sku]) * (depth - 1)
        products.append({**row, "min": seen, "max": max(seen, upper)})
    products.sort(key=lambda r: (-r["max"], r["name"]))
    return {"depth": depth, "products": products, "pieces": len(pieces), "unassigned": len(pieces) - assigned}
