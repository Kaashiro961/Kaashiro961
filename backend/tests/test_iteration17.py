"""Iteration 17 — LIVE SYNC rev counters, VTT /poll, secret stripping, character summary.

Uses Clerk dev tokens (master A, player B, outsider C) from tests/authz_matrix.py helpers,
creates ZZ-prefixed campaigns/characters and soft-deletes them on teardown.
"""
import json
import os
import subprocess
import time

import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"


# ---------------- fixtures ----------------

@pytest.fixture(scope="module")
def tokens():
    """Three Clerk dev JWTs via the same helper authz_matrix uses, so we never leak the SK."""
    out = subprocess.check_output(
        ["python3", "/app/backend/tests/authz_matrix.py", "tokens"],
        stderr=subprocess.DEVNULL, timeout=90,
    ).decode().strip()
    # tokens script prints a few PASS lines above the JSON; grab last non-empty line
    line = [x for x in out.splitlines() if x.strip().startswith("{")][-1]
    data = json.loads(line)
    # also mint an outsider token with Clerk directly for the authz tests
    sk = os.environ["CLERK_SECRET_KEY"]
    h = {"Authorization": "Bearer " + sk, "Content-Type": "application/json", "User-Agent": "emergent-test"}
    email = "zz_outsider+clerk_test@example.com"
    arr = requests.get(f"https://api.clerk.com/v1/users?email_address={requests.utils.quote(email)}", headers=h, timeout=30).json()
    if arr:
        uid_c = arr[0]["id"]
    else:
        uid_c = requests.post("https://api.clerk.com/v1/users", headers=h, json={"email_address": [email], "first_name": "Outsider", "password": "Test-pass-12345!", "skip_password_checks": True}, timeout=30).json()["id"]
    sid = requests.post("https://api.clerk.com/v1/sessions", headers=h, json={"user_id": uid_c}, timeout=30).json()["id"]
    tok_c = requests.post(f"https://api.clerk.com/v1/sessions/{sid}/tokens", headers=h, json={"expires_in_seconds": 3000}, timeout=30).json()["jwt"]
    data["C"] = tok_c
    data["idc"] = uid_c
    return data


def _h(tok):
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def created(tokens):
    """{'campaigns':[ids], 'characters':[ids]} — only ZZ-prefixed items are tracked."""
    bag = {"campaigns": [], "characters": []}
    yield bag
    for cid in bag["campaigns"]:
        try:
            r = requests.get(f"{API}/campaigns/{cid}", headers=_h(tokens["A"]), timeout=15)
            if r.status_code == 200 and r.json().get("name", "").startswith("ZZ"):
                requests.delete(f"{API}/campaigns/{cid}", headers=_h(tokens["A"]), timeout=15)
        except Exception:
            pass


@pytest.fixture(scope="module")
def campaign(tokens, created):
    """A fresh master-owned campaign with the player joined and all sections open."""
    r = requests.post(f"{API}/campaigns", headers=_h(tokens["A"]), json={"name": f"ZZ Iter17 {int(time.time())}"}, timeout=30)
    assert r.status_code == 200, r.text
    camp = r.json()
    cid = camp["id"]
    created["campaigns"].append(cid)
    # player joins
    assert requests.post(f"{API}/invites/{camp['invite_code']}/join", headers=_h(tokens["B"]), timeout=30).status_code == 200
    # open world+timeline+tabletop so player sees Codex, etc.
    requests.put(f"{API}/campaigns/{cid}", headers=_h(tokens["A"]),
                 json={"name": camp["name"], "player_sections": ["characters", "world", "timeline", "tabletop", "maps"]},
                 timeout=30)
    return cid


# ---------------- /campaigns/{cid}/rev ----------------

class TestRev:
    def test_rev_outsider_404(self, tokens, campaign):
        r = requests.get(f"{API}/campaigns/{campaign}/rev", headers=_h(tokens["C"]), timeout=15)
        assert r.status_code == 404

    def test_rev_player_200(self, tokens, campaign):
        r = requests.get(f"{API}/campaigns/{campaign}/rev", headers=_h(tokens["B"]), timeout=15)
        assert r.status_code == 200
        assert isinstance(r.json(), dict)

    def _rev(self, tok, cid, key):
        d = requests.get(f"{API}/campaigns/{cid}/rev", headers=_h(tok), timeout=15).json()
        return int(d.get(key, 0))

    def test_characters_counter_bumps(self, tokens, campaign, created):
        before = self._rev(tokens["A"], campaign, "characters")
        r = requests.post(f"{API}/campaigns/{campaign}/characters", headers=_h(tokens["A"]),
                          json={"name": f"ZZ RevChar {int(time.time()*1000)}"}, timeout=30)
        assert r.status_code == 200, r.text
        chid = r.json()["id"]
        created["characters"].append(chid)
        after_c = self._rev(tokens["A"], campaign, "characters")
        assert after_c > before

        # update bumps too
        up = requests.put(f"{API}/characters/{chid}", headers=_h(tokens["A"]),
                          json={**r.json(), "name": r.json()["name"] + "-x"}, timeout=30)
        assert up.status_code == 200
        after_u = self._rev(tokens["A"], campaign, "characters")
        assert after_u > after_c

        # delete bumps too
        assert requests.delete(f"{API}/characters/{chid}", headers=_h(tokens["A"]), timeout=15).status_code == 200
        after_d = self._rev(tokens["A"], campaign, "characters")
        assert after_d > after_u

    def test_entities_counter_bumps(self, tokens, campaign):
        before = self._rev(tokens["A"], campaign, "entities")
        r = requests.post(f"{API}/campaigns/{campaign}/entities", headers=_h(tokens["A"]),
                          json={"name": f"ZZ RevEnt {int(time.time()*1000)}"}, timeout=30)
        assert r.status_code == 200, r.text
        assert self._rev(tokens["A"], campaign, "entities") > before

    def test_campaign_put_bumps_campaigns(self, tokens, campaign):
        before = self._rev(tokens["A"], campaign, "campaigns")
        r = requests.put(f"{API}/campaigns/{campaign}", headers=_h(tokens["A"]),
                         json={"name": f"ZZ Iter17 Bump {int(time.time())}"}, timeout=30)
        assert r.status_code == 200
        assert self._rev(tokens["A"], campaign, "campaigns") > before


# ---------------- /sessions/{sid}/poll ----------------

@pytest.fixture(scope="module")
def session_id(tokens, campaign):
    r = requests.post(f"{API}/campaigns/{campaign}/sessions", headers=_h(tokens["A"]),
                      json={"name": "ZZ PollTable"}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["id"]


class TestPoll:
    def test_poll_outsider_404(self, tokens, session_id):
        r = requests.get(f"{API}/sessions/{session_id}/poll?rev=-1", headers=_h(tokens["C"]), timeout=15)
        assert r.status_code == 404

    def test_poll_full_then_same(self, tokens, session_id):
        r = requests.get(f"{API}/sessions/{session_id}/poll?rev=-1", headers=_h(tokens["A"]), timeout=15)
        assert r.status_code == 200
        full = r.json()
        assert full.get("same") is not True
        assert "rev" in full and isinstance(full["rev"], int)
        rev = full["rev"]

        # call with the current rev → {same: true}
        same = requests.get(f"{API}/sessions/{session_id}/poll?rev={rev}", headers=_h(tokens["A"]), timeout=15).json()
        assert same == {"same": True}

    def test_chat_bumps_rev_and_returns_full(self, tokens, session_id):
        rev = requests.get(f"{API}/sessions/{session_id}/poll?rev=-1", headers=_h(tokens["A"]), timeout=15).json()["rev"]
        chat = requests.post(f"{API}/sessions/{session_id}/chat", headers=_h(tokens["A"]),
                             json={"text": "ZZ hello"}, timeout=15)
        assert chat.status_code in (200, 204), chat.text
        again = requests.get(f"{API}/sessions/{session_id}/poll?rev={rev}", headers=_h(tokens["A"]), timeout=15).json()
        assert again.get("same") is not True
        assert again["rev"] > rev

    def test_sessions_put_does_not_bump_sessions_counter(self, tokens, campaign, session_id):
        """Review req: PUT /sessions/{sid} must NOT increment a 'sessions' rev counter."""
        before = requests.get(f"{API}/campaigns/{campaign}/rev", headers=_h(tokens["A"]), timeout=15).json()
        s = requests.get(f"{API}/sessions/{session_id}", headers=_h(tokens["A"]), timeout=15).json()
        up = requests.put(f"{API}/sessions/{session_id}", headers=_h(tokens["A"]), json={**s, "notes": "zz-note"}, timeout=30)
        assert up.status_code == 200, up.text
        after = requests.get(f"{API}/campaigns/{campaign}/rev", headers=_h(tokens["A"]), timeout=15).json()
        assert int(after.get("sessions", 0)) == int(before.get("sessions", 0)), (before, after)

    def test_player_poll_strips_master_only(self, tokens, session_id):
        # master adds a hidden token & a note
        s = requests.get(f"{API}/sessions/{session_id}", headers=_h(tokens["A"]), timeout=15).json()
        s2 = {**s,
              "tokens": (s.get("tokens") or []) + [{"id": "zzhid1", "x": 100, "y": 100, "hidden": True}],
              "notes": "secret master notes"}
        up = requests.put(f"{API}/sessions/{session_id}", headers=_h(tokens["A"]), json=s2, timeout=30)
        assert up.status_code == 200, up.text

        pr = requests.get(f"{API}/sessions/{session_id}/poll?rev=-1", headers=_h(tokens["B"]), timeout=15).json()
        assert pr.get("notes", "") == ""
        assert pr.get("inbox", {}) in ({}, None)
        assert all(t.get("id") != "zzhid1" for t in pr.get("tokens", [])), pr.get("tokens")


# ---------------- character summary / secret ----------------

class TestSummarySecret:
    def test_player_cannot_read_other_secret(self, tokens, campaign, created):
        """Review req: secret is stripped from non-owner players; summary is visible."""
        r = requests.post(f"{API}/campaigns/{campaign}/characters", headers=_h(tokens["A"]),
                          json={"name": f"ZZ Secr {int(time.time()*1000)}",
                                "summary": "a short public bio",
                                "secret": "MASTER_ONLY_SECRET"},
                          timeout=30)
        assert r.status_code == 200, r.text
        ch = r.json()
        created["characters"].append(ch["id"])
        assert ch["summary"] == "a short public bio"
        assert ch["secret"] == "MASTER_ONLY_SECRET"

        # Player (non-owner) list view
        lst = requests.get(f"{API}/campaigns/{campaign}/characters", headers=_h(tokens["B"]), timeout=15).json()
        found = [x for x in lst if x["id"] == ch["id"]]
        assert found, "player should see the master's character in the open characters section"
        assert found[0]["summary"] == "a short public bio"
        assert found[0]["secret"] == "", f"secret must be stripped for non-owner player, got {found[0]['secret']!r}"

        # Player (non-owner) single-doc GET
        g = requests.get(f"{API}/characters/{ch['id']}", headers=_h(tokens["B"]), timeout=15).json()
        assert g["summary"] == "a short public bio"
        assert g["secret"] == ""

        # Master still gets the secret
        gm = requests.get(f"{API}/characters/{ch['id']}", headers=_h(tokens["A"]), timeout=15).json()
        assert gm["secret"] == "MASTER_ONLY_SECRET"

    def test_owner_player_keeps_secret(self, tokens, campaign, created):
        # player creates a character of their own
        r = requests.post(f"{API}/campaigns/{campaign}/characters", headers=_h(tokens["B"]),
                          json={"name": f"ZZ Mine {int(time.time()*1000)}",
                                "summary": "mine", "secret": "MY_PRIVATE"},
                          timeout=30)
        assert r.status_code == 200, r.text
        ch = r.json()
        created["characters"].append(ch["id"])
        assert ch["secret"] == "MY_PRIVATE"

        got = requests.get(f"{API}/characters/{ch['id']}", headers=_h(tokens["B"]), timeout=15).json()
        assert got["secret"] == "MY_PRIVATE"

    def test_player_cannot_write_other_secret_via_put(self, tokens, campaign, created):
        """Even if a non-owner player had a 403-bypassing role, the secret field must be preserved
        from the old doc (server.py:772-773). Here a non-owner player should be 403'd outright
        on PUT of someone else's character — that is the live-sync concerns' parallel safety test."""
        r = requests.post(f"{API}/campaigns/{campaign}/characters", headers=_h(tokens["A"]),
                          json={"name": f"ZZ KeepSecret {int(time.time()*1000)}", "secret": "KEEP"}, timeout=30)
        assert r.status_code == 200
        ch = r.json()
        created["characters"].append(ch["id"])
        put = requests.put(f"{API}/characters/{ch['id']}", headers=_h(tokens["B"]),
                           json={**ch, "secret": "HACK"}, timeout=30)
        # non-owner player can't edit someone else's character at all
        assert put.status_code == 403


# ---------------- optimistic HP save persistence ----------------

class TestCharacterUpdatePersistence:
    def test_rapid_hp_updates_persist(self, tokens, campaign, created):
        r = requests.post(f"{API}/campaigns/{campaign}/characters", headers=_h(tokens["A"]),
                          json={"name": f"ZZ HP {int(time.time()*1000)}", "hp_current": 20}, timeout=30)
        assert r.status_code == 200
        ch = r.json()
        created["characters"].append(ch["id"])
        # simulate 5 rapid clicks reducing HP
        final = 20
        for new_hp in (19, 18, 17, 16, 15):
            up = requests.put(f"{API}/characters/{ch['id']}", headers=_h(tokens["A"]),
                              json={**ch, "hp_current": new_hp}, timeout=30)
            assert up.status_code == 200
            final = new_hp
        # reload
        got = requests.get(f"{API}/characters/{ch['id']}", headers=_h(tokens["A"]), timeout=15).json()
        assert got["hp_current"] == final
