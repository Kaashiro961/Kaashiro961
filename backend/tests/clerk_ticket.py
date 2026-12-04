"""Print a one-time sign-in URL for a Clerk dev test user: python3 tests/clerk_ticket.py zz_master+clerk_test@example.com"""
import os, sys, requests
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
H = {"Authorization": "Bearer " + os.environ["CLERK_SECRET_KEY"], "Content-Type": "application/json", "User-Agent": "emergent-test"}
email = sys.argv[1]
base = [l.split("=", 1)[1].strip() for l in open("/app/frontend/.env") if l.startswith("REACT_APP_BACKEND_URL")][0]
found = requests.get(f"https://api.clerk.com/v1/users?email_address={requests.utils.quote(email)}", headers=H, timeout=30).json()
user = found[0] if found else requests.post("https://api.clerk.com/v1/users", headers=H, timeout=30, json={"email_address": [email], "first_name": email.split("+")[0].split("_")[-1].title(), "password": "Test-pass-12345!", "skip_password_checks": True}).json()
ticket = requests.post("https://api.clerk.com/v1/sign_in_tokens", headers=H, timeout=30, json={"user_id": user["id"], "expires_in_seconds": 3600}).json()["token"]
print(f"{base}/sign-in?__clerk_ticket={ticket}")
