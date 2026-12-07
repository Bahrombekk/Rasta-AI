import csv
from datetime import datetime, timezone
import io
from uuid import uuid4

from fastapi.testclient import TestClient
import pytest

from test_accounts import HEADERS, INITIAL, login
from test_web import FakePipe, jpg, web
from rasta.config import Config
from rasta_backend.accounts import Accounts
from rasta_backend.database import Database
from rasta_backend.workspaces import Workspaces


@pytest.fixture(params=["sqlite", "postgres"])
def workspace_database(request, tmp_path):
    target = request.getfixturevalue("postgres_url") if request.param == "postgres" else tmp_path / "accounts.sqlite3"
    database = Database(target)
    try:
        yield database
    finally:
        database.close()


def test_organization_boundaries_and_shelf_review(tmp_path, monkeypatch, workspace_database):
    accounts = Accounts(workspace_database)
    accounts.create("root-admin", INITIAL, "super_admin")
    accounts.create("legacy-admin", INITIAL)
    spaces = Workspaces(accounts)
    fake = FakePipe()
    monkeypatch.setattr(web.State, "pipe", fake)
    monkeypatch.setattr(web.State, "images_dir", tmp_path / "images")
    app = web.create_app(Config({"catalog": {"path": ":memory:"}}), accounts=accounts, workspaces=spaces)
    image = {"image": ("s.jpg", jpg(), "image/jpeg")}
    packshot = [("files", ("s.jpg", jpg(), "image/jpeg"))]
    with (TestClient(app) as root, TestClient(app) as admin, TestClient(app) as other,
          TestClient(app) as operator):
        assert login(root, "root-admin").status_code == 200
        migrated = login(admin, "legacy-admin").json()["user"]
        assert (migrated["role"], migrated["org_id"]) == ("org_admin", 1)
        response = root.post("/api/organizations", headers=HEADERS, json={
            "name": "Another Company", "username": "foreign-admin", "password": INITIAL,
        })
        assert response.status_code == 201
        org_id = response.json()["id"]
        assert login(other, "foreign-admin").json()["user"]["org_id"] == org_id
        assert admin.get("/api/organizations").status_code == 403
        assert admin.get("/api/team").status_code == 404
        assert root.post("/api/analyze", headers=HEADERS, files=image).status_code == 403

        for client, brand in [(admin, "A"), (other, "B")]:
            assert client.post("/api/products", headers=HEADERS, data={
                "name": "Cola", "brand": brand, "category": "Ichimliklar", "barcode": "001234567890",
            }, files=packshot).status_code == 200
        assert admin.get("/api/products/cola").json()["brand"] == "A"
        assert other.get("/api/products/cola").json()["brand"] == "B"
        assert (tmp_path / "images" / "cola" / "000.jpg").exists()
        assert (tmp_path / "images" / ".organizations" / str(org_id) / "cola" / "000.jpg").exists()
        assert admin.get("/media/cola/000.jpg").status_code == 200
        scope = f"?organization={org_id}"
        assert root.get("/api/products").status_code == 400
        assert root.get("/api/products?organization=99999").status_code == 404
        assert root.get("/api/products" + scope).json()["products"][0]["brand"] == "B"
        assert root.get("/api/products/cola?organization=1").json()["brand"] == "A"
        assert root.get("/media/cola/000.jpg" + scope).status_code == 200
        assert root.delete("/api/products/cola" + scope, headers=HEADERS).status_code == 403
        assert admin.get("/api/products" + scope).status_code == 403
        assert admin.get("/media/cola/000.jpg" + scope).status_code == 403

        response = admin.post("/api/members", headers=HEADERS, json={"username": "field-user", "password": INITIAL})
        assert response.status_code == 201
        member_id = response.json()["id"]
        assert login(operator, "field-user").json()["user"]["role"] == "operator"
        assert operator.get("/api/products").status_code == 403
        assert operator.get("/api/analyze/products").status_code == 200       # tahlil doirasini tanlash uchun
        # har korxona faqat o'z katalogini ko'radi
        assert [p["brand"] for p in admin.get("/api/analyze/products").json()["products"]] == ["A"]
        assert [p["brand"] for p in other.get("/api/analyze/products").json()["products"]] == ["B"]
        assert operator.post("/api/products", headers=HEADERS, data={"name": "Test"}, files=packshot).status_code == 403
        assert other.patch(f"/api/members/{member_id}", headers=HEADERS, json={"active": False}).status_code == 404
        assert operator.post("/api/stores", headers=HEADERS, json={"name": "Blocked"}).status_code == 403

        store = admin.post("/api/stores", headers=HEADERS, json={"name": "Tashkent"}).json()["id"]
        foreign_store = other.post("/api/stores", headers=HEADERS, json={"name": "Foreign"}).json()["id"]
        assert other.patch(f"/api/stores/{store}", headers=HEADERS, json={"name": "Blocked"}).status_code == 404
        assert admin.patch(f"/api/stores/{store}", headers=HEADERS, json={"name": "Tashkent Shop"}).status_code == 200
        assert operator.get("/api/stores").json()["stores"] == []
        assert operator.post("/api/field/visits", headers=HEADERS, json={"store_id": store}).status_code == 400
        assert operator.post("/api/analyze", headers=HEADERS, files=image).status_code == 400
        assignment = f"/api/field/agents/{member_id}/stores"
        assert other.put(assignment, headers=HEADERS, json={"store_ids": [foreign_store]}).status_code == 404
        assert admin.put(assignment, headers=HEADERS, json={"store_ids": [foreign_store]}).status_code == 400
        assert admin.put(assignment, headers=HEADERS, json={"store_ids": [store, store]}).json()["store_ids"] == [store]
        assert [row["id"] for row in operator.get("/api/stores").json()["stores"]] == [store]
        visit_id = operator.post("/api/field/visits", headers=HEADERS, json={"store_id": store}).json()["id"]
        visit_products = operator.get(f"/api/field/visits/{visit_id}/products").json()["products"]
        assert [(product["sku_id"], product["barcode"]) for product in visit_products] == [("cola", "001234567890")]
        visit_url = f"/api/field/visits/{visit_id}"
        assert operator.post("/api/field/visits", headers=HEADERS, json={"store_id": store}).json()["id"] == visit_id
        assert other.get(visit_url).status_code == 404
        assert operator.post(visit_url + "/finish", headers=HEADERS, json={}).status_code == 400
        assert operator.get(visit_url + "/products").json()["products"][0]["sku_id"] == "cola"
        task = admin.post("/api/field/tasks", headers=HEADERS, json={
            "store_id": store, "agent_id": member_id, "title": "Check shelf", "kind": "audit",
        })
        assert task.status_code == 201
        task_url = f"/api/field/tasks/{task.json()['id']}/complete"
        assert operator.post(task_url, headers=HEADERS, json={"visit_id": visit_id}).status_code == 400
        delivery = {"request_key": str(uuid4()), "sku_id": "cola", "quantity": 6}
        recorded = operator.post(visit_url + "/deliveries", headers=HEADERS, json=delivery)
        assert recorded.status_code == 201
        assert operator.post(visit_url + "/deliveries", headers=HEADERS, json=delivery).json() == recorded.json()
        assert operator.post(visit_url + "/deliveries", headers=HEADERS, json={**delivery, "quantity": 7}).status_code == 400
        response = operator.post("/api/analyze", headers=HEADERS, data={"visit_id": visit_id}, files=image)
        assert response.status_code == 200
        assert response.json()["visit_store_id"] == store
        report = "/api/reports/" + response.json()["report_id"]
        assert admin.get(report).status_code == 404
        assert operator.post(report + "/submit", headers=HEADERS, json={"store_id": foreign_store}).status_code == 400
        assert operator.post(report + "/submit", headers=HEADERS, json={"store_id": store}).status_code == 200
        assert operator.post(report + "/submit", headers=HEADERS, json={"store_id": store}).status_code == 200
        assert operator.post(task_url, headers=HEADERS, json={"visit_id": visit_id}).status_code == 200
        assert operator.post(visit_url + "/finish", headers=HEADERS, json={}).status_code == 200
        assert operator.post("/api/analyze", headers=HEADERS, data={"visit_id": visit_id}, files=image).status_code == 404
        field = admin.get("/api/field/overview", params={"store_id": store, "days": "7"}).json()
        assert (field["totals"]["finished"], field["totals"]["units"], field["totals"]["tasks_done"]) == (1, 6, 1)
        assert field["totals"]["audits"] == field["visited_stores"] == 1
        assert field["delivery_items"][0]["units"] == 6
        assert other.get("/api/field/overview", params={"store_id": store}).status_code == 404
        assert other.get(report).status_code == 404
        assert other.get(report + "/photo").status_code == 404
        assert admin.get(report + "/photo").headers["content-type"] == "image/jpeg"
        assert operator.post(report + "/review", headers=HEADERS, json={"status": "approved"}).status_code == 403
        assert admin.post(report + "/review", headers=HEADERS, json={
            "status": "returned", "feedback": "Try again",
        }).status_code == 200
        assert operator.get(report).json()["feedback"] == "Try again"
        assert operator.post(report + "/submit", headers=HEADERS, json={"store_id": store}).status_code == 200
        assert admin.post(report + "/review", headers=HEADERS, json={"status": "approved"}).status_code == 200
        assert [event["status"] for event in admin.get(report).json()["events"]] == [
            "approved", "submitted", "returned", "submitted",
        ]
        overview = admin.get("/api/overview?days=7").json()
        assert overview["approved"] == 1 and overview["previous"]["reports"] == 0
        assert overview["queue"] == {"open": 0, "stale": 0} and overview["review_seconds"] >= 0
        assert sum(day["products"] for day in overview["trend"]) == overview["products"] == 2
        assert sum(day["recognized"] for day in overview["trend"]) == overview["recognized"]
        assert overview["store_activity"][0]["products"] == 2 and overview["store_activity"][0]["last_submission"]
        assert overview["operator_activity"][0]["returned"] == 0
        shelf = overview["shelf"]
        assert shelf["audits"] == 1 and shelf["unknown"] + overview["recognized"] <= overview["products"]
        assert sum(row["facings"] for row in shelf["products"]) == overview["recognized"]
        assert other.get("/api/overview?days=7").json()["reports"] == 0
        platform = root.get("/api/platform/overview?days=7").json()
        assert platform["organizations"] == {"total": 2, "active": 2}
        assert platform["members"] == {"total": 3, "active": 3, "admins": 2, "operators": 1}
        assert platform["stores"] == 2
        assert platform["audits"]["approved"] == 1 and platform["audits"]["open_queue"] == 0
        assert platform["audits"]["products"] == 2
        assert len(platform["trend"]) == 7 and sum(item["count"] for item in platform["trend"]) == 1
        assert [row["id"] for row in platform["activity"]] == [1]
        assert platform["previous"]["total"] == 0 and platform["audits"]["authors"] == 1
        assert platform["audits"]["stale_queue"] == 0 and platform["growth"] == {"members": 3, "organizations": 2}
        assert sum(day["products"] for day in platform["trend"]) == platform["audits"]["products"]
        health = {row["id"]: row for row in platform["health"]}
        assert set(health) == {1, org_id} and platform["health"][0]["id"] == 1          # eng faol korxona birinchi
        assert (health[1]["audits"], health[1]["products"], health[1]["pending"], health[1]["members"]) == (1, 2, 0, 2)
        assert health[org_id]["audits"] == 0 and health[org_id]["last_submission"] is None
        assert platform["field"]["visits"] >= 0 and platform["field"]["units"] >= 0
        assert platform["events"][0]["action"] == "organization_created"
        assert platform["events"][0]["actor"] == "root-admin"
        assert INITIAL not in str(platform)
        status = root.get(f"/api/organizations/{org_id}/overview?days=30").json()
        assert status["organization"]["name"] == "Another Company"
        assert status["audits"]["total"] == 0 and status["members"]["admins"] == 1
        assert status["audits"]["review_seconds"] is None
        assert status["health"] == [] and status["growth"] == {"members": 1} and status["previous"]["total"] == 0
        assert admin.get("/api/platform/overview").status_code == 403
        assert operator.get(f"/api/organizations/{org_id}/overview").status_code == 403
        assert root.get("/api/organizations/999999/overview").status_code == 404
        report_id = report.rsplit("/", 1)[1]
        before_midnight_utc = int(datetime(2025, 12, 31, 19, tzinfo=timezone.utc).timestamp())
        with spaces.db() as db:
            db.execute("UPDATE reports SET submitted=? WHERE id=?", (before_midnight_utc, report_id))
        params = {"store_id": store, "author_id": member_id, "status": "approved",
                  "from": "2026-01-01", "to": "2026-01-01"}
        filtered = admin.get("/api/reports", params=params).json()
        assert filtered["total"] == 1 and filtered["reports"][0]["id"] == report_id
        assert other.get("/api/reports", params=params).json()["total"] == 0
        assert admin.get("/api/reports", params={**params, "store_id": foreign_store}).json()["total"] == 0
        assert admin.get("/api/reports", params={**params, "to": "2025-12-31"}).status_code == 400
        assert admin.get("/api/reports?to=2025-12-31").json()["total"] == 0
        assert admin.get("/api/reports", params={**params, "offset": 50}).json() == {
            "total": 1, "reports": [], "has_more": False,
        }
        assert admin.patch(f"/api/stores/{store}", headers=HEADERS,
                           json={"name": "=Spreadsheet text"}).status_code == 200
        response = admin.get("/api/reports/export.csv", params=params)
        assert response.status_code == 200 and response.content.startswith(b"\xef\xbb\xbf")
        csv_rows = list(csv.reader(io.StringIO(response.content.decode("utf-8-sig"))))
        assert csv_rows[1][:5] == [report_id, "'=Spreadsheet text", "field-user", "Tasdiqlangan", "01.01.2026 00:00"]
        assert len(list(csv.reader(io.StringIO(other.get("/api/reports/export.csv", params=params).text)))) == 1
        assert operator.get("/api/reports/export.csv", params=params).status_code == 403
        assert admin.get("/api/reports/export.csv?status=draft").status_code == 400
        assert root.patch(f"/api/organizations/{org_id}", headers=HEADERS,
                          json={"name": "Another Company", "active": False}).status_code == 200
        assert other.get("/api/products").status_code == 401
        inactive = root.get(f"/api/organizations/{org_id}/overview").json()
        assert inactive["members"]["total"] == 1 and inactive["members"]["active"] == 0
        assert inactive["events"][0]["action"] == "organization_suspended"


def test_shelf_insights_rank_brands_and_products_across_audits():
    from rasta_backend.workspaces import shelf_insights

    first = {"fill_pct": 80.0, "num_unknown": 3, "oos_facings": 2,
             "brands": [{"brand": "DENA", "facings": 6}, {"brand": "Bliss", "facings": 2}],
             "products": [{"sku_id": "dena_mango", "name": "DENA Mango 1L", "brand": "DENA", "facings": 4},
                          {"sku_id": "dena_olma", "name": "DENA Olma 1L", "brand": "DENA", "facings": 2}]}
    second = {"fill_pct": None, "num_unknown": 1, "oos_facings": 0,
              "brands": [{"brand": "Bliss", "facings": 2}],
              "products": [{"sku_id": "dena_olma", "name": "DENA Olma 1L", "brand": "DENA", "facings": 3}]}
    shelf = shelf_insights([first, second, {}])
    assert (shelf["audits"], shelf["unknown"], shelf["missing_facings"]) == (3, 4, 2)
    assert (shelf["fill_pct"], shelf["fill_audits"]) == (80.0, 1)            # to'liqlik o'lchangan auditlar bo'yicha
    assert [(row["brand"], row["facings"], row["audits"], row["share_pct"]) for row in shelf["brands"]] == [
        ("DENA", 6, 1, 60.0), ("Bliss", 4, 2, 40.0)]
    assert [(row["sku_id"], row["facings"], row["audits"]) for row in shelf["products"]] == [
        ("dena_olma", 5, 2), ("dena_mango", 4, 1)]
    assert shelf_insights([]) == {"audits": 0, "unknown": 0, "missing_facings": 0, "fill_pct": None,
                                  "fill_audits": 0, "brand_count": 0, "product_count": 0, "brands": [], "products": []}


def test_landing_content_is_public_to_read_and_only_super_admin_edits(tmp_path, monkeypatch, workspace_database):
    accounts = Accounts(workspace_database)
    accounts.create("root-admin", INITIAL, "super_admin")
    accounts.create("legacy-admin", INITIAL)
    spaces = Workspaces(accounts)
    monkeypatch.setattr(web.State, "pipe", FakePipe())
    monkeypatch.setattr(web.State, "images_dir", tmp_path / "images")
    app = web.create_app(Config({"catalog": {"path": ":memory:"}}), accounts=accounts, workspaces=spaces)
    content = {"hero": {"title": "  Javon holati  ", "accent": "bir qarashda"}, "trust": {"show": False, "names": ["Bahor", "Nur"]}}
    with TestClient(app) as guest, TestClient(app) as root, TestClient(app) as admin:
        assert guest.get("/api/landing").json() == {"content": None}             # kirmagan mehmon ham o'qiy oladi
        assert guest.put("/api/landing", headers=HEADERS, json=content).status_code == 401
        assert login(admin, "legacy-admin").status_code == 200
        assert admin.put("/api/landing", headers=HEADERS, json=content).status_code == 403
        assert login(root, "root-admin").status_code == 200
        saved = root.put("/api/landing", headers=HEADERS, json=content)
        assert saved.status_code == 200 and saved.json()["content"]["hero"]["title"] == "Javon holati"
        assert guest.get("/api/landing").json()["content"]["trust"] == {"show": False, "names": ["Bahor", "Nur"]}
        for wrong in ({"hero": {"title": "x" * 601}}, {"hero": 5}, {"bad key": "x"}, {"list": ["x"] * 31}):
            assert root.put("/api/landing", headers=HEADERS, json=wrong).status_code == 400
        assert guest.get("/api/landing").json()["content"]["hero"]["accent"] == "bir qarashda"   # xato so'rov saqlanganini buzmaydi
        assert admin.delete("/api/landing", headers=HEADERS).status_code == 403
        assert root.delete("/api/landing", headers=HEADERS).json() == {"content": None}
        assert guest.get("/api/landing").json() == {"content": None}



def test_demo_requests_are_public_to_send_and_only_super_admin_reads(tmp_path, monkeypatch, workspace_database):
    accounts = Accounts(workspace_database)
    accounts.create("root-admin", INITIAL, "super_admin")
    accounts.create("legacy-admin", INITIAL)
    spaces = Workspaces(accounts)
    monkeypatch.setattr(web.State, "pipe", FakePipe())
    monkeypatch.setattr(web.State, "images_dir", tmp_path / "images")
    app = web.create_app(Config({"catalog": {"path": ":memory:"}}), accounts=accounts, workspaces=spaces)
    ask = {"name": "Aziz", "company": "Demo MChJ", "phone": "+998 90 123-45-67", "message": "Javon auditi kerak"}
    with TestClient(app) as guest, TestClient(app) as root, TestClient(app) as admin:
        assert guest.post("/api/demo-requests", json=ask).status_code == 403            # X-Rasta-Request majburiy
        assert guest.post("/api/demo-requests", headers=HEADERS, json={**ask, "phone": "abc"}).status_code == 422
        assert guest.post("/api/demo-requests", headers=HEADERS, json=ask).status_code == 201
        # Tuzoq maydoni to'ldirilsa (bot) — javob odatdagidek, lekin saqlanmaydi.
        assert guest.post("/api/demo-requests", headers=HEADERS, json={**ask, "website": "spam"}).status_code == 201
        assert guest.get("/api/demo-requests").status_code == 401
        assert login(admin, "legacy-admin").status_code == 200
        assert admin.get("/api/demo-requests").status_code == 403
        assert login(root, "root-admin").status_code == 200
        listed = root.get("/api/demo-requests").json()
        assert listed["new"] == 1 and len(listed["requests"]) == 1
        first = listed["requests"][0]
        assert {key: first[key] for key in ask} == ask and first["handled"] is False and "client" not in first
        assert root.patch(f"/api/demo-requests/{first['id']}", headers=HEADERS, json={"handled": True}).status_code == 200
        assert root.get("/api/demo-requests").json()["new"] == 0
        assert root.patch("/api/demo-requests/999999", headers=HEADERS, json={"handled": True}).status_code == 404
        # Bitta manzildan soatiga 3 ta: keyingilari 429.
        assert [guest.post("/api/demo-requests", headers=HEADERS, json=ask).status_code for _ in range(3)] == [201, 201, 429]


def test_ai_assistant_is_configured_by_super_admin_and_enabled_per_company(tmp_path, monkeypatch, workspace_database):
    import json as jsonlib
    from rasta_backend import ai_assist

    accounts = Accounts(workspace_database)
    accounts.create("root-admin", INITIAL, "super_admin")
    accounts.create("legacy-admin", INITIAL)
    spaces = Workspaces(accounts)
    monkeypatch.setattr(web.State, "pipe", FakePipe())
    monkeypatch.setattr(web.State, "images_dir", tmp_path / "images")
    calls = []

    def fake_post(url, key, body=None):
        calls.append((url, key, body))
        if body is None:
            return {"name": "models/gemini"}
        images = sum("inline_data" in part for part in body["contents"][0]["parts"])
        prompt = body["contents"][0]["parts"][0]["text"]
        code = next(line.split(" | ")[0] for line in prompt.splitlines() if line.endswith("| Cola"))
        items = [{"image": 1, "product": code, "brand": "A", "name": "Cola 0.5", "confidence": "high"},
                 {"image": 2, "product": "P999", "brand": "Fanta", "name": "Fanta Orange", "confidence": "medium"},
                 {"image": 7, "product": code, "brand": "", "name": "", "confidence": "high"}][:images + 1]
        return {"candidates": [{"content": {"parts": [{"text": jsonlib.dumps({"items": items})}]}}]}

    monkeypatch.setattr(ai_assist, "post_json", fake_post)
    app = web.create_app(Config({"catalog": {"path": ":memory:"}}), accounts=accounts, workspaces=spaces)
    boxes = {"boxes": jsonlib.dumps([[10, 10, 60, 90], [60, 10, 110, 90]])}
    shelf = {"image": ("s.jpg", jpg(), "image/jpeg")}
    with TestClient(app) as root, TestClient(app) as admin:
        assert login(root, "root-admin").status_code == 200
        assert login(admin, "legacy-admin").status_code == 200
        assert admin.post("/api/products", headers=HEADERS, data={"name": "Cola", "brand": "A"},
                          files=[("files", ("s.jpg", jpg(), "image/jpeg"))]).status_code == 200
        # Sozlanmagan: korxona admini AI'dan so'ray olmaydi va kalit sahifasini ko'rmaydi
        assert admin.get("/api/ai/status").json()["enabled"] is False
        assert admin.get("/api/platform/ai").status_code == 403
        assert admin.post("/api/ai/suggest", headers=HEADERS, data=boxes, files=shelf).status_code == 403
        assert root.post("/api/platform/ai/test", headers=HEADERS).status_code == 400

        saved = root.put("/api/platform/ai", headers=HEADERS, json={"key": "AIzaSy-test-key-123456", "daily_limit": 3})
        assert saved.status_code == 200
        assert saved.json()["key_hint"] == "AIza…3456" and "AIzaSy-test-key-123456" not in saved.text
        assert "AIzaSy-test-key-123456" not in root.get("/api/platform/ai").text
        assert root.post("/api/platform/ai/test", headers=HEADERS).json() == {"ok": True}
        assert calls[-1][1] == "AIzaSy-test-key-123456"
        # Kalitsiz saqlash eski kalitni o'chirmaydi
        assert root.put("/api/platform/ai", headers=HEADERS, json={"model": "gemini-2.5-pro", "daily_limit": 3}).json()["configured"]
        assert root.put("/api/platform/ai", headers=HEADERS, json={"model": "bad model!"}).status_code == 400

        # Kalit bor, lekin korxonaga yoqilmagan
        assert admin.post("/api/ai/suggest", headers=HEADERS, data=boxes, files=shelf).status_code == 403
        assert root.patch("/api/organizations/1", headers=HEADERS,
                          json={"name": "Asosiy korxona", "active": True, "ai_assist": True}).status_code == 200
        assert next(o for o in root.get("/api/organizations").json()["organizations"] if o["id"] == 1)["ai_assist"] is True
        assert admin.get("/api/ai/status").json() == {"enabled": True, "limit": 3, "used": 0, "left": 3}

        answer = admin.post("/api/ai/suggest", headers=HEADERS, data=boxes, files=shelf)
        assert answer.status_code == 200
        first, second = answer.json()["suggestions"]
        assert (first["sku_id"], first["name"], first["confidence"]) == ("cola", "Cola", "high")
        assert (second["sku_id"], second["ai_name"], second["ai_brand"]) == (None, "Fanta Orange", "Fanta")  # katalogda yo'q kod
        assert "gemini-2.5-pro:generateContent" in calls[-1][0]
        assert admin.get("/api/ai/status").json()["used"] == 2
        # Limit: yana 2 ta quti — 3 dan oshadi
        assert admin.post("/api/ai/suggest", headers=HEADERS, data=boxes, files=shelf).status_code == 429
        too_many = {"boxes": jsonlib.dumps([[10, 10, 60, 90]] * 13)}
        assert admin.post("/api/ai/suggest", headers=HEADERS, data=too_many, files=shelf).status_code == 400

        assert root.patch("/api/organizations/1", headers=HEADERS,
                          json={"name": "Asosiy korxona", "active": True, "ai_assist": False}).status_code == 200
        assert admin.get("/api/ai/status").json()["enabled"] is False
