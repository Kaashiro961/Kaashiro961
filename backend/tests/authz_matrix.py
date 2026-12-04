"""Authorization matrix against the real API with two Clerk dev test users (master A, player B, outsider C)."""
import json, os, sys, urllib.request, urllib.error
import requests
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
SK = os.environ["CLERK_SECRET_KEY"]
API = [l.split("=", 1)[1].strip() for l in open("/app/frontend/.env") if l.startswith("REACT_APP_BACKEND_URL")][0] + "/api"
H = {"Authorization": "Bearer " + SK, "Content-Type": "application/json", "User-Agent": "emergent-test"}

def bapi(method, path, body=None):
    r = requests.request(method, "https://api.clerk.com/v1" + path, headers=H, json=body, timeout=30)
    return r.json()

def token(email):
    found = bapi("GET", "/users?email_address=" + requests.utils.quote(email))
    user = found[0] if found else bapi("POST", "/users", {"email_address": [email], "first_name": email.split("+")[0].split("_")[1].title(), "password": "Test-pass-12345!", "skip_password_checks": True})
    s = bapi("POST", "/sessions", {"user_id": user["id"]})
    return user["id"], bapi("POST", f"/sessions/{s['id']}/tokens", {"expires_in_seconds": 3000})["jwt"]

def call(tok, method, path, body=None):
    r = requests.request(method, API + path, headers={"Authorization": f"Bearer {tok}"} if tok else {}, json=body, timeout=30)
    try: return r.status_code, r.json()
    except Exception: return r.status_code, None

fails = []
def check(label, got, want):
    ok = got == want
    print(("PASS" if ok else "FAIL"), label, got if ok else f"got {got} want {want}")
    if not ok: fails.append(label)

ida, A = token("zz_master+clerk_test@example.com")
idb, B = token("zz_player+clerk_test@example.com")
idc, C = token("zz_outsider+clerk_test@example.com")
if len(sys.argv) > 1 and sys.argv[1] == "tokens":
    print(json.dumps({"A": A, "B": B, "ida": ida, "idb": idb})); sys.exit()

check("anon list", call(None, "GET", "/campaigns")[0], 401)
st, camp = call(A, "POST", "/campaigns", {"name": "ZZ Authz", "owner_id": idb}); cid = camp["id"]
check("create stamps owner", (st, camp["role"], camp["owner_id"]), (200, "master", ida))
check("outsider get", call(C, "GET", f"/campaigns/{cid}")[0], 404)
check("outsider list children", call(C, "GET", f"/campaigns/{cid}/entities")[0], 404)
check("bad invite", call(B, "POST", "/invites/aaaaaaaaaaaaaaaaaaaaaa/join")[0], 404)
check("join", call(B, "POST", f"/invites/{camp['invite_code']}/join")[0], 200)
st, pc = call(B, "GET", f"/campaigns/{cid}")
check("player role, no invite code, no emails", (pc["role"], "invite_code" in pc, any("email" in m for m in pc["members"])), ("player", False, False))
check("player in list", cid in [c["id"] for c in call(B, "GET", "/campaigns")[1]], True)
check("player update campaign", call(B, "PUT", f"/campaigns/{cid}", {"name": "x"})[0], 403)
check("player delete campaign", call(B, "DELETE", f"/campaigns/{cid}")[0], 403)
check("player rotate invite", call(B, "POST", f"/campaigns/{cid}/invite")[0], 403)

e1 = call(A, "POST", f"/campaigns/{cid}/entities", {"name": "Open", "links": []})[1]
e2 = call(A, "POST", f"/campaigns/{cid}/entities", {"name": "Secret", "hidden": True})[1]
call(A, "PUT", f"/entities/{e1['id']}", {**e1, "links": [{"target_id": e2["id"], "label": "x"}]})
ev = call(A, "POST", f"/campaigns/{cid}/events", {"name": "Ev", "entity_id": e2["id"]})[1]
check("world closed: list empty", call(B, "GET", f"/campaigns/{cid}/entities")[1], [])
check("world closed: get 404", call(B, "GET", f"/entities/{e1['id']}")[0], 404)
call(A, "PUT", f"/campaigns/{cid}", {"name": "ZZ Authz", "player_sections": ["world", "timeline", "tabletop", "bogus"]})
lst = call(B, "GET", f"/campaigns/{cid}/entities")[1]
check("world open: only visible, hidden link stripped", ([e["name"] for e in lst], lst[0]["links"]), (["Open"], []))
check("hidden entity get 404", call(B, "GET", f"/entities/{e2['id']}")[0], 404)
check("event entity ref stripped", call(B, "GET", f"/campaigns/{cid}/events")[1][0]["entity_id"], "")
check("player create entity", call(B, "POST", f"/campaigns/{cid}/entities", {"name": "x"})[0], 403)
check("player update entity", call(B, "PUT", f"/entities/{e1['id']}", {**e1, "name": "hack"})[0], 403)
check("player delete entity", call(B, "DELETE", f"/entities/{e1['id']}")[0], 403)
check("maps closed", call(B, "GET", f"/campaigns/{cid}/maps")[1], [])

ca = call(A, "POST", f"/campaigns/{cid}/characters", {"name": "MasterPC"})[1]
st, cb = call(B, "POST", f"/campaigns/{cid}/characters", {"name": "PlayerPC", "owner_id": ida, "hidden": True, "campaign_id": "zzz"})
check("player create own char stamped", (st, cb["owner_id"], cb["hidden"], cb["campaign_id"]), (200, idb, False, cid))
check("chars closed: own only", [c["name"] for c in call(B, "GET", f"/campaigns/{cid}/characters")[1]], ["PlayerPC"])
check("chars closed: other 404", call(B, "GET", f"/characters/{ca['id']}")[0], 404)
call(A, "PUT", f"/campaigns/{cid}", {"name": "ZZ Authz", "player_sections": ["characters", "world", "timeline", "tabletop"]})
check("chars open: sees both", len(call(B, "GET", f"/campaigns/{cid}/characters")[1]), 2)
check("player edit other char", call(B, "PUT", f"/characters/{ca['id']}", {**ca, "name": "hack"})[0], 403)
check("player delete other char", call(B, "DELETE", f"/characters/{ca['id']}")[0], 403)
st, up = call(B, "PUT", f"/characters/{cb['id']}", {**cb, "name": "PlayerPC2", "owner_id": ida})
check("player edit own, owner unchanged", (st, up["name"], up["owner_id"]), (200, "PlayerPC2", idb))
check("master reassign owner", call(A, "PUT", f"/characters/{ca['id']}", {**ca, "owner_id": idb})[1]["owner_id"], idb)
check("master reassign to stranger ignored", call(A, "PUT", f"/characters/{ca['id']}", {**ca, "owner_id": idc})[1]["owner_id"], idb)
call(A, "PUT", f"/characters/{ca['id']}", {**ca, "owner_id": ida})

tokens = [{"id": "tokpc", "name": "P", "kind": "character", "ref": cb["id"], "x": 50, "y": 50, "size": 1},
          {"id": "tokmon", "name": "M", "kind": "monster", "ref": "", "x": 100, "y": 50, "size": 1},
          {"id": "tokhid", "name": "H", "kind": "monster", "x": 150, "y": 50, "hidden": True},
          {"id": "tokfog", "name": "F", "kind": "monster", "x": 500, "y": 500}]
s = call(A, "POST", f"/campaigns/{cid}/sessions", {"name": "Scene", "map": {"grid": 50, "cols": 30, "rows": 20}, "tokens": tokens, "fog": ["10,10"], "fog_enabled": True, "notes": "dm secret", "handouts": [{"id": "h1"}, {"id": "h2"}], "shown_handout": "h2"})[1]
sid = s["id"]
ps = call(B, "GET", f"/sessions/{sid}")[1]
check("player session sanitized", (sorted(t["id"] for t in ps["tokens"]), ps["notes"], [h["id"] for h in ps["handouts"]]), (["tokmon", "tokpc"], "", ["h2"]))
check("player PUT session", call(B, "PUT", f"/sessions/{sid}", s)[0], 403)
check("player move own token", call(B, "POST", f"/sessions/{sid}/move", {"token_id": "tokpc", "x": 212, "y": 99999})[1], {"x": 200, "y": 950})
check("player move monster", call(B, "POST", f"/sessions/{sid}/move", {"token_id": "tokmon", "x": 0, "y": 0})[0], 403)
check("player move hidden token", call(B, "POST", f"/sessions/{sid}/move", {"token_id": "tokhid", "x": 0, "y": 0})[0], 404)
check("bad token id", call(B, "POST", f"/sessions/{sid}/move", {"token_id": "a.b$c", "x": 0, "y": 0})[0], 422)
check("player chat", call(B, "POST", f"/sessions/{sid}/chat", {"text": "ciao"})[0], 200)
check("outsider chat", call(C, "POST", f"/sessions/{sid}/chat", {"text": "x"})[0], 404)
ps = call(B, "GET", f"/sessions/{sid}")[1]
check("player sees overlay", ([t["x"] for t in ps["tokens"] if t["id"] == "tokpc"], [m["text"] for m in ps["chat"]]), ([200], ["ciao"]))
ms = call(A, "GET", f"/sessions/{sid}")[1]
check("master gets inbox", (list(ms["inbox"]["moves"]), len(ms["inbox"]["chat"])), (["tokpc"], 1))
seen = max(v["ts"] for k in ("moves", "chat") for v in ms["inbox"][k].values())
call(A, "PUT", f"/sessions/{sid}", {**ms, "inbox_seen": seen, "inbox": {}})
check("inbox cleared after master ack", call(A, "GET", f"/sessions/{sid}")[1]["inbox"] in ({}, {"moves": {}, "chat": {}}), True)
call(A, "PUT", f"/sessions/{sid}", {**s, "hidden": True})
check("hidden scene 404 for player", call(B, "GET", f"/sessions/{sid}")[0], 404)

check("upload anon", requests.post(API + "/files", files={"file": ("a.png", b"\x89PNG", "image/png")}).status_code, 401)
up = requests.post(API + "/files", headers={"Authorization": f"Bearer {B}"}, files={"file": ("a.png", b"\x89PNG....", "image/png")}).json()
check("file with key", requests.get(API.replace("/api", "") + up["url"]).status_code, 200)
check("file without key", requests.get(API.replace("/api", "") + up["url"].split("?")[0]).status_code, 404)

check("player cannot remove others", call(B, "DELETE", f"/campaigns/{cid}/members/{ida}")[0], 403)
check("master removes player", call(A, "DELETE", f"/campaigns/{cid}/members/{idb}")[0], 200)
check("removed player denied now", call(B, "GET", f"/campaigns/{cid}")[0], 404)
check("removed player own char denied", call(B, "GET", f"/characters/{cb['id']}")[0], 404)
old_code = camp["invite_code"]; call(A, "POST", f"/campaigns/{cid}/invite")
check("old invite dead", call(B, "POST", f"/invites/{old_code}/join")[0], 404)
check("cleanup", call(A, "DELETE", f"/campaigns/{cid}")[0], 200)
print("FAILED:", fails)
