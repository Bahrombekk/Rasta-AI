import json
from types import SimpleNamespace

from fastapi.testclient import TestClient

from test_accounts import HEADERS, INITIAL, login
from test_web import FakePipe, jpg, web
from test_workspaces import workspace_database  # noqa: F401  (pytest fixture)
from rasta.config import Config
from rasta_backend import ai_assist
from rasta_backend.accounts import Accounts
from rasta_backend.workspaces import Workspaces


def test_ai_assistant_is_configured_by_super_admin_and_enabled_per_company(tmp_path, monkeypatch, workspace_database):  # noqa: F811
    accounts = Accounts(workspace_database)
    accounts.create("root-admin", INITIAL, "super_admin")
    accounts.create("legacy-admin", INITIAL)
    spaces = Workspaces(accounts)
    monkeypatch.setattr(web.State, "pipe", FakePipe())
    monkeypatch.setattr(web.State, "images_dir", tmp_path / "images")
    calls = []

    def fake_ask(provider, model, key, prompt=None, crops=()):
        calls.append((provider, model, key, prompt, len(crops)))
        if prompt is None:
            return ""
        code = next(line.split(" | ")[0] for line in prompt.splitlines() if line.endswith("| Cola"))
        items = [{"image": 1, "product": code, "brand": "A", "name": "Cola 0.5", "confidence": "high"},
                 {"image": 2, "product": "P999", "brand": "Fanta", "name": "Fanta Orange", "confidence": "medium"},
                 {"image": 7, "product": code, "brand": "", "name": "", "confidence": "high"}][:len(crops) + 1]
        return json.dumps({"items": items})

    monkeypatch.setattr(ai_assist, "ask_model", fake_ask)
    app = web.create_app(Config({"catalog": {"path": ":memory:"}}), accounts=accounts, workspaces=spaces)
    boxes = {"boxes": json.dumps([[10, 10, 60, 90], [60, 10, 110, 90]])}
    shelf = {"image": ("s.jpg", jpg(), "image/jpeg")}
    with TestClient(app) as root, TestClient(app) as admin:
        assert login(root, "root-admin").status_code == 200
        assert login(admin, "legacy-admin").status_code == 200
        assert admin.post("/api/products", headers=HEADERS, data={"name": "Cola", "brand": "A"},
                          files=[("files", ("s.jpg", jpg(), "image/jpeg"))]).status_code == 200
        other = root.post("/api/organizations", headers=HEADERS, json={
            "name": "Second", "username": "second-admin", "password": INITIAL}).json()["id"]
        # Sozlanmagan: korxona admini AI'dan so'ray olmaydi va kalit sahifasini ko'rmaydi
        assert admin.get("/api/ai/status").json()["enabled"] is False
        assert admin.get("/api/platform/ai").status_code == 403
        assert admin.post("/api/ai/suggest", headers=HEADERS, data=boxes, files=shelf).status_code == 403
        assert root.post("/api/platform/ai/test", headers=HEADERS).status_code == 400
        assert set(root.get("/api/platform/ai").json()["providers"]) == {"gemini", "claude", "openai"}

        saved = root.put("/api/platform/ai", headers=HEADERS, json={"key": "AIzaSy-test-key-123456", "daily_limit": 3})
        assert saved.status_code == 200
        assert saved.json()["key_hint"] == "AIza…3456" and "AIzaSy-test-key-123456" not in saved.text
        assert root.post("/api/platform/ai/test", headers=HEADERS).json() == {"ok": True}
        assert calls[-1][:3] == ("gemini", "gemini-2.5-flash", "AIzaSy-test-key-123456")
        # Claude'ga o'tish: o'z kaliti va standart modeli; Gemini kaliti saqlanib qoladi
        claude = root.put("/api/platform/ai", headers=HEADERS, json={
            "provider": "claude", "key": "sk-ant-test-key-abcdef", "daily_limit": 3}).json()
        assert (claude["provider"], claude["model"], claude["key_hint"]) == ("claude", "claude-opus-5-5", "sk-a…cdef")
        assert claude["providers"]["gemini"]["configured"] and claude["providers"]["openai"]["configured"] is False
        assert "sk-ant-test-key-abcdef" not in root.get("/api/platform/ai").text
        # Kalitsiz saqlash eski kalitni o'chirmaydi; noto'g'ri model va provayder rad etiladi
        assert root.put("/api/platform/ai", headers=HEADERS, json={
            "provider": "claude", "model": "claude-sonnet-5-5", "daily_limit": 3}).json()["configured"]
        assert root.put("/api/platform/ai", headers=HEADERS, json={"provider": "claude", "model": "bad model!"}).status_code == 400
        assert root.put("/api/platform/ai", headers=HEADERS, json={"provider": "mistral"}).status_code == 422

        # Kalit bor, lekin korxonaga yoqilmagan
        assert admin.post("/api/ai/suggest", headers=HEADERS, data=boxes, files=shelf).status_code == 403
        # Korxonalar shu oynaning o'zidan biriktiriladi
        assert root.put("/api/platform/ai", headers=HEADERS, json={
            "provider": "claude", "daily_limit": 3, "organizations": [1]}).status_code == 200
        flags = {o["id"]: o["ai_assist"] for o in root.get("/api/organizations").json()["organizations"]}
        assert flags == {1: True, other: False}
        assert admin.get("/api/ai/status").json() == {"enabled": True, "limit": 3, "used": 0, "left": 3}

        answer = admin.post("/api/ai/suggest", headers=HEADERS, data=boxes, files=shelf)
        assert answer.status_code == 200
        first, second = answer.json()["suggestions"]
        assert (first["sku_id"], first["name"], first["confidence"]) == ("cola", "Cola", "high")
        assert (second["sku_id"], second["ai_name"], second["ai_brand"]) == (None, "Fanta Orange", "Fanta")  # katalogda yo'q kod
        assert calls[-1][:3] == ("claude", "claude-sonnet-5-5", "sk-ant-test-key-abcdef") and calls[-1][4] == 2
        assert admin.get("/api/ai/status").json()["used"] == 2
        # Limit: yana 2 ta quti — 3 dan oshadi
        assert admin.post("/api/ai/suggest", headers=HEADERS, data=boxes, files=shelf).status_code == 429
        too_many = {"boxes": json.dumps([[10, 10, 60, 90]] * 13)}
        assert admin.post("/api/ai/suggest", headers=HEADERS, data=too_many, files=shelf).status_code == 400

        # Korxona sozlamasidan ham o'chiriladi
        assert root.patch("/api/organizations/1", headers=HEADERS,
                          json={"name": "Asosiy korxona", "active": True, "ai_assist": False}).status_code == 200
        assert admin.get("/api/ai/status").json()["enabled"] is False


def test_ai_providers_build_their_own_requests(monkeypatch):
    sent = []

    def fake_post(url, headers, body=None):
        sent.append((url, headers, body))
        if body is None:
            return {}
        if "generateContent" in url:
            return {"candidates": [{"content": {"parts": [{"text": '{"items": []}'}]}}]}
        return {"choices": [{"message": {"content": '{"items": []}'}}]}

    monkeypatch.setattr(ai_assist, "post_json", fake_post)
    assert ai_assist.ask_model("gemini", "gemini-2.5-flash", "g-key", "find", [b"x"]) == '{"items": []}'
    url, headers, body = sent[-1]
    assert url.endswith("/models/gemini-2.5-flash:generateContent") and headers == {"x-goog-api-key": "g-key"}
    assert body["contents"][0]["parts"][1]["inline_data"]["mime_type"] == "image/jpeg"

    assert ai_assist.ask_model("openai", "gpt-4.1-mini", "o-key", "find", [b"x"]) == '{"items": []}'
    url, headers, body = sent[-1]
    assert url.endswith("/chat/completions") and headers == {"Authorization": "Bearer o-key"}
    assert body["response_format"]["json_schema"]["strict"] is True
    assert body["messages"][0]["content"][1]["image_url"]["url"].startswith("data:image/jpeg;base64,")
    ai_assist.ask_model("openai", "gpt-4.1-mini", "o-key")
    assert sent[-1][0].endswith("/models/gpt-4.1-mini") and sent[-1][2] is None

    import anthropic
    created = {}

    class FakeMessages:
        def create(self, **kwargs):
            created.update(kwargs)
            return SimpleNamespace(stop_reason="end_turn", content=[SimpleNamespace(type="text", text='{"items": []}')])

    class FakeClient:
        def __init__(self, **kwargs):
            created["client"] = kwargs
            self.beta = SimpleNamespace(messages=FakeMessages())

    monkeypatch.setattr(anthropic, "Anthropic", FakeClient)
    assert ai_assist.ask_model("claude", "claude-opus-5-5", "c-key", "find", [b"x"]) == '{"items": []}'
    assert created["client"]["api_key"] == "c-key" and created["model"] == "claude-opus-5-5"
    assert created["fallbacks"] == "default" and created["output_config"]["format"]["type"] == "json_schema"
    assert created["messages"][0]["content"][0]["type"] == "image"
    created.clear()
    ai_assist.ask_model("claude", "claude-haiku-5-5", "c-key", "find", [b"x"])
    assert "fallbacks" not in created and created["output_config"]["effort"] == "low"


def test_back_row_ai_estimate_is_separate_from_exact_counts(tmp_path, monkeypatch, workspace_database):  # noqa: F811
    accounts = Accounts(workspace_database)
    accounts.create("root-admin", INITIAL, "super_admin")
    accounts.create("legacy-admin", INITIAL)
    spaces = Workspaces(accounts)
    monkeypatch.setattr(web.State, "pipe", FakePipe())
    monkeypatch.setattr(web.State, "images_dir", tmp_path / "images")
    seen = {}

    def fake_ask(provider, model, key, prompt=None, crops=(), schema=ai_assist.JSON_SCHEMA):
        seen.update(prompt=prompt, images=len(crops), schema=schema)
        code = next(line.split(" | ")[0] for line in prompt.splitlines() if "| Cola |" in line)
        return json.dumps({"products": [{"code": code, "total_min": 1, "total_max": 9},     # min < old soni
                                        {"code": "P77", "total_min": 5, "total_max": 6}],   # yo'q kod
                           "other": [{"brand": "Flash", "name": "Flash Up 0.45L", "total_min": 1, "total_max": 2},
                                     {"brand": "", "name": "", "total_min": 3, "total_max": 3}]})

    monkeypatch.setattr(ai_assist, "ask_model", fake_ask)
    app = web.create_app(Config({"catalog": {"path": ":memory:"}}), accounts=accounts, workspaces=spaces)
    shelf = {"image": ("s.jpg", jpg(), "image/jpeg")}
    wanted = {"products": json.dumps([{"sku_id": "cola", "front": 3}, {"sku_id": "deleted", "front": 2}])}
    with TestClient(app) as root, TestClient(app) as admin:
        assert login(root, "root-admin").status_code == 200
        assert login(admin, "legacy-admin").status_code == 200
        assert admin.post("/api/products", headers=HEADERS, data={"name": "Cola", "brand": "A"},
                          files=[("files", ("s.jpg", jpg(), "image/jpeg"))]).status_code == 200
        analysis = admin.post("/api/analyze", headers=HEADERS, files=shelf).json()
        assert set(analysis["backrow"]) == {"depth", "products", "pieces", "unassigned"}   # rasm bo'yicha usul har doim
        assert admin.post("/api/analyze/backrow-ai", headers=HEADERS, data=wanted, files=shelf).status_code == 403
        root.put("/api/platform/ai", headers=HEADERS, json={"key": "AIzaSy-test-key-123456", "organizations": [1]})
        for bad in ("[1]", '[{"sku_id": "cola", "front": -1}]', '{"x": 1}', "nope"):
            assert admin.post("/api/analyze/backrow-ai", headers=HEADERS, data={"products": bad}, files=shelf).status_code == 400
        answer = admin.post("/api/analyze/backrow-ai", headers=HEADERS, data=wanted, files=shelf)
        assert answer.status_code == 200
        data = answer.json()
        assert data["products"] == [{"sku_id": "cola", "min": 3, "max": 9}]          # pastki chegara old sondan kam emas
        assert data["other"] == [{"brand": "Flash", "name": "Flash Up 0.45L", "min": 1, "max": 2}]
        assert seen["images"] == 1 and "total_min" in json.dumps(seen["schema"]) and "| 3" in seen["prompt"]
        assert admin.get("/api/ai/status").json()["used"] == 1
        assert root.post("/api/analyze/backrow-ai", headers=HEADERS, data=wanted, files=shelf).status_code == 403
