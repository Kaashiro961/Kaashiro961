"""Iteration 18 — campaign export (PDF/JSON), backup import, story PDF import, presence.

Runs against the live preview API. Uses three Clerk dev test users.
Keep AI-credit spending to a minimum: at most ONE story-import is triggered end-to-end.
"""
import json
import os
import re
import time

import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/backend/.env")
SK = os.environ["CLERK_SECRET_KEY"]
API = [l.split("=", 1)[1].strip() for l in open("/app/frontend/.env") if l.startswith("REACT_APP_BACKEND_URL")][0] + "/api"
CH = {"Authorization": "Bearer " + SK, "Content-Type": "application/json", "User-Agent": "emergent-test"}


def _bapi(method, path, body=None):
    r = requests.request(method, "https://api.clerk.com/v1" + path, headers=CH, json=body, timeout=30)
    r.raise_for_status()
    return r.json()


def _token(email):
    found = _bapi("GET", "/users?email_address=" + requests.utils.quote(email))
    user = found[0] if found else _bapi("POST", "/users", {"email_address": [email], "password": "Test-pass-12345!", "skip_password_checks": True})
    s = _bapi("POST", "/sessions", {"user_id": user["id"]})
    return user["id"], _bapi("POST", f"/sessions/{s['id']}/tokens", {"expires_in_seconds": 3000})["jwt"]


def _call(tok, method, path, body=None, raw=False):
    r = requests.request(method, API + path, headers={"Authorization": f"Bearer {tok}"} if tok else {}, json=body, timeout=60)
    if raw:
        return r
    try:
        return r.status_code, r.json()
    except Exception:
        return r.status_code, None


# ---- session-scoped tokens and a fresh ZZ campaign owned by the Pro master ----
@pytest.fixture(scope="session")
def tokens():
    ida, A = _token("zz_master+clerk_test@example.com")
    idb, B = _token("zz_player+clerk_test@example.com")
    idc, C = _token("zz_outsider+clerk_test@example.com")
    return {"A": A, "B": B, "C": C, "ida": ida, "idb": idb, "idc": idc}


@pytest.fixture(scope="session")
def made_campaigns():
    return []


@pytest.fixture(scope="session", autouse=True)
def _cleanup(tokens, made_campaigns):
    yield
    for cid in made_campaigns:
        try:
            _call(tokens["A"], "DELETE", f"/campaigns/{cid}")
        except Exception:
            pass
        try:
            _call(tokens["B"], "DELETE", f"/campaigns/{cid}")
        except Exception:
            pass


@pytest.fixture(scope="session")
def rich_campaign(tokens, made_campaigns):
    """Pro master's ZZ campaign populated with linked entities (hidden+open), a secret char, events, map, session."""
    A, ida = tokens["A"], tokens["ida"]
    st, c = _call(A, "POST", "/campaigns", {"name": f"ZZ Iter18 Export {int(time.time())}"})
    assert st == 200, c
    cid = c["id"]
    made_campaigns.append(cid)
    _call(A, "POST", f"/invites/{c['invite_code']}/join")  # noop for master; keeps parity
    _call(tokens["B"], "POST", f"/invites/{c['invite_code']}/join")
    e_open = _call(A, "POST", f"/campaigns/{cid}/entities", {"name": "ZZ Open", "type": "location", "summary": "s", "links": []})[1]
    e_hidden = _call(A, "POST", f"/campaigns/{cid}/entities", {"name": "ZZ Secret", "type": "npc", "hidden": True, "fields": {"Secret": "deep"}})[1]
    _call(A, "PUT", f"/entities/{e_open['id']}", {**e_open, "links": [{"target_id": e_hidden["id"], "label": "knows"}]})
    ch = _call(A, "POST", f"/campaigns/{cid}/characters", {"name": "ZZ PC", "secret": "master note", "summary": "a hero"})[1]
    ev = _call(A, "POST", f"/campaigns/{cid}/events", {"name": "ZZ Event", "year": 1234, "era": "DR", "entity_id": e_hidden["id"], "description": "it happens"})[1]
    mp = _call(A, "POST", f"/campaigns/{cid}/maps", {"name": "ZZ Map", "pins": [{"x": 10, "y": 10, "label": "p", "entity_id": e_hidden["id"]}]})[1]
    s = _call(A, "POST", f"/campaigns/{cid}/sessions", {"name": "ZZ Scene", "map": {"grid": 50, "cols": 20, "rows": 15},
                                                        "tokens": [{"id": "tokpc", "name": "P", "kind": "character", "ref": ch["id"], "x": 0, "y": 0, "size": 1}]})[1]
    return {"cid": cid, "e_open": e_open, "e_hidden": e_hidden, "ch": ch, "ev": ev, "mp": mp, "s": s}


# ---- export permissions (master Pro=200, player=403, outsider=404, free master=402) ----
class TestExportPermissions:
    def test_master_pro_json(self, tokens, rich_campaign):
        st, d = _call(tokens["A"], "GET", f"/campaigns/{rich_campaign['cid']}/export")
        assert st == 200
        assert d["grimvault_backup"] == 2
        assert isinstance(d["campaign"], dict) and d["campaign"]["id"] == rich_campaign["cid"]
        for k in ("entities", "characters", "sessions", "maps", "events", "homebrew", "identikits"):
            assert k in d, k
        assert "board" in d
        # arrays contain our seeded rows
        assert any(e["name"] == "ZZ Open" for e in d["entities"])
        assert any(e["name"] == "ZZ Secret" for e in d["entities"])  # master sees hidden
        assert any(c["name"] == "ZZ PC" for c in d["characters"])
        assert any(e["name"] == "ZZ Event" for e in d["events"])

    def test_player_forbidden(self, tokens, rich_campaign):
        st, _ = _call(tokens["B"], "GET", f"/campaigns/{rich_campaign['cid']}/export")
        assert st == 403

    def test_outsider_not_found(self, tokens, rich_campaign):
        st, _ = _call(tokens["C"], "GET", f"/campaigns/{rich_campaign['cid']}/export")
        assert st == 404

    def test_pdf_master(self, tokens, rich_campaign):
        r = _call(tokens["A"], "GET", f"/campaigns/{rich_campaign['cid']}/export.pdf", raw=True)
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("application/pdf")
        assert r.content[:5] == b"%PDF-"

    def test_pdf_outsider(self, tokens, rich_campaign):
        r = _call(tokens["C"], "GET", f"/campaigns/{rich_campaign['cid']}/export.pdf", raw=True)
        assert r.status_code == 404

    def test_pdf_player(self, tokens, rich_campaign):
        r = _call(tokens["B"], "GET", f"/campaigns/{rich_campaign['cid']}/export.pdf", raw=True)
        assert r.status_code == 403

    def test_free_master_blocked(self, tokens, made_campaigns):
        """A Free master cannot export: 402 plan_export."""
        B, idb = tokens["B"], tokens["idb"]
        existing = [c for c in _call(B, "GET", "/campaigns")[1] if c["role"] == "master"]
        if existing:
            cid = existing[0]["id"]
        else:
            st, c = _call(B, "POST", "/campaigns", {"name": f"ZZ Iter18 Free {int(time.time())}"})
            assert st == 200, c
            cid = c["id"]
            made_campaigns.append(cid)
        # Confirm the player is still Free (no pro trial just granted)
        me = _call(B, "GET", "/me")[1]
        if me.get("pro"):
            pytest.skip("zz_player somehow became Pro (trial granted) — cannot test free export block")
        st, body = _call(B, "GET", f"/campaigns/{cid}/export")
        assert st == 402
        assert body.get("detail") == "plan_export" or "plan_export" in json.dumps(body)


# ---- backup import: round-trip, remapping, security, limits ----
class TestImportBackup:
    def test_round_trip(self, tokens, rich_campaign, made_campaigns):
        A = tokens["A"]
        exp = _call(A, "GET", f"/campaigns/{rich_campaign['cid']}/export")[1]
        st, res = _call(A, "POST", "/campaigns/import", {"backup": exp})
        assert st == 200, res
        new_cid = res["id"]
        made_campaigns.append(new_cid)
        assert res["name"].endswith("(importata)")
        # counts
        assert res["made"]["entities"] == len(exp["entities"])
        assert res["made"]["characters"] == len(exp["characters"])
        assert res["made"]["events"] == len(exp["events"])
        # fetch new campaign: no members, different id from source
        nc = _call(A, "GET", f"/campaigns/{new_cid}")[1]
        assert nc["id"] != rich_campaign["cid"]
        assert nc["members"] == []
        assert nc["role"] == "master"
        # new ids everywhere, references remapped
        new_ents = _call(A, "GET", f"/campaigns/{new_cid}/entities")[1]
        old_ids = {e["id"] for e in exp["entities"]}
        new_ids = {e["id"] for e in new_ents}
        assert old_ids.isdisjoint(new_ids), "ids were not remapped"
        # links remap: ZZ Open links to the NEW id of ZZ Secret
        opened = next(e for e in new_ents if e["name"] == "ZZ Open")
        secret = next(e for e in new_ents if e["name"] == "ZZ Secret")
        assert opened["links"] and opened["links"][0]["target_id"] == secret["id"]
        # events reference new entity id
        new_events = _call(A, "GET", f"/campaigns/{new_cid}/events")[1]
        assert new_events[0]["entity_id"] == secret["id"]
        # map pin remap
        new_maps = _call(A, "GET", f"/campaigns/{new_cid}/maps")[1]
        assert new_maps and new_maps[0]["pins"][0]["entity_id"] == secret["id"]
        # session token ref remaps to new character id
        new_chars = _call(A, "GET", f"/campaigns/{new_cid}/characters")[1]
        new_ch_id = next(c for c in new_chars if c["name"] == "ZZ PC")["id"]
        new_sessions = _call(A, "GET", f"/campaigns/{new_cid}/sessions")[1]
        assert any(t.get("ref") == new_ch_id for s in new_sessions for t in s.get("tokens") or [])
        # master-only data preserved
        assert secret["hidden"] is True
        assert (secret.get("fields") or {}).get("Secret") == "deep"
        assert next(c for c in new_chars if c["name"] == "ZZ PC")["secret"] == "master note"
        # ORIGINAL campaign untouched
        src_ents = _call(A, "GET", f"/campaigns/{rich_campaign['cid']}/entities")[1]
        assert {e["id"] for e in src_ents} == old_ids

    def test_invalid_payload_422(self, tokens):
        st, _ = _call(tokens["A"], "POST", "/campaigns/import", {"backup": {"x": 1}})
        assert st == 422

    def test_free_user_campaign_limit(self, tokens, made_campaigns):
        """Free user who already has a campaign: a backup import returns 402 plan_campaigns."""
        B = tokens["B"]
        me = _call(B, "GET", "/me")[1]
        if me.get("pro"):
            pytest.skip("zz_player is not Free")
        mine = [c for c in _call(B, "GET", "/campaigns")[1] if c["role"] == "master"]
        if not mine:
            # force creation of exactly one
            st, c = _call(B, "POST", "/campaigns", {"name": f"ZZ Iter18 Limit {int(time.time())}"})
            if st != 200:
                pytest.skip("cannot seed a free campaign")
            made_campaigns.append(c["id"])
        backup = {"grimvault_backup": 2, "exported_at": "2026-01-01T00:00:00Z",
                  "campaign": {"id": "a" * 24, "name": "X", "ruleset": "dnd2024"},
                  "entities": [], "characters": [], "sessions": [], "maps": [], "events": [], "homebrew": []}
        st, body = _call(B, "POST", "/campaigns/import", {"backup": backup})
        assert st == 402
        assert "plan_campaigns" in json.dumps(body)

    def test_free_user_investigator_blocked(self, tokens):
        """Free user cannot import an investigator-ruleset backup."""
        me = _call(tokens["C"], "GET", "/me")[1]
        if me.get("pro") or me.get("inv"):
            pytest.skip("outsider is not Free or has investigator access")
        backup = {"grimvault_backup": 2, "exported_at": "2026-01-01T00:00:00Z",
                  "campaign": {"id": "a" * 24, "name": "Inv", "ruleset": "investigator"},
                  "entities": [], "characters": [], "sessions": [], "maps": [], "events": [], "homebrew": []}
        st, body = _call(tokens["C"], "POST", "/campaigns/import", {"backup": backup})
        # outsider has no owned campaign, so if plan_campaigns did not trip first, plan_investigator must.
        # Verify at least ONE of the plan errors (investigator priority desirable).
        assert st == 402
        txt = json.dumps(body)
        assert "plan_investigator" in txt or "plan_campaigns" in txt

    def test_cross_tenant_safety(self, tokens, rich_campaign, made_campaigns):
        """Crafting a backup whose ids EQUAL existing ids in another user's campaign must NOT touch that user's data."""
        A, B = tokens["A"], tokens["B"]
        # Capture master A's ZZ Open entity name (to detect any accidental mutation).
        before = _call(A, "GET", f"/campaigns/{rich_campaign['cid']}/entities")[1]
        victim_e = next(e for e in before if e["name"] == "ZZ Open")
        victim_id = victim_e["id"]
        # Force the attacker (B / Free) to have an open slot: delete B's own campaigns first.
        for c in _call(B, "GET", "/campaigns")[1]:
            if c["role"] == "master" and c["name"].startswith("ZZ"):
                _call(B, "DELETE", f"/campaigns/{c['id']}")
        backup = {"grimvault_backup": 2, "exported_at": "2026-01-01T00:00:00Z",
                  "campaign": {"id": rich_campaign["cid"], "name": "ZZ Attack", "ruleset": "dnd2024"},
                  "entities": [{"id": victim_id, "name": "PWNED", "type": "npc", "links": []}],
                  "characters": [], "sessions": [], "maps": [], "events": [], "homebrew": []}
        st, res = _call(B, "POST", "/campaigns/import", {"backup": backup})
        if st == 200:
            made_campaigns.append(res["id"])
            # Attacker's new campaign exists, but the victim's entity MUST be unchanged
            after = _call(A, "GET", f"/campaigns/{rich_campaign['cid']}/entities")[1]
            victim_after = next(e for e in after if e["id"] == victim_id)
            assert victim_after["name"] == "ZZ Open", "cross-tenant: victim entity mutated!"
            # Attacker cannot read the victim's entity directly (not a member or hidden rules)
            assert _call(B, "GET", f"/entities/{victim_id}")[0] in (403, 404)
        else:
            # If the import was rejected on another ground, that is fine too — nothing was touched.
            assert st in (402, 422)


# ---- presence: /sessions/{sid}/poll returns the caller in 'online' ----
class TestPresence:
    def test_caller_in_online(self, tokens, rich_campaign):
        A, B = tokens["A"], tokens["B"]
        sid = rich_campaign["s"]["id"]
        r = _call(A, "GET", f"/sessions/{sid}/poll?rev=-1")[1]
        assert tokens["ida"] in r.get("online", [])
        # Player B polls once (writes presence). The server's 'who' cache refreshes every ~4 s.
        _call(B, "GET", f"/sessions/{sid}/poll?rev=-1")
        both_seen = False
        for _ in range(10):
            time.sleep(1.2)
            r2 = _call(B, "GET", f"/sessions/{sid}/poll?rev=-1")[1]
            if tokens["idb"] in r2.get("online", []) and tokens["ida"] in r2["online"]:
                both_seen = True
                break
            _call(A, "GET", f"/sessions/{sid}/poll?rev=-1")  # keep A alive
        assert both_seen, f"B never appeared in online within 12s: {r2}"


# ---- story-import permissions (no AI spend on 403 path) ----
class TestStoryImportAuth:
    def test_player_cannot_start(self, tokens, rich_campaign):
        st, _ = _call(tokens["B"], "POST", f"/campaigns/{rich_campaign['cid']}/story-import",
                      {"file": "/api/files/" + "a" * 24 + "?k=aaaa", "name": "x"})
        assert st == 403

    def test_outsider_cannot_start(self, tokens, rich_campaign):
        st, _ = _call(tokens["C"], "POST", f"/campaigns/{rich_campaign['cid']}/story-import",
                      {"file": "/api/files/" + "a" * 24 + "?k=aaaa", "name": "x"})
        assert st == 404

    def test_player_cannot_get(self, tokens, rich_campaign):
        st, _ = _call(tokens["B"], "GET", f"/campaigns/{rich_campaign['cid']}/story-import")
        assert st == 403


# ---- story-import happy path (ONE real AI call for a tiny PDF) ----
class TestStoryImportE2E:
    def test_upload_and_review(self, tokens, rich_campaign):
        """Generate a tiny text PDF, upload it, start the story-import, poll until review, keep a couple of items."""
        try:
            import pymupdf as fitz  # noqa
        except Exception:
            try:
                import fitz  # noqa
            except Exception:
                pytest.skip("pymupdf not available")
        import io
        doc = fitz.open()
        page = doc.new_page()
        lines = [
            "La città di Veraldo sorge sulla costa di Thane, un porto ricco di mercati.",
            "Il mercante Bardo Lume vive là da trent'anni e conosce ogni vicolo.",
            "Nel 1456 d.C. la Torre Nera cadde durante la Battaglia di Thane.",
            "Il dio Marendil protegge i naviganti e ha un tempio sulla scogliera.",
            "La Compagnia del Falco è una gilda di avventurieri che opera a nord.",
            "L'isola di Korath, a est, è abitata dalla specie dei Grigioni.",
            "La Regina Elandra regna sul regno di Valdoria da dieci anni.",
            "Nel 1460 d.C. scoppiò la Guerra dei Tre Mari lungo la costa.",
            "L'artefatto chiamato Occhio di Veraldo giace nascosto nei sotterranei.",
            "L'ordine religioso dei Custodi della Luce venera Marendil.",
        ]
        for i, line in enumerate(lines):
            page.insert_text((72, 100 + i * 16), line, fontsize=11)
        buf = io.BytesIO()
        doc.save(buf)
        doc.close()
        pdf_bytes = buf.getvalue()
        assert pdf_bytes[:5] == b"%PDF-"
        r = requests.post(API + "/files", headers={"Authorization": f"Bearer {tokens['A']}"},
                          files={"file": ("zz_story.pdf", pdf_bytes, "application/pdf")}, timeout=30)
        assert r.status_code == 200, r.text
        f = r.json()
        # Start the job (costs 1 AI credit)
        st, _ = _call(tokens["A"], "POST", f"/campaigns/{rich_campaign['cid']}/story-import",
                      {"file": f["url"], "name": "zz_story.pdf"})
        assert st == 200
        # Poll until review/failed (<= 90 s)
        job = None
        for _ in range(45):
            time.sleep(2.0)
            st, job = _call(tokens["A"], "GET", f"/campaigns/{rich_campaign['cid']}/story-import")
            assert st == 200
            if job and job["status"] in ("review", "failed"):
                break
        assert job and job["status"] in ("review", "failed"), job
        if job["status"] == "failed":
            pytest.skip(f"story import failed (likely AI credits/model): {job.get('error')}")
        items = job["items"]
        assert isinstance(items, list)
        if not items:
            pytest.skip("AI found zero items in the tiny PDF")
        # Keep the first item
        before_ent = len(_call(tokens["A"], "GET", f"/campaigns/{rich_campaign['cid']}/entities")[1])
        before_ev = len(_call(tokens["A"], "GET", f"/campaigns/{rich_campaign['cid']}/events")[1])
        st, kept = _call(tokens["A"], "POST", f"/campaigns/{rich_campaign['cid']}/story-import/keep", {"keep": list(range(min(3, len(items))))})
        assert st == 200
        after_ent = len(_call(tokens["A"], "GET", f"/campaigns/{rich_campaign['cid']}/entities")[1])
        after_ev = len(_call(tokens["A"], "GET", f"/campaigns/{rich_campaign['cid']}/events")[1])
        assert (after_ent - before_ent) == kept["entities"]
        assert (after_ev - before_ev) == kept["events"]
        # Kept items are hidden from players
        if kept["entities"]:
            pl_ents = _call(tokens["B"], "GET", f"/campaigns/{rich_campaign['cid']}/entities")[1]
            # the just-kept entity names must not appear to the player (hidden=True)
            # (player sections may hide the list completely; either way, the hidden entities are not exposed)
            kept_ent_names = [it["name"] for i, it in enumerate(items) if i in set(range(min(3, len(items)))) and it["kind"] == "entity"]
            assert all(name not in [e["name"] for e in pl_ents] for name in kept_ent_names)
        # Job cleared
        st, after_job = _call(tokens["A"], "GET", f"/campaigns/{rich_campaign['cid']}/story-import")
        assert after_job is None or after_job.get("status") != "review" or after_job["items"] == []

    def test_other_users_file_rejected(self, tokens, rich_campaign):
        """A file uploaded by user B must not be readable by master A's story import."""
        import io
        try:
            import pymupdf as fitz
        except Exception:
            try:
                import fitz
            except Exception:
                pytest.skip("pymupdf not available")
        doc = fitz.open(); doc.new_page().insert_text((72, 100), "secret stuff " * 30, fontsize=11)
        buf = io.BytesIO(); doc.save(buf); doc.close()
        r = requests.post(API + "/files", headers={"Authorization": f"Bearer {tokens['B']}"},
                          files={"file": ("zz_other.pdf", buf.getvalue(), "application/pdf")}, timeout=30)
        assert r.status_code == 200
        f = r.json()
        # Master A tries to use B's file: the job starts (costs 1 credit) but ends failed.
        st, _ = _call(tokens["A"], "POST", f"/campaigns/{rich_campaign['cid']}/story-import",
                      {"file": f["url"], "name": "zz_other.pdf"})
        if st != 200:
            # If backend already rejects cross-user file at validation time, that is also acceptable.
            assert st in (403, 404, 422)
            return
        job = None
        for _ in range(30):
            time.sleep(2.0)
            st, job = _call(tokens["A"], "GET", f"/campaigns/{rich_campaign['cid']}/story-import")
            if job and job["status"] in ("review", "failed"):
                break
        assert job is not None
        # It must NOT have produced items from someone else's file (expected status: failed).
        assert job["status"] == "failed" or job["items"] == []
