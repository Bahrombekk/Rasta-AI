from rasta.backrow import estimate_back_rows
from rasta.shelf import assign_rows, mark_background_rows
from rasta.types import Box, Detection, Match


def front(x, sku, name="Chortoq 1L"):
    """Old qatordagi baland shisha: x..x+40, y 100..300."""
    return Detection(box=Box(x, 100, x + 40, 300), match=Match(sku, name, 0.9, 0.1, True, brand="Chortoq"))


def neck(x, behind=True):
    """Orqadagi shishaning bo'yni: old shisha tepasida ko'rinadi."""
    return Detection(box=Box(x + 12, 70, x + 28, 110), behind=behind)


def test_back_row_pieces_are_counted_behind_their_front_column():
    fronts = [front(0, "chortoq"), front(50, "chortoq"), front(100, "chortoq"), front(150, "fanta", "Fanta 0.5")]
    unknown = Detection(box=Box(200, 100, 240, 300), match=Match(None, None, 0.4, 0.0, False))
    pieces = [neck(0), neck(50), neck(150), neck(200),          # 200 — tanilmagan mahsulot ortida
              neck(300),                                        # hech qaysi mahsulot ortida emas
              neck(100, behind=False)]                          # kadr kesgan bo'lak — hisobga olinmaydi
    result = estimate_back_rows(fronts + [unknown], pieces, depth=3)
    rows = {row["sku_id"]: row for row in result["products"]}
    assert rows["chortoq"] == {"sku_id": "chortoq", "name": "Chortoq 1L", "brand": "Chortoq",
                               "front": 3, "behind_seen": 2, "min": 5, "max": 7}   # 3 old + 2 ustun × (3−1)
    assert (rows["fanta"]["min"], rows["fanta"]["max"]) == (2, 3)
    assert (result["pieces"], result["unassigned"]) == (5, 2)
    # ortida hech narsa ko'rinmasa — taxmin old qator soniga teng
    alone = estimate_back_rows(fronts, [], depth=4)["products"]
    assert all(row["min"] == row["max"] == row["front"] for row in alone)


def test_background_row_of_necks_is_marked_for_the_estimate():
    fronts = [Detection(box=Box(x, 100, x + 40, 300)) for x in range(0, 400, 50)]
    necks = [Detection(box=Box(x + 12, 70, x + 28, 110)) for x in (0, 50)]
    detections = fronts + necks
    rows = assign_rows(detections)
    background = mark_background_rows(detections, rows)
    assert {d.row for d in necks} <= background and not {d.row for d in fronts} & background
