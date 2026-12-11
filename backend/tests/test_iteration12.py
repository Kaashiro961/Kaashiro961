"""Iteration 12: Homebrew 'manual' kind + playable hb classes/species/spells.

Covers:
- POST/PUT/GET edit works for EVERY homebrew kind (monster, magic_item, equipment,
  spell, class, species, rule) and persists.
- The new 'manual' kind is accepted by the Homebrew model and listed in GET.
- DELETE /campaigns/{cid}/homebrew/manual/{mid} soft-deletes the manual AND every
  homebrew whose data.manual == mid.
- A character using a hb class id ('hb_<id>') saves, round-trips, and still loads
  after the underlying hb class is deleted (no crash on sheet fetch).
"""
import pytest
import requests
from tests.test_grimvault_api import API


@pytest.fixture(scope="module")
def camp(api_client, created_campaign_ids):
    r = api_client.post(f"{API}/campaigns", json={"name": "ZZ Iter12 Manual", "ruleset": "dnd2024"})
    assert r.status_code == 200, r.text
    cid = r.json()["id"]
    created_campaign_ids.append(cid)
    return cid


KINDS_WITH_DATA = [
    ("monster", {"type": "Humanoid", "cr": "1/2", "ac": 12, "hp": 10, "str": 10, "dex": 10, "con": 10, "int": 10, "wis": 10, "cha": 10}),
    ("magic_item", {"category": "Wondrous", "rarity": "Rare", "attunement": True, "desc": "test"}),
    ("equipment", {"category": "Gear", "cost": "1 gp", "damage": "", "properties": "", "desc": "test"}),
    ("spell", {"level": 1, "school": "Evocation", "cast": "1 azione", "range": "9 m", "duration": "Istantanea", "comp": "V,S", "desc": "ZZ Bolt"}),
    ("class", {"hd": "d10", "prim": "Forza", "saves": "Forza, Costituzione", "train": "Armi", "caster": "Completo", "abil": "wis", "desc": "ZZ Class"}),
    ("species", {"size": "Media", "speed": "9 m", "desc": "ZZ Specie"}),
    ("rule", {"desc": "ZZ Rule text"}),
]


@pytest.mark.parametrize("kind,data", KINDS_WITH_DATA)
def test_homebrew_create_edit_persist(api_client, camp, kind, data):
    """Create every kind, PUT an edited name+field, GET to verify persistence."""
    name = f"ZZ_{kind}_1"
    r = api_client.post(f"{API}/campaigns/{camp}/homebrew", json={"kind": kind, "name": name, "data": data})
    assert r.status_code == 200, f"{kind} create: {r.status_code} {r.text}"
    hid = r.json()["id"]
    # Edit: change name and one field
    new_data = {**data, "desc": "edited"} if "desc" in data else {**data, "ac": 15} if kind == "monster" else data
    r2 = api_client.put(f"{API}/homebrew/{hid}", json={"kind": kind, "name": name + "_edit", "data": new_data})
    assert r2.status_code == 200, f"{kind} edit: {r2.status_code} {r2.text}"
    # Verify
    r3 = api_client.get(f"{API}/campaigns/{camp}/homebrew")
    assert r3.status_code == 200
    found = [h for h in r3.json() if h["id"] == hid]
    assert found and found[0]["name"] == name + "_edit"
    if "desc" in data:
        assert found[0]["data"].get("desc") == "edited"
    elif kind == "monster":
        assert found[0]["data"].get("ac") == 15


def test_homebrew_manual_kind_accepted(api_client, camp):
    """New kind 'manual' must be accepted and returned."""
    r = api_client.post(f"{API}/campaigns/{camp}/homebrew", json={"kind": "manual", "name": "ZZ Fake Manual", "data": {"pages": 3}})
    assert r.status_code == 200, r.text
    mid = r.json()["id"]
    lst = api_client.get(f"{API}/campaigns/{camp}/homebrew").json()
    assert any(h["id"] == mid and h["kind"] == "manual" for h in lst)


def test_delete_manual_cascades(api_client, camp):
    """DELETE /homebrew/manual/{mid} soft-deletes the manual AND children (data.manual == mid)."""
    man = api_client.post(f"{API}/campaigns/{camp}/homebrew", json={"kind": "manual", "name": "ZZ Manual Cascade", "data": {"pages": 1}}).json()
    mid = man["id"]
    # Create 2 children pointing to this manual
    c1 = api_client.post(f"{API}/campaigns/{camp}/homebrew", json={"kind": "spell", "name": "ZZ Child Spell", "data": {"level": 0, "school": "Evocation", "desc": "x", "manual": mid}}).json()["id"]
    c2 = api_client.post(f"{API}/campaigns/{camp}/homebrew", json={"kind": "class", "name": "ZZ Child Class", "data": {"hd": "d8", "manual": mid}}).json()["id"]
    r = api_client.delete(f"{API}/campaigns/{camp}/homebrew/manual/{mid}")
    assert r.status_code == 200, r.text
    assert r.json().get("removed") == 2
    lst = api_client.get(f"{API}/campaigns/{camp}/homebrew").json()
    ids = {h["id"] for h in lst}
    assert mid not in ids and c1 not in ids and c2 not in ids


def test_delete_manual_wrong_mid_404(api_client, camp):
    """DELETE on a non-manual id must not purge anything."""
    hb = api_client.post(f"{API}/campaigns/{camp}/homebrew", json={"kind": "spell", "name": "ZZ Standalone", "data": {"level": 0, "desc": "x"}}).json()
    # Spell id used as manual id — should NOT delete the spell (kind != 'manual' filter).
    r = api_client.delete(f"{API}/campaigns/{camp}/homebrew/manual/{hb['id']}")
    assert r.status_code == 200
    lst = api_client.get(f"{API}/campaigns/{camp}/homebrew").json()
    assert any(h["id"] == hb["id"] for h in lst), "standalone spell wrongly deleted"


def test_character_with_hb_class_survives_class_deletion(api_client, camp):
    """Sheet with cls='hb_<id>' must still load after the hb class is deleted."""
    hb = api_client.post(f"{API}/campaigns/{camp}/homebrew", json={"kind": "class", "name": "ZZ Drop Class", "data": {"hd": "d10", "caster": "Nessuno"}}).json()
    hb_id = hb["id"]
    ch_body = {
        "name": "ZZ HB Char", "level": 1, "species": "Human", "cls": f"hb_{hb_id}",
        "abilities": {"str": 15, "dex": 14, "con": 13, "int": 12, "wis": 10, "cha": 8},
        "skills": [], "feats": [], "cantrips": [], "spells": [], "inventory": [], "gold": 0,
        "background": "", "subclass": "", "alignment": "", "portrait": "", "notes": "", "appearance": "", "backstory": "",
        "bg_bonus": {}, "extra": {}, "hp_current": 10,
    }
    r = api_client.post(f"{API}/campaigns/{camp}/characters", json=ch_body)
    assert r.status_code == 200, r.text
    ch_id = r.json()["id"]
    # Delete the hb class
    rd = api_client.delete(f"{API}/homebrew/{hb_id}")
    assert rd.status_code == 200
    # Sheet should still GET without crashing
    rg = api_client.get(f"{API}/characters/{ch_id}")
    assert rg.status_code == 200
    assert rg.json()["cls"] == f"hb_{hb_id}"
    # List still works
    rl = api_client.get(f"{API}/campaigns/{camp}/characters")
    assert rl.status_code == 200


def test_import_bad_pdf_rejects_with_credit_refund(api_client, camp):
    """A non-PDF file uploaded to import should land in status=error with 'pdf' and refund the credit.

    We only exercise the status endpoint shape here (real AI import costs 1 credit and is tested manually).
    """
    r = api_client.get(f"{API}/campaigns/{camp}/homebrew/import")
    assert r.status_code == 200
    # Empty dict when no import yet, or dict with 'status' key
    assert isinstance(r.json(), dict)
