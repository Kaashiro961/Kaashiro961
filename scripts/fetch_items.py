"""One-off: SRD 5.2 magic items (CC-BY-4.0, via Open5e) into the frontend JSON."""
import json, re, requests
url, rows = "https://api.open5e.com/v2/magicitems/?document__key=srd-2024&limit=50", []
while url:
    for attempt in range(5):
        try:
            d = requests.get(url, timeout=90).json(); break
        except Exception as exc:
            print("retry", attempt, exc)
    else:
        raise SystemExit("download failed")
    rows += d["results"]; url = d["next"]
json.dump(rows, open("/app/scripts/items_raw.json", "w"))
groups = {}
for r in rows:
    if r["key"].startswith("srd-2024_"):
        groups.setdefault(r["desc"], []).append(r)
out = {}
for desc, rs in groups.items():
    names = [r["name"] for r in rs]
    words = [n.split() for n in names]
    pre = []
    for ws in zip(*words):
        if len(set(ws)) > 1:
            break
        pre.append(ws[0])
    par = re.search(r"\(([^)]*)\)$", names[0])
    r = rs[0]
    cat = (r.get("category") or {}).get("name", "Wondrous Item")
    if len(rs) == 1:
        name = names[0]
    elif pre:
        name = " ".join(pre).rstrip(" (,")
    else:
        name = f"{cat}, {par.group(1)}" if par else names[0]
    if name in out:
        name = names[0]
    out[name] = {"id": name, "category": cat, "rarity": (r.get("rarity") or {}).get("name", "Varies"),
                 "attunement": bool(r["requires_attunement"]), "att_detail": r.get("attunement_detail") or "", "desc": desc}
p = "/app/frontend/public/data/srd.json"
data = json.load(open(p)); data["magic"] = sorted(out.values(), key=lambda x: x["id"])
json.dump(data, open(p, "w"), ensure_ascii=False, separators=(",", ":"))
print(len(rows), len(out))
