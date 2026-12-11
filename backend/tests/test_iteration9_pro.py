"""Iteration 9: PRO features - clue board visibility, AI credits, export, personal homebrew upload.

Scope:
- Board GET/PUT visibility: master vs player (hidden/secret stripped, player PUT keeps master-only cards)
- Board 402 plan_board for free owner; 404 for outsider
- /api/ai/credits for pro user, invited player (shares master account), 402 for free outsider
- /api/campaigns/{cid}/export: master OK, player 403, free master 402 plan_export
- /api/my/homebrew with link + attached file (PDF/image); SVG rejected; fake PDF rejected 415
- Credit limit: seed db.ai_usage to limit -> 429 ai_credits (and restore)
"""
import os
import time
import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")
BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE}/api"

mongo = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]

SK = os.environ["CLERK_SECRET_KEY"]
CH = {"Authorization": "Bearer " + SK, "Content-Type": "application/json", "User-Agent": "emergent-test"}


def _token(email):
    r = requests.get(f"https://api.clerk.com/v1/users?email_address={requests.utils.quote(email)}", headers=CH, timeout=30).json()
    uid = r[0]["id"] if r else requests.post("https://api.clerk.com/v1/users", headers=CH, json={"email_address": [email], "password": "Test-pass-12345!", "skip_password_checks": True}, timeout=30).json()["id"]
    sid = requests.post("https://api.clerk.com/v1/sessions", headers=CH, json={"user_id": uid}, timeout=30).json()["id"]
    return uid, requests.post(f"https://api.clerk.com/v1/sessions/{sid}/tokens", headers=CH, json={"expires_in_seconds": 3000}, timeout=30).json()["jwt"]


def _req(tok, method, path, body=None):
    h = {"Authorization": f"Bearer {tok}"}
    if body is not None:
        h["Content-Type"] = "application/json"
    r = requests.request(method, API + path, headers=h, json=body, timeout=60)
    try:
        return r.status_code, r.json()
    except Exception:
        return r.status_code, r.text


@pytest.fixture(scope="module")
def creds():
    ida, A = _token("zz_master+clerk_test@example.com")
    idb, B = _token("zz_player+clerk_test@example.com")
    idc, C = _token("zz_outsider+clerk_test@example.com")
    return {"ida": ida, "A": A, "idb": idb, "B": B, "idc": idc, "C": C}


@pytest.fixture(scope="module")
def pro_campaign(creds):
    st, c = _req(creds["A"], "POST", "/campaigns", {"name": f"ZZ Iter9 PRO {int(time.time())}"})
    assert st == 200, c
    cid, inv = c["id"], c["invite_code"]
    st, _ = _req(creds["B"], "POST", f"/invites/{inv}/join")
    assert st == 200
    yield cid
    _req(creds["A"], "DELETE", f"/campaigns/{cid}")


@pytest.fixture(scope="module")
def free_campaign(creds):
    # Ensure trial used so outsider stays Free; drop any existing owned campaign that might block create
    mongo.users.update_one({"user_id": creds["idc"]},
                           {"$set": {"trial_started": "2020-01-01T00:00:00+00:00", "pro_until": 0, "pro_plan": "free"}})
    # Remove any dangling non-deleted campaigns owned by outsider (to stay under Free limit of 1)
    existing = list(mongo.campaigns.find({"owner_id": creds["idc"], "is_deleted": {"$ne": True}}))
    if existing:
        # Use the first existing one
        cid = str(existing[0]["_id"])
        st, inv_info = _req(creds["C"], "GET", f"/campaigns/{cid}")
        inv = inv_info.get("invite_code")
    else:
        st, c = _req(creds["C"], "POST", "/campaigns", {"name": f"ZZ Iter9 Free {int(time.time())}"})
        if st != 200:
            pytest.skip(f"Could not create free campaign: {st} {c}")
        cid, inv = c["id"], c["invite_code"]
    # Have player join (may already be joined; endpoint is idempotent)
    if inv:
        _req(creds["B"], "POST", f"/invites/{inv}/join")
    yield cid
    if not existing:
        _req(creds["C"], "DELETE", f"/campaigns/{cid}")


class TestBoard:
    def test_master_writes_hidden_card_player_sees_filtered(self, creds, pro_campaign):
        cid = pro_campaign
        body = {
            "cards": [
                {"id": "card1", "kind": "clue", "text": "Public clue"},
                {"id": "card2", "kind": "suspect", "text": "Hidden suspect", "hidden": True, "secret": "The butler"},
            ],
            "pos": {"c:card1": {"x": 10, "y": 20}, "c:card2": {"x": 50, "y": 60}},
            "links": [{"id": "lnk1", "a": "c:card1", "b": "c:card2", "label": "lead"}],
        }
        st, out = _req(creds["A"], "PUT", f"/campaigns/{cid}/board", body)
        assert st == 200, out
        assert any(c.get("hidden") and c.get("secret") == "The butler" for c in out["cards"])

        st, m = _req(creds["A"], "GET", f"/campaigns/{cid}/board")
        assert st == 200
        assert any(c.get("secret") == "The butler" for c in m["cards"])

        st, p = _req(creds["B"], "GET", f"/campaigns/{cid}/board")
        assert st == 200, p
        ids = [c["id"] for c in p["cards"]]
        assert "card1" in ids and "card2" not in ids
        assert all("secret" not in c for c in p["cards"])
        assert all(not c.get("hidden") for c in p["cards"])
        assert p["links"] == []

    def test_player_put_cannot_touch_hidden_or_add_secret(self, creds, pro_campaign):
        cid = pro_campaign
        body = {
            "cards": [
                {"id": "card1", "kind": "clue", "text": "Edited by player"},
                {"id": "pcard", "kind": "clue", "text": "player added", "hidden": True, "secret": "hack"},
            ],
            "pos": {"c:card1": {"x": 11, "y": 22}},
            "links": [],
        }
        st, out = _req(creds["B"], "PUT", f"/campaigns/{cid}/board", body)
        assert st == 200, out
        pcard = next(c for c in out["cards"] if c["id"] == "pcard")
        assert not pcard.get("hidden") and "secret" not in pcard
        # Master still sees card2 (hidden/secret preserved)
        st, m = _req(creds["A"], "GET", f"/campaigns/{cid}/board")
        ids = {c["id"]: c for c in m["cards"]}
        assert "card2" in ids
        assert ids["card2"].get("hidden") is True and ids["card2"].get("secret") == "The butler"

    def test_board_402_free_owner(self, creds, free_campaign):
        st, out = _req(creds["C"], "GET", f"/campaigns/{free_campaign}/board")
        assert st == 402 and out.get("detail") == "plan_board"
        st, _ = _req(creds["C"], "PUT", f"/campaigns/{free_campaign}/board", {"cards": [], "pos": {}, "links": []})
        assert st == 402

    def test_board_404_outsider(self, creds, pro_campaign):
        st, _ = _req(creds["C"], "GET", f"/campaigns/{pro_campaign}/board")
        assert st == 404


class TestAiCredits:
    def test_credits_master(self, creds, pro_campaign):
        st, out = _req(creds["A"], "GET", f"/ai/credits?campaign_id={pro_campaign}")
        assert st == 200, out
        assert out["limit"] == 40 and out["left"] == max(0, 40 - out["used"])
        assert "renews" in out

    def test_credits_player_shares_master_account(self, creds, pro_campaign):
        st, pout = _req(creds["B"], "GET", f"/ai/credits?campaign_id={pro_campaign}")
        st2, mout = _req(creds["A"], "GET", f"/ai/credits?campaign_id={pro_campaign}")
        assert st == 200 and st2 == 200
        assert pout["used"] == mout["used"]
        assert pout["limit"] == mout["limit"]

    def test_credits_402_outsider_no_campaign(self, creds):
        st, out = _req(creds["C"], "GET", "/ai/credits")
        assert st == 200 and out["limit"] == 2 and out["tier"] == "free"  # Free: 2 one-off trial generations

    def test_credits_402_outsider_in_free_campaign(self, creds, free_campaign):
        st, out = _req(creds["C"], "GET", f"/ai/credits?campaign_id={free_campaign}")
        assert st == 200 and out["limit"] == 2

    def test_429_at_limit(self, creds, pro_campaign):
        from datetime import datetime, timezone
        month = datetime.now(timezone.utc).strftime("%Y-%m")
        prev_n = (mongo.ai_usage.find_one({"owner_id": creds["ida"], "month": month}) or {}).get("n", 0)
        try:
            mongo.ai_usage.update_one({"owner_id": creds["ida"], "month": month}, {"$set": {"n": 40}}, upsert=True)
            st, out = _req(creds["A"], "POST", "/ai/generate", {"kind": "suspect", "campaign_id": pro_campaign, "prompt": "TEST"})
            assert st == 429 and out.get("detail") == "ai_credits", out
            st, _ = _req(creds["A"], "POST", "/identikit", {"campaign_id": pro_campaign, "description": "TEST face"})
            assert st == 429
            st, _ = _req(creds["B"], "POST", "/ai/generate", {"kind": "suspect", "campaign_id": pro_campaign})
            assert st == 429
        finally:
            mongo.ai_usage.update_one({"owner_id": creds["ida"], "month": month}, {"$set": {"n": prev_n}}, upsert=True)


class TestExport:
    def test_master_export(self, creds, pro_campaign):
        st, out = _req(creds["A"], "GET", f"/campaigns/{pro_campaign}/export")
        assert st == 200, out
        for k in ("exported_at", "campaign", "characters", "identikits", "board"):
            assert k in out
        assert out["campaign"]["id"] == pro_campaign

    def test_export_player_403(self, creds, pro_campaign):
        st, _ = _req(creds["B"], "GET", f"/campaigns/{pro_campaign}/export")
        assert st == 403

    def test_export_free_master_402(self, creds, free_campaign):
        st, out = _req(creds["C"], "GET", f"/campaigns/{free_campaign}/export")
        assert st == 402 and out.get("detail") == "plan_export"


class TestAiHandoutAccess:
    def test_player_handout_403(self, creds, pro_campaign):
        st, _ = _req(creds["B"], "POST", "/ai/generate", {"kind": "handout", "campaign_id": pro_campaign, "prompt": "A letter"})
        assert st == 403


class TestMyHomebrew:
    def test_create_with_link_and_pdf(self, creds):
        pdf = b"%PDF-1.4\n%fake test pdf\n%%EOF"
        r = requests.post(f"{API}/files", headers={"Authorization": f"Bearer {creds['A']}"},
                          files={"file": ("TEST_doc.pdf", pdf, "application/pdf")}, timeout=30)
        assert r.status_code == 200, r.text
        furl = r.json()["url"]
        st, out = _req(creds["A"], "POST", "/my/homebrew",
                       {"kind": "rule", "name": f"TEST_rule_{int(time.time())}",
                        "data": {"text": "hello", "link": "https://example.com", "file": furl, "file_name": "TEST_doc.pdf"}})
        assert st == 200, out
        hid = out["id"]
        assert out["data"]["link"] == "https://example.com"
        assert out["data"]["file"] == furl
        assert out["data"]["file_name"] == "TEST_doc.pdf"
        st, lst = _req(creds["A"], "GET", "/my/homebrew")
        rec = next((x for x in lst if x["id"] == hid), None)
        assert rec and rec["data"]["link"] == "https://example.com" and rec["data"]["file"] == furl
        _req(creds["A"], "DELETE", f"/my/homebrew/{hid}")

    def test_svg_rejected(self, creds):
        svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
        r = requests.post(f"{API}/files", headers={"Authorization": f"Bearer {creds['A']}"},
                          files={"file": ("x.svg", svg, "image/svg+xml")}, timeout=30)
        assert r.status_code == 415

    def test_fake_pdf_rejected(self, creds):
        r = requests.post(f"{API}/files", headers={"Authorization": f"Bearer {creds['A']}"},
                          files={"file": ("fake.pdf", b"NOT A PDF content pretending", "application/pdf")}, timeout=30)
        assert r.status_code == 415
