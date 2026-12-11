"""Iteration 11: session clock, stabilize endpoint, act 'death' kind."""
import os, subprocess, json, time, requests, pytest

API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"


@pytest.fixture(scope="module")
def tokens():
    out = subprocess.check_output(["python3", "/app/backend/tests/authz_matrix.py", "tokens"], text=True).strip()
    return json.loads(out)


def hdr(t):
    return {"Authorization": f"Bearer {t}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def camp(tokens):
    # New campaign + session owned by A (zz_master)
    r = requests.post(f"{API}/campaigns", headers=hdr(tokens["A"]), json={"name": "ZZ Iter11"}, timeout=30)
    assert r.status_code == 200, r.text
    cid = r.json()["id"]
    r2 = requests.post(f"{API}/campaigns/{cid}/sessions", headers=hdr(tokens["A"]), json={"name": "ZZ Iter11 Scene"}, timeout=30)
    assert r2.status_code == 200, r2.text
    sid = r2.json()["id"]
    yield {"cid": cid, "sid": sid}
    requests.delete(f"{API}/sessions/{sid}", headers=hdr(tokens["A"]), timeout=30)
    requests.delete(f"{API}/campaigns/{cid}", headers=hdr(tokens["A"]), timeout=30)


class TestClock:
    def test_default_clock_is_480(self, tokens, camp):
        r = requests.get(f"{API}/sessions/{camp['sid']}", headers=hdr(tokens["A"]), timeout=30)
        assert r.status_code == 200
        assert r.json().get("clock") == 480

    def test_clock_advance_persists(self, tokens, camp):
        doc = requests.get(f"{API}/sessions/{camp['sid']}", headers=hdr(tokens["A"]), timeout=30).json()
        doc["clock"] = 480 + 10
        r = requests.put(f"{API}/sessions/{camp['sid']}", headers=hdr(tokens["A"]), json=doc, timeout=30)
        assert r.status_code == 200
        r2 = requests.get(f"{API}/sessions/{camp['sid']}", headers=hdr(tokens["A"]), timeout=30)
        assert r2.json()["clock"] == 490

    def test_clock_rejects_negative(self, tokens, camp):
        doc = requests.get(f"{API}/sessions/{camp['sid']}", headers=hdr(tokens["A"]), timeout=30).json()
        doc["clock"] = -5
        r = requests.put(f"{API}/sessions/{camp['sid']}", headers=hdr(tokens["A"]), json=doc, timeout=30)
        assert r.status_code == 422


class TestStabilize:
    def test_stabilize_sets_s3_with_hours(self, tokens, camp):
        ch_body = {"name": "TEST_DownHero", "cls": "fighter", "species": "Human",
                   "background": "Soldier", "level": 1, "abilities": {"str": 14, "dex": 12, "con": 12, "int": 10, "wis": 10, "cha": 10},
                   "extra": {"death": {"s": 0, "f": 1}}, "hp_current": 0}
        r = requests.post(f"{API}/campaigns/{camp['cid']}/characters", headers=hdr(tokens["A"]), json=ch_body, timeout=30)
        assert r.status_code == 200, r.text
        chid = r.json()["id"]
        try:
            r2 = requests.post(f"{API}/characters/{chid}/stabilize", headers=hdr(tokens["A"]), timeout=30)
            assert r2.status_code == 200, r2.text
            got = requests.get(f"{API}/characters/{chid}", headers=hdr(tokens["A"]), timeout=30).json()
            dz = got.get("extra", {}).get("death", {})
            assert dz.get("s") == 3
            assert dz.get("f") == 1  # failures preserved
            assert 1 <= dz.get("h", 0) <= 4
        finally:
            requests.delete(f"{API}/characters/{chid}", headers=hdr(tokens["A"]), timeout=30)

    def test_stabilize_rejects_dead(self, tokens, camp):
        ch_body = {"name": "TEST_DeadHero", "cls": "fighter", "species": "Human",
                   "background": "Soldier", "level": 1, "abilities": {"str": 14, "dex": 12, "con": 12, "int": 10, "wis": 10, "cha": 10},
                   "extra": {"death": {"s": 0, "f": 3}}, "hp_current": 0}
        r = requests.post(f"{API}/campaigns/{camp['cid']}/characters", headers=hdr(tokens["A"]), json=ch_body, timeout=30)
        chid = r.json()["id"]
        try:
            r2 = requests.post(f"{API}/characters/{chid}/stabilize", headers=hdr(tokens["A"]), timeout=30)
            assert r2.status_code == 409
        finally:
            requests.delete(f"{API}/characters/{chid}", headers=hdr(tokens["A"]), timeout=30)


class TestActDeath:
    def test_act_death_kind_is_accepted(self, tokens, camp):
        # Even with a non-matching turn, the request must not 422 on 'death' kind (schema allows it).
        r2 = requests.post(f"{API}/sessions/{camp['sid']}/act", headers=hdr(tokens["A"]), json={"kind": "death", "used": True}, timeout=30)
        assert r2.status_code != 422, r2.text

    def test_act_rejects_invalid_kind(self, tokens, camp):
        r = requests.post(f"{API}/sessions/{camp['sid']}/act", headers=hdr(tokens["A"]), json={"kind": "jump", "used": True}, timeout=30)
        assert r.status_code == 422
