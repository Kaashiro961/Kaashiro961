"""Hunter's Mark backend coverage: /sessions/{sid}/ward accepts mark:true and persists it."""
import os
import time

import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")
BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"


def _clerk_token(email: str):
    sk = os.environ["CLERK_SECRET_KEY"]
    h = {"Authorization": "Bearer " + sk, "Content-Type": "application/json", "User-Agent": "emergent-test"}
    r = requests.get(f"https://api.clerk.com/v1/users?email_address={requests.utils.quote(email)}", headers=h, timeout=30).json()
    if r:
        uid = r[0]["id"]
    else:
        uid = requests.post("https://api.clerk.com/v1/users", headers=h, json={
            "email_address": [email], "first_name": email.split("+")[0].split("_")[1].title(),
            "password": "Test-pass-12345!", "skip_password_checks": True}, timeout=30).json()["id"]
    sid = requests.post("https://api.clerk.com/v1/sessions", headers=h, json={"user_id": uid}, timeout=30).json()["id"]
    jwt = requests.post(f"https://api.clerk.com/v1/sessions/{sid}/tokens", headers=h,
                        json={"expires_in_seconds": 3000}, timeout=30).json()["jwt"]
    return uid, jwt


def _call(tok, method, path, body=None):
    r = requests.request(method, API + path,
                         headers={"Authorization": f"Bearer {tok}"} if tok else {},
                         json=body, timeout=30)
    try:
        return r.status_code, r.json()
    except Exception:
        return r.status_code, None


@pytest.fixture(scope="module")
def creds():
    ida, A = _clerk_token("zz_master+clerk_test@example.com")
    idb, B = _clerk_token("zz_player+clerk_test@example.com")
    return {"ida": ida, "A": A, "idb": idb, "B": B}


@pytest.fixture(scope="module")
def scene(creds):
    A, B = creds["A"], creds["B"]
    st, camp = _call(A, "POST", "/campaigns", {"name": f"ZZ HM {int(time.time())}"})
    assert st == 200, camp
    cid = camp["id"]
    _call(B, "POST", f"/invites/{camp['invite_code']}/join")
    _, pc = _call(B, "POST", f"/campaigns/{cid}/characters", {"name": "TEST_Ranger"})
    pcid = pc["id"]
    tokens = [
        {"id": "trang", "name": "Ranger", "kind": "character", "ref": pcid, "x": 50, "y": 50, "size": 1, "speed": 6, "vision": 12},
        {"id": "tgobl", "name": "Goblin", "kind": "monster", "ref": "goblin", "x": 100, "y": 100, "size": 1, "hp": 7, "hp_max": 7},
    ]
    st, s = _call(A, "POST", f"/campaigns/{cid}/sessions", {
        "name": "HMArena", "map": {"grid": 50, "cols": 20, "rows": 20},
        "tokens": tokens,
    })
    assert st == 200, s
    yield {"cid": cid, "sid": s["id"], "pcid": pcid}
    _call(A, "DELETE", f"/campaigns/{cid}")


class TestWardMark:
    def test_player_can_mark_monster(self, scene, creds):
        """Player posts ward with mark:true: 200, stored in inbox.wards with mark field preserved."""
        sid = scene["sid"]
        wid = f"hm{int(time.time() * 1000) % 100000000}"
        st, body = _call(creds["B"], "POST", f"/sessions/{sid}/ward", {
            "id": wid, "token_id": "tgobl", "spell": "Hunter's Mark",
            "by": "trang", "types": [], "conc": True, "mark": True,
        })
        assert st == 200, body
        assert body["mark"] is True
        assert body["conc"] is True
        assert body["token_id"] == "tgobl"
        assert body["by"] == "trang"
        # Master GET: inbox.wards.<wid>.mark == True
        st, m = _call(creds["A"], "GET", f"/sessions/{sid}")
        assert st == 200
        inbox_w = (m.get("inbox") or {}).get("wards") or {}
        assert wid in inbox_w, f"ward {wid} not in inbox {list(inbox_w)}"
        assert inbox_w[wid]["mark"] is True
        assert inbox_w[wid]["spell"] == "Hunter's Mark"

    def test_ward_without_mark_defaults_false(self, scene, creds):
        """A normal resistance ward (no mark field sent) stores mark=False."""
        sid = scene["sid"]
        wid = f"wd{int(time.time() * 1000) % 100000000}"
        st, body = _call(creds["A"], "POST", f"/sessions/{sid}/ward", {
            "id": wid, "token_id": "trang", "spell": "Stoneskin",
            "by": "trang", "types": ["slashing"], "conc": True,
        })
        assert st == 200, body
        assert body["mark"] is False

    def test_ward_mark_on_missing_token_404(self, scene, creds):
        sid = scene["sid"]
        st, _ = _call(creds["B"], "POST", f"/sessions/{sid}/ward", {
            "id": "nope1", "token_id": "ghost", "spell": "Hunter's Mark",
            "by": "trang", "types": [], "conc": True, "mark": True,
        })
        assert st == 404

    def test_unauthenticated_401(self, scene):
        sid = scene["sid"]
        r = requests.post(f"{API}/sessions/{sid}/ward", json={
            "id": "x", "token_id": "tgobl", "spell": "Hunter's Mark",
            "by": "trang", "types": [], "conc": True, "mark": True,
        }, timeout=30)
        assert r.status_code in (401, 403)
