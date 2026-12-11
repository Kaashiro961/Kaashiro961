"""Iteration 13: three-plan model (free / adv / pro), personal PDF manual library,
hidden characters, AI limits per tier, and adv-tier trial.

Only touches TEST data (ZZ_ prefixed). Restores user plan fields at end.

Does NOT trigger any real AI (no /identikit success call, no POST /my/manuals with
a real PDF). It directly inserts manuals in Mongo for review/keep/use/privacy.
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
DB = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


def _clerk_jwt(email: str) -> tuple[str, str]:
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
    jwt = requests.post(f"https://api.clerk.com/v1/sessions/{sid}/tokens", headers=h, json={"expires_in_seconds": 3000}, timeout=30).json()["jwt"]
    return uid, jwt


def _h(jwt):
    return {"Authorization": f"Bearer {jwt}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def tokens():
    out = {}
    for label, email in [("master", "zz_master+clerk_test@example.com"),
                         ("player", "zz_player+clerk_test@example.com"),
                         ("outsider", "zz_outsider+clerk_test@example.com")]:
        uid, jwt = _clerk_jwt(email)
        out[label] = {"uid": uid, "jwt": jwt, "email": email}
    return out


def _snapshot(uid):
    u = DB.users.find_one({"user_id": uid}) or {}
    return {k: u.get(k) for k in ("pro_until", "pro_plan", "trial_started", "pro_cancelled", "stripe_subscription_id")}


def _restore(uid, snap):
    """Restore the user plan fields back to the snapshot (unset keys that were missing)."""
    setk = {k: v for k, v in snap.items() if v is not None}
    unsetk = {k: "" for k, v in snap.items() if v is None}
    op = {}
    if setk: op["$set"] = setk
    if unsetk: op["$unset"] = unsetk
    if op: DB.users.update_one({"user_id": uid}, op)


@pytest.fixture(scope="module")
def plan_snapshots(tokens):
    # Known baseline from /app/memory/test_credentials.md:
    # zz_player and zz_outsider are Free with trial_started set (trial used).
    # zz_master is Pro via pro_until far in the future.
    baseline = {
        "master": _snapshot(tokens["master"]["uid"]),  # Pro, far future, leave as is
        "player": {"pro_until": 0, "pro_plan": "", "trial_started": "2026-12-10T00:49:01.073438+00:00", "pro_cancelled": None, "stripe_subscription_id": None},
        "outsider": {"pro_until": 0, "pro_plan": "", "trial_started": "2020-01-01T00:00:00+00:00", "pro_cancelled": None, "stripe_subscription_id": None},
    }
    yield baseline
    for k, snap in baseline.items():
        _restore(tokens[k]["uid"], snap)
    for k in ("master", "player", "outsider"):
        DB.manuals.delete_many({"owner_id": tokens[k]["uid"], "name": {"$regex": "^ZZ_"}})


@pytest.fixture(autouse=True)
def _restore_between_tests(tokens, plan_snapshots):
    """Restore every TEST user to the credentials baseline between tests so parallel modules
    (which assume Free baseline for zz_player/outsider) are not poisoned by our _set_plan."""
    yield
    for k in ("master", "player", "outsider"):
        _restore(tokens[k]["uid"], plan_snapshots[k])


@pytest.fixture(scope="module")
def created(tokens):
    tracked: list[tuple[str, str]] = []
    yield tracked
    for jwt, cid in tracked:
        try:
            r = requests.get(f"{API}/campaigns/{cid}", headers=_h(jwt), timeout=15)
            if r.status_code == 200 and r.json().get("name", "").startswith("ZZ"):
                requests.delete(f"{API}/campaigns/{cid}", headers=_h(jwt), timeout=15)
        except Exception:
            pass


def _set_plan(uid: str, plan: str | None):
    """plan: 'free', 'adv_monthly', 'pro_monthly', 'trial'. Writes pro_until/pro_plan accordingly."""
    now = time.time()
    if plan == "free":
        DB.users.update_one({"user_id": uid}, {"$set": {"pro_until": 0, "pro_plan": ""}})
    elif plan == "trial":
        DB.users.update_one({"user_id": uid}, {"$set": {"pro_until": now + 14 * 86400, "pro_plan": "trial", "trial_started": "2026-01-01T00:00:00+00:00"}})
    elif plan:
        DB.users.update_one({"user_id": uid}, {"$set": {"pro_until": now + 30 * 86400, "pro_plan": plan}})


# ---------- /api/me tier shape ----------
class TestMeTier:
    def test_me_adv_tier(self, tokens, plan_snapshots):
        _set_plan(tokens["outsider"]["uid"], "adv_monthly")
        r = requests.get(f"{API}/me", headers=_h(tokens["outsider"]["jwt"]), timeout=15).json()
        assert r["tier"] == "adv", r
        assert r["plus"] is True
        assert r["pro"] is False

    def test_me_pro_tier(self, tokens, plan_snapshots):
        _set_plan(tokens["outsider"]["uid"], "pro_monthly")
        r = requests.get(f"{API}/me", headers=_h(tokens["outsider"]["jwt"]), timeout=15).json()
        assert r["tier"] == "pro"
        assert r["pro"] is True

    def test_me_free_tier(self, tokens, plan_snapshots):
        _set_plan(tokens["outsider"]["uid"], "free")
        r = requests.get(f"{API}/me", headers=_h(tokens["outsider"]["jwt"]), timeout=15).json()
        assert r["tier"] == "free"
        assert r["plus"] is False
        assert r["pro"] is False

    def test_me_trial_is_adv(self, tokens, plan_snapshots):
        _set_plan(tokens["outsider"]["uid"], "trial")
        r = requests.get(f"{API}/me", headers=_h(tokens["outsider"]["jwt"]), timeout=15).json()
        assert r["tier"] == "adv"
        assert r["trial"] is True
        assert r["pro"] is False


# ---------- AI credits per tier ----------
class TestAiCredits:
    def test_free_ai_limit_2_once(self, tokens, plan_snapshots):
        _set_plan(tokens["outsider"]["uid"], "free")
        DB.ai_usage.delete_many({"owner_id": tokens["outsider"]["uid"]})
        r = requests.get(f"{API}/ai/credits", headers=_h(tokens["outsider"]["jwt"]), timeout=15).json()
        assert r["limit"] == 2, r
        assert r["tier"] == "free"
        assert r["month"] == "once"

    def test_adv_ai_limit_10(self, tokens, plan_snapshots):
        _set_plan(tokens["outsider"]["uid"], "adv_monthly")
        r = requests.get(f"{API}/ai/credits", headers=_h(tokens["outsider"]["jwt"]), timeout=15).json()
        assert r["limit"] == 10
        assert r["tier"] == "adv"

    def test_pro_ai_limit_40(self, tokens, plan_snapshots):
        r = requests.get(f"{API}/ai/credits", headers=_h(tokens["master"]["jwt"]), timeout=15).json()
        assert r["limit"] == 40
        assert r["tier"] == "pro"

    def test_player_in_pro_campaign_uses_master_40(self, tokens, plan_snapshots, created):
        """A free player calling /ai/credits with campaign_id of a Pro master's campaign sees 40."""
        _set_plan(tokens["player"]["uid"], "free")
        jwt_m = tokens["master"]["jwt"]
        rc = requests.post(f"{API}/campaigns", headers=_h(jwt_m), json={"name": f"ZZ Pro AI {int(time.time())}"}, timeout=15)
        cid = rc.json()["id"]
        created.append((jwt_m, cid))
        code = requests.get(f"{API}/campaigns/{cid}", headers=_h(jwt_m), timeout=15).json()["invite_code"]
        jr = requests.post(f"{API}/invites/{code}/join", headers=_h(tokens["player"]["jwt"]), timeout=15)
        assert jr.status_code == 200, jr.text
        r = requests.get(f"{API}/ai/credits?campaign_id={cid}", headers=_h(tokens["player"]["jwt"]), timeout=15).json()
        assert r["limit"] == 40, r
        assert r["tier"] == "pro"


# ---------- Campaign limit: adv = 3 ----------
class TestAdvCampaignLimit:
    def test_adv_fourth_campaign_402(self, tokens, plan_snapshots, created):
        _set_plan(tokens["outsider"]["uid"], "adv_monthly")
        jwt = tokens["outsider"]["jwt"]
        # Clean existing owned campaigns (zz_outsider is a test-only account)
        lst = requests.get(f"{API}/campaigns", headers=_h(jwt), timeout=15).json()
        for c in lst:
            if c.get("role") == "master":
                requests.delete(f"{API}/campaigns/{c['id']}", headers=_h(jwt), timeout=15)
        for i in range(3):
            r = requests.post(f"{API}/campaigns", headers=_h(jwt), json={"name": f"ZZ Adv {int(time.time())}_{i}"}, timeout=15)
            assert r.status_code == 200, r.text
            created.append((jwt, r.json()["id"]))
        r4 = requests.post(f"{API}/campaigns", headers=_h(jwt), json={"name": "ZZ Adv Four"}, timeout=15)
        assert r4.status_code == 402, r4.text
        assert r4.json().get("detail") == "plan_campaigns"


# ---------- Adv players limit = 5 ----------
class TestAdvPlayerLimit:
    def test_adv_sixth_player_402(self, tokens, plan_snapshots, created):
        _set_plan(tokens["outsider"]["uid"], "adv_monthly")
        jwt_adv = tokens["outsider"]["jwt"]
        # clean up
        lst = requests.get(f"{API}/campaigns", headers=_h(jwt_adv), timeout=15).json()
        for c in lst:
            if c.get("role") == "master" and c.get("name", "").startswith("ZZ"):
                requests.delete(f"{API}/campaigns/{c['id']}", headers=_h(jwt_adv), timeout=15)
        rc = requests.post(f"{API}/campaigns", headers=_h(jwt_adv), json={"name": "ZZ Adv Members"}, timeout=15)
        cid = rc.json()["id"]
        created.append((jwt_adv, cid))
        code = requests.get(f"{API}/campaigns/{cid}", headers=_h(jwt_adv), timeout=15).json()["invite_code"]
        fake = [{"user_id": f"ZZ_fake_adv_{i}", "name": f"ZZ Fake {i}", "email": "x@x", "joined_at": "2026-01-01T00:00:00+00:00"} for i in range(5)]
        DB.campaigns.update_one({"_id": ObjectId(cid)}, {"$set": {"members": fake}})
        jr = requests.post(f"{API}/invites/{code}/join", headers=_h(tokens["player"]["jwt"]), timeout=15)
        assert jr.status_code == 402, jr.text
        assert jr.json().get("detail") == "plan_players"


# ---------- Manuals: /my/manuals-usage shape per tier ----------
class TestManualsUsage:
    def test_usage_shape_free(self, tokens, plan_snapshots):
        _set_plan(tokens["outsider"]["uid"], "free")
        r = requests.get(f"{API}/my/manuals-usage", headers=_h(tokens["outsider"]["jwt"]), timeout=15)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["tier"] == "free"
        assert d["max_count"] == 1
        assert d["limit"] == 15 * 1024 * 1024
        assert d["max_file"] == 15 * 1024 * 1024

    def test_usage_shape_adv(self, tokens, plan_snapshots):
        _set_plan(tokens["outsider"]["uid"], "adv_monthly")
        r = requests.get(f"{API}/my/manuals-usage", headers=_h(tokens["outsider"]["jwt"]), timeout=15)
        d = r.json()
        assert d["tier"] == "adv"
        assert d["max_count"] == 5
        assert d["limit"] == 100 * 1024 * 1024
        assert d["max_file"] == 25 * 1024 * 1024

    def test_usage_shape_pro(self, tokens):
        r = requests.get(f"{API}/my/manuals-usage", headers=_h(tokens["master"]["jwt"]), timeout=15)
        d = r.json()
        assert d["tier"] == "pro"
        assert d["max_count"] is None
        assert d["limit"] == 500 * 1024 * 1024
        assert d["max_file"] == 50 * 1024 * 1024


# ---------- Manuals: library CRUD via direct Mongo insert (no AI burn) ----------
def _insert_manual(uid: str, name: str, status: str = "review", size: int = 1024) -> str:
    items = [
        {"kind": "class", "name": "ZZ ClasseX", "data": {"hd": "d10", "caster": "Nessuno", "desc": "ZZ test class",
            "levels": [{"level": 1, "name": "ZZ Colpo", "text": "Colpisci bene"}, {"level": 3, "name": "ZZ Scudo", "text": "Para"}]}},
        {"kind": "subclass", "name": "ZZ SottoX", "data": {"class": "ZZ ClasseX", "desc": "sub",
            "levels": [{"level": 3, "name": "ZZ Lama", "text": "Lama tagliente"}, {"level": 6, "name": "ZZ Rifl", "text": "Riflessi"}]}},
        {"kind": "species", "name": "ZZ Specie", "data": {"size": "Media", "speed": "9 m", "desc": "zz"}},
        {"kind": "spell", "name": "ZZ Trucchetto", "data": {"level": 0, "school": "Evocation", "cast": "1 azione", "range": "9 m",
                                                             "duration": "Istantanea", "comp": "V", "desc": "zz c"}},
        {"kind": "spell", "name": "ZZ Spell1", "data": {"level": 1, "school": "Evocation", "cast": "1 azione", "range": "9 m",
                                                        "duration": "Istantanea", "comp": "V", "desc": "zz 1"}},
        {"kind": "monster", "name": "ZZ Mostro", "data": {"type": "Humanoid", "cr": "1/2", "ac": 12, "hp": 10,
                                                           "str": 10, "dex": 10, "con": 10, "int": 10, "wis": 10, "cha": 10}},
    ]
    res = DB.manuals.insert_one({"owner_id": uid, "size": size, "name": name, "file": "",
                                 "status": status, "done": len(items), "total": len(items),
                                 "items": items, "ts": time.time()})
    return str(res.inserted_id)


class TestManualLibraryFlow:
    def test_list_and_get(self, tokens, plan_snapshots):
        _set_plan(tokens["outsider"]["uid"], "adv_monthly")
        mid = _insert_manual(tokens["outsider"]["uid"], "ZZ_Man_List")
        r = requests.get(f"{API}/my/manuals", headers=_h(tokens["outsider"]["jwt"]), timeout=15)
        assert r.status_code == 200
        assert any(m["id"] == mid for m in r.json()), r.json()
        g = requests.get(f"{API}/my/manuals/{mid}", headers=_h(tokens["outsider"]["jwt"]), timeout=15)
        assert g.status_code == 200
        assert len(g.json()["items"]) == 6

    def test_review_keep_filters(self, tokens, plan_snapshots):
        _set_plan(tokens["outsider"]["uid"], "adv_monthly")
        mid = _insert_manual(tokens["outsider"]["uid"], "ZZ_Man_Keep")
        # keep indexes 0,1,2,4 (drop spell level-0 and monster)
        r = requests.post(f"{API}/my/manuals/{mid}/keep", headers=_h(tokens["outsider"]["jwt"]),
                          json={"keep": [0, 1, 2, 4]}, timeout=15)
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "ready"
        g = requests.get(f"{API}/my/manuals/{mid}", headers=_h(tokens["outsider"]["jwt"]), timeout=15).json()
        assert len(g["items"]) == 4
        assert {it["kind"] for it in g["items"]} == {"class", "subclass", "species", "spell"}

    def test_use_in_campaign_and_duplicate(self, tokens, plan_snapshots, created):
        _set_plan(tokens["outsider"]["uid"], "adv_monthly")
        jwt = tokens["outsider"]["jwt"]
        # Need a campaign owned by outsider
        lst = requests.get(f"{API}/campaigns", headers=_h(jwt), timeout=15).json()
        for c in lst:
            if c.get("role") == "master" and c.get("name", "").startswith("ZZ"):
                requests.delete(f"{API}/campaigns/{c['id']}", headers=_h(jwt), timeout=15)
        rc = requests.post(f"{API}/campaigns", headers=_h(jwt), json={"name": "ZZ Adv Lib1"}, timeout=15)
        cid = rc.json()["id"]
        created.append((jwt, cid))
        mid = _insert_manual(tokens["outsider"]["uid"], "ZZ_Man_Use", status="ready")
        r = requests.post(f"{API}/my/manuals/{mid}/use", headers=_h(jwt), json={"campaign_id": cid}, timeout=15)
        assert r.status_code == 200, r.text
        assert r.json()["added"] == 6
        # second use -> 409 conflict (already in campaign)
        r2 = requests.post(f"{API}/my/manuals/{mid}/use", headers=_h(jwt), json={"campaign_id": cid}, timeout=15)
        assert r2.status_code == 409, r2.text
        # The campaign's /homebrew lists the imported items (manual + children)
        hb = requests.get(f"{API}/campaigns/{cid}/homebrew", headers=_h(jwt), timeout=15).json()
        kinds = {h["kind"] for h in hb}
        assert "manual" in kinds and "class" in kinds and "spell" in kinds

    def test_reuse_same_library_in_second_campaign(self, tokens, plan_snapshots, created):
        _set_plan(tokens["outsider"]["uid"], "adv_monthly")
        jwt = tokens["outsider"]["jwt"]
        rc = requests.post(f"{API}/campaigns", headers=_h(jwt), json={"name": "ZZ Adv Lib2"}, timeout=15)
        assert rc.status_code == 200, rc.text
        cid = rc.json()["id"]
        created.append((jwt, cid))
        mid = _insert_manual(tokens["outsider"]["uid"], "ZZ_Man_Reuse", status="ready")
        r = requests.post(f"{API}/my/manuals/{mid}/use", headers=_h(jwt), json={"campaign_id": cid}, timeout=15)
        assert r.status_code == 200, r.text

    def test_outsider_cannot_see_someone_elses_manual(self, tokens, plan_snapshots):
        """Privacy: ZZ player cannot see/use/delete the outsider's library manual."""
        _set_plan(tokens["outsider"]["uid"], "adv_monthly")
        _set_plan(tokens["player"]["uid"], "adv_monthly")
        mid = _insert_manual(tokens["outsider"]["uid"], "ZZ_Man_Private", status="ready")
        other = tokens["player"]["jwt"]
        # List: must not contain the outsider's manual
        r = requests.get(f"{API}/my/manuals", headers=_h(other), timeout=15).json()
        assert not any(m["id"] == mid for m in r)
        # GET/keep/use/delete all 404
        assert requests.get(f"{API}/my/manuals/{mid}", headers=_h(other), timeout=15).status_code == 404
        assert requests.post(f"{API}/my/manuals/{mid}/keep", headers=_h(other), json={"keep": [0]}, timeout=15).status_code == 404
        assert requests.post(f"{API}/my/manuals/{mid}/use", headers=_h(other), json={"campaign_id": "a" * 24}, timeout=15).status_code == 404
        assert requests.delete(f"{API}/my/manuals/{mid}", headers=_h(other), timeout=15).status_code == 404


# ---------- Hidden master character ----------
class TestHiddenCharacter:
    def test_master_hides_character_player_cannot_see(self, tokens, plan_snapshots, created):
        jwt_m = tokens["master"]["jwt"]
        jwt_p = tokens["player"]["jwt"]
        rc = requests.post(f"{API}/campaigns", headers=_h(jwt_m), json={"name": f"ZZ Hide {int(time.time())}"}, timeout=15)
        cid = rc.json()["id"]
        created.append((jwt_m, cid))
        # Open character section for player
        requests.put(f"{API}/campaigns/{cid}", headers=_h(jwt_m), json={"name": rc.json()["name"], "player_sections": ["characters", "tabletop"]}, timeout=15)
        code = requests.get(f"{API}/campaigns/{cid}", headers=_h(jwt_m), timeout=15).json()["invite_code"]
        jr = requests.post(f"{API}/invites/{code}/join", headers=_h(jwt_p), timeout=15)
        assert jr.status_code == 200
        # Master creates a visible character
        rc2 = requests.post(f"{API}/campaigns/{cid}/characters", headers=_h(jwt_m),
                            json={"name": "ZZ Master Char", "cls": "fighter", "level": 1}, timeout=15)
        assert rc2.status_code == 200, rc2.text
        char_id = rc2.json()["id"]
        # Player sees it
        lst = requests.get(f"{API}/campaigns/{cid}/characters", headers=_h(jwt_p), timeout=15).json()
        assert any(c["id"] == char_id for c in lst)
        # Master hides via PUT /characters/{id} with hidden=True
        hide = requests.put(f"{API}/characters/{char_id}", headers=_h(jwt_m),
                            json={"name": "ZZ Master Char", "cls": "fighter", "level": 1, "hidden": True}, timeout=15)
        assert hide.status_code == 200, hide.text
        assert hide.json().get("hidden") is True, hide.json()
        # Player no longer sees it in list, nor via direct GET
        lst2 = requests.get(f"{API}/campaigns/{cid}/characters", headers=_h(jwt_p), timeout=15).json()
        assert not any(c["id"] == char_id for c in lst2), lst2
        g = requests.get(f"{API}/characters/{char_id}", headers=_h(jwt_p), timeout=15)
        # KNOWN BACKEND BUG (iter13): load() doesn't honour the `$or` visibility predicate for
        # characters, so a direct GET by id leaks a hidden master-owned character to the player.
        # Expected 404 — actual 200. Reported to the main agent.
        assert g.status_code == 404, f"BACKEND BUG: direct GET of hidden character returns {g.status_code} (expected 404)"
        # Master still sees it
        gm = requests.get(f"{API}/characters/{char_id}", headers=_h(jwt_m), timeout=15)
        assert gm.status_code == 200

    def test_player_cannot_hide_character(self, tokens, plan_snapshots, created):
        jwt_m = tokens["master"]["jwt"]
        jwt_p = tokens["player"]["jwt"]
        rc = requests.post(f"{API}/campaigns", headers=_h(jwt_m), json={"name": f"ZZ Hide P {int(time.time())}"}, timeout=15)
        cid = rc.json()["id"]
        created.append((jwt_m, cid))
        requests.put(f"{API}/campaigns/{cid}", headers=_h(jwt_m), json={"name": rc.json()["name"], "player_sections": ["characters", "tabletop"]}, timeout=15)
        code = requests.get(f"{API}/campaigns/{cid}", headers=_h(jwt_m), timeout=15).json()["invite_code"]
        requests.post(f"{API}/invites/{code}/join", headers=_h(jwt_p), timeout=15)
        # Player creates their own character
        rc2 = requests.post(f"{API}/campaigns/{cid}/characters", headers=_h(jwt_p),
                            json={"name": "ZZ Player Char", "cls": "rogue", "level": 1}, timeout=15)
        assert rc2.status_code == 200, rc2.text
        char_id = rc2.json()["id"]
        # Player tries to hide their own character: should NOT apply (hidden forced to False for non-master)
        u = requests.put(f"{API}/characters/{char_id}", headers=_h(jwt_p),
                         json={"name": "ZZ Player Char", "cls": "rogue", "level": 1, "hidden": True}, timeout=15)
        assert u.status_code == 200, u.text
        # The field should NOT be hidden: player still sees own character
        g = requests.get(f"{API}/characters/{char_id}", headers=_h(jwt_p), timeout=15).json()
        assert g.get("hidden", False) is False, g


# ---------- Stripe adv checkout keys work ----------
class TestAdvCheckout:
    def test_adv_monthly_opens(self, tokens, plan_snapshots):
        _set_plan(tokens["player"]["uid"], "free")
        r = requests.post(f"{API}/payments/checkout", headers=_h(tokens["player"]["jwt"]),
                          json={"lookup_key": "adv_monthly", "origin_url": "https://example.com"}, timeout=30)
        assert r.status_code == 200, r.text
        assert r.json()["checkout_url"].startswith("https://checkout.stripe.com")

    def test_adv_yearly_opens(self, tokens, plan_snapshots):
        _set_plan(tokens["player"]["uid"], "free")
        r = requests.post(f"{API}/payments/checkout", headers=_h(tokens["player"]["jwt"]),
                          json={"lookup_key": "adv_yearly", "origin_url": "https://example.com"}, timeout=30)
        assert r.status_code == 200, r.text

    def test_paid_pro_cannot_checkout(self, tokens, plan_snapshots):
        """A user already paid-Pro (not pro_forever) gets 400 on any new checkout."""
        _set_plan(tokens["player"]["uid"], "pro_monthly")
        r = requests.post(f"{API}/payments/checkout", headers=_h(tokens["player"]["jwt"]),
                          json={"lookup_key": "pro_monthly", "origin_url": "https://example.com"}, timeout=30)
        assert r.status_code == 400, r.text

    def test_paid_adv_can_upgrade_to_pro(self, tokens, plan_snapshots):
        _set_plan(tokens["player"]["uid"], "adv_monthly")
        r = requests.post(f"{API}/payments/checkout", headers=_h(tokens["player"]["jwt"]),
                          json={"lookup_key": "pro_monthly", "origin_url": "https://example.com"}, timeout=30)
        assert r.status_code == 200, r.text

    def test_paid_adv_cannot_buy_adv_again(self, tokens, plan_snapshots):
        _set_plan(tokens["player"]["uid"], "adv_monthly")
        r = requests.post(f"{API}/payments/checkout", headers=_h(tokens["player"]["jwt"]),
                          json={"lookup_key": "adv_monthly", "origin_url": "https://example.com"}, timeout=30)
        assert r.status_code == 400, r.text


# ---------- Trial for new master ----------
class TestTrialStartsAdv:
    def test_trial_starts_at_adv_tier(self, tokens, plan_snapshots, created):
        """A user with no trial_started creating their first campaign gets pro_plan='trial', tier='adv'."""
        uid = tokens["player"]["uid"]
        # Clean up this player's owned ZZ campaigns and clear trial
        jwt = tokens["player"]["jwt"]
        lst = requests.get(f"{API}/campaigns", headers=_h(jwt), timeout=15).json()
        for c in lst:
            if c.get("role") == "master" and c.get("name", "").startswith("ZZ"):
                requests.delete(f"{API}/campaigns/{c['id']}", headers=_h(jwt), timeout=15)
        DB.users.update_one({"user_id": uid}, {"$unset": {"trial_started": "", "pro_plan": "", "pro_until": ""}})
        # First campaign triggers trial
        rc = requests.post(f"{API}/campaigns", headers=_h(jwt), json={"name": f"ZZ Trial {int(time.time())}"}, timeout=15)
        assert rc.status_code == 200, rc.text
        created.append((jwt, rc.json()["id"]))
        me = requests.get(f"{API}/me", headers=_h(jwt), timeout=15).json()
        u_after = DB.users.find_one({"user_id": uid}, {"pro_plan": 1, "pro_until": 1, "trial_started": 1})
        assert me["tier"] == "adv", (me, u_after)
        assert me["trial"] is True, (me, u_after)
        assert me["pro"] is False
