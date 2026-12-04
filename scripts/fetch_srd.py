"""One-off: download SRD 5.2 (CC-BY-4.0) spells and creatures from Open5e into a compact JSON for the frontend."""
import json
import requests

BASE = "https://api.open5e.com/v2"


def fetch(path):
    url, out = f"{BASE}/{path}/?document__key=srd-2024&limit=25", []
    while url:
        for attempt in range(5):
            try:
                d = requests.get(url, timeout=90).json()
                break
            except Exception as exc:
                print("retry", attempt, exc)
        else:
            raise SystemExit("download failed")
        out += d["results"]
        url = d["next"]
    return out


def cr(v):
    v = float(v)
    return {0.125: "1/8", 0.25: "1/4", 0.5: "1/2"}.get(v, str(int(v)))


def spell(s):
    comp = ", ".join(x for x, on in (("V", s["verbal"]), ("S", s["somatic"]), ("M", s["material"])) if on)
    if s.get("material_specified"):
        comp += f" ({s['material_specified']})"
    desc = s["desc"] + (f"\n\nHigher levels: {s['higher_level']}" if s.get("higher_level") else "")
    return {"id": s["name"], "level": s["level"], "school": s["school"]["name"], "classes": [c["name"].lower() for c in s["classes"]],
            "cast": s["casting_time"].replace("_", " "), "range": s["range_text"], "duration": s["duration"].replace("_", " "),
            "conc": s["concentration"], "ritual": s["ritual"], "comp": comp, "desc": desc}


def block(items):
    return "\n".join(f"{i['name']}. {i['desc']}" for i in items)


def creature(m):
    sp = m["speed"]
    speed = ", ".join(f"{k} {v} ft." for k, v in sp.items() if k not in ("unit", "hover") and v)
    a = m["ability_scores"]
    groups = {}
    for act in m["actions"]:
        groups.setdefault(act.get("action_type", "ACTION"), []).append(act)
    ri = m["resistances_and_immunities"]
    return {"id": m["name"], "cr": cr(m["challenge_rating"]), "type": f"{m['size']['name']} {m['type']['name']}", "ac": m["armor_class"], "hp": m["hit_points"],
            "speed": speed, "abilities": [a[k] for k in ("strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma")],
            "init": m.get("initiative_bonus") or 0, "languages": m["languages"]["as_string"],
            "immune": ri.get("damage_immunities_display", ""), "resist": ri.get("damage_resistances_display", ""),
            "traits": block(m["traits"]), "actions": block(groups.get("ACTION", [])), "bonus": block(groups.get("BONUS_ACTION", [])),
            "reactions": block(groups.get("REACTION", [])), "legendary": block(groups.get("LEGENDARY_ACTION", []))}


data = {"spells": sorted((spell(s) for s in fetch("spells")), key=lambda x: x["id"]),
        "monsters": sorted((creature(m) for m in fetch("creatures")), key=lambda x: x["id"])}
with open("/app/frontend/public/data/srd.json", "w") as f:
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
print(len(data["spells"]), len(data["monsters"]))
