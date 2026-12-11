"""Iteration 15 — Investigator handbook download gating:
- Master (paid non-trial) can download — GET /api/investigator/handbook.pdf 200 application/pdf.
- GET /api/investigator/handbook.can_download reflects it.
- Free + has_investigator_pack=true can download.
- Adventurer paid user (pro_plan starts 'adv', pro_until future, not trial) can download.
- TRIAL user (pro_plan='trial', pro_until future) CANNOT download: 402, /me trial=true.
- Free user without pack: 402 on info/page/pdf; can_download false.
"""
import os
import time
import pytest
import requests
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
    uid = r[0]["id"] if r else requests.post("https://api.clerk.com/v1/users", headers=h, json={
        "email_address": [email], "password": "Test-pass-12345!", "skip_password_checks": True}, timeout=30).json()["id"]
    sid = requests.post("https://api.clerk.com/v1/sessions", headers=h, json={"user_id": uid}, timeout=30).json()["id"]
    return uid, requests.post(f"https://api.clerk.com/v1/sessions/{sid}/tokens", headers=h, json={"expires_in_seconds": 3000}, timeout=30).json()["jwt"]


def H(jwt): return {"Authorization": f"Bearer {jwt}"}


@pytest.fixture(scope="module")
def ctx():
    out = {}
    for label, email in [("master", "zz_master+clerk_test@example.com"),
                         ("player", "zz_player+clerk_test@example.com"),
                         ("outsider", "zz_outsider+clerk_test@example.com")]:
        uid, jwt = _clerk_jwt(email)
        out[label] = {"uid": uid, "jwt": jwt, "email": email}
    yield out
    # Restore baseline per test_credentials.md
    DB.users.update_one({"user_id": out["master"]["uid"]}, {"$set": {"pro_until": 2112220313, "pro_plan": ""}, "$unset": {"has_investigator_pack": ""}})
    DB.users.update_one({"user_id": out["player"]["uid"]}, {"$set": {"pro_until": 0, "pro_plan": "", "trial_started": "2026-12-10T00:49:01.073438+00:00"}, "$unset": {"has_investigator_pack": ""}})
    DB.users.update_one({"user_id": out["outsider"]["uid"]}, {"$set": {"pro_until": 0, "pro_plan": "", "trial_started": "2020-01-01T00:00:00+00:00"}, "$unset": {"has_investigator_pack": ""}})


class TestHandbookGating:
    def test_master_can_download(self, ctx):
        # Baseline master is pro, pro_plan='' (not trial).
        DB.users.update_one({"user_id": ctx["master"]["uid"]}, {"$set": {"pro_until": 2112220313, "pro_plan": ""}, "$unset": {"has_investigator_pack": ""}})
        me = requests.get(f"{API}/me", headers=H(ctx["master"]["jwt"])).json()
        assert me["pro"] is True and me["trial"] is False, me
        info = requests.get(f"{API}/investigator/handbook", headers=H(ctx["master"]["jwt"]))
        assert info.status_code == 200
        data = info.json()
        assert data["can_download"] is True, data
        pdf = requests.get(f"{API}/investigator/handbook.pdf", headers=H(ctx["master"]["jwt"]))
        assert pdf.status_code == 200
        assert pdf.headers.get("content-type", "").startswith("application/pdf"), pdf.headers
        assert len(pdf.content) > 100_000, len(pdf.content)
        assert 'Investigators-Handbook.pdf' in pdf.headers.get("content-disposition", "")

    def test_free_user_no_download_and_no_read(self, ctx):
        DB.users.update_one({"user_id": ctx["outsider"]["uid"]}, {"$set": {"pro_until": 0, "pro_plan": ""}, "$unset": {"has_investigator_pack": ""}})
        info = requests.get(f"{API}/investigator/handbook", headers=H(ctx["outsider"]["jwt"]))
        assert info.status_code == 402
        pdf = requests.get(f"{API}/investigator/handbook.pdf", headers=H(ctx["outsider"]["jwt"]))
        assert pdf.status_code == 402
        page = requests.get(f"{API}/investigator/handbook/page/1", headers=H(ctx["outsider"]["jwt"]))
        assert page.status_code == 402

    def test_pack_owner_free_can_download(self, ctx):
        DB.users.update_one({"user_id": ctx["outsider"]["uid"]}, {"$set": {"pro_until": 0, "pro_plan": "", "has_investigator_pack": True}})
        try:
            me = requests.get(f"{API}/me", headers=H(ctx["outsider"]["jwt"])).json()
            assert me["inv_pack"] is True and me["tier"] == "free", me
            info = requests.get(f"{API}/investigator/handbook", headers=H(ctx["outsider"]["jwt"]))
            assert info.status_code == 200
            assert info.json()["can_download"] is True
            pdf = requests.get(f"{API}/investigator/handbook.pdf", headers=H(ctx["outsider"]["jwt"]))
            assert pdf.status_code == 200
            assert pdf.headers.get("content-type", "").startswith("application/pdf")
        finally:
            DB.users.update_one({"user_id": ctx["outsider"]["uid"]}, {"$unset": {"has_investigator_pack": ""}})

    def test_adventurer_paid_can_download(self, ctx):
        # Make outsider an Adventurer paid user (not trial).
        DB.users.update_one({"user_id": ctx["outsider"]["uid"]}, {"$set": {"pro_until": time.time() + 30 * 86400, "pro_plan": "adv_monthly"}, "$unset": {"has_investigator_pack": ""}})
        try:
            me = requests.get(f"{API}/me", headers=H(ctx["outsider"]["jwt"])).json()
            assert me["tier"] == "adv", me
            assert me["trial"] is False, me
            info = requests.get(f"{API}/investigator/handbook", headers=H(ctx["outsider"]["jwt"]))
            assert info.status_code == 200
            assert info.json()["can_download"] is True
            pdf = requests.get(f"{API}/investigator/handbook.pdf", headers=H(ctx["outsider"]["jwt"]))
            assert pdf.status_code == 200
        finally:
            DB.users.update_one({"user_id": ctx["outsider"]["uid"]}, {"$set": {"pro_until": 0, "pro_plan": ""}})

    def test_trial_user_read_only_no_download(self, ctx):
        # Trial user: pro_plan='trial', pro_until future.
        DB.users.update_one({"user_id": ctx["player"]["uid"]}, {"$set": {"pro_until": time.time() + 10 * 86400, "pro_plan": "trial"}, "$unset": {"has_investigator_pack": ""}})
        try:
            me = requests.get(f"{API}/me", headers=H(ctx["player"]["jwt"])).json()
            assert me["trial"] is True, me
            assert me["inv"] is True, me
            info = requests.get(f"{API}/investigator/handbook", headers=H(ctx["player"]["jwt"]))
            assert info.status_code == 200
            assert info.json()["can_download"] is False, info.json()
            # Can read pages
            page = requests.get(f"{API}/investigator/handbook/page/1", headers=H(ctx["player"]["jwt"]))
            assert page.status_code == 200
            assert page.headers.get("content-type", "").startswith("image/")
            # CANNOT download
            pdf = requests.get(f"{API}/investigator/handbook.pdf", headers=H(ctx["player"]["jwt"]))
            assert pdf.status_code == 402, pdf.status_code
        finally:
            DB.users.update_one({"user_id": ctx["player"]["uid"]}, {"$set": {"pro_until": 0, "pro_plan": ""}})

    def test_me_endpoint_shape(self, ctx):
        me = requests.get(f"{API}/me", headers=H(ctx["master"]["jwt"])).json()
        for k in ("pro", "plus", "tier", "trial", "trial_used", "inv_pack", "inv"):
            assert k in me, (k, me)
