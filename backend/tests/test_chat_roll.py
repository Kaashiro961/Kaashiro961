"""Test POST /api/sessions/{sid}/chat: new roll.rid/roll.dice/roll.style handling."""
import time
import pytest

from tests.test_grimvault_api import API


@pytest.fixture(scope="module")
def chat_session(api_client, created_campaign_ids):
    r = api_client.post(f"{API}/campaigns", json={"name": f"ZZ QA Chat {int(time.time())}"})
    assert r.status_code == 200, r.text
    cid = r.json()["id"]
    created_campaign_ids.append(cid)
    r = api_client.post(f"{API}/campaigns/{cid}/sessions", json={"name": "ZZ Chat Scene"})
    assert r.status_code == 200, r.text
    return cid, r.json()["id"]


class TestChatRoll:
    def test_well_formed_roll_persists(self, api_client, chat_session):
        _, sid = chat_session
        payload = {
            "text": "atk",
            "roll": {
                "detail": "1d20[12] +3", "total": 15, "crit": False, "fumble": False,
                "rid": "abc12345", "dice": [[20, 12], [6, 4]],
                "style": {"theme": "dragon", "color": "#ff0000"},
            },
        }
        r = api_client.post(f"{API}/sessions/{sid}/chat", json=payload)
        assert r.status_code == 200, r.text
        msg = r.json()
        assert msg["roll"]["rid"] == "abc12345"
        assert msg["roll"]["dice"] == [[20, 12], [6, 4]]
        assert msg["roll"]["style"] == {"theme": "dragon", "color": "#ff0000"}
        # GET session back and confirm message persisted in chat/inbox
        r = api_client.get(f"{API}/sessions/{sid}")
        assert r.status_code == 200
        allmsgs = (r.json().get("chat") or []) + list((r.json().get("inbox", {}).get("chat") or {}).values())
        assert any(m.get("id") == msg["id"] for m in allmsgs)

    def test_dice_capped_at_30(self, api_client, chat_session):
        _, sid = chat_session
        many = [[20, 1]] * 60
        r = api_client.post(f"{API}/sessions/{sid}/chat", json={"text": ".", "roll": {"total": 1, "dice": many, "rid": "r1"}})
        assert r.status_code == 200
        assert len(r.json()["roll"]["dice"]) == 30

    def test_malformed_dice_no_500(self, api_client, chat_session):
        _, sid = chat_session
        payload = {"text": ".", "roll": {"total": 1, "rid": "bad", "dice": "not-a-list", "style": "nope"}}
        r = api_client.post(f"{API}/sessions/{sid}/chat", json=payload)
        assert r.status_code == 200, r.text
        assert r.json()["roll"]["dice"] == []

    def test_malformed_dice_items_no_500(self, api_client, chat_session):
        _, sid = chat_session
        payload = {"text": ".", "roll": {"total": 1, "rid": "bad2", "dice": [["x", "y"], [6]], "style": {"theme": 123}}}
        r = api_client.post(f"{API}/sessions/{sid}/chat", json=payload)
        assert r.status_code == 200, r.text
        assert r.json()["roll"]["dice"] == []

    def test_empty_text_and_no_roll_is_422(self, api_client, chat_session):
        _, sid = chat_session
        r = api_client.post(f"{API}/sessions/{sid}/chat", json={"text": "   "})
        assert r.status_code == 422

    def test_text_only_ok(self, api_client, chat_session):
        _, sid = chat_session
        r = api_client.post(f"{API}/sessions/{sid}/chat", json={"text": "hello"})
        assert r.status_code == 200
        assert r.json()["text"] == "hello"
        assert r.json()["roll"] is None
