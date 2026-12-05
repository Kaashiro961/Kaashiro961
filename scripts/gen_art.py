"""One-off: generate anime-style compendium art into frontend/public/art (resumable)."""
import io, json, os, re, sys, time
from concurrent.futures import ThreadPoolExecutor
import requests
from dotenv import load_dotenv
from PIL import Image

load_dotenv("/app/backend/.env")
KEY = os.environ["EMERGENT_LLM_KEY"]
BASE = os.environ.get("INTEGRATION_PROXY_URL", "https://integrations.emergentagent.com").rstrip("/") + "/api/v1/fal"
H = {"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}
OUT = "/app/frontend/public/art"
STYLE = ("Anime-style fantasy illustration, clean painterly cel shading, warm golden rim light, rich detailed background, "
         "tabletop RPG compendium card art, single centered subject filling the frame, no text, no letters, no border, no watermark.")
KIND = {"monsters": "A {name} ({hint}), a creature from a fantasy bestiary, dynamic pose, in its natural habitat.",
        "equipment": "A {name} ({hint}), adventuring gear displayed alone on a dark wooden table with parchment and candlelight, item only, no people.",
        "spells": "The magical effect of the spell '{name}' ({hint}) as the only subject: {name} manifesting in a fantasy scene, vivid arcane energy, no wizard portrait, no hooded figure in the centre.",
        "skills": "An adventurer using the skill {name}: {hint}. Expressive action scene, single character, clear readable gesture."}


def slug(s): return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def generate(job):
    for attempt in range(4):
        try:
            return _generate(job)
        except Exception as e:  # transient proxy errors: retry
            err = str(e)[:120]
            time.sleep(5 * (attempt + 1))
    return job[0], job[1], None, f"error {err}"


def _generate(job):
    section, name, hint = job
    path = f"{OUT}/{section}-{slug(name)}.jpg"
    if os.path.exists(path):
        return section, name, path, "cached"
    body = {"prompt": KIND[section].format(name=name, hint=hint) + " " + STYLE, "aspect_ratio": "1:1", "num_images": 1, "output_format": "jpeg"}
    r = requests.post(f"{BASE}/proxy", headers={**H, "X-Fal-Target-Url": "https://queue.fal.run/fal-ai/nano-banana"}, json=body, timeout=60)
    if r.status_code == 402 or "daily_limit" in r.text:
        return section, name, None, "NO CREDITS OR DAILY LIMIT"
    r.raise_for_status()
    sub = r.json()
    end = time.time() + 300
    while time.time() < end:
        try:
            st = requests.get(sub["status_url"], headers=H, timeout=30).json()
        except requests.RequestException:
            time.sleep(2); continue
        s = (st.get("status") or "").upper()
        if s in ("COMPLETED", "OK"):
            res = requests.get(sub["response_url"], headers=H, timeout=60).json()
            if not res.get("images"):
                return section, name, None, f"no image {str(res)[:150]}"
            raw = requests.get(res["images"][0]["url"], timeout=60).content
            Image.open(io.BytesIO(raw)).convert("RGB").resize((512, 512), Image.LANCZOS).save(path, "JPEG", quality=82)
            return section, name, path, "ok"
        if s in ("FAILED", "CANCELLED", "CANCELED", "ERROR"):
            return section, name, None, f"failed {st}"[:200]
        time.sleep(2)
    return section, name, None, "timeout"


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    jobs = [tuple(j) for j in json.load(open(sys.argv[1]))]
    with ThreadPoolExecutor(6) as ex:
        for section, name, path, status in ex.map(generate, jobs):
            print(section, name, status, flush=True)
    index = {}
    for section, name, _ in jobs:
        f = f"{section}-{slug(name)}.jpg"
        if os.path.exists(f"{OUT}/{f}"):
            index[f"{section}:{name}"] = f"/art/{f}"
    old = json.load(open(f"{OUT}/index.json")) if os.path.exists(f"{OUT}/index.json") else {}
    json.dump({**old, **index}, open(f"{OUT}/index.json", "w"), indent=0)
    print("DONE", len(index))
