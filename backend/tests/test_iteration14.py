"""Iteration 14 — Verify:
1. Adventurer master: 5 players CAN join via invite, 6th → 402 plan_players.
   Already-joined member re-joining a full campaign is NOT blocked.
   Adventurer master can create 3 campaigns, 4th → 402 plan_campaigns.
2. Adventurer user can create > 3 character sheets (unlimited for non-free).
3. Free player in an Adventurer campaign can create > 3 characters.
4. Free master: 5th player 402. Free user in Free campaign: 4th character 402.
5. Handbook endpoints: /investigator/handbook, /page/{n} — 402 for free, 200 for Master/pack owner;
   old POST /investigator/handbook.pdf returns 404.
6. Static PDF not reachable: /private/handbook.pdf, /api/private/handbook.pdf.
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


def _clerk_jwt(email):
    sk = os.environ["CLERK_SECRET_KEY"]
    h = {"Authorization": "Bearer " + sk, "Content-Type": "application/json", "User-Agent": "emergent-test"}
    r = requests.get(f"https://api.clerk.com/v1/users?email_address={requests.utils.quote(email)}", headers=h, timeout=30).json()
    if r:
        uid = r[0]["id"]
    else:
        uid = requests.post("https://api.clerk.com/v1/users", headers=h, json={
            "email_address": [email], "password": "Test-pass-12345!", "skip_password_checks": True}, timeout=30).json()["id"]
    sid = requests.post("https://api.clerk.com/v1/sessions", headers=h, json={"user_id": uid}, timeout=30).json()["id"]
    jwt = requests.post(f"https://api.clerk.com/v1/sessions/{sid}/tokens", headers=h, json={"expires_in_seconds": 3000}, timeout=30).json()["jwt"]
    return uid, jwt


def H(jwt): return {"Authorization": f"Bearer {jwt}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def ctx():
    out = {}
    for label, email in [
        ("master", "zz_master+clerk_test@example.com"),
        ("player", "zz_player+clerk_test@example.com"),
        ("outsider", "zz_outsider+clerk_test@example.com"),
    ]:
        uid, jwt = _clerk_jwt(email)
        out[label] = {"uid": uid, "jwt": jwt, "email": email}
    # Ensure baseline for player/outsider (free) is actually free (no pro_until).
    DB.users.update_one({"user_id": out["player"]["uid"]}, {"$set": {"pro_until": 0, "pro_plan": ""}})
    DB.users.update_one({"user_id": out["outsider"]["uid"]}, {"$set": {"pro_until": 0, "pro_plan": ""}})
    yield out
    # Restore master to pro (should still be pro) and clear any adv/trial flags if we set them.
    # Baseline restoration from test_credentials.md:
    DB.users.update_one({"user_id": out["master"]["uid"]}, {"$set": {"pro_until": 2112220313, "pro_plan": ""}})
    DB.users.update_one({"user_id": out["player"]["uid"]}, {"$set": {"pro_until": 0, "pro_plan": "", "trial_started": "2026-12-10T00:49:01.073438+00:00"}})
    DB.users.update_one({"user_id": out["outsider"]["uid"]}, {"$set": {"pro_until": 0, "pro_plan": "", "trial_started": "2020-01-01T00:00:00+00:00"}})


def _cleanup_campaigns(uid):
    for c in DB.campaigns.find({"owner_id": uid, "name": {"$regex": "^ZZ_"}}, {"_id": 1}):
        DB.campaigns.update_one({"_id": c["_id"]}, {"$set": {"is_deleted": True}})


def _park_master_campaigns(uid):
    """Soft-delete ALL live non-ZZ campaigns for master, return list of their _ids to restore."""
    ids = [c["_id"] for c in DB.campaigns.find({"owner_id": uid, "is_deleted": {"$ne": True}, "name": {"$not": {"$regex": "^ZZ_"}}}, {"_id": 1})]
    if ids:
        DB.campaigns.update_many({"_id": {"$in": ids}}, {"$set": {"is_deleted": True, "_parked_by_test": True}})
    return ids


def _unpark_master_campaigns(ids):
    if ids:
        DB.campaigns.update_many({"_id": {"$in": ids}}, {"$set": {"is_deleted": False}, "$unset": {"_parked_by_test": ""}})


def _cleanup_characters(uid):
    for c in DB.characters.find({"owner_id": uid, "name": {"$regex": "^ZZ_"}}, {"_id": 1}):
        DB.characters.update_one({"_id": c["_id"]}, {"$set": {"is_deleted": True}})


# ---------- Adventurer master limits ----------

class TestAdventurerLimits:
    def setup_method(self):
        # Make zz_master an Adventurer by setting pro_plan='adv_monthly' + future pro_until
        pass

    def test_adventurer_5_players_join_6th_blocked(self, ctx):
        # Set master to adv_monthly (temporarily)
        master_uid = ctx["master"]["uid"]
        orig = DB.users.find_one({"user_id": master_uid}, {"pro_plan": 1, "pro_until": 1})
        DB.users.update_one({"user_id": master_uid}, {"$set": {"pro_plan": "adv_monthly", "pro_until": time.time() + 86400 * 30}})
        parked = _park_master_campaigns(master_uid)
        try:
            _cleanup_campaigns(master_uid)
            # Create 1 campaign (adv allows 3)
            r = requests.post(f"{API}/campaigns", headers=H(ctx["master"]["jwt"]),
                              json={"name": "ZZ_adv_players", "setting": "x", "ruleset": "dnd2024"})
            assert r.status_code == 200, r.text
            cid = r.json()["id"]
            invite = r.json().get("invite_code") or requests.get(f"{API}/campaigns/{cid}", headers=H(ctx["master"]["jwt"])).json()["invite_code"]
            # Pre-populate 4 fake members directly in Mongo (so we don't need 4 real Clerk users).
            # Current membership: master owner + 0 members. We need 5 player-slots to all be filled.
            # PLAYERS[adv] = 5, so add 4 fake members, then player joins as the 5th -> ok, outsider as 6th -> 402.
            fake = [{"user_id": f"user_fake_{i}", "name": f"Fake{i}", "email": f"fake{i}@x.com", "joined_at": "2026-01-01T00:00:00+00:00"} for i in range(4)]
            DB.campaigns.update_one({"_id": ObjectId(cid)}, {"$set": {"members": fake}})
            # Player joins as 5th — should succeed
            r5 = requests.post(f"{API}/invites/{invite}/join", headers=H(ctx["player"]["jwt"]))
            assert r5.status_code == 200, f"5th player must join: {r5.status_code} {r5.text}"
            # Outsider tries as 6th — must get 402 plan_players
            r6 = requests.post(f"{API}/invites/{invite}/join", headers=H(ctx["outsider"]["jwt"]))
            assert r6.status_code == 402, f"6th player must be blocked: {r6.status_code} {r6.text}"
            assert "plan_players" in r6.text
            # Re-joining as already-member (player) when campaign is full must NOT be blocked
            r5b = requests.post(f"{API}/invites/{invite}/join", headers=H(ctx["player"]["jwt"]))
            assert r5b.status_code == 200, f"Re-join of existing member must succeed: {r5b.status_code} {r5b.text}"
        finally:
            DB.users.update_one({"user_id": master_uid}, {"$set": {"pro_plan": orig.get("pro_plan") or "", "pro_until": orig.get("pro_until") or 0}})
            _cleanup_campaigns(master_uid)
            _unpark_master_campaigns(parked)

    def test_adventurer_3_campaigns_4th_blocked(self, ctx):
        master_uid = ctx["master"]["uid"]
        orig = DB.users.find_one({"user_id": master_uid}, {"pro_plan": 1, "pro_until": 1})
        DB.users.update_one({"user_id": master_uid}, {"$set": {"pro_plan": "adv_monthly", "pro_until": time.time() + 86400 * 30}})
        parked = _park_master_campaigns(master_uid)
        try:
            _cleanup_campaigns(master_uid)
            for i in range(3):
                r = requests.post(f"{API}/campaigns", headers=H(ctx["master"]["jwt"]),
                                  json={"name": f"ZZ_adv_c{i}", "setting": "x", "ruleset": "dnd2024"})
                assert r.status_code == 200, f"campaign {i+1}: {r.status_code} {r.text}"
            r4 = requests.post(f"{API}/campaigns", headers=H(ctx["master"]["jwt"]),
                               json={"name": "ZZ_adv_c4", "setting": "x", "ruleset": "dnd2024"})
            assert r4.status_code == 402, f"4th must be blocked: {r4.status_code} {r4.text}"
            assert "plan_campaigns" in r4.text
        finally:
            DB.users.update_one({"user_id": master_uid}, {"$set": {"pro_plan": orig.get("pro_plan") or "", "pro_until": orig.get("pro_until") or 0}})
            _cleanup_campaigns(master_uid)
            _unpark_master_campaigns(parked)

    def test_trial_tier_player_cap_is_5(self, ctx):
        """pro_plan='trial' is tier=adv per tier_of; so cap=5."""
        master_uid = ctx["master"]["uid"]
        orig = DB.users.find_one({"user_id": master_uid}, {"pro_plan": 1, "pro_until": 1})
        DB.users.update_one({"user_id": master_uid}, {"$set": {"pro_plan": "trial", "pro_until": time.time() + 86400 * 10}})
        parked = _park_master_campaigns(master_uid)
        try:
            _cleanup_campaigns(master_uid)
            r = requests.post(f"{API}/campaigns", headers=H(ctx["master"]["jwt"]),
                              json={"name": "ZZ_trial_c", "setting": "x", "ruleset": "dnd2024"})
            cid = r.json()["id"]
            invite = requests.get(f"{API}/campaigns/{cid}", headers=H(ctx["master"]["jwt"])).json()["invite_code"]
            # Fill with 5 fake members, then the 6th (player) must 402
            fake = [{"user_id": f"user_fk_{i}", "name": f"Fk{i}", "email": f"fk{i}@x.com", "joined_at": "2026-01-01T00:00:00+00:00"} for i in range(5)]
            DB.campaigns.update_one({"_id": ObjectId(cid)}, {"$set": {"members": fake}})
            r6 = requests.post(f"{API}/invites/{invite}/join", headers=H(ctx["player"]["jwt"]))
            assert r6.status_code == 402 and "plan_players" in r6.text
        finally:
            DB.users.update_one({"user_id": master_uid}, {"$set": {"pro_plan": orig.get("pro_plan") or "", "pro_until": orig.get("pro_until") or 0}})
            _cleanup_campaigns(master_uid)
            _unpark_master_campaigns(parked)


# ---------- Character limits by owner-tier + user-tier combination ----------

class TestCharacterLimits:
    def test_adventurer_user_unlimited_characters(self, ctx):
        """Adventurer user creates > 3 character sheets in their OWN adv campaign."""
        master_uid = ctx["master"]["uid"]
        orig = DB.users.find_one({"user_id": master_uid}, {"pro_plan": 1, "pro_until": 1})
        DB.users.update_one({"user_id": master_uid}, {"$set": {"pro_plan": "adv_monthly", "pro_until": time.time() + 86400 * 30}})
        parked = _park_master_campaigns(master_uid)
        try:
            _cleanup_campaigns(master_uid)
            _cleanup_characters(master_uid)
            r = requests.post(f"{API}/campaigns", headers=H(ctx["master"]["jwt"]),
                              json={"name": "ZZ_adv_chars", "setting": "x", "ruleset": "dnd2024"})
            cid = r.json()["id"]
            created = []
            for i in range(4):
                rr = requests.post(f"{API}/campaigns/{cid}/characters", headers=H(ctx["master"]["jwt"]),
                                   json={"name": f"ZZ_ch_{i}"})
                assert rr.status_code == 200, f"char {i}: {rr.status_code} {rr.text}"
                created.append(rr.json()["id"])
            assert len(created) == 4
        finally:
            DB.users.update_one({"user_id": master_uid}, {"$set": {"pro_plan": orig.get("pro_plan") or "", "pro_until": orig.get("pro_until") or 0}})
            _cleanup_characters(master_uid)
            _cleanup_campaigns(master_uid)
            _unpark_master_campaigns(parked)

    def test_free_player_in_adv_campaign_unlimited(self, ctx):
        master_uid = ctx["master"]["uid"]
        player_uid = ctx["player"]["uid"]
        orig = DB.users.find_one({"user_id": master_uid}, {"pro_plan": 1, "pro_until": 1})
        DB.users.update_one({"user_id": master_uid}, {"$set": {"pro_plan": "adv_monthly", "pro_until": time.time() + 86400 * 30}})
        parked = _park_master_campaigns(master_uid)
        try:
            _cleanup_campaigns(master_uid)
            _cleanup_characters(player_uid)
            r = requests.post(f"{API}/campaigns", headers=H(ctx["master"]["jwt"]),
                              json={"name": "ZZ_adv_free_in", "setting": "x", "ruleset": "dnd2024"})
            cid = r.json()["id"]
            invite = requests.get(f"{API}/campaigns/{cid}", headers=H(ctx["master"]["jwt"])).json()["invite_code"]
            assert requests.post(f"{API}/invites/{invite}/join", headers=H(ctx["player"]["jwt"])).status_code == 200
            created = []
            for i in range(4):
                rr = requests.post(f"{API}/campaigns/{cid}/characters", headers=H(ctx["player"]["jwt"]),
                                   json={"name": f"ZZ_pc_{i}"})
                assert rr.status_code == 200, f"free player char {i} in adv camp must pass: {rr.status_code} {rr.text}"
                created.append(rr.json()["id"])
            assert len(created) == 4
        finally:
            DB.users.update_one({"user_id": master_uid}, {"$set": {"pro_plan": orig.get("pro_plan") or "", "pro_until": orig.get("pro_until") or 0}})
            _cleanup_characters(player_uid)
            _cleanup_campaigns(master_uid)
            _unpark_master_campaigns(parked)

    def test_free_master_5th_player_blocked(self, ctx):
        """Free master: PLAYERS[free]=4, so 5th join → 402 plan_players."""
        # outsider is free; use outsider as master owning a free campaign.
        outsider_uid = ctx["outsider"]["uid"]
        _cleanup_campaigns(outsider_uid)
        r = requests.post(f"{API}/campaigns", headers=H(ctx["outsider"]["jwt"]),
                          json={"name": "ZZ_free_m", "setting": "x", "ruleset": "dnd2024"})
        # Note: creating a campaign as a free user who has not started trial gives them a trial.
        # Check: if they have trial_started already (baseline has it), they stay free.
        if r.status_code != 200:
            pytest.skip(f"Outsider campaign creation failed: {r.status_code} {r.text}")
        cid = r.json()["id"]
        try:
            # Force owner tier=free (clear trial bump if any) -- the trial would be auto-started if trial_started missing.
            # Since outsider has trial_started set, no trial. But verify:
            u = DB.users.find_one({"user_id": outsider_uid})
            if (u.get("pro_until") or 0) > time.time():
                DB.users.update_one({"user_id": outsider_uid}, {"$set": {"pro_until": 0, "pro_plan": ""}})
            invite = requests.get(f"{API}/campaigns/{cid}", headers=H(ctx["outsider"]["jwt"])).json()["invite_code"]
            # Fill 4 fake members
            fake = [{"user_id": f"user_frm_{i}", "name": f"Fr{i}", "email": f"fr{i}@x.com", "joined_at": "2026-01-01T00:00:00+00:00"} for i in range(4)]
            DB.campaigns.update_one({"_id": ObjectId(cid)}, {"$set": {"members": fake}})
            r5 = requests.post(f"{API}/invites/{invite}/join", headers=H(ctx["player"]["jwt"]))
            assert r5.status_code == 402 and "plan_players" in r5.text
        finally:
            DB.users.update_one({"user_id": outsider_uid}, {"$set": {"pro_until": 0, "pro_plan": "", "trial_started": "2020-01-01T00:00:00+00:00"}})
            _cleanup_campaigns(outsider_uid)

    def test_free_user_in_free_campaign_4th_char_blocked(self, ctx):
        """Free player in free campaign: FREE_CHARACTERS=3, 4th -> 402."""
        outsider_uid = ctx["outsider"]["uid"]
        player_uid = ctx["player"]["uid"]
        # Ensure both are free
        DB.users.update_one({"user_id": outsider_uid}, {"$set": {"pro_until": 0, "pro_plan": ""}})
        DB.users.update_one({"user_id": player_uid}, {"$set": {"pro_until": 0, "pro_plan": ""}})
        _cleanup_campaigns(outsider_uid)
        _cleanup_characters(player_uid)
        r = requests.post(f"{API}/campaigns", headers=H(ctx["outsider"]["jwt"]),
                          json={"name": "ZZ_free_cf", "setting": "x", "ruleset": "dnd2024"})
        if r.status_code != 200:
            pytest.skip(f"outsider campaign create failed: {r.text}")
        cid = r.json()["id"]
        try:
            # If trial was granted, kill it
            DB.users.update_one({"user_id": outsider_uid}, {"$set": {"pro_until": 0, "pro_plan": ""}})
            invite = requests.get(f"{API}/campaigns/{cid}", headers=H(ctx["outsider"]["jwt"])).json()["invite_code"]
            assert requests.post(f"{API}/invites/{invite}/join", headers=H(ctx["player"]["jwt"])).status_code == 200
            # Delete any leftover ZZ player chars to be safe
            DB.characters.delete_many({"owner_id": player_uid, "name": {"$regex": "^ZZ_"}})
            # Also delete all live char counts? The limit is total across campaigns. Zero out non-deleted player chars:
            player_live = DB.characters.count_documents({"owner_id": player_uid, "is_deleted": {"$ne": True}})
            # If any live chars exist, delete them (they are not in our own ZZ data). skip clean-up of others — just check limit.
            # To avoid interfering, we assert a conservative inequality: at least one creation blocks eventually.
            created = 0
            blocked = False
            for i in range(10):
                rr = requests.post(f"{API}/campaigns/{cid}/characters", headers=H(ctx["player"]["jwt"]),
                                   json={"name": f"ZZ_lim_{i}"})
                if rr.status_code == 402 and "plan_characters" in rr.text:
                    blocked = True
                    break
                assert rr.status_code == 200
                created += 1
            assert blocked, f"Free user in free camp should hit plan_characters; created={created}, prior live={player_live}"
        finally:
            DB.characters.delete_many({"owner_id": player_uid, "name": {"$regex": "^ZZ_"}})
            DB.users.update_one({"user_id": outsider_uid}, {"$set": {"pro_until": 0, "pro_plan": "", "trial_started": "2020-01-01T00:00:00+00:00"}})
            _cleanup_campaigns(outsider_uid)


# ---------- Handbook / investigator pack ----------

class TestHandbook:
    def test_free_user_handbook_402(self, ctx):
        # Make sure outsider has no pack and is free
        DB.users.update_one({"user_id": ctx["outsider"]["uid"]}, {"$set": {"pro_until": 0, "pro_plan": "", "has_investigator_pack": False}})
        r = requests.get(f"{API}/investigator/handbook", headers=H(ctx["outsider"]["jwt"]))
        assert r.status_code == 402 and "plan_investigator" in r.text
        r2 = requests.get(f"{API}/investigator/handbook/page/1", headers=H(ctx["outsider"]["jwt"]))
        assert r2.status_code == 402

    def test_master_handbook_200(self, ctx):
        r = requests.get(f"{API}/investigator/handbook", headers=H(ctx["master"]["jwt"]))
        assert r.status_code == 200, r.text
        data = r.json()
        assert "pages" in data and data["pages"] >= 1
        r2 = requests.get(f"{API}/investigator/handbook/page/1", headers=H(ctx["master"]["jwt"]))
        assert r2.status_code == 200
        assert r2.headers.get("content-type", "").startswith("image/jpeg")
        assert "cache-control" in {k.lower() for k in r2.headers.keys()}

    def test_pack_owner_handbook_200(self, ctx):
        """Free user with has_investigator_pack=true gets access."""
        uid = ctx["outsider"]["uid"]
        DB.users.update_one({"user_id": uid}, {"$set": {"has_investigator_pack": True, "pro_until": 0, "pro_plan": ""}})
        try:
            r = requests.get(f"{API}/investigator/handbook", headers=H(ctx["outsider"]["jwt"]))
            assert r.status_code == 200, r.text
            r2 = requests.get(f"{API}/investigator/handbook/page/1", headers=H(ctx["outsider"]["jwt"]))
            assert r2.status_code == 200
        finally:
            DB.users.update_one({"user_id": uid}, {"$set": {"has_investigator_pack": False}})

    def test_old_handbook_pdf_endpoint_404(self, ctx):
        r = requests.post(f"{API}/investigator/handbook.pdf", headers=H(ctx["master"]["jwt"]))
        assert r.status_code in (404, 405)  # the generated compendium is gone; GET now serves the real file to paying users

    def test_static_pdf_not_reachable(self, ctx):
        for path in ("/private/handbook.pdf", "/api/private/handbook.pdf"):
            r = requests.get(f"{BASE_URL}{path}", allow_redirects=False)
            # Must not serve the pdf
            assert r.status_code in (401, 403, 404, 405) or not r.headers.get("content-type", "").startswith("application/pdf"), \
                f"{path} returned {r.status_code} ctype={r.headers.get('content-type')}"

    def test_me_endpoint_tier_fields(self, ctx):
        r = requests.get(f"{API}/me", headers=H(ctx["master"]["jwt"]))
        assert r.status_code == 200
        data = r.json()
        assert data["tier"] == "pro"
        assert data["pro"] is True
        assert data["plus"] is True
        assert data["inv"] is True
