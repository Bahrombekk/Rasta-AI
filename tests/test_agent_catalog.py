import json

from fastapi.testclient import TestClient

from test_accounts import HEADERS, INITIAL, login
from test_web import FakePipe, jpg, web
from test_workspaces import workspace_database  # noqa: F401  (pytest fixture)
from rasta.config import Config
from rasta_backend.accounts import Accounts
from rasta_backend.workspaces import Workspaces


def test_agents_add_to_catalog_only_while_super_admin_allows_it(tmp_path, monkeypatch, workspace_database):  # noqa: F811
    accounts = Accounts(workspace_database)
    accounts.create("root-admin", INITIAL, "super_admin")
    accounts.create("legacy-admin", INITIAL)
    spaces = Workspaces(accounts)
    monkeypatch.setattr(web.State, "pipe", FakePipe())
    monkeypatch.setattr(web.State, "images_dir", tmp_path / "images")
    app = web.create_app(Config({"catalog": {"path": ":memory:"}}), accounts=accounts, workspaces=spaces)
    image = {"image": ("s.jpg", jpg(), "image/jpeg")}
    packshot = [("files", ("s.jpg", jpg(), "image/jpeg"))]
    teach = {"boxes": json.dumps([[10, 10, 60, 90]]), "name": "Agent topgan", "brand": "A"}
    org = {"name": "Asosiy korxona", "active": True}
    with TestClient(app) as root, TestClient(app) as admin, TestClient(app) as agent:
        assert login(root, "root-admin").status_code == 200
        assert login(admin, "legacy-admin").status_code == 200
        other = root.post("/api/organizations", headers=HEADERS, json={
            "name": "Second", "username": "second-admin", "password": INITIAL}).json()["id"]
        assert admin.post("/api/members", headers=HEADERS,
                          json={"username": "field-user", "password": INITIAL}).status_code == 201
        assert login(agent, "field-user").json()["user"]["agent_catalog"] is False

        # yoqilmagan: agent katalogni ko'rmaydi va qo'sha olmaydi; kalitni faqat super admin o'zgartiradi
        assert agent.get("/api/products").status_code == 403
        assert agent.post("/api/teach", headers=HEADERS, data=teach, files=image).status_code == 403
        assert admin.patch("/api/organizations/1", headers=HEADERS, json={**org, "agent_catalog": True}).status_code == 403

        assert root.patch("/api/organizations/1", headers=HEADERS, json={**org, "agent_catalog": True}).status_code == 200
        flags = {o["id"]: o["agent_catalog"] for o in root.get("/api/organizations").json()["organizations"]}
        assert flags == {1: True, other: False}
        assert agent.get("/api/session").json()["user"]["agent_catalog"] is True
        assert agent.get("/api/products").status_code == 200
        taught = agent.post("/api/teach", headers=HEADERS, data=teach, files=image)
        assert taught.status_code == 200 and taught.json()["name"] == "Agent topgan"
        sku = taught.json()["sku_id"]
        assert [p["sku_id"] for p in admin.get("/api/products").json()["products"]] == [sku]

        # faqat qo'shish: tahrirlash, o'chirish, paket rasm, import, eksport — admin ishi bo'lib qoladi
        assert agent.get(f"/api/products/{sku}").json()["name"] == "Agent topgan"      # katalogni ko'radi
        assert agent.patch(f"/api/products/{sku}", headers=HEADERS, json={"name": "Boshqa"}).status_code == 403
        assert agent.delete(f"/api/products/{sku}", headers=HEADERS).status_code == 403
        assert agent.post("/api/products", headers=HEADERS, data={"name": "Test"}, files=packshot).status_code == 403
        assert agent.post("/api/reindex", headers=HEADERS).status_code == 403
        assert agent.get("/api/catalog/export").status_code == 403
        assert agent.get(f"/api/products?organization={other}").status_code == 403

        # boshqa sozlamani saqlash kalitga tegmaydi; o'chirilgach ruxsat darhol yopiladi
        assert root.patch("/api/organizations/1", headers=HEADERS, json=org).status_code == 200
        assert agent.get("/api/products").status_code == 200
        assert root.patch("/api/organizations/1", headers=HEADERS, json={**org, "agent_catalog": False}).status_code == 200
        assert agent.post("/api/teach", headers=HEADERS, data=teach, files=image).status_code == 403
        assert agent.get("/api/products").status_code == 403
        assert agent.get(f"/api/products/{sku}").status_code == 403
        events = [e["action"] for e in root.get("/api/platform/overview").json()["events"]]
        assert events[:2] == ["agent_catalog_off", "agent_catalog_on"]
