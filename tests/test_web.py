"""Veb-ilova API testi — og'ir modellarsiz (soxta pipeline + xotiradagi katalog)."""
import io
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

pytest.importorskip("fastapi")
from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image, ImageOps  # noqa: E402

from rasta.catalog import SkuCatalog  # noqa: E402
from rasta.kpi import compute_kpi  # noqa: E402
from rasta.types import AnalysisResult, Box, Detection, Gap, Match  # noqa: E402
from rasta_backend import app as web  # noqa: E402


class FakePipe:
    def __init__(self):
        self.catalog = SkuCatalog(dim=4, path=":memory:", collection="web_t")
        self.regions = []

    located = [0.25, 0.1, 0.75, 0.9]

    def locate_product(self, image):
        return self.located

    def add_product(self, sku, name, imgs, brand=None, **kw):
        self.boxes = kw.get("boxes")
        v = np.eye(4, dtype=np.float32)[: len(imgs) % 4 + 1]
        return self.catalog.add_sku(sku, name, v, extra={**(kw.get("extra") or {}), "brand": brand})

    def _result(self, img):
        dets = [Detection(Box(10, 10, 40, 90)), Detection(Box(50, 10, 80, 90))]
        dets[0].match = Match("cola", "Cola", 0.9, 0.2, True, brand="ColaCo", level="sku")
        dets[1].match = Match(None, None, 0.3, 0.0, False)
        for d in dets:
            d.row = 0
        return AnalysisResult("x", (img.shape[1], img.shape[0]), dets, [], 1,
                              compute_kpi(dets, [], 1, {"cola": "ColaCo"}))

    def analyze_image(self, img, **kw):
        return self._result(img)

    def analyze_region(self, img, region, *a, **kw):
        self.regions.append(region)
        r = self._result(img)
        r.roi = region
        r.kpi["roi_shelf_fill_pct"] = 50.0
        return r


def jpg(w=120, h=100):
    buf = io.BytesIO()
    Image.new("RGB", (w, h), (200, 30, 40)).save(buf, "JPEG")
    return buf.getvalue()


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.delenv("RASTA_ADMIN_PASSWORD", raising=False)
    app = web.create_app()
    web.State.pipe = FakePipe()
    web.State.images_dir = tmp_path
    yield TestClient(app)
    web.State.pipe = None


def test_pages_served(client):
    if not (web.STATIC / "index.html").is_file():
        pytest.skip("React distribution is built in the frontend job")
    for route in ("/", "/admin", "/login", "/dashboard", "/field", "/landing", "/site"):
        page = client.get(route)
        assert page.status_code == 200
        assert '<div id="root"></div>' in page.text
    assert client.get("/static/landing/shelf-800.webp").status_code == 200


def test_busy_analysis_waits_in_queue_then_runs(client, monkeypatch):
    import threading
    files = {"image": ("shelf.jpg", jpg(), "image/jpeg")}
    web.State.analysis_lock.acquire()                  # boshqa tahlil ketyapti
    threading.Timer(0.4, web.State.analysis_lock.release).start()
    started = time.monotonic()
    response = client.post("/api/analyze", files=files)
    assert response.status_code == 200                 # xato emas — navbatda kutdi
    assert time.monotonic() - started >= 0.35
    assert web.State.analysis_queue == [] and not web.State.analysis_lock.locked()


def test_busy_analysis_gives_up_after_wait_limit_or_full_queue(client, monkeypatch):
    files = {"image": ("shelf.jpg", jpg(), "image/jpeg")}
    monkeypatch.setattr(web.State, "analysis_wait", 0.2)
    with web.State.analysis_lock:
        response = client.post("/api/analyze", files=files)
        assert response.status_code == 503 and response.headers["Retry-After"] == "10"
        assert "navbati juda uzun" in response.json()["detail"]
        assert client.get("/api/health").status_code == 200   # kutish boshqa so'rovlarni to'smaydi
        monkeypatch.setattr(web.State, "analysis_queue_limit", 0)
        response = client.post("/api/analyze", files=files)
        assert response.status_code == 503 and "Birozdan keyin" in response.json()["detail"]
    assert web.State.analysis_queue == []
    monkeypatch.setattr(web.State, "analysis_queue_limit", 5)
    assert client.post("/api/analyze", files=files).status_code == 200


def test_analysis_separates_confirmed_other_flavors_from_exact_skus(client, monkeypatch):
    detections = [
        Detection(Box(10, 10, 30, 90), Match("mojito", "Dena Moxito", 0.9, 0.2, True, brand="DENA", level="sku")),
        Detection(Box(35, 10, 55, 90), Match("mojito", "Dena Moxito", 0.8, 0.2, False,
                                             brand="DENA", level="brand", mismatch="МАНГО", mismatch_kind="flavor")),
        Detection(Box(60, 10, 80, 90), Match(None, None, 0.8, 0.2, False, brand="DENA", level="brand")),
        Detection(Box(85, 10, 105, 90), Match("pineapple", "Bliss Ananas", 0.8, 0.2, False,
                                              mismatch="ЯБЛОКО", mismatch_kind="flavor")),
    ]

    def result(img):
        return AnalysisResult("x", (img.shape[1], img.shape[0]), detections, [], 1,
                              compute_kpi(detections, [], 1), timings_ms={"ocr_disabled": 1.0})

    monkeypatch.setattr(web.State.pipe, "analyze_image", result)
    response = client.post("/api/analyze", files={"image": ("shelf.jpg", jpg(), "image/jpeg")})
    assert response.status_code == 200
    data = response.json()
    summary = data["summary"]
    assert data["label_check"] == "disabled"
    assert summary["num_other_flavor"] == 2
    assert summary["products"][0]["facings"] == 1
    assert summary["brands"][0]["facings"] == 3
    assert summary["brands"][0]["unresolved_facings"] == 2
    assert summary["brands"][0]["other_flavor_facings"] == 1
    assert [d.get("other_flavor", False) for d in data["detections"]] == [False, True, False, True]


def test_catalog_metadata_survives_photo_changes_and_reindex(client):
    photos = [("files", ("a.jpg", jpg(), "image/jpeg"))]
    sku = "/api/products/company_cola"
    assert client.post("/api/products", data={
        "name": "Cola", "sku_id": "company_cola", "category": "Ichimliklar", "barcode": "001234",
    }, files=photos).status_code == 200
    assert client.post("/api/products", data={"name": "Other", "barcode": "001234"},
                       files=photos).status_code == 409
    assert client.patch(sku, data={"name": "Cola 1L", "barcode": "abcd"}).status_code == 400
    assert client.post(sku + "/images", files=photos).status_code == 200
    assert client.delete(sku + "/images/000.jpg").status_code == 200
    assert client.post("/api/reindex").status_code == 200
    product = client.get(sku).json()
    assert (product["category"], product["barcode"]) == ("Ichimliklar", "001234")
    assert client.patch(sku, data={"name": "Cola 1L"}).json()["barcode"] == "001234"
    assert client.patch(sku, data={"name": "Cola 1L", "barcode": ""}).json()["barcode"] is None


def test_reference_photo_box_is_stored_shown_and_editable(client, tmp_path):
    sku = "/api/products/juice"
    assert client.post("/api/products", data={"name": "Juice"},
                       files=[("files", ("a.jpg", jpg(), "image/jpeg"))]).status_code == 200
    pipe = web.State.pipe
    assert pipe.boxes == [pipe.located]                       # embedding shu qutidan olinadi
    image = client.get(sku).json()["images"][0]
    assert (image["located"], image["box"], image["auto"]) == (True, pipe.located, True)

    box = sku + "/images/000.jpg/box"
    assert client.put(box, data={"box": "[0.1, 0.2, 0.6, 0.8]"}).json()["auto"] is False
    assert pipe.boxes == [[0.1, 0.2, 0.6, 0.8]]               # qo'lda to'g'rilangan quti qayta o'rganildi
    assert client.put(box, data={"box": "null"}).json()["box"] is None
    assert pipe.boxes == [None]
    for bad in ("[0.5, 0.5, 0.5, 0.9]", "[1, 2]", "oops"):
        assert client.put(box, data={"box": bad}).status_code == 400
    assert client.get(sku).json()["images"][0]["box"] is None  # xato so'rov holatni buzmaydi
    restored = client.put(box, data={"box": "auto"}).json()
    assert (restored["box"], restored["auto"]) == (pipe.located, True)
    assert client.put(sku + "/images/missing.jpg/box", data={"box": "null"}).status_code == 404

    # eski rasm (quti fayli yo'q): katalogda "ajratilmagan", qayta o'rganishda aniqlanadi
    (tmp_path / "juice" / "000.box.json").unlink()
    assert client.get(sku).json()["images"][0]["located"] is False
    assert client.post(sku + "/reindex").status_code == 200
    assert client.get(sku).json()["images"][0]["box"] == pipe.located
    assert client.delete(sku).status_code == 200
    assert not list((tmp_path / "juice").glob("*"))


def test_analyzed_photos_are_archived_once_with_draft_boxes(client, tmp_path):
    import json

    web.State.archive_dir = tmp_path / "archive"
    try:
        photo = [("image", ("a.jpg", jpg(), "image/jpeg"))]
        assert client.post("/api/analyze", files=photo).status_code == 200
        assert client.post("/api/analyze", files=photo).status_code == 200      # qayta tahlil — takrorlanmaydi
        images = list(web.State.archive_dir.rglob("*.jpg"))
        assert len(images) == 1
        draft = json.loads(images[0].with_suffix(".det.json").read_text(encoding="utf-8"))
        assert draft["status"] == "draft" and len(draft["boxes"]) == 2
        assert draft["labels"] == ["cola", None] and draft["size"] == [120, 100]
        web.State.archive_dir = None                                             # o'chirilgan: hech narsa yozilmaydi
        other = [("image", ("b.jpg", jpg(90, 80), "image/jpeg"))]
        assert client.post("/api/analyze", files=other).status_code == 200
        assert len(list((tmp_path / "archive").rglob("*.jpg"))) == 1
    finally:
        web.State.archive_dir = None


def test_explain_reports_why_a_box_was_or_was_not_recognised():
    from rasta.catalog import RecognitionParams

    params = RecognitionParams(sim_threshold=0.76, sim_threshold_packshot=0.65, min_margin=0.02)

    def det(score, known, margin=0.2, **top):
        d = Detection(Box(0, 0, 10, 20))
        d.match = Match("juice" if known else None, "Juice" if known else None, score, margin, known,
                        candidates=[{"sku_id": "juice", "name": "Juice", "score": score, "src": "packshot", **top}])
        return d

    assert web.explain(det(0.71, True), params) == {"n": "Juice", "sc": 0.71, "tau": 0.65, "m": 0.2, "r": "ok"}
    assert web.explain(det(0.60, False), params)["r"] == "low"
    assert web.explain(det(0.70, False, color=0.1), RecognitionParams(
        sim_threshold_packshot=0.65, color_min_packshot=0.5))["r"] == "color"
    assert web.explain(det(0.70, False, neg=0.80), RecognitionParams(
        sim_threshold_packshot=0.65, neg_margin_packshot=0.03))["r"] == "other"
    assert web.explain(det(0.70, False, margin=0.0), params)["r"] == "ambiguous"
    assert web.explain(det(0.70, False), params)["r"] == "size"                # barcha shartlar o'tgan, lekin bekor qilingan
    # boshqa brenddagi nomzod deyarli teng ball olgan: "o'lcham" emas, "ikki brend orasida"
    close = det(0.70, False, brand="Fuse")
    close.match.candidates.append({"sku_id": "tea", "name": "Ays Tea", "brand": "Ays", "score": 0.69, "src": "packshot"})
    assert web.explain(close, RecognitionParams(sim_threshold_packshot=0.65, brand_rival_margin=0.025)) | {} == {
        "n": "Juice", "sc": 0.7, "tau": 0.65, "m": 0.2, "r": "rival", "n2": "Ays Tea"}
    close.match.candidates[1]["score"] = 0.60
    assert web.explain(close, RecognitionParams(sim_threshold_packshot=0.65, brand_rival_margin=0.025))["r"] == "size"
    assert web.explain(Detection(Box(0, 0, 1, 1)), params) == {"r": "empty"}
    weak = RecognitionParams(sim_threshold_packshot=0.65, embed_min_packshot=0.6)
    assert web.explain(det(0.66, False, dino=0.58), weak)["r"] == "weak"
    variant = det(0.70, False, color=0.7)
    variant.match.level = "variant"
    assert web.explain(variant, params) == {"n": "Juice", "sc": 0.7, "tau": 0.65, "m": 0.2, "r": "variant", "c": 0.7}


def test_product_add_list_delete(client):
    r = client.post("/api/products", data={"name": "Coca-Cola 1.5L", "brand": "Coca-Cola"},
                    files=[("files", ("a.jpg", jpg(), "image/jpeg"))])
    assert r.status_code == 200 and r.json()["sku_id"] == "coca_cola_1_5l"
    ps = client.get("/api/products").json()["products"]
    assert ps[0]["name"] == "Coca-Cola 1.5L" and ps[0]["brand"] == "Coca-Cola"
    assert ps[0]["thumb"] and client.get(ps[0]["thumb"]).status_code == 200
    assert client.delete("/api/products/coca_cola_1_5l").status_code == 200
    assert client.get("/api/products").json()["products"] == []


def test_near_duplicate_product_names_are_rejected(client):
    photo = [("files", ("a.jpg", jpg(), "image/jpeg"))]
    add = lambda **data: client.post("/api/products", data=data, files=photo)
    assert add(name="Coca-Cola 1,5 L", brand="Coca-Cola").status_code == 200
    # boshqacha yozilgan, boshqa SKU bilan ham — bu o'sha mahsulot
    for name in ("coca cola 1.5l", "COCA-COLA  1.5 L", "Coca_Cola 1-5L"):
        r = add(name=name, brand="Coca-Cola", sku_id="other_" + str(len(name)))
        assert r.status_code == 409 and "allaqachon bor" in r.json()["detail"]
    assert add(name="Coca Cola 1.5L").status_code == 409            # brendsiz ham dublikat
    assert add(name="Coca-Cola 1L", brand="Coca-Cola").status_code == 200
    assert add(name="Coca-Cola 1.5L", brand="Pepsi").status_code == 200  # boshqa brend — boshqa mahsulot
    # nomni boshqa mahsulot nomiga o'zgartirib bo'lmaydi, o'zinikini qoldirsa bo'ladi
    sku = "/api/products/coca_cola_1l"
    assert client.patch(sku, data={"name": "coca cola 1,5 l", "brand": "Coca-Cola"}).status_code == 409
    assert client.patch(sku, data={"name": "Coca-Cola 1 L", "brand": "Coca-Cola"}).status_code == 200


def test_product_validation(client):
    r = client.post("/api/products", data={"name": "  "},
                    files=[("files", ("a.jpg", jpg(), "image/jpeg"))])
    assert r.status_code == 400
    r = client.post("/api/products", data={"name": "X"},
                    files=[("files", ("a.jpg", b"not an image", "image/jpeg"))])
    assert r.status_code == 400


def test_media_path_traversal_blocked(client):
    assert client.get("/media/..%2F..%2Fconfig.yaml/x").status_code == 404


def test_admin_password(client, monkeypatch):
    monkeypatch.setenv("RASTA_ADMIN_PASSWORD", "s3cret")
    files = [("files", ("a.jpg", jpg(), "image/jpeg"))]
    assert client.post("/api/products", data={"name": "A"}, files=files).status_code == 401
    ok = client.post("/api/products", data={"name": "A"}, files=files,
                     headers={"X-Admin-Token": "s3cret"})
    assert ok.status_code == 200


def test_analysis_can_be_limited_to_the_products_on_the_shelf(client):
    photo = [("files", ("a.jpg", jpg(), "image/jpeg"))]
    for name in ("Cola", "Fanta", "Sprite"):
        assert client.post("/api/products", data={"name": name, "brand": "Co"}, files=photo).status_code == 200
    listed = client.get("/api/analyze/products").json()["products"]
    assert [p["sku_id"] for p in listed] == ["cola", "fanta", "sprite"]
    assert set(listed[0]) == {"sku_id", "name", "brand", "thumb"}

    seen = []
    pipe = web.State.pipe
    original = pipe.analyze_image
    pipe.analyze_image = lambda img, **kw: (seen.append(kw.get("skus")), original(img, **kw))[1]
    image = {"image": ("s.jpg", jpg(), "image/jpeg")}
    assert client.post("/api/analyze", files=image).json().get("scope") is None
    data = client.post("/api/analyze", files=image, data={"skus": '["cola", "fanta", "gone"]'}).json()
    assert data["scope"] == 2 and seen[-1] == ["cola", "fanta"]       # katalogda yo'q SKU tashlanadi
    everything = client.post("/api/analyze", files=image, data={"skus": '["cola", "fanta", "sprite"]'}).json()
    assert "scope" not in everything and seen[-1] is None             # hammasi tanlangan — cheklov yo'q
    for bad in ('["gone"]', "[]", "oops", '{"a": 1}', "[1, 2]"):
        assert client.post("/api/analyze", files=image, data={"skus": bad}).status_code == 400
    region = client.post("/api/analyze", files=image, data={"skus": '["cola"]', "roi": "[[0,0],[1,0],[1,1]]",
                                                            "roi_normalized": "true"})
    assert region.status_code == 200 and region.json()["scope"] == 1


def test_analyze_whole_and_zone(client):
    r = client.post("/api/analyze", files={"image": ("s.jpg", jpg(), "image/jpeg")})
    d = r.json()
    assert r.status_code == 200 and d["size"] == [120, 100]
    assert len(d["detections"]) == 2 and d["detections"][0]["s"] == "cola"
    assert d["detections"][1]["s"] is None and d["roi"] is None
    s = d["summary"]
    assert s["num_products"] == 2 and s["num_known"] == 1 and s["num_unknown"] == 1
    assert d["suspect_gaps"] == [] and d["divider_gaps"] == []
    assert s["products"][0]["name"] == "Cola" and s["products"][0]["color"].startswith("#")
    assert 0 <= s["unknown_share_pct"] <= 100
    r2 = client.post("/api/analyze", files={"image": ("s.jpg", jpg(), "image/jpeg")},
                     data={"roi": "[[5,5],[100,5],[100,90],[5,90]]"})
    assert r2.json()["summary"]["fill_pct"] == 50.0
    assert r2.json()["roi"] == [[5, 5], [100, 5], [100, 90], [5, 90]]
    assert len(web.State.pipe.regions) == 1
    bad = client.post("/api/analyze", files={"image": ("s.jpg", jpg(), "image/jpeg")},
                      data={"roi": "nonsense"})
    assert bad.status_code == 400


def test_analysis_keeps_uncertain_gaps_out_of_oos_total(client, monkeypatch):
    pipe = web.State.pipe
    result = pipe._result(np.zeros((100, 120, 3), dtype=np.uint8))
    result.suspects = [Gap(0, 40, 10, 50, 90, 10, 1, status="suspect")]
    result.dividers = [Gap(0, 90, 10, 110, 90, 20, 1, status="divider")]
    result.kpi["oos"]["status"] = "limited_scene"
    monkeypatch.setattr(pipe, "analyze_image", lambda img: result)

    data = client.post("/api/analyze", files={"image": ("s.jpg", jpg(), "image/jpeg")}).json()
    assert data["suspect_gaps"] == [[40, 10, 50, 90]]
    assert data["divider_gaps"] == [[90, 10, 110, 90]]
    assert data["gaps"] == [] and data["summary"]["oos_facings"] == 0
    assert data["summary"]["oos_status"] == "limited_scene"


@pytest.mark.parametrize("mode,fmt,orientation", [("RGB", "JPEG", 6), ("L", "PNG", 1), ("RGBA", "PNG", 1)])
def test_shared_image_decode_preserves_exact_resolution_and_pixels(mode, fmt, orientation):
    colors = np.random.default_rng(42).integers(0, 256, (53, 97, 3), dtype=np.uint8)
    photo = Image.fromarray(colors).convert(mode)
    exif = photo.getexif()
    exif[274] = orientation
    with io.BytesIO() as buf:
        photo.save(buf, fmt, exif=exif)
        payload = buf.getvalue()

    def original(max_side):
        with Image.open(io.BytesIO(payload)) as im:
            reference = ImageOps.exif_transpose(im).convert("RGB")
            reference.thumbnail((max_side, max_side), Image.LANCZOS)
            return np.array(reference)

    with web.decode_image(payload) as decoded:
        with decoded.copy() as work_image:
            np.testing.assert_array_equal(web.image_pixels(work_image, 33), original(33))
        np.testing.assert_array_equal(web.image_pixels(decoded, 70), original(70))


def test_analysis_offers_the_full_size_image_when_a_label_reader_is_connected(client, monkeypatch):
    pipe = web.State.pipe
    result = pipe._result(np.zeros((1500, 2000, 3), dtype=np.uint8))
    seen = {}
    decode_image = web.decode_image
    decodes = []

    def tracked_decode(payload):
        decodes.append(len(payload))
        return decode_image(payload)

    monkeypatch.setattr(web, "decode_image", tracked_decode)

    def analyze(img, hires=None, words_for=None):
        seen["work"], seen["full"] = img.shape, hires().shape
        seen["words"] = callable(words_for)
        return result

    monkeypatch.setattr(pipe, "analyze_image", analyze)
    monkeypatch.setattr(pipe, "label_reader", object(), raising=False)
    r = client.post("/api/analyze", files={"image": ("s.jpg", jpg(4000, 3000), "image/jpeg")})
    assert r.status_code == 200 and r.json()["size"] == [2000, 1500]
    assert seen == {"work": (1500, 2000, 3), "full": (3000, 4000, 3), "words": True}
    assert len(decodes) == 1
    assert client.get("/api/health").json()["ocr"] is True


def test_explanation_names_the_label_text_that_settled_the_product():
    from rasta.catalog import RecognitionParams
    params = RecognitionParams()
    cands = [{"sku_id": "a", "name": "Ays Shaftoli", "score": 0.86, "src": "crop"}]
    by_text = Detection(box=Box(0, 0, 10, 10), match=Match("a", "Ays Shaftoli", 0.86, 0.01, True, cands,
                                                           level="sku", text="shaftoli"))
    plain = Detection(box=Box(0, 0, 10, 10), match=Match("a", "Ays Shaftoli", 0.86, 0.2, True, cands, level="sku"))
    assert web.explain(by_text, params)["r"] == "text" and web.explain(by_text, params)["w"] == "shaftoli"
    assert web.explain(plain, params)["r"] == "ok" and "lc" not in web.explain(plain, params)
    plain.match.checked = "support:ays"
    assert web.explain(plain, params)["lc"] == "support:ays"


def test_explanation_and_geometry_for_label_mismatch_and_unknown_groups():
    from types import SimpleNamespace
    from rasta.catalog import RecognitionParams
    params = RecognitionParams()
    cands = [{"sku_id": "a", "name": "COOKIES", "score": 0.7, "src": "packshot"}]
    other = Detection(box=Box(0, 0, 10, 10), cluster=3,
                      match=Match("a", "COOKIES", 0.7, 0.7, False, cands, mismatch="Florida"))
    sibling = Detection(box=Box(20, 0, 30, 10), match=Match("a", "COOKIES", 0.72, 0.72, False, cands, level="brand",
                                                            brand="ZARQAND", mismatch="MANGO"))
    known = Detection(box=Box(40, 0, 50, 10), cluster=3, match=Match("a", "COOKIES", 0.8, 0.8, True, cands, level="sku"))
    assert web.explain(other, params) == {"n": "COOKIES", "sc": 0.7, "tau": web.explain(known, params)["tau"],
                                          "m": 0.7, "r": "label", "w": "Florida"}
    assert web.explain(sibling, params)["r"] == "label_brand" and web.explain(sibling, params)["w"] == "MANGO"
    sibling.match.mismatch_kind = "flavor"
    assert web.explain(sibling, params)["r"] == "label_flavor"
    result = SimpleNamespace(detections=[other, sibling, known], gaps=[], suspects=[], dividers=[], roi=None)
    items = web.geometry(result, params)["detections"]
    assert items[0]["g"] == 3 and items[0]["s"] is None            # katalogda yo'q, guruhi bor
    sibling.flavour, sibling.flavour_label, known.flavour = 0, "ananas", 0
    shown = web.geometry(result, params)
    assert shown["flavours"] == [{"id": 0, "brand": "ZARQAND", "label": "ananas", "boxes": [1, 2]}]
    assert shown["detections"][1]["f"] == 0 and "f" not in shown["detections"][0]
    assert "g" not in items[1] and "g" not in items[2]              # guruhsiz; tanilgan quti guruhlanmaydi


def test_parallel_teach_requests_create_only_one_sku(client):
    start = Barrier(2, timeout=5)

    def teach():
        start.wait()
        return client.post(
            "/api/teach", data={"name": "Cola", "boxes": "[[10,10,40,75]]"},
            files={"image": ("s.jpg", jpg(), "image/jpeg")},
        )

    with ThreadPoolExecutor(max_workers=2) as executor:
        futures = [executor.submit(teach) for _ in range(2)]
        assert sorted(future.result().status_code for future in futures) == [200, 409]
    images = client.get("/api/products/cola").json()["images"]
    assert len(images) == 1 and images[0]["shelf"] is True


def test_reindex_endpoint(client):
    client.post("/api/products", data={"name": "Cola"}, files=[("files", ("a.jpg", jpg(), "image/jpeg"))])
    r = client.post("/api/reindex")
    assert r.status_code == 200 and r.json()["reindexed"][0]["sku_id"] == "cola"


def test_normalized_zone_uses_resized_image_coordinates(client):
    response = client.post(
        "/api/analyze",
        files={"image": ("s.jpg", jpg(4000, 2000), "image/jpeg")},
        data={"roi": "[[0.1,0.2],[0.9,0.2],[0.9,0.8],[0.1,0.8]]", "roi_normalized": "true"},
    )
    assert response.status_code == 200
    assert response.json()["size"] == [2000, 1000]
    assert response.json()["roi"] == [[200, 200], [1800, 200], [1800, 800], [200, 800]]


def test_reindex_keeps_old_vectors_if_reading_a_crop_fails(client):
    response = client.post("/api/products", data={"name": "Cola"},
                           files=[("files", ("a.jpg", jpg(), "image/jpeg"))])
    assert response.status_code == 200
    catalog = web.State.pipe.catalog
    ids_before = {point.id for point in catalog._scroll()}
    (web.State.images_dir / "cola" / "c001.jpg").write_bytes(b"invalid")

    with TestClient(web.create_app(), raise_server_exceptions=False) as api:
        assert api.post("/api/reindex").status_code == 500
    assert {point.id for point in catalog._scroll()} == ids_before
    assert client.get("/api/products").json()["products"][0]["name"] == "Cola"


def test_teach_from_shelf(client):
    files = {"image": ("s.jpg", jpg(200, 150), "image/jpeg")}
    r = client.post("/api/teach", files=files, data={"boxes": "[[10,10,60,120],[70,10,120,120]]",
                                                     "name": "Tarxun 1.5L", "brand": "CG"})
    assert r.status_code == 200 and r.json()["added"] == 2 and r.json()["sku_id"] == "тархун_1_5l".replace("тархун", "tarxun")
    ps = client.get("/api/products").json()["products"]
    assert ps[0]["images"] == 2 and ps[0]["brand"] == "CG"
    # mavjud mahsulotga qo'shish
    r = client.post("/api/teach", files={"image": ("s.jpg", jpg(200, 150), "image/jpeg")},
                    data={"boxes": "[[10,10,60,120]]", "sku_id": "tarxun_1_5l"})
    assert r.status_code == 200 and client.get("/api/products").json()["products"][0]["images"] == 3
    assert client.post("/api/teach", files={"image": ("s.jpg", jpg(), "image/jpeg")},
                       data={"boxes": "[]", "name": "X"}).status_code == 400
    assert client.post("/api/teach", files={"image": ("s.jpg", jpg(), "image/jpeg")},
                       data={"boxes": "[[1,1,50,50]]", "sku_id": "yoq"}).status_code == 404


def test_product_edit_and_images(client):
    files = [("files", (f"{i}.jpg", jpg(), "image/jpeg")) for i in range(2)]
    sku = client.post("/api/products", data={"name": "Tarxun", "brand": "CG"}, files=files).json()["sku_id"]
    # nom/brendni o'zgartirish — sku_id o'zgarmaydi
    r = client.patch(f"/api/products/{sku}", data={"name": "Тархун 1.5L", "brand": "Черноголовка"})
    assert r.status_code == 200
    p = client.get(f"/api/products/{sku}").json()
    assert (p["name"], p["brand"], len(p["images"])) == ("Тархун 1.5L", "Черноголовка", 2)
    # rasm qo'shish
    r = client.post(f"/api/products/{sku}/images", files=[("files", ("n.jpg", jpg(), "image/jpeg"))])
    assert r.json()["added"] == 1
    imgs = client.get(f"/api/products/{sku}").json()["images"]
    assert len(imgs) == 3 and len({i["name"] for i in imgs}) == 3
    # bitta rasmni o'chirish -> qolganlardan qayta o'rganadi
    r = client.delete(f"/api/products/{sku}/images/{imgs[0]['name']}")
    assert r.status_code == 200 and r.json()["vectors"] > 0
    assert len(client.get(f"/api/products/{sku}").json()["images"]) == 2
    assert client.get("/api/products").json()["products"][0]["name"] == "Тархун 1.5L"
    assert client.delete(f"/api/products/{sku}/images/../x.jpg").status_code == 404
    assert client.patch("/api/products/nope", data={"name": "x"}).status_code == 404


def test_catalog_delete_and_rename_refresh_cache():
    cat = SkuCatalog(dim=4, path=":memory:", collection="cache_t")
    cat.add_sku("a", "A", np.eye(4, dtype=np.float32)[:1])
    cat._load_cache()
    cat.update_sku("a", name="A2", brand="B")
    assert cat._load_cache()[1][0]["name"] == "A2"
    cat.delete_sku("a")
    assert len(cat._load_cache()[0]) == 0          # o'chirilgan SKU keshda qolmaydi


def test_public_server_without_password_blocks_admin(client):
    web.State.public = True
    try:
        files = [("files", ("a.jpg", jpg(), "image/jpeg"))]
        r = client.post("/api/products", data={"name": "A"}, files=files)
        assert r.status_code == 403 and "RASTA_ADMIN_PASSWORD" in r.json()["detail"]
        assert client.post("/api/reindex").status_code == 403
        # tahlil admin emas — ishlayveradi
        assert client.post("/api/analyze", files={"image": ("s.jpg", jpg(), "image/jpeg")}).status_code == 200
    finally:
        web.State.public = False


def test_public_server_admin_open_flag(client, monkeypatch):
    """RASTA_ADMIN_OPEN=1 — parolsiz ham tarmoqda admin ochiq (ataylab)."""
    monkeypatch.delenv("RASTA_ADMIN_PASSWORD", raising=False)
    monkeypatch.setenv("RASTA_ADMIN_OPEN", "1")
    web.State.public = True
    try:
        files = [("files", ("a.jpg", jpg(), "image/jpeg"))]
        assert client.post("/api/products", data={"name": "A"}, files=files).status_code == 200
    finally:
        web.State.public = False


def test_duplicate_name_conflict(client):
    files = [("files", ("a.jpg", jpg(), "image/jpeg"))]
    assert client.post("/api/products", data={"name": "Cola 1L"}, files=files).status_code == 200
    r = client.post("/api/products", data={"name": "cola-1l"}, files=files)   # bir xil slug
    assert r.status_code == 409
    assert client.get("/api/products").json()["products"][0]["images"] == 1
    r = client.post("/api/teach", files={"image": ("s.jpg", jpg(200, 150), "image/jpeg")},
                    data={"boxes": "[[10,10,60,120]]", "name": "Cola 1L"})
    assert r.status_code == 409


def test_huge_image_rejected(client):
    buf = io.BytesIO()
    Image.new("L", (9000, 6000)).save(buf, "PNG")          # kichik fayl, 54 Mpx
    r = client.post("/api/analyze", files={"image": ("big.png", buf.getvalue(), "image/png")})
    assert r.status_code == 413


def test_failed_indexing_leaves_no_orphan_images(client, tmp_path):
    def boom(*a, **kw):
        raise RuntimeError("GPU xatosi")
    web.State.pipe.add_product = boom
    c = TestClient(client.app, raise_server_exceptions=False)
    r = c.post("/api/products", data={"name": "X"}, files=[("files", ("a.jpg", jpg(), "image/jpeg"))])
    assert r.status_code == 500
    assert list(tmp_path.rglob("*.jpg")) == []


def test_catalog_remembers_embedder(tmp_path):
    p = str(tmp_path / "q")
    cat = SkuCatalog(dim=4, path=p, collection="m", embedder="model=A")
    cat.add_sku("a", "A", np.eye(4, dtype=np.float32)[:1])
    cat._close()
    same = SkuCatalog(dim=4, path=p, collection="m", embedder="model=A")
    assert same.stale is None
    same._close()
    other = SkuCatalog(dim=4, path=p, collection="m", embedder="model=B")
    assert other.stale == "model=A" and other.count() == 1     # ochiladi, lekin eskirgan
    other.mark_current()
    other._close()
    assert SkuCatalog(dim=4, path=p, collection="m", embedder="model=B").stale is None


def bundle(products, files):
    import zipfile
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("catalog.json", json.dumps({"format": "rasta-catalog", "version": 1, "products": products}))
        for name, data in files.items():
            z.writestr(name, data)
    return {"file": ("katalog.zip", buf.getvalue(), "application/zip")}


def test_catalog_bundle_round_trip(client):
    import zipfile
    client.post("/api/products", data={"name": "Cola", "brand": "ColaCo", "category": "Ichimlik", "barcode": "123456"},
                files=[("files", ("a.jpg", jpg(), "image/jpeg"))])
    client.post("/api/teach", files={"image": ("s.jpg", jpg(200, 150), "image/jpeg")},
                data={"boxes": "[[10,10,60,120],[70,10,120,120]]", "sku_id": "cola"})
    exported = client.get("/api/catalog/export")
    assert exported.status_code == 200
    names = set(zipfile.ZipFile(io.BytesIO(exported.content)).namelist())
    assert {"catalog.json", "cola/000.jpg", "cola/000.box.json", "cola/c001.jpg", "cola/c002.jpg"} <= names

    again = {"file": ("k.zip", exported.content, "application/zip")}
    skipped = client.post("/api/catalog/import", files=again).json()
    assert skipped["added"] == [] and skipped["skipped"][0]["sku_id"] == "cola"

    assert client.delete("/api/products/cola").status_code == 200
    result = client.post("/api/catalog/import", files=again).json()
    assert result["failed"] == [] and result["added"][0]["images"] == 3
    product = client.get("/api/products").json()["products"][0]
    assert (product["name"], product["brand"], product["category"], product["barcode"], product["images"]) == (
        "Cola", "ColaCo", "Ichimlik", "123456", 3)
    saved = json.loads((web.State.images_dir / "cola" / "000.box.json").read_text())
    assert saved["box"] == FakePipe.located


def test_catalog_import_rejects_unsafe_or_broken_bundles(client, tmp_path):
    bad = client.post("/api/catalog/import", files={"file": ("k.zip", b"not a zip", "application/zip")})
    assert bad.status_code == 400
    result = client.post("/api/catalog/import", files=bundle(
        [{"sku_id": "../evil", "name": "Evil", "images": ["000.jpg"]},
         {"sku_id": "escape", "name": "Escape", "images": ["../../x.jpg", "..\\x.jpg", "000.exe"]},
         {"sku_id": "broken", "name": "Broken", "images": ["000.jpg"]},
         {"sku_id": "good", "name": "Good", "images": ["c000.jpg"]}],
        {"../evil/000.jpg": jpg(), "escape/../../x.jpg": jpg(), "broken/000.jpg": b"<html>", "good/c000.jpg": jpg()},
    )).json()
    assert [p["sku_id"] for p in result["added"]] == ["good"]
    assert {p["name"] for p in result["failed"]} == {"Evil", "Escape", "Broken"}
    assert sorted(p.name for p in web.State.images_dir.iterdir()) == ["good"]
    assert not (tmp_path.parent / "x.jpg").exists()
    assert [p["sku_id"] for p in client.get("/api/products").json()["products"]] == ["good"]


def test_sample_words_are_read_from_saved_photos_once_and_stored(client):
    photo = [("files", ("a.jpg", jpg(), "image/jpeg"))]
    assert client.post("/api/products", data={"name": "Cookies", "brand": "Zarqand"}, files=photo).status_code == 200
    pipe = web.State.pipe
    calls = []

    def label_words(images):
        calls.append(len(images))
        return None if len(calls) == 1 else ["zarqand", "cookies"]

    pipe._label_words = label_words
    web.State.words_tried = set()
    assert web.sample_label_words(pipe, "cookies") == []             # xizmat javob bermadi — belgilanmaydi
    assert web.sample_label_words(pipe, "cookies") == ["zarqand", "cookies"]
    assert pipe.catalog.sku_info()["cookies"]["words"] == ["zarqand", "cookies"]
    assert web.sample_label_words(pipe, "cookies") == [] and calls == [1, 1]   # qayta o'qilmaydi


def test_analysis_reports_when_the_label_check_could_not_run(client):
    from types import SimpleNamespace
    pipe = web.State.pipe
    pipe.label_reader = SimpleNamespace(failed=True)
    original = pipe._result

    def result(img):
        r = original(img)
        r.timings_ms = {"ocr_failed": 1.0}
        return r

    pipe._result = result
    image = {"image": ("s.jpg", jpg(), "image/jpeg")}
    assert client.post("/api/analyze", files=image).json()["label_check"] == "skipped"
    pipe._result = original
    assert "label_check" not in client.post("/api/analyze", files=image).json()



def test_explanation_for_a_brand_found_on_the_label_even_without_a_catalog_candidate():
    from rasta.catalog import RecognitionParams
    box = Detection(box=Box(0, 0, 10, 10), match=Match(None, None, 0.0, 0.0, False, [], brand="Bliss",
                                                       level="brand", checked="brand:Bliss"))
    assert web.explain(box, RecognitionParams()) == {"r": "brand_text", "w": "Bliss"}
