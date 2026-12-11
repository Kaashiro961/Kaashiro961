"""Plans / payments / acts tests (iteration 7).
Only touches TEST data (campaigns prefixed with 'ZZ'). Does NOT delete seeded zz_master campaigns.
"""
import os
import time
import pytest
import requests
from bson import ObjectId
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"
MONGO = MongoClient(os.environ["MONGO_URL"])
DB = MONGO[os.environ["DB_NAME"]]


def _clerk_jwt(email: str) -> tuple[str, str]:
    sk = os.environ["CLERK_SECRET_KEY"]
    h = {"Authorization": "Bearer " + sk, "Content-Type": "application/json", "User-Agent": "emergent-test"}
    r = requests.get(f"https://api.clerk.com/v1/users?email_address={requests.utils.quote(email)}", headers=h, timeout=30).json()
    if r:
        uid = r[0]["id"]
    else:
        uid = requests.post("https://api.clerk.com/v1/users", headers=h, json={"email_address": [email], "first_name": email.split("+")[0].split("_")[1].title(), "password": "Test-pass-12345!", "skip_password_checks": True}, timeout=30).json()["id"]
    sid = requests.post("https://api.clerk.com/v1/sessions", headers=h, json={"user_id": uid}, timeout=30).json()["id"]
    jwt = requests.post(f"https://api.clerk.com/v1/sessions/{sid}/tokens", headers=h, json={"expires_in_seconds": 3000}, timeout=30).json()["jwt"]
    return uid, jwt


@pytest.fixture(scope="module")
def tokens():
    out = {}
    for label, email in [("master", "zz_master+clerk_test@example.com"),
                         ("player", "zz_player+clerk_test@example.com"),
                         ("outsider", "zz_outsider+clerk_test@example.com")]:
        uid, jwt = _clerk_jwt(email)
        out[label] = {"uid": uid, "jwt": jwt, "email": email}
    return out


def _h(jwt):
    return {"Authorization": f"Bearer {jwt}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def created(tokens):
    """Track ZZ-prefixed campaign ids we create across the module; cleanup at end."""
    tracked: list[tuple[str, str]] = []  # (jwt, cid)
    yield tracked
    for jwt, cid in tracked:
        try:
            # Safety: verify ZZ prefix
            r = requests.get(f"{API}/campaigns/{cid}", headers=_h(jwt), timeout=15)
            if r.status_code == 200 and r.json().get("name", "").startswith("ZZ"):
                requests.delete(f"{API}/campaigns/{cid}", headers=_h(jwt), timeout=15)
        except Exception:
            pass


# ---------- /api/me shape ----------
class TestMe:
    def test_me_shape_master(self, tokens):
        r = requests.get(f"{API}/me", headers=_h(tokens["master"]["jwt"]), timeout=15)
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ("pro", "pro_forever", "pro_until", "pro_cancelled"):
            assert k in d, f"missing {k}: {d}"
        assert d["pro"] is True, f"zz_master should be Pro: {d}"

    def test_me_shape_player_free(self, tokens):
        r = requests.get(f"{API}/me", headers=_h(tokens["player"]["jwt"]), timeout=15)
        d = r.json()
        for k in ("pro", "pro_forever", "pro_until", "pro_cancelled"):
            assert k in d
        assert d["pro"] is False, f"zz_player should be Free: {d}"
        assert d["pro_forever"] is False


# ---------- Free plan limits ----------
class TestPlanLimits:
    def _cleanup_outsider_campaigns(self, tokens):
        """Make sure the free outsider has 0 owned ZZ campaigns before test."""
        jwt = tokens["outsider"]["jwt"]
        r = requests.get(f"{API}/campaigns", headers=_h(jwt), timeout=15)
        for c in r.json() if r.status_code == 200 else []:
            if c.get("role") == "master" and c.get("name", "").startswith("ZZ"):
                requests.delete(f"{API}/campaigns/{c['id']}", headers=_h(jwt), timeout=15)

    def test_free_user_second_campaign_402(self, tokens, created):
        self._cleanup_outsider_campaigns(tokens)
        jwt = tokens["outsider"]["jwt"]
        # First campaign: should succeed
        r1 = requests.post(f"{API}/campaigns", headers=_h(jwt), json={"name": "ZZ Free One"}, timeout=15)
        assert r1.status_code == 200, r1.text
        cid1 = r1.json()["id"]
        created.append((jwt, cid1))
        # Second: 402 plan_campaigns
        r2 = requests.post(f"{API}/campaigns", headers=_h(jwt), json={"name": "ZZ Free Two"}, timeout=15)
        assert r2.status_code == 402, r2.text
        assert r2.json().get("detail") == "plan_campaigns"

    def test_pro_user_can_create_many(self, tokens, created):
        jwt = tokens["master"]["jwt"]
        for i in range(2):
            r = requests.post(f"{API}/campaigns", headers=_h(jwt), json={"name": f"ZZ Pro Many {int(time.time())}_{i}"}, timeout=15)
            assert r.status_code == 200, r.text
            created.append((jwt, r.json()["id"]))

    def test_plan_players_limit(self, tokens, created):
        """Free master campaign: fill members to 4 via direct Mongo insert, then zz_player join -> 402."""
        self._cleanup_outsider_campaigns(tokens)
        jwt_out = tokens["outsider"]["jwt"]
        r = requests.post(f"{API}/campaigns", headers=_h(jwt_out), json={"name": "ZZ Free Members"}, timeout=15)
        assert r.status_code == 200, r.text
        cid = r.json()["id"]
        created.append((jwt_out, cid))
        # Fetch the real invite code from master view
        rr = requests.get(f"{API}/campaigns/{cid}", headers=_h(jwt_out), timeout=15)
        code = rr.json()["invite_code"]
        # Pad to 4 fake ZZ members directly in DB
        fake = [{"user_id": f"ZZ_fake_{i}", "name": f"ZZ Fake {i}", "email": f"zz_fake_{i}@example.com", "joined_at": "2026-01-01T00:00:00+00:00"} for i in range(4)]
        DB.campaigns.update_one({"_id": ObjectId(cid)}, {"$set": {"members": fake}})
        # zz_player tries to join -> should 402 plan_players
        jr = requests.post(f"{API}/invites/{code}/join", headers=_h(tokens["player"]["jwt"]), timeout=15)
        assert jr.status_code == 402, jr.text
        assert jr.json().get("detail") == "plan_players"

    def test_pro_master_players_unlimited_join(self, tokens, created):
        """Pro master (zz_master) campaign with >=4 fake members still accepts zz_player."""
        jwt_m = tokens["master"]["jwt"]
        r = requests.post(f"{API}/campaigns", headers=_h(jwt_m), json={"name": "ZZ Pro Members"}, timeout=15)
        cid = r.json()["id"]
        created.append((jwt_m, cid))
        code = requests.get(f"{API}/campaigns/{cid}", headers=_h(jwt_m), timeout=15).json()["invite_code"]
        fake = [{"user_id": f"ZZ_fake_pm_{i}", "name": f"ZZ Fake {i}", "email": "x@x", "joined_at": "2026-01-01T00:00:00+00:00"} for i in range(5)]
        DB.campaigns.update_one({"_id": ObjectId(cid)}, {"$set": {"members": fake}})
        jr = requests.post(f"{API}/invites/{code}/join", headers=_h(tokens["player"]["jwt"]), timeout=15)
        assert jr.status_code == 200, jr.text


# ---------- /sessions/{sid}/rtc plan_call ----------
class TestRtcPlan:
    def test_rtc_free_owner_402(self, tokens, created):
        jwt_out = tokens["outsider"]["jwt"]
        # Need a session under a free-owner campaign
        rc = requests.post(f"{API}/campaigns", headers=_h(jwt_out), json={"name": f"ZZ Free RTC {int(time.time())}"}, timeout=15)
        # Could fail with 402 if outsider already has 1 campaign from prior tests; clean up & retry
        if rc.status_code == 402:
            lst = requests.get(f"{API}/campaigns", headers=_h(jwt_out), timeout=15).json()
            for c in lst:
                if c.get("role") == "master" and c.get("name", "").startswith("ZZ"):
                    requests.delete(f"{API}/campaigns/{c['id']}", headers=_h(jwt_out), timeout=15)
            rc = requests.post(f"{API}/campaigns", headers=_h(jwt_out), json={"name": f"ZZ Free RTC {int(time.time())}"}, timeout=15)
        assert rc.status_code == 200, rc.text
        cid = rc.json()["id"]
        created.append((jwt_out, cid))
        rs = requests.post(f"{API}/campaigns/{cid}/sessions", headers=_h(jwt_out), json={"name": "ZZ RTC S"}, timeout=15)
        assert rs.status_code == 200, rs.text
        sid = rs.json()["id"]
        r = requests.post(f"{API}/sessions/{sid}/rtc", headers=_h(jwt_out), json={"send": [], "leave": False}, timeout=15)
        assert r.status_code == 402, r.text
        assert r.json().get("detail") == "plan_call"

    def test_rtc_pro_owner_ok(self, tokens, created):
        jwt_m = tokens["master"]["jwt"]
        rc = requests.post(f"{API}/campaigns", headers=_h(jwt_m), json={"name": f"ZZ Pro RTC {int(time.time())}"}, timeout=15)
        cid = rc.json()["id"]
        created.append((jwt_m, cid))
        rs = requests.post(f"{API}/campaigns/{cid}/sessions", headers=_h(jwt_m), json={"name": "ZZ RTC S"}, timeout=15)
        sid = rs.json()["id"]
        r = requests.post(f"{API}/sessions/{sid}/rtc", headers=_h(jwt_m), json={"send": [], "leave": False}, timeout=15)
        assert r.status_code == 200, r.text
        assert "peers" in r.json()


# ---------- /identikit plan check (no real AI generation) ----------
class TestIdentikitPlan:
    def test_identikit_free_trial_used_up_402(self, tokens):
        """Free user: once the 2 trial generations are used, 402 plan_ai BEFORE launching the AI task."""
        import pymongo
        db = pymongo.MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
        me = requests.get(f"{API}/me", headers=_h(tokens["outsider"]["jwt"]), timeout=15).json()
        db.ai_usage.update_one({"owner_id": me["user_id"], "month": "once"}, {"$set": {"n": 2}}, upsert=True)
        r = requests.post(f"{API}/identikit", headers=_h(tokens["outsider"]["jwt"]),
                          json={"description": "man with scar", "sketch": "", "campaign_id": ""}, timeout=15)
        assert r.status_code == 402, r.text
        assert r.json().get("detail") == "plan_ai"


# ---------- Payments: Stripe checkout ----------
class TestPayments:
    def test_checkout_invalid_lookup_key_422(self, tokens):
        r = requests.post(f"{API}/payments/checkout", headers=_h(tokens["player"]["jwt"]),
                          json={"lookup_key": "bogus_x", "origin_url": "https://example.com"}, timeout=20)
        assert r.status_code == 422, r.text

    def test_checkout_invalid_origin_422(self, tokens):
        r = requests.post(f"{API}/payments/checkout", headers=_h(tokens["player"]["jwt"]),
                          json={"lookup_key": "pro_monthly", "origin_url": "not-a-url"}, timeout=20)
        assert r.status_code == 422, r.text

    def test_checkout_monthly_returns_url(self, tokens):
        r = requests.post(f"{API}/payments/checkout", headers=_h(tokens["player"]["jwt"]),
                          json={"lookup_key": "pro_monthly", "origin_url": "https://example.com"}, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "checkout_url" in d and d["checkout_url"].startswith("https://checkout.stripe.com"), d
        assert "session_id" in d and d["session_id"].startswith("cs_")
        # Transaction row present with pending
        tx = DB.payment_transactions.find_one({"session_id": d["session_id"]})
        assert tx is not None
        assert tx["payment_status"] == "pending"
        assert tx["lookup_key"] == "pro_monthly"
        # Status endpoint
        rs = requests.get(f"{API}/payments/status/{d['session_id']}", timeout=20)
        assert rs.status_code == 200
        js = rs.json()
        assert js["session_id"] == d["session_id"]
        assert js["payment_status"] in ("pending", "paid")

    def test_checkout_yearly_returns_url(self, tokens):
        r = requests.post(f"{API}/payments/checkout", headers=_h(tokens["player"]["jwt"]),
                          json={"lookup_key": "pro_yearly", "origin_url": "https://example.com"}, timeout=30)
        assert r.status_code == 200, r.text
        assert r.json()["checkout_url"].startswith("https://checkout.stripe.com")

    def test_status_unknown_404(self):
        r = requests.get(f"{API}/payments/status/cs_test_unknown_0000000000000000", timeout=15)
        assert r.status_code == 404

    def test_webhook_bad_signature_400(self):
        r = requests.post(f"{API}/stripe/webhook", data=b'{"id":"evt_x"}',
                          headers={"Content-Type": "application/json", "stripe-signature": "bogus"}, timeout=15)
        assert r.status_code == 400


# ---------- Sessions /act endpoint ----------
class TestActs:
    def test_act_requires_turn_mode(self, tokens, created):
        """Without active initiative, /act returns 403 (Not your turn)."""
        jwt_m = tokens["master"]["jwt"]
        rc = requests.post(f"{API}/campaigns", headers=_h(jwt_m), json={"name": f"ZZ Acts {int(time.time())}"}, timeout=15)
        cid = rc.json()["id"]
        created.append((jwt_m, cid))
        rs = requests.post(f"{API}/campaigns/{cid}/sessions", headers=_h(jwt_m), json={"name": "ZZ Act S"}, timeout=15)
        sid = rs.json()["id"]
        r = requests.post(f"{API}/sessions/{sid}/act", headers=_h(jwt_m), json={"kind": "action", "used": True}, timeout=15)
        assert r.status_code == 403, r.text

    def test_act_validation_bad_kind(self, tokens, created):
        jwt_m = tokens["master"]["jwt"]
        rc = requests.post(f"{API}/campaigns", headers=_h(jwt_m), json={"name": f"ZZ Acts2 {int(time.time())}"}, timeout=15)
        cid = rc.json()["id"]
        created.append((jwt_m, cid))
        rs = requests.post(f"{API}/campaigns/{cid}/sessions", headers=_h(jwt_m), json={"name": "ZZ Act S2"}, timeout=15)
        sid = rs.json()["id"]
        r = requests.post(f"{API}/sessions/{sid}/act", headers=_h(jwt_m), json={"kind": "bogus", "used": True}, timeout=15)
        assert r.status_code == 422


# ---------- Investigator ruleset (for notebook clue board) ----------
class TestInvestigatorRuleset:
    def test_create_investigator_campaign(self, tokens, created):
        jwt_m = tokens["master"]["jwt"]
        r = requests.post(f"{API}/campaigns", headers=_h(jwt_m), json={"name": "ZZ Indagine Plans", "ruleset": "investigator"}, timeout=15)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["ruleset"] == "investigator"
        created.append((jwt_m, d["id"]))
