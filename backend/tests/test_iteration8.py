"""Iteration 8 tests: private pack authz, personal homebrew isolation, table-homebrew sharing, portal 404."""
import os
import time
import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/backend/.env")
load_dotenv("/app/frontend/.env")
BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"
SK = os.environ["CLERK_SECRET_KEY"]
OWNER_EMAIL = os.environ.get("OWNER_EMAIL", "mattiaregondi@gmail.com")
H = {"Authorization": "Bearer " + SK, "Content-Type": "application/json", "User-Agent": "emergent-test"}


def _clerk_token(email: str):
    r = requests.get(f"https://api.clerk.com/v1/users?email_address={requests.utils.quote(email)}", headers=H, timeout=30).json()
    uid = r[0]["id"] if r else requests.post("https://api.clerk.com/v1/users", headers=H, json={"email_address": [email], "first_name": email.split('+')[0], "password": "Test-pass-12345!", "skip_password_checks": True}, timeout=30).json()["id"]
    sid = requests.post("https://api.clerk.com/v1/sessions", headers=H, json={"user_id": uid}, timeout=30).json()["id"]
    return uid, requests.post(f"https://api.clerk.com/v1/sessions/{sid}/tokens", headers=H, json={"expires_in_seconds": 3000}, timeout=30).json()["jwt"]


@pytest.fixture(scope="module")
def tokens():
    ida, A = _clerk_token("zz_master+clerk_test@example.com")
    idb, B = _clerk_token("zz_player+clerk_test@example.com")
    idc, C = _clerk_token("zz_outsider+clerk_test@example.com")
    return {"A": A, "B": B, "C": C, "ida": ida, "idb": idb, "idc": idc}


def hdr(t):
    return {"Authorization": f"Bearer {t}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def zz_campaign(tokens):
    """Master creates a ZZ campaign, player joins."""
    r = requests.post(f"{API}/campaigns", headers=hdr(tokens["A"]), json={"name": f"ZZ Iter8 {int(time.time())}"}, timeout=30)
    assert r.status_code == 200, r.text
    camp = r.json()
    cid = camp["id"]
    code = camp["invite_code"]
    rj = requests.post(f"{API}/invites/{code}/join", headers=hdr(tokens["B"]), timeout=30)
    assert rj.status_code == 200, rj.text
    yield cid
    requests.delete(f"{API}/campaigns/{cid}", headers=hdr(tokens["A"]), timeout=30)


# ---------- Private pack authz ----------
class TestPrivatePack:
    def test_anon_401(self):
        r = requests.get(f"{API}/private/pack", timeout=30)
        assert r.status_code == 401

    def test_no_campaign_id_404(self, tokens):
        # zz_master is Pro-via-pro_until, not pro_forever, so no campaign => 404
        r = requests.get(f"{API}/private/pack", headers=hdr(tokens["A"]), timeout=30)
        assert r.status_code == 404

    def test_non_owner_campaign_404(self, tokens, zz_campaign):
        # Master of zz campaign is zz_master, owner_email not OWNER_EMAIL => 404
        r = requests.get(f"{API}/private/pack?campaign_id={zz_campaign}", headers=hdr(tokens["A"]), timeout=30)
        assert r.status_code == 404

    def test_non_member_404_or_403(self, tokens, zz_campaign):
        r = requests.get(f"{API}/private/pack?campaign_id={zz_campaign}", headers=hdr(tokens["C"]), timeout=30)
        assert r.status_code in (403, 404)

    def test_allow_path_with_temp_owner_email(self, tokens, zz_campaign):
        """Temporarily flip owner_email to OWNER_EMAIL; verify pack returns 200 for member, then restore."""
        from motor.motor_asyncio import AsyncIOMotorClient
        import asyncio
        mongo_url = os.environ["MONGO_URL"]
        db_name = os.environ["DB_NAME"]

        async def _flip(new_email):
            client = AsyncIOMotorClient(mongo_url)
            db = client[db_name]
            from bson import ObjectId
            doc = await db.campaigns.find_one({"_id": ObjectId(zz_campaign)})
            orig = doc.get("owner_email")
            await db.campaigns.update_one({"_id": ObjectId(zz_campaign)}, {"$set": {"owner_email": new_email}})
            client.close()
            return orig

        orig_email = asyncio.get_event_loop().run_until_complete(_flip(OWNER_EMAIL))
        try:
            # Player B is a member of the campaign; should now receive the pack
            r = requests.get(f"{API}/private/pack?campaign_id={zz_campaign}", headers=hdr(tokens["B"]), timeout=30)
            assert r.status_code == 200, r.text
            data = r.json()
            for key in ("spells", "monsters", "magic", "feats", "species", "backgrounds", "subs", "psion"):
                assert key in data, f"missing key {key}"
            # Non-member still blocked
            r2 = requests.get(f"{API}/private/pack?campaign_id={zz_campaign}", headers=hdr(tokens["C"]), timeout=30)
            assert r2.status_code in (403, 404)
        finally:
            asyncio.get_event_loop().run_until_complete(_flip(orig_email))


# ---------- Personal homebrew ----------
class TestPersonalHomebrew:
    def test_full_crud_and_isolation(self, tokens):
        # Create class
        payload = {"kind": "class", "name": "ZZ MyClass", "data": {"hd": "d8", "text": "stuff"}}
        r = requests.post(f"{API}/my/homebrew", headers=hdr(tokens["B"]), json=payload, timeout=30)
        assert r.status_code == 200, r.text
        hid = r.json()["id"]
        assert r.json()["kind"] == "class"
        assert r.json()["name"] == "ZZ MyClass"
        try:
            # LIST shows it for B
            r2 = requests.get(f"{API}/my/homebrew", headers=hdr(tokens["B"]), timeout=30)
            assert r2.status_code == 200
            assert any(e["id"] == hid for e in r2.json())
            # Other user cannot see
            r3 = requests.get(f"{API}/my/homebrew", headers=hdr(tokens["C"]), timeout=30)
            assert r3.status_code == 200
            assert not any(e["id"] == hid for e in r3.json())
            # Update by other user -> 404
            ru = requests.put(f"{API}/my/homebrew/{hid}", headers=hdr(tokens["C"]), json=payload, timeout=30)
            assert ru.status_code == 404
            # Delete by other user -> 404
            rd = requests.delete(f"{API}/my/homebrew/{hid}", headers=hdr(tokens["C"]), timeout=30)
            assert rd.status_code == 404
            # Update by owner works and ignores unknown fields
            payload2 = {"kind": "rule", "name": "ZZ MyRule", "data": {"text": "new body", "foobar": "ignored"}}
            ru2 = requests.put(f"{API}/my/homebrew/{hid}", headers=hdr(tokens["B"]), json=payload2, timeout=30)
            assert ru2.status_code == 200
            assert ru2.json()["kind"] == "rule"
            assert ru2.json()["name"] == "ZZ MyRule"
            assert "foobar" not in ru2.json()["data"]
            assert ru2.json()["data"]["text"] == "new body"
        finally:
            requests.delete(f"{API}/my/homebrew/{hid}", headers=hdr(tokens["B"]), timeout=30)
        # Re-delete returns 404
        rd2 = requests.delete(f"{API}/my/homebrew/{hid}", headers=hdr(tokens["B"]), timeout=30)
        assert rd2.status_code == 404


# ---------- Table homebrew (master's personal homebrew visible to campaign members) ----------
class TestTableHomebrew:
    def test_master_entries_shared_to_player_but_not_outsider(self, tokens, zz_campaign):
        # Master A creates personal homebrew
        p = {"kind": "class", "name": "ZZ MasterShared", "data": {"hd": "d10", "text": "x"}}
        r = requests.post(f"{API}/my/homebrew", headers=hdr(tokens["A"]), json=p, timeout=30)
        assert r.status_code == 200
        hid = r.json()["id"]
        # Player B's own personal homebrew (should NOT appear in table-homebrew)
        p2 = {"kind": "rule", "name": "ZZ PlayerPriv", "data": {"text": "priv"}}
        rb = requests.post(f"{API}/my/homebrew", headers=hdr(tokens["B"]), json=p2, timeout=30)
        assert rb.status_code == 200
        hid_b = rb.json()["id"]
        try:
            # Player can see master's table homebrew
            rp = requests.get(f"{API}/campaigns/{zz_campaign}/table-homebrew", headers=hdr(tokens["B"]), timeout=30)
            assert rp.status_code == 200, rp.text
            names = [e["name"] for e in rp.json()]
            assert "ZZ MasterShared" in names
            assert "ZZ PlayerPriv" not in names
            # Outsider gets 403/404
            ro = requests.get(f"{API}/campaigns/{zz_campaign}/table-homebrew", headers=hdr(tokens["C"]), timeout=30)
            assert ro.status_code in (403, 404)
        finally:
            requests.delete(f"{API}/my/homebrew/{hid}", headers=hdr(tokens["A"]), timeout=30)
            requests.delete(f"{API}/my/homebrew/{hid_b}", headers=hdr(tokens["B"]), timeout=30)


# ---------- Customer portal 404 for user without subscription ----------
class TestCustomerPortal:
    def test_portal_no_subscription_404(self, tokens):
        r = requests.post(f"{API}/payments/portal", headers=hdr(tokens["C"]), json={"origin_url": BASE_URL}, timeout=30)
        assert r.status_code == 404

    def test_portal_invalid_origin_422(self, tokens):
        r = requests.post(f"{API}/payments/portal", headers=hdr(tokens["C"]), json={"origin_url": "not-a-url"}, timeout=30)
        assert r.status_code == 422
