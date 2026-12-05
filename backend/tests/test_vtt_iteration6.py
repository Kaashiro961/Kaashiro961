"""Backend tests for iteration 6 (virtual tabletop): ping, area, endturn, rtc, turn mode, vision."""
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


@pytest.fixture(scope="module")
def creds():
    ida, A = _clerk_token("zz_master+clerk_test@example.com")
    idb, B = _clerk_token("zz_player+clerk_test@example.com")
    idc, C = _clerk_token("zz_outsider+clerk_test@example.com")
    return {"ida": ida, "A": A, "idb": idb, "B": B, "idc": idc, "C": C}


def _call(tok, method, path, body=None):
    r = requests.request(method, API + path,
                         headers={"Authorization": f"Bearer {tok}"} if tok else {},
                         json=body, timeout=30)
    try:
        return r.status_code, r.json()
    except Exception:
        return r.status_code, None


@pytest.fixture(scope="module")
def scene(creds):
    """Create a ZZ campaign, join player, create a session with a character token owned by player."""
    A, B = creds["A"], creds["B"]
    ida, idb = creds["ida"], creds["idb"]
    st, camp = _call(A, "POST", "/campaigns", {"name": f"ZZ VTT6 {int(time.time())}"})
    assert st == 200
    cid = camp["id"]
    _call(B, "POST", f"/invites/{camp['invite_code']}/join")
    # Player creates a character
    _, pc = _call(B, "POST", f"/campaigns/{cid}/characters", {"name": "TEST_PC"})
    pcid = pc["id"]
    # Master creates a session with tokens
    tokens = [
        {"id": "tpc", "name": "P", "kind": "character", "ref": pcid, "x": 50, "y": 50, "size": 1, "speed": 6, "vision": 12},
        {"id": "tmaster", "name": "M", "kind": "character", "ref": "", "x": 100, "y": 100, "size": 1},
        {"id": "tmon", "name": "Mon", "kind": "monster", "x": 400, "y": 400, "size": 1},
    ]
    # fog covers a grid roughly: cover cells 20,20 to 25,25 (far from player start 1,1)
    fog = [f"{x},{y}" for x in range(0, 30) for y in range(0, 20)]
    st, s = _call(A, "POST", f"/campaigns/{cid}/sessions", {
        "name": "Arena6", "map": {"grid": 50, "cols": 30, "rows": 20},
        "tokens": tokens, "fog": fog, "fog_enabled": True, "vision": "live",
    })
    assert st == 200, s
    sid = s["id"]
    yield {"cid": cid, "sid": sid, "pcid": pcid}
    # cleanup
    _call(A, "DELETE", f"/campaigns/{cid}")


# ---------- PING ----------
class TestPing:
    def test_ping_stored_and_visible(self, scene, creds):
        sid = scene["sid"]
        st, body = _call(creds["A"], "POST", f"/sessions/{sid}/ping", {"id": "p1", "x": 123.4, "y": 56.7})
        assert st == 200
        assert body["x"] == 123.4 and body["y"] == 56.7 and body["id"] == "p1"
        # Player GET returns the ping in 'pings'
        st, ps = _call(creds["B"], "GET", f"/sessions/{sid}")
        assert st == 200
        pings = ps.get("pings") or []
        assert any(p["id"] == "p1" for p in pings)
        # Master GET inbox contains pings
        st, ms = _call(creds["A"], "GET", f"/sessions/{sid}")
        inbox_pings = (ms.get("inbox") or {}).get("pings") or {}
        assert "p1" in inbox_pings

    def test_ping_outsider_404(self, scene, creds):
        st, _ = _call(creds["C"], "POST", f"/sessions/{scene['sid']}/ping", {"id": "px", "x": 0, "y": 0})
        assert st == 404

    def test_ping_bad_id_422(self, scene, creds):
        st, _ = _call(creds["A"], "POST", f"/sessions/{scene['sid']}/ping", {"id": "a.b$c", "x": 0, "y": 0})
        assert st == 422


# ---------- AREA ----------
class TestArea:
    def test_player_can_place_area(self, scene, creds):
        sid = scene["sid"]
        st, body = _call(creds["B"], "POST", f"/sessions/{sid}/area", {
            "id": "ar1", "shape": "circle", "size": 2, "color": "#ff8800", "label": "Fireball", "rot": 0, "x": 100, "y": 100})
        assert st == 200, body
        # Player GET sees it immediately in 'areas'
        st, ps = _call(creds["B"], "GET", f"/sessions/{sid}")
        assert st == 200
        assert any(a.get("id") == "ar1" for a in ps["areas"])

    def test_validation_errors(self, scene, creds):
        sid = scene["sid"]
        # bad shape
        st, _ = _call(creds["A"], "POST", f"/sessions/{sid}/area", {
            "id": "arX", "shape": "triangle", "size": 2, "color": "#ff8800", "x": 0, "y": 0})
        assert st == 422
        # bad color
        st, _ = _call(creds["A"], "POST", f"/sessions/{sid}/area", {
            "id": "arY", "shape": "circle", "size": 2, "color": "orange", "x": 0, "y": 0})
        assert st == 422
        # bad id
        st, _ = _call(creds["A"], "POST", f"/sessions/{sid}/area", {
            "id": "a.b$c", "shape": "circle", "size": 2, "color": "#ff8800", "x": 0, "y": 0})
        assert st == 422

    def test_max_20_areas(self, scene, creds):
        sid = scene["sid"]
        # already 1 or 2 from previous tests; fill up to 20
        for i in range(25):
            _call(creds["A"], "POST", f"/sessions/{sid}/area", {
                "id": f"A{i:02d}", "shape": "circle", "size": 1, "color": "#112233", "x": 0, "y": 0})
        st, _ = _call(creds["A"], "POST", f"/sessions/{sid}/area", {
            "id": "overflow", "shape": "circle", "size": 1, "color": "#112233", "x": 0, "y": 0})
        assert st == 429
        # cleanup inbox: master ACKs
        _, ms = _call(creds["A"], "GET", f"/sessions/{sid}")
        _call(creds["A"], "PUT", f"/sessions/{sid}", {**ms, "inbox_seen": time.time() * 1000 + 5000, "inbox": {}})


# ---------- RTC ----------
class TestRtc:
    def test_rtc_peers_and_signals(self, scene, creds):
        sid = scene["sid"]
        # A polls once; B polls once -> should see A as peer.
        st, ra = _call(creds["A"], "POST", f"/sessions/{sid}/rtc", {"send": [], "leave": False})
        assert st == 200
        assert "me" in ra and ra["me"] == creds["ida"]
        st, rb = _call(creds["B"], "POST", f"/sessions/{sid}/rtc", {"send": [], "leave": False})
        peers_b = [p["uid"] for p in rb["peers"]]
        assert creds["ida"] in peers_b
        # A polls again -> B now visible
        st, ra2 = _call(creds["A"], "POST", f"/sessions/{sid}/rtc", {"send": [], "leave": False})
        peers_a = [p["uid"] for p in ra2["peers"]]
        assert creds["idb"] in peers_a

        # A sends a signal to B
        _, _ = _call(creds["A"], "POST", f"/sessions/{sid}/rtc", {"send": [{"to": creds["idb"], "data": {"sdp": "hello"}}]})
        _, rb2 = _call(creds["B"], "POST", f"/sessions/{sid}/rtc", {"send": []})
        signals = rb2["signals"]
        assert any(s["data"].get("sdp") == "hello" and s["from"] == creds["ida"] for s in signals)
        # Second poll should NOT return the same signal
        _, rb3 = _call(creds["B"], "POST", f"/sessions/{sid}/rtc", {"send": []})
        assert not any(s["data"].get("sdp") == "hello" for s in rb3["signals"])

    def test_rtc_leave_removes_peer(self, scene, creds):
        sid = scene["sid"]
        _call(creds["B"], "POST", f"/sessions/{sid}/rtc", {"send": [], "leave": True})
        _, ra = _call(creds["A"], "POST", f"/sessions/{sid}/rtc", {"send": []})
        assert creds["idb"] not in [p["uid"] for p in ra["peers"]]

    def test_rtc_outsider_404(self, scene, creds):
        st, _ = _call(creds["C"], "POST", f"/sessions/{scene['sid']}/rtc", {"send": []})
        assert st == 404


# ---------- END TURN ----------
class TestEndTurn:
    def test_endturn_requires_turn_mode(self, scene, creds):
        sid = scene["sid"]
        # ensure turn_mode off
        _, ms = _call(creds["A"], "GET", f"/sessions/{sid}")
        _call(creds["A"], "PUT", f"/sessions/{sid}", {**ms, "turn_mode": False, "initiative": []})
        st, _ = _call(creds["A"], "POST", f"/sessions/{sid}/endturn", None)
        assert st == 403

    def test_endturn_only_active_owner(self, scene, creds):
        sid = scene["sid"]
        _, ms = _call(creds["A"], "GET", f"/sessions/{sid}")
        # initiative: player's token (tpc) highest -> active
        initiative = [{"tokenId": "tpc", "init": 20}, {"tokenId": "tmon", "init": 10}]
        _call(creds["A"], "PUT", f"/sessions/{sid}", {**ms, "turn_mode": True, "initiative": initiative, "turn": 0})
        # Player owns tpc and it's active -> 200
        st, _ = _call(creds["B"], "POST", f"/sessions/{sid}/endturn", None)
        assert st == 200
        # Outsider -> 404
        st, _ = _call(creds["C"], "POST", f"/sessions/{sid}/endturn", None)
        assert st == 404
        # Advance turn: now tmon is active, player no longer owns active -> 403
        _, ms2 = _call(creds["A"], "GET", f"/sessions/{sid}")
        _call(creds["A"], "PUT", f"/sessions/{sid}", {**ms2, "turn": 1, "inbox": {}})
        st, _ = _call(creds["B"], "POST", f"/sessions/{sid}/endturn", None)
        assert st == 403


# ---------- TURN-MODE MOVE BUDGET ----------
class TestTurnModeMove:
    def test_player_blocked_when_not_active(self, scene, creds):
        sid = scene["sid"]
        _, ms = _call(creds["A"], "GET", f"/sessions/{sid}")
        # tmon active, player owns tpc (not active)
        _call(creds["A"], "PUT", f"/sessions/{sid}", {**ms, "turn_mode": True,
            "initiative": [{"tokenId": "tmon", "init": 20}, {"tokenId": "tpc", "init": 10}],
            "turn": 0, "round": 1, "inbox": {}, "moved": {}})
        st, _ = _call(creds["B"], "POST", f"/sessions/{sid}/move", {"token_id": "tpc", "x": 100, "y": 50})
        assert st == 403

    def test_move_budget_resets_after_turn_advance(self, scene, creds):
        sid = scene["sid"]
        _, ms = _call(creds["A"], "GET", f"/sessions/{sid}")
        # Make tpc active, fresh round:turn
        _call(creds["A"], "PUT", f"/sessions/{sid}", {**ms, "turn_mode": True,
            "initiative": [{"tokenId": "tpc", "init": 20}, {"tokenId": "tmon", "init": 10}],
            "turn": 0, "round": 2, "inbox": {}, "moved": {},
            "tokens": [{**t, "x": 50, "y": 50} if t["id"] == "tpc" else t for t in ms["tokens"]]})
        g = 50  # 1 square = 50 px; speed 6 squares -> 300 px
        # Move 6 squares (300px diagonal) = 6 squares chebyshev -> within budget
        st, _ = _call(creds["B"], "POST", f"/sessions/{sid}/move", {"token_id": "tpc", "x": 50 + 6 * g, "y": 50})
        assert st == 200
        # Next move 1 more square should exceed
        st, _ = _call(creds["B"], "POST", f"/sessions/{sid}/move", {"token_id": "tpc", "x": 50 + 7 * g, "y": 50})
        assert st == 403, "Expected 403 when exceeding move budget"
        # Master advances turn
        _, ms2 = _call(creds["A"], "GET", f"/sessions/{sid}")
        _call(creds["A"], "PUT", f"/sessions/{sid}", {**ms2, "turn": 1, "inbox_seen": time.time()*1000+5000, "inbox": {}})
        # Now active is tmon (not tpc) -> player can't move again; but the test is that budget key changed
        # Switch active back to tpc via new round
        _, ms3 = _call(creds["A"], "GET", f"/sessions/{sid}")
        _call(creds["A"], "PUT", f"/sessions/{sid}", {**ms3, "turn": 0, "round": 3, "inbox": {}, "moved": {}})
        st, _ = _call(creds["B"], "POST", f"/sessions/{sid}/move", {"token_id": "tpc", "x": 50 + g, "y": 50})
        assert st == 200

    def test_turn_mode_off_unrestricted(self, scene, creds):
        sid = scene["sid"]
        _, ms = _call(creds["A"], "GET", f"/sessions/{sid}")
        _call(creds["A"], "PUT", f"/sessions/{sid}", {**ms, "turn_mode": False, "initiative": [], "inbox": {}})
        st, body = _call(creds["B"], "POST", f"/sessions/{sid}/move", {"token_id": "tpc", "x": 0, "y": 0})
        assert st == 200
        # response body is exactly {x,y}
        assert set(body.keys()) == {"x", "y"}


# ---------- VISION ----------
class TestVision:
    def test_vision_level_422(self, scene, creds):
        cid = scene["cid"]
        st, _ = _call(creds["A"], "POST", f"/campaigns/{cid}/sessions",
                      {"name": "TEST_V", "weather_level": 5})
        assert st == 422
        st, _ = _call(creds["A"], "POST", f"/campaigns/{cid}/sessions",
                      {"name": "TEST_V", "weather_level": 0})
        assert st == 422

    def test_vision_live_removes_cells_in_radius(self, scene, creds):
        """Session with fog covering all cells, vision=live, a token with vision=12 at (50,50)
        should cause a player's GET to return fog WITHOUT the cells within the vision radius."""
        cid = scene["cid"]
        # Build fresh scene: all cells fogged, vision live, one character token for player
        fog = [f"{x},{y}" for x in range(30) for y in range(20)]
        tokens = [
            {"id": "tpc", "name": "P", "kind": "character", "ref": scene["pcid"],
             "x": 50, "y": 50, "size": 1, "vision": 12, "speed": 6},
        ]
        _, s = _call(creds["A"], "POST", f"/campaigns/{cid}/sessions", {
            "name": "VisTest", "map": {"grid": 50, "cols": 30, "rows": 20},
            "tokens": tokens, "fog": fog, "fog_enabled": True, "vision": "live",
        })
        sid = s["id"]
        _, ps = _call(creds["B"], "GET", f"/sessions/{sid}")
        # Not all cells should be returned (some lifted by vision)
        assert len(ps["fog"]) < 30 * 20
        # Cell at the token's position should be lifted
        assert "1,1" not in ps["fog"]
        # Far-away cell should still be fogged
        assert "28,18" in ps["fog"]

        # With vision=off, fog is returned unchanged
        _, ms = _call(creds["A"], "GET", f"/sessions/{sid}")
        _call(creds["A"], "PUT", f"/sessions/{sid}", {**ms, "vision": "off", "inbox": {}})
        _, ps2 = _call(creds["B"], "GET", f"/sessions/{sid}")
        assert len(ps2["fog"]) == 30 * 20

    def test_token_in_remaining_fog_hidden_from_player(self, scene, creds):
        cid = scene["cid"]
        fog = [f"{x},{y}" for x in range(30) for y in range(20)]
        tokens = [
            {"id": "tpc", "name": "P", "kind": "character", "ref": scene["pcid"],
             "x": 50, "y": 50, "size": 1, "vision": 4, "speed": 6},
            {"id": "tfar", "name": "Far", "kind": "monster",
             "x": 1400, "y": 900, "size": 1},
        ]
        _, s = _call(creds["A"], "POST", f"/campaigns/{cid}/sessions", {
            "name": "VisTest2", "map": {"grid": 50, "cols": 30, "rows": 20},
            "tokens": tokens, "fog": fog, "fog_enabled": True, "vision": "live",
        })
        sid = s["id"]
        _, ps = _call(creds["B"], "GET", f"/sessions/{sid}")
        ids = [t["id"] for t in ps["tokens"]]
        assert "tpc" in ids
        assert "tfar" not in ids, "far-away monster in fog should be hidden"
