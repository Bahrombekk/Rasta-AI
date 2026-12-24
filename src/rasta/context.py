"""Javon konteksti — qo'shni mahsulotlar bo'yicha tanishni tuzatish.

Merchandayzingda bir xil SKU odatda yonma-yon bloklarda turadi (facing blok).
Agar mahsulot noma'lum chiqsa (yorug'lik, blik, qisman to'silish), lekin chap
va o'ng qo'shnisi bir xil SKU bo'lsa VA shu SKU uning o'z nomzodlari orasida
chegaraga yaqin ball bilan bo'lsa — u shu SKU deb qabul qilinadi.

Ehtiyotkor qoida: faqat NOMA'LUM natijalar tuzatiladi; tanilgan mahsulot hech
qachon qo'shnilar tufayli o'zgartirilmaydi. Rang veto'si saqlanadi.
"""
from __future__ import annotations

from dataclasses import replace

import numpy as np

from .catalog import RecognitionParams
from .features import shape_similarity
from .types import Detection


def _neighbors(row_dets: list[Detection], idx: int, max_gap: float):
    d = row_dets[idx]
    left = right = None
    if idx > 0:
        L = row_dets[idx - 1]
        if d.box.x1 - L.box.x2 <= max_gap:
            left = L
    if idx + 1 < len(row_dets):
        R = row_dets[idx + 1]
        if R.box.x1 - d.box.x2 <= max_gap:
            right = R
    return left, right


def smooth_with_context(
    detections: list[Detection],
    sim_threshold: float,
    relax: float = 0.08,
    color_min: float = 0.0,
    params: RecognitionParams | None = None,
) -> int:
    """Noma'lum detection'larni qo'shnilar bo'yicha tuzatadi. Tuzatilganlar sonini qaytaradi."""
    rows: dict[int, list[Detection]] = {}
    for d in detections:
        rows.setdefault(d.row, []).append(d)

    fixed = 0
    for row_dets in rows.values():
        row_dets.sort(key=lambda d: d.box.x1)
        if len(row_dets) < 3:
            continue
        med_w = float(np.median([d.box.width for d in row_dets]))
        updates = []
        for i, d in enumerate(row_dets):
            # brend/variant darajasidagilar qo'shniga qarab SKU'ga aylantirilmaydi
            # (ikki kivi orasidagi nok — kivi emas)
            if d.match is None or d.match.is_known or d.match.level or not d.match.candidates:
                continue
            left, right = _neighbors(row_dets, i, max_gap=0.5 * med_w)
            if left is None or right is None:
                continue
            if not (left.match and right.match and left.match.is_known
                    and right.match.is_known and left.match.sku_id == right.match.sku_id):
                continue
            target = left.match.sku_id
            cand = next((c for c in d.match.candidates if c["sku_id"] == target), None)
            if cand is None:
                continue
            if params is None:
                tau, min_color, neg_margin = sim_threshold, color_min, None
            else:
                tau, min_color, neg_margin = params.limits_for_source(cand.get("src"))
            neg = d.match.negative_score
            if neg is not None and neg_margin is not None and cand["score"] < neg - neg_margin:
                continue
            if cand["score"] >= tau - relax and cand.get("color", 1.0) >= min_color:
                updates.append((d, target, cand, left.match))
        for d, target, cand, ref in updates:
            d.match.sku_id = target
            d.match.name = ref.name
            d.match.brand = ref.brand
            d.match.family = ref.family
            d.match.is_known = True
            d.match.level = "sku"
            d.match.score = float(cand["score"])
            d.context_fixed = True
            fixed += 1
    return fixed


def _cos(a, b) -> float:
    na = float(np.linalg.norm(a)); nb = float(np.linalg.norm(b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return float(np.dot(a, b) / (na * nb))


def recover_occluded_family(detections, colors: np.ndarray, params: RecognitionParams) -> int:
    """Use a confident, overlapping facing to confirm a borderline family match."""
    anchors: dict[tuple[int, str], list[int]] = {}
    for i, d in enumerate(detections):
        m = d.match
        if (m and m.family and m.is_known and m.sku_id and -1 < d.row
                and not d.context_fixed and d.vec is not None and m.candidates):
            threshold = params.limits_for_source(m.candidates[0].get("src"))[0]
            if m.score >= threshold + 0.04:
                anchors.setdefault((d.row, m.sku_id), []).append(i)

    recovered = 0
    for i, d in enumerate(detections):
        m = d.match
        if m is None or m.is_known or m.level is not None or d.vec is None or not m.candidates:
            continue
        top = m.candidates[0]
        nearby = anchors.get((d.row, top["sku_id"]), ())
        if not nearby:
            continue
        tau, color_min, neg_margin = params.limits_for_source(top.get("src"))
        embed_min = params.embed_min_for(top.get("src"))
        if not tau - 0.03 <= m.score < tau or m.margin < params.min_margin:
            continue
        if top["color"] < color_min or (embed_min is not None and top["dino"] < embed_min):
            continue
        if m.negative_score is not None and neg_margin is not None and m.score < m.negative_score - neg_margin:
            continue
        for j in nearby:
            ref = detections[j]
            a, b = d.box, ref.box
            overlap_x = min(a.x2, b.x2) - max(a.x1, b.x1)
            overlap_y = min(a.y2, b.y2) - max(a.y1, b.y1)
            if not (a.width <= 0.9 * b.width and 0.65 * b.height <= a.height <= 1.15 * b.height
                    and 0.15 * a.width <= overlap_x <= 0.55 * a.width
                    and overlap_y >= 0.8 * a.height and abs(a.y2 - b.y2) <= 0.2 * b.height):
                continue
            if _cos(d.vec, ref.vec) < 0.78 or float(colors[i] @ colors[j]) < 0.90:
                continue
            d.match = replace(m, sku_id=ref.match.sku_id, name=ref.match.name, brand=ref.match.brand,
                              is_known=True, level="sku", family=True)
            d.context_fixed = True
            recovered += 1
            break
    return recovered


def recover_cluster_brands(detections, vectors, colors, aspects, cfg, params: RecognitionParams) -> int:
    """Confirm a brand from a same-row cluster with several independently known examples."""
    from .cluster import cluster_unknown_features

    def brand_key(value):
        return " ".join((value or "").casefold().split())

    rows_with_anchors = {
        d.row for d in detections if d.row >= 0 and d.match and d.match.brand
        and (d.match.is_known or d.match.level == "brand") and not d.context_fixed
    }
    pending = []
    for i, d in enumerate(detections):
        m = d.match
        if d.row not in rows_with_anchors or not m or m.is_known or m.level or m.mismatch or not m.candidates:
            continue
        top = m.candidates[0]
        brand = brand_key(top.get("brand"))
        tau, color_min, neg_margin = params.limits_for_source(top.get("src"))
        if not brand or m.score < tau - 0.07 or top.get("color", 0.0) < max(0.75, color_min):
            continue
        rival = next((c for c in m.candidates[1:] if brand_key(c.get("brand")) != brand), None)
        if rival and m.score - rival["score"] < max(0.04, params.brand_rival_margin or 0.0):
            continue
        pending.append((i, brand, tau, neg_margin))
    if not pending:
        return 0

    labels = cluster_unknown_features(vectors, colors, np.asarray(aspects), cfg)
    groups: dict[tuple[int, int], list[int]] = {}
    for i, d in enumerate(detections):
        if labels[i] >= 0:
            groups.setdefault((d.row, int(labels[i])), []).append(i)
    recovered = 0
    for i, brand, tau, neg_margin in pending:
        d = detections[i]
        members = groups.get((d.row, int(labels[i])), ())
        confirmed = [j for j in members if detections[j].match and detections[j].match.brand
                     and (detections[j].match.is_known or detections[j].match.level == "brand")
                     and not detections[j].context_fixed]
        if len(confirmed) < 3 or 2 * len(confirmed) <= len(members):
            continue
        if any(brand_key(detections[j].match.brand) != brand for j in confirmed):
            continue
        support = []
        for j in confirmed:
            visual = _cos(vectors[i], vectors[j])
            color = float(colors[i] @ colors[j])
            if visual < 0.54 or color < 0.77:
                continue
            shape = shape_similarity(aspects[i], aspects[j], params.shape_sigma)
            score = (1 - params.w_color - params.w_shape) * visual + params.w_color * color + params.w_shape * shape
            if score >= tau - 0.09:
                support.append(score)
        if len(support) < 2:
            continue
        negative = d.match.negative_score
        if (negative is not None and neg_margin is not None
                and max(support) < negative - min(0.07, neg_margin + 0.04)):
            continue
        d.match = replace(d.match, brand=detections[confirmed[0]].match.brand, level="brand")
        d.context_fixed = True
        recovered += 1
    return recovered


def propagate_identical(
    detections: list[Detection],
    sim: float = 0.90,
    max_gap: float = 0.6,
    params: RecognitionParams | None = None,
) -> int:
    """Vizual bir xil qo'shnilar blokiga ishonchli SKU'ni tarqatadi (facing blok).

    Merchandayzingda bir xil mahsulot yonma-yon bloklarda turadi. Agar blokdagi
    kamida bitta a'zo ishonchli tanilgan bo'lsa, embedding o'xshashligi (cos >= sim)
    bo'yicha IDENTIK deb tasdiqlangan qolgan (noma'lum) a'zolar ham shu SKU deb
    qabul qilinadi. `smooth_with_context`dan kuchliroq: ikkala qo'shni ham tanilgan
    bo'lishini talab qilmaydi (blok cheti, bitta tanilgan qo'shni holatlari).

    Faqat NOMA'LUM (yoki brend-darajali emas) a'zolar o'zgartiriladi; tanilgan
    mahsulot hech qachon qayta yozilmaydi. Blokda har xil SKU'lar bo'lsa — o'tkazib
    yuboriladi (noaniq).
    """
    rows: dict[int, list[Detection]] = {}
    for d in detections:
        if d.vec is not None:
            rows.setdefault(d.row, []).append(d)
    fixed = 0
    for row_dets in rows.values():
        row_dets.sort(key=lambda d: d.box.x1)
        n = len(row_dets)
        if n < 2:
            continue
        med_w = float(np.median([d.box.width for d in row_dets]))
        i = 0
        while i < n:
            block = [i]
            j = i
            while j + 1 < n:
                a, b = row_dets[j], row_dets[j + 1]
                if b.box.x1 - a.box.x2 > max_gap * med_w:
                    break
                if _cos(a.vec, b.vec) < sim:
                    break
                block.append(j + 1)
                j += 1
            known_idx = [k for k in block
                         if row_dets[k].match and row_dets[k].match.is_known
                         and row_dets[k].match.level != "brand"]
            skus = {row_dets[k].match.sku_id for k in known_idx}
            if len(block) >= 2 and len(skus) == 1:
                ref = row_dets[known_idx[0]].match
                for k in block:
                    d = row_dets[k]
                    if d.match is None or d.match.is_known or d.match.level:
                        continue
                    # identiklikni tanilgan a'zo(lar)ga nisbatan tasdiqlash
                    if max(_cos(d.vec, row_dets[m].vec) for m in known_idx) < sim:
                        continue
                    # faqat "yaqin-o'tkazib": item'ning O'Z top-nomzodlari ichida target
                    # bo'lsa (katalog ham shu SKU deb o'ylaydi, faqat chegaradan past) —
                    # bu haqiqiy noma'lumlar va vizual-egizaklarga noto'g'ri tarqalishni to'xtatadi.
                    top2 = (d.match.candidates or [])[:2]
                    cand = next((c for c in top2 if c["sku_id"] == ref.sku_id), None)
                    if cand is None:
                        continue
                    if params is not None:
                        _, min_color, _ = params.limits_for_source(cand.get("src"))
                        if cand.get("color", 1.0) < min_color:
                            continue
                    d.match.sku_id = ref.sku_id
                    d.match.name = ref.name
                    d.match.brand = ref.brand
                    d.match.family = ref.family
                    d.match.is_known = True
                    d.match.level = "sku"
                    if cand is not None:
                        d.match.score = float(cand["score"])
                    d.context_fixed = True
                    fixed += 1
            i = j + 1
    return fixed


def _same_brand(a, b) -> bool:
    a, b = (a or "").strip().lower(), (b or "").strip().lower()
    return bool(a) and a == b


def adopt_twin_neighbors(
    detections: list[Detection],
    colors,
    params: RecognitionParams,
    sim: float = 0.80,
    color_sim: float = 0.90,
    relax: float = 0.06,
    max_gap: float = 0.6,
    height_ratio: float = 0.8,
    clear_width: float = 40.0,
    clear_sim: float = 0.75,
    clear_color: float = 0.95,
    clear_neg_relax: float = 0.06,
    sibling_gap: float = 0.04,
    sibling_color: float = 0.85,
) -> int:
    """Yonma-yon turgan bir xil mahsulotning biri tanilib, ikkinchisi tanilmay qolishini tuzatadi.

    `smooth_with_context` ikkala qo'shni ham tanilgan bo'lishini talab qiladi — blok chetidagi yoki
    ikkita donali mahsulotga yordam bermaydi. Bu qoida bitta tanilgan qo'shni bilan ishlaydi, lekin
    ikki qutining O'ZARO o'xshashligini to'g'ridan-to'g'ri tekshiradi: embedding (cos >= sim), rang
    (cos >= color_sim) va bo'y (nisbat >= height_ratio). Ustiga, qo'shnining SKU'si qutining o'z
    nomzodlari orasida chegaradan ko'pi bilan `relax` past ball bilan bo'lishi shart.

    Tayanch qo'shni ham, qutining nomzodi ham javondan kesilgan namuna (packshot emas) bo'lishi va
    "boshqa mahsulotlar" bazasidan qat'iy margin bilan o'tishi shart — kuchsiz tanish ko'chirilmaydi.
    Faqat noma'lum va brend darajasidagi (o'sha brend) qutilar o'zgaradi; tanilgan, variant deb
    topilgan yoki yozuvi boshqa chiqqan qutilarga tegilmaydi. Zanjir bo'ylab tarqaladi (A tanilgan,
    B unga o'xshash, C esa B ga), lekin har qadamda o'zaro o'xshashlik qayta tekshiriladi.
    Qaytaradi: tuzatilgan qutilar soni.
    """
    if colors is None:
        return 0
    index = {id(d): i for i, d in enumerate(detections)}
    rows: dict[int, list[Detection]] = {}
    for d in detections:
        if d.vec is not None and d.match is not None:
            rows.setdefault(d.row, []).append(d)

    def color_cos(a: Detection, b: Detection) -> float:
        x, y = np.asarray(colors[index[id(a)]], np.float32), np.asarray(colors[index[id(b)]], np.float32)
        return float(x @ y / max(float(np.linalg.norm(x) * np.linalg.norm(y)), 1e-6))

    fixed = 0
    for row_dets in rows.values():
        row_dets.sort(key=lambda d: d.box.x1)
        if len(row_dets) < 2:
            continue
        med_w = float(np.median([d.box.width for d in row_dets]))
        changed = True
        while changed:
            changed = False
            for i, d in enumerate(row_dets):
                m = d.match
                if m.is_known or m.mismatch is not None or m.level not in (None, "brand") or not m.candidates:
                    continue
                best = None
                for n in _neighbors(row_dets, i, max_gap=max_gap * med_w):
                    if n is None or not n.match.is_known or n.match.level == "brand" or not n.match.sku_id:
                        continue
                    if m.level == "brand" and (m.brand or "").strip().lower() != (n.match.brand or "").strip().lower():
                        continue
                    ratio = min(d.box.height, n.box.height) / max(d.box.height, n.box.height, 1e-6)
                    if ratio < height_ratio:
                        continue
                    visual = _cos(d.vec, n.vec)
                    # Tiniq ko'rinish yo'li: ikkala quti ham yirik (>= clear_width piksel), qutining O'Z birinchi
                    # nomzodi aynan qo'shnining SKU'si va ranglari deyarli bir xil bo'lsa — namuna qayerdan
                    # olinganidan (packshot/crop) qat'i nazar qabul qilinadi. Mayda/xira qutilarda bu yo'l yopiq:
                    # arxivda 40 pikseldan tor juftlarda xira namunali SKU (Dinay) xatosi tarqalgan (BENCHMARK.md 13.2).
                    top = m.candidates[0]
                    if (clear_width and min(d.box.width, n.box.width) >= clear_width
                            and top["sku_id"] == n.match.sku_id
                            and visual >= clear_sim and color_cos(d, n) >= clear_color):
                        tau, min_color, _ = params.limits_for_source(top.get("src"))
                        strict = params.neg_margin or 0.0
                        if (top["score"] >= tau - relax and top.get("color", 1.0) >= min_color
                                and (n.match.negative_score is None
                                     or n.match.score >= n.match.negative_score - strict)
                                and (m.negative_score is None
                                     or top["score"] >= m.negative_score - strict - clear_neg_relax)):
                            if best is None or visual > best[0]:
                                best = (visual, n, top)
                            continue
                    # Bir brendning boshqa ta'mi birinchi o'rinda turgan tiniq quti (soyada qolgan shisha):
                    # brend bir xil, qo'shnining SKU'si nomzodlar orasida birinchisidan ko'pi bilan
                    # sibling_gap past, ko'rinishi qo'shniga aniq o'xshash va qatordagi tanilgan qutilar
                    # ichida aynan shu qo'shniga eng o'xshash bo'lsa — qo'shnining ta'mi olinadi.
                    if (clear_width and sibling_gap and min(d.box.width, n.box.width) >= clear_width
                            and top["sku_id"] != n.match.sku_id and visual >= sim
                            and color_cos(d, n) >= sibling_color
                            and _same_brand(top.get("brand"), n.match.brand)):
                        sib = next((c for c in m.candidates if c["sku_id"] == n.match.sku_id), None)
                        rivals = [_cos(d.vec, o.vec) for o in row_dets
                                  if o is not d and o is not n and o.match.is_known and o.match.sku_id != n.match.sku_id]
                        if sib is not None and sib["score"] >= top["score"] - sibling_gap and visual > max(rivals, default=0.0):
                            tau, min_color, _ = params.limits_for_source(sib.get("src"))
                            strict = params.neg_margin or 0.0
                            if (sib["score"] >= tau - relax and sib.get("color", 1.0) >= min_color
                                    and (n.match.negative_score is None
                                         or n.match.score >= n.match.negative_score - strict)
                                    and (m.negative_score is None
                                         or sib["score"] >= m.negative_score - strict - clear_neg_relax)):
                                if best is None or visual > best[0]:
                                    best = (visual, n, sib)
                                continue
                    if visual < sim or color_cos(d, n) < color_sim:
                        continue
                    cand = next((c for c in m.candidates if c["sku_id"] == n.match.sku_id), None)
                    if cand is None:
                        continue
                    tau, min_color, neg_margin = params.limits_for_source(cand.get("src"))
                    if cand["score"] < tau - relax or cand.get("color", 1.0) < min_color:
                        continue
                    # Faqat javondan kesilgan haqiqiy namuna bilan tanilgan mahsulot tayanch bo'la oladi.
                    # Internet rasmi (packshot) bilan tanish past chegarada chiqadi va xira/mayda qutilarda
                    # tez-tez xato: 400 arxiv rasmida packshot tayanchli 60 ko'chirishdan ~51 tasi noto'g'ri
                    # nom tarqatgan, crop tayanchli 25 tasida bunday xato ko'rinmagan (BENCHMARK.md 13).
                    anchor_src = n.match.candidates[0].get("src") if n.match.candidates else None
                    if cand.get("src") == "packshot" or anchor_src == "packshot":
                        continue
                    # "Boshqa mahsulotlar" bazasi bu yerda QAT'IY (real crop margini bilan) qo'llanadi —
                    # tayanch qo'shniga ham, qutining o'ziga ham. Packshot SKU'lar uchun asosiy qaror
                    # yumshoq margin bilan chiqadi; shunday kuchsiz tanishni yon qutiga ko'chirish
                    # xatoni ko'paytiradi (arxiv: mayda Gorilla bankalari «Moxito» deb tarqalgan).
                    strict = params.neg_margin
                    if strict is not None and (
                            (m.negative_score is not None and cand["score"] < m.negative_score - strict)
                            or (n.match.negative_score is not None
                                and n.match.score < n.match.negative_score - strict)):
                        continue
                    if best is None or visual > best[0]:
                        best = (visual, n, cand)
                if best is None:
                    continue
                _, n, cand = best
                d.match = replace(m, sku_id=n.match.sku_id, name=n.match.name, brand=n.match.brand,
                                  family=n.match.family, is_known=True, level="sku", score=float(cand["score"]))
                d.context_fixed = True
                fixed += 1
                changed = True
    return fixed


def veto_size_outliers(
    detections: list[Detection],
    params: RecognitionParams | None = None,
    sim_threshold: float = 0.0,
    low: float = 0.6,
    min_support: int = 3,
    strong: float = 0.08,
) -> int:
    """Bitta rasmda bir SKU'ning barcha facing'lari deyarli bir xil bo'yda bo'ladi (bir xil
    mahsulot, bir xil masofa). Ko'pchilikdan keskin kichik/katta VA chegaraga yaqin (kuchsiz)
    mos kelgan quti — o'xshash rangli boshqa mahsulot: u noma'lumga qaytariladi.

    Real misol: 1 litrli sok kartoni katalogi bilan undan ikki baravar kichik sariq bolalar
    sharbati 0.65–0.67 o'xshashlik bilan "tanilgan". Kuchli mos kelganlarga (chegaradan
    `strong` yuqori) tegilmaydi — qiya kadrda masshtab haqiqatan har xil bo'lishi mumkin.
    Qaytaradi: bekor qilingan tanishlar soni.
    """
    groups: dict[str, list[Detection]] = {}
    for d in detections:
        m = d.match
        if m and m.is_known and m.sku_id and m.level != "brand":
            groups.setdefault(m.sku_id, []).append(d)
    vetoed = 0
    for members in groups.values():
        if len(members) <= min_support:
            continue
        typical = float(np.median([d.box.height for d in members]))
        for d in members:
            ratio = d.box.height / max(typical, 1e-6)
            if low <= ratio <= 1.0 / low:
                continue
            m = d.match
            tau = sim_threshold
            if params is not None and m.candidates:
                tau = params.limits_for_source(m.candidates[0].get("src"))[0]
            if m.score >= tau + strong:
                continue
            m.sku_id = m.name = m.brand = m.level = None
            m.is_known = False
            d.context_fixed = False
            vetoed += 1
    return vetoed
