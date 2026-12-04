"""Iteration 4: investigator ruleset backend tests."""
import os
import time
import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")
BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"


def _mint_token(email: str) -> str:
    sk = os.environ["CLERK_SECRET_KEY"]
    H = {"Authorization": "Bearer " + sk, "Content-Type": "application/json", "User-Agent": "emergent-test"}
    r = requests.get(f"https://api.clerk.com/v1/users?email_address={requests.utils.quote(email)}", headers=H, timeout=30).json()
    uid = r[0]["id"] if r else requests.post("https://api.clerk.com/v1/users", headers=H, json={"email_address": [email], "first_name": email.split("+")[0].split("_")[-1].title(), "password": "Test-pass-12345!", "skip_password_checks": True}, timeout=30).json()["id"]
    sid = requests.post("https://api.clerk.com/v1/sessions", headers=H, json={"user_id": uid}, timeout=30).json()["id"]
    return requests.post(f"https://api.clerk.com/v1/sessions/{sid}/tokens", headers=H, json={"expires_in_seconds": 3000}, timeout=30).json()["jwt"]


@pytest.fixture(scope="module")
def master():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json", "Authorization": f"Bearer {_mint_token('zz_master+clerk_test@example.com')}"})
    return s


@pytest.fixture(scope="module")
def player():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json", "Authorization": f"Bearer {_mint_token('zz_player+clerk_test@example.com')}"})
    return s


@pytest.fixture(scope="module")
def created_ids():
    return []


@pytest.fixture(scope="module", autouse=True)
def cleanup(created_ids, master):
    yield
    for cid in created_ids:
        try:
            r = master.get(f"{API}/campaigns/{cid}")
            if r.status_code == 200 and r.json().get("name", "").startswith("ZZ"):
                master.delete(f"{API}/campaigns/{cid}")
        except Exception:
            pass


class TestRuleset:
    def test_create_dnd2024_default(self, master, created_ids):
        r = master.post(f"{API}/campaigns", json={"name": f"ZZ RS Default {int(time.time())}"})
        assert r.status_code == 200
        cid = r.json()["id"]
        created_ids.append(cid)
        assert r.json()["ruleset"] == "dnd2024"
        g = master.get(f"{API}/campaigns/{cid}")
        assert g.json()["ruleset"] == "dnd2024"

    def test_create_investigator(self, master, created_ids):
        r = master.post(f"{API}/campaigns", json={"name": f"ZZ RS Inv {int(time.time())}", "ruleset": "investigator"})
        assert r.status_code == 200
        cid = r.json()["id"]
        created_ids.append(cid)
        assert r.json()["ruleset"] == "investigator"
        assert master.get(f"{API}/campaigns/{cid}").json()["ruleset"] == "investigator"

    def test_change_ruleset_when_empty(self, master, created_ids):
        r = master.post(f"{API}/campaigns", json={"name": f"ZZ RS Change {int(time.time())}", "ruleset": "dnd2024"})
        cid = r.json()["id"]
        created_ids.append(cid)
        body = {**r.json(), "ruleset": "investigator"}
        # Remove read-only extras
        for k in ("id", "role", "members", "owner_id", "owner_name", "created_at", "invite_code"):
            body.pop(k, None)
        u = master.put(f"{API}/campaigns/{cid}", json=body)
        assert u.status_code == 200, u.text
        assert u.json()["ruleset"] == "investigator"

    def test_change_ruleset_locked_with_characters(self, master, created_ids):
        r = master.post(f"{API}/campaigns", json={"name": f"ZZ RS Lock {int(time.time())}"})
        cid = r.json()["id"]
        created_ids.append(cid)
        c = master.post(f"{API}/campaigns/{cid}/characters", json={"name": "TEST_Char", "level": 1})
        assert c.status_code == 200
        u = master.put(f"{API}/campaigns/{cid}", json={"name": "ZZ RS Lock2", "ruleset": "investigator"})
        assert u.status_code == 409

    def test_name_update_still_works_when_ruleset_unchanged(self, master, created_ids):
        r = master.post(f"{API}/campaigns", json={"name": f"ZZ RS Namechg {int(time.time())}", "ruleset": "investigator"})
        cid = r.json()["id"]
        created_ids.append(cid)
        c = master.post(f"{API}/campaigns/{cid}/characters", json={"name": "TEST_Keep", "level": 1})
        assert c.status_code == 200
        # Ruleset same as current - should not 409 even with characters
        u = master.put(f"{API}/campaigns/{cid}", json={"name": "ZZ RS Namechg2", "ruleset": "investigator", "description": "new"})
        assert u.status_code == 200
        assert u.json()["name"] == "ZZ RS Namechg2"
        assert u.json()["description"] == "new"
        # Omitting ruleset entirely also fine
        u2 = master.put(f"{API}/campaigns/{cid}", json={"name": "ZZ RS Namechg3"})
        assert u2.status_code == 200
        assert u2.json()["name"] == "ZZ RS Namechg3"
        assert u2.json()["ruleset"] == "investigator"

    def test_player_cannot_change_ruleset(self, master, player, created_ids):
        # Create fresh campaign and get player to join
        r = master.post(f"{API}/campaigns", json={"name": f"ZZ RS Player {int(time.time())}"})
        cid = r.json()["id"]
        created_ids.append(cid)
        code = r.json()["invite_code"]
        j = player.post(f"{API}/invites/{code}/join")
        assert j.status_code in (200, 201), j.text
        # Player tries to change ruleset
        u = player.put(f"{API}/campaigns/{cid}", json={"name": "ZZ RS Hacked", "ruleset": "investigator"})
        assert u.status_code == 403
