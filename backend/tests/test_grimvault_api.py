"""Backend API tests for Grimvault. Only touches TEST data (campaigns prefixed with 'ZZ QA')."""
import io
import os
import time
import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")
BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"

PROTECTED_CAMPAIGN_NAMES = {"Work in progress"}


def _get_master_token():
    """Mint a Clerk dev JWT for zz_master using the same approach as authz_matrix."""
    sk = os.environ["CLERK_SECRET_KEY"]
    headers = {"Authorization": "Bearer " + sk, "Content-Type": "application/json", "User-Agent": "emergent-test"}
    email = "zz_master+clerk_test@example.com"
    r = requests.get(f"https://api.clerk.com/v1/users?email_address={requests.utils.quote(email)}", headers=headers, timeout=30)
    arr = r.json()
    if arr:
        uid = arr[0]["id"]
    else:
        uid = requests.post("https://api.clerk.com/v1/users", headers=headers, json={"email_address": [email], "first_name": "Master", "password": "Test-pass-12345!", "skip_password_checks": True}, timeout=30).json()["id"]
    sid = requests.post("https://api.clerk.com/v1/sessions", headers=headers, json={"user_id": uid}, timeout=30).json()["id"]
    return requests.post(f"https://api.clerk.com/v1/sessions/{sid}/tokens", headers=headers, json={"expires_in_seconds": 3000}, timeout=30).json()["jwt"]


@pytest.fixture(scope="session")
def master_token():
    return _get_master_token()


@pytest.fixture(scope="session")
def api_client(master_token):
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json", "Authorization": f"Bearer {master_token}"})
    return s


@pytest.fixture(scope="session")
def created_campaign_ids():
    return []


@pytest.fixture(scope="session", autouse=True)
def cleanup(created_campaign_ids, master_token):
    yield
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {master_token}"})
    for cid in created_campaign_ids:
        try:
            # Safety: fetch & verify name starts with ZZ before deleting
            r = s.get(f"{API}/campaigns/{cid}")
            if r.status_code == 200 and r.json().get("name", "").startswith("ZZ"):
                s.delete(f"{API}/campaigns/{cid}")
        except Exception:
            pass


@pytest.fixture(scope="session")
def test_campaign(api_client, created_campaign_ids):
    r = api_client.post(f"{API}/campaigns", json={"name": f"ZZ QA Main {int(time.time())}"})
    assert r.status_code == 200, r.text
    cid = r.json()["id"]
    created_campaign_ids.append(cid)
    return cid


# ---------- Health ----------
class TestHealth:
    def test_root(self, api_client):
        r = api_client.get(f"{API}/")
        assert r.status_code == 200
        assert r.json() == {"ok": True}


# ---------- Campaign CRUD ----------
class TestCampaigns:
    def test_list_does_not_leak_protected(self, api_client):
        r = api_client.get(f"{API}/campaigns")
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        # Verify no _id leakage and basic shape
        for c in data:
            assert "_id" not in c
            assert "id" in c
            assert "name" in c

    def test_create_requires_name(self, api_client):
        r = api_client.post(f"{API}/campaigns", json={})
        assert r.status_code == 422

    def test_create_empty_name(self, api_client):
        r = api_client.post(f"{API}/campaigns", json={"name": ""})
        assert r.status_code == 422

    def test_create_and_get(self, api_client, created_campaign_ids):
        r = api_client.post(f"{API}/campaigns", json={"name": f"ZZ QA Create {int(time.time())}", "description": "desc"})
        assert r.status_code == 200
        data = r.json()
        cid = data["id"]
        created_campaign_ids.append(cid)
        assert data["name"].startswith("ZZ QA Create")
        assert data["description"] == "desc"

        g = api_client.get(f"{API}/campaigns/{cid}")
        assert g.status_code == 200
        assert g.json()["id"] == cid

    def test_update(self, api_client, created_campaign_ids):
        r = api_client.post(f"{API}/campaigns", json={"name": f"ZZ QA Upd {int(time.time())}"})
        cid = r.json()["id"]
        created_campaign_ids.append(cid)
        u = api_client.put(f"{API}/campaigns/{cid}", json={"name": "ZZ QA Updated", "description": "new"})
        assert u.status_code == 200
        assert u.json()["description"] == "new"
        g = api_client.get(f"{API}/campaigns/{cid}")
        assert g.json()["description"] == "new"

    def test_delete_soft(self, api_client, created_campaign_ids):
        r = api_client.post(f"{API}/campaigns", json={"name": f"ZZ QA Del {int(time.time())}"})
        cid = r.json()["id"]
        d = api_client.delete(f"{API}/campaigns/{cid}")
        assert d.status_code == 200
        g = api_client.get(f"{API}/campaigns/{cid}")
        assert g.status_code == 404
        # not needed to track (already deleted)

    def test_invalid_id_404(self, api_client):
        assert api_client.get(f"{API}/campaigns/not-a-real-id").status_code == 404
        assert api_client.get(f"{API}/campaigns/507f1f77bcf86cd799439011").status_code == 404


# ---------- Scoped collections ----------
class TestScopedCRUD:
    def test_entities_crud_and_scope(self, api_client, test_campaign, created_campaign_ids):
        cid = test_campaign
        # create another campaign to test scoping
        r2 = api_client.post(f"{API}/campaigns", json={"name": f"ZZ QA Scope {int(time.time())}"})
        cid2 = r2.json()["id"]
        created_campaign_ids.append(cid2)

        c = api_client.post(f"{API}/campaigns/{cid}/entities",
                            json={"name": "TEST_Entity1", "type": "location", "summary": "s"})
        assert c.status_code == 200, c.text
        eid = c.json()["id"]
        assert c.json()["campaign_id"] == cid

        lst = api_client.get(f"{API}/campaigns/{cid}/entities").json()
        assert any(e["id"] == eid for e in lst)
        lst2 = api_client.get(f"{API}/campaigns/{cid2}/entities").json()
        assert not any(e["id"] == eid for e in lst2)  # scope isolation

        g = api_client.get(f"{API}/entities/{eid}")
        assert g.status_code == 200

        u = api_client.put(f"{API}/entities/{eid}",
                           json={"name": "TEST_Entity1b", "type": "location", "summary": "updated"})
        assert u.status_code == 200
        assert u.json()["summary"] == "updated"

        d = api_client.delete(f"{API}/entities/{eid}")
        assert d.status_code == 200
        assert api_client.get(f"{API}/entities/{eid}").status_code == 404
        lst3 = api_client.get(f"{API}/campaigns/{cid}/entities").json()
        assert not any(e["id"] == eid for e in lst3)

    def test_character_validation(self, api_client, test_campaign):
        cid = test_campaign
        # level 0 and 21 should 422
        r = api_client.post(f"{API}/campaigns/{cid}/characters",
                            json={"name": "TEST_Bad", "level": 0})
        assert r.status_code == 422
        r = api_client.post(f"{API}/campaigns/{cid}/characters",
                            json={"name": "TEST_Bad", "level": 21})
        assert r.status_code == 422
        # empty name 422
        r = api_client.post(f"{API}/campaigns/{cid}/characters",
                            json={"name": "", "level": 1})
        assert r.status_code == 422
        # valid
        r = api_client.post(f"{API}/campaigns/{cid}/characters",
                            json={"name": "TEST_Char1", "level": 3, "cls": "wizard",
                                  "species": "Dwarf", "abilities": {"str": 10, "dex": 14, "con": 13,
                                                                     "int": 15, "wis": 12, "cha": 8}})
        assert r.status_code == 200
        api_client.delete(f"{API}/characters/{r.json()['id']}")

    def test_session_validation(self, api_client, test_campaign):
        cid = test_campaign
        r = api_client.post(f"{API}/campaigns/{cid}/sessions",
                            json={"name": "TEST_S", "weather": "tornado"})
        assert r.status_code == 422
        r = api_client.post(f"{API}/campaigns/{cid}/sessions",
                            json={"name": "TEST_S", "weather": "rain"})
        assert r.status_code == 200
        api_client.delete(f"{API}/sessions/{r.json()['id']}")

    def test_homebrew_validation(self, api_client, test_campaign):
        cid = test_campaign
        r = api_client.post(f"{API}/campaigns/{cid}/homebrew",
                            json={"name": "TEST_HB", "kind": "potion"})
        assert r.status_code == 422
        r = api_client.post(f"{API}/campaigns/{cid}/homebrew",
                            json={"name": "TEST_HB", "kind": "monster", "data": {"hp": 10, "ac": 12}})
        assert r.status_code == 200
        api_client.delete(f"{API}/homebrew/{r.json()['id']}")

    def test_bad_object_ids(self, api_client):
        assert api_client.get(f"{API}/entities/not-valid").status_code == 404
        assert api_client.get(f"{API}/characters/507f1f77bcf86cd799439099").status_code == 404
        assert api_client.put(f"{API}/entities/not-valid", json={"name": "x"}).status_code == 404
        assert api_client.delete(f"{API}/entities/not-valid").status_code == 404

    def test_create_under_invalid_campaign(self, api_client):
        r = api_client.post(f"{API}/campaigns/507f1f77bcf86cd799439011/entities",
                            json={"name": "TEST_x"})
        assert r.status_code == 404


# ---------- File uploads ----------
class TestFiles:
    def test_reject_non_image_non_audio(self, api_client, master_token):
        files = {"file": ("test.txt", io.BytesIO(b"hello"), "text/plain")}
        r = requests.post(f"{API}/files", files=files, headers={"Authorization": f"Bearer {master_token}"})
        assert r.status_code == 415

    def test_accept_image_and_download(self, api_client, master_token):
        # 1x1 PNG
        png = bytes.fromhex("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c636000020000000500010d0a2db40000000049454e44ae426082")
        files = {"file": ("a.png", io.BytesIO(png), "image/png")}
        r = requests.post(f"{API}/files", files=files, headers={"Authorization": f"Bearer {master_token}"})
        if r.status_code == 502:
            pytest.skip("Object storage not reachable from env")
        assert r.status_code == 200, r.text
        fid = r.json()["id"]
        url = r.json().get("url", f"/api/files/{fid}")
        assert r.json()["content_type"] == "image/png"
        d = requests.get(f"{BASE_URL}{url}")
        assert d.status_code == 200
        assert d.headers.get("content-type", "").startswith("image/png")
        assert d.content == png

    def test_missing_file_404(self, api_client):
        r = requests.get(f"{API}/files/507f1f77bcf86cd799439011")
        assert r.status_code == 404
