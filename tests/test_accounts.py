from pathlib import Path
import sys

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from rasta_backend.accounts import Accounts, SESSION_COOKIE
from rasta_backend.app import create_app

HEADERS = {"X-Rasta-Request": "1"}
INITIAL = "initial-test-password"
UPDATED = "updated-test-password"


def login(client, username, password=INITIAL):
    return client.post("/api/session/login", headers=HEADERS,
                       json={"username": username, "password": password})


def test_super_admin_manages_admins_and_revokes_sessions(tmp_path):
    store = Accounts(tmp_path / "accounts.sqlite3")
    root = store.create("superadmin", INITIAL, "super_admin")
    app = create_app(accounts=store)
    with TestClient(app) as supervisor, TestClient(app) as employee:
        assert employee.get("/api/products").status_code == 401
        assert employee.post("/api/session/login", json={"username": "superadmin", "password": INITIAL}).status_code == 403
        response = login(supervisor, "superadmin")
        assert response.status_code == 200 and response.json()["user"]["role"] == "super_admin"
        assert SESSION_COOKIE in response.cookies and "HttpOnly" in response.headers["set-cookie"]
        response = supervisor.post("/api/team", headers=HEADERS, json={"username": "operator", "password": INITIAL})
        assert response.status_code == 201
        admin_id = response.json()["id"]
        assert login(employee, "operator").status_code == 200
        assert employee.get("/api/team").status_code == 403
        assert employee.post("/api/team", headers=HEADERS, json={"username": "blocked", "password": INITIAL}).status_code == 403
        assert supervisor.patch(f"/api/team/{root['id']}", headers=HEADERS, json={"active": False}).status_code == 404
        assert supervisor.patch(f"/api/team/{admin_id}", headers=HEADERS, json={"active": False}).status_code == 200
        assert employee.get("/api/session").json()["user"] is None
        assert login(employee, "operator").status_code == 401
        assert supervisor.patch(f"/api/team/{admin_id}", headers=HEADERS,
                                json={"active": True, "password": UPDATED}).status_code == 200
        assert login(employee, "operator", UPDATED).status_code == 200
        assert employee.post("/api/session/password", headers=HEADERS,
                             json={"current": UPDATED, "password": INITIAL}).status_code == 200
        assert employee.get("/api/session").json()["user"] is None
        assert login(employee, "operator").status_code == 200
        token = employee.cookies.get(SESSION_COOKIE)
        assert employee.post("/api/session/logout", headers=HEADERS).status_code == 200
        assert store.session(token) is None
    assert len(Accounts(tmp_path / "accounts.sqlite3").list()) == 2


def test_login_limits_count_failures_not_successes(tmp_path, monkeypatch):
    import rasta_backend.accounts as accounts_module
    monkeypatch.setattr(accounts_module, "CLIENT_LOGIN_LIMIT", 3)
    monkeypatch.setattr(accounts_module, "LOGIN_LIMIT", 2)
    monkeypatch.setattr(accounts_module, "ACCOUNT_LOGIN_LIMIT", 3)
    store = Accounts(tmp_path / "accounts.sqlite3")
    store.create("operator", INITIAL)
    store.create("cashier", INITIAL)

    # Bir IP (ofis NAT / proksi) ortidagi muvaffaqiyatli kirishlar IP limitini yemaydi.
    for _ in range(5):
        token, limited = store.login("operator", INITIAL, "10.0.0.1")
        assert token and not limited

    # IP+login: 2 xato urinishdan keyin shu IP'dan shu login bloklanadi...
    assert store.login("operator", "wrong-password-1", "10.0.0.1") == (None, False)
    assert store.login("operator", "wrong-password-2", "10.0.0.1") == (None, False)
    assert store.login("operator", INITIAL, "10.0.0.1") == (None, True)
    # ...lekin o'sha IP'dagi boshqa xodim kira oladi.
    token, limited = store.login("cashier", INITIAL, "10.0.0.1")
    assert token and not limited

    # Login bo'yicha umumiy limit: IP almashtirib terish ham cheklanadi.
    assert store.login("operator", "wrong-password-3", "10.0.0.2") == (None, False)
    assert store.login("operator", INITIAL, "10.0.0.3") == (None, True)


def test_session_cookie_is_secure_when_configured(tmp_path):
    store = Accounts(tmp_path / "accounts.sqlite3")
    store.create("operator", INITIAL)
    with TestClient(create_app(accounts=store, secure_cookies=True)) as client:
        response = login(client, "operator")
        assert response.status_code == 200
        assert "secure" in response.headers["set-cookie"].lower()
        assert "Strict-Transport-Security" in client.get("/api/session").headers
    with TestClient(create_app(accounts=store), base_url="https://rasta.test") as client:
        assert "secure" in login(client, "operator").headers["set-cookie"].lower()
