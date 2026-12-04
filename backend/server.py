import asyncio
import logging
import os
import secrets
import time
import uuid
from contextlib import suppress
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Any, Literal

import requests
from bson import ObjectId
from bson.errors import InvalidId
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.responses import Response
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field
from pymongo import ASCENDING, IndexModel
from starlette.middleware.cors import CORSMiddleware

try:
    from backend.clerk_auth import clerk_router, require_user
except ModuleNotFoundError:
    from clerk_auth import clerk_router, require_user

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

SCOPED = ["entities", "characters", "sessions", "maps", "events", "homebrew"]
INDEXES: dict[str, list[IndexModel]] = {
    **{name: [IndexModel([("campaign_id", ASCENDING)], name="campaign_id")] for name in SCOPED},
    "campaigns": [IndexModel([("owner_id", ASCENDING)], name="owner_id"), IndexModel([("members.user_id", ASCENDING)], name="member_id"), IndexModel([("invite_code", ASCENDING)], name="invite_code")],
    "users": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True)],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s): %s", collection, exc)


app = FastAPI()
api = APIRouter(prefix="/api")

LIVE = {"is_deleted": {"$ne": True}}
PyObjectId = Annotated[str, BeforeValidator(str)]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def oid(value: str) -> ObjectId:
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise HTTPException(404, "Not found")


class BaseDocument(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="ignore")
    id: PyObjectId | None = Field(default=None, alias="_id")
    created_at: str = Field(default_factory=now_iso)

    def to_mongo(self) -> dict:
        return self.model_dump(by_alias=True, exclude={"id"})

    @classmethod
    def from_mongo(cls, doc: dict):
        return cls.model_validate(doc)

    def out(self) -> dict:
        return self.model_dump(by_alias=False)


Name = Annotated[str, Field(min_length=1, max_length=200)]
SECTIONS = ["characters", "tabletop", "world", "maps", "timeline", "homebrew"]
SECTION_OF = {"entities": "world", "maps": "maps", "events": "timeline", "sessions": "tabletop", "homebrew": "homebrew", "characters": "characters"}


class CampaignIn(BaseModel):
    name: Name
    description: str = Field(default="", max_length=5000)
    setting: str = Field(default="", max_length=200)
    image: str = Field(default="", max_length=500)
    player_sections: list[str] | None = None
    ruleset: Literal["dnd2024", "investigator"] | None = None


class Scoped(BaseDocument):
    campaign_id: str = ""
    owner_id: str = ""
    hidden: bool = False
    name: Name


class Entity(Scoped):
    type: str = "note"
    summary: str = ""
    content: str = ""
    image: str = ""
    tags: list[str] = []
    links: list[dict[str, Any]] = []
    fields: dict[str, Any] = {}


class Character(Scoped):
    level: int = Field(default=1, ge=1, le=20)
    species: str = ""
    lineage: str = ""
    cls: str = ""
    subclass: str = ""
    background: str = ""
    alignment: str = ""
    abilities: dict[str, int] = {}
    bg_bonus: dict[str, int] = {}
    skills: list[str] = []
    feats: list[str] = []
    cantrips: list[str] = []
    spells: list[str] = []
    inventory: list[dict[str, Any]] = []
    gold: float = 0
    portrait: str = ""
    hp_current: int | None = None
    hp_temp: int = 0
    notes: str = ""
    appearance: str = ""
    backstory: str = ""
    extra: dict[str, Any] = {}


class Session(Scoped):
    map: dict[str, Any] = {}
    tokens: list[dict[str, Any]] = []
    props: list[dict[str, Any]] = []
    areas: list[dict[str, Any]] = []
    drawings: list[dict[str, Any]] = []
    fog: list[str] = []
    fog_enabled: bool = False
    weather: Literal["none", "rain", "snow", "fog", "embers"] = "none"
    initiative: list[dict[str, Any]] = []
    turn: int = 0
    round: int = 1
    chat: list[dict[str, Any]] = []
    tracks: list[dict[str, Any]] = []
    handouts: list[dict[str, Any]] = []
    shown_handout: str = ""
    notes: str = ""
    inbox_seen: float = 0
    inbox: dict[str, Any] = {}


class WorldMap(Scoped):
    image: str = ""
    pins: list[dict[str, Any]] = []


class Event(Scoped):
    year: int = 0
    era: str = ""
    description: str = ""
    entity_id: str = ""


class Homebrew(Scoped):
    kind: Literal["monster", "magic_item", "equipment"]
    data: dict[str, Any] = {}


MODELS = {"entities": Entity, "characters": Character, "sessions": Session, "maps": WorldMap, "events": Event, "homebrew": Homebrew}
ENV = "live" if os.environ.get("CLERK_PUBLISHABLE_KEY", "").startswith("pk_live_") else "preview"


def _clerk_profile(user_id: str) -> dict:
    r = requests.get(f"https://api.clerk.com/v1/users/{user_id}", timeout=10,
                     headers={"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "emergent-app"})
    r.raise_for_status()
    u = r.json()
    emails = [e["email_address"].lower() for e in u["email_addresses"] if (e.get("verification") or {}).get("status") == "verified"]
    name = " ".join(x for x in (u.get("first_name"), u.get("last_name")) if x) or (emails[0].split("@")[0] if emails else "Player")
    return {"emails": emails, "name": name[:80]}


async def current_user(auth: dict = Depends(require_user)) -> dict:
    uid = auth["user_id"]
    doc = await db.users.find_one({"user_id": uid})
    if doc is None or doc.get("env") != ENV:
        prof = await asyncio.to_thread(_clerk_profile, uid)
        email = prof["emails"][0] if prof["emails"] else ""
        doc = {"user_id": uid, "email": email, "name": prof["name"], "env": ENV}
        await db.users.update_one({"user_id": uid}, {"$set": doc}, upsert=True)
        if prof["emails"]:
            await db.campaigns.update_many({"owner_email": {"$in": prof["emails"]}, "owner_id": {"$ne": uid}}, {"$set": {"owner_id": uid}})
        owners = {e.strip().lower() for e in os.environ.get("OWNER_EMAIL", "").split(",") if e.strip()}
        if owners & set(prof["emails"]):
            await db.campaigns.update_many({"owner_id": {"$in": [None, ""]}}, {"$set": {"owner_id": uid, "owner_email": email}})
    return {"user_id": uid, "email": doc.get("email", ""), "name": doc.get("name", "")}


User = Annotated[dict, Depends(current_user)]


def member_filter(uid: str) -> dict:
    return {"$or": [{"owner_id": uid}, {"members.user_id": uid}], **LIVE}


async def access(cid: str, user: dict, master: bool = False) -> dict:
    """The single decision point: campaign + caller's role, 404 when not a member, 403 when master is required."""
    camp = await db.campaigns.find_one({"_id": oid(cid), **member_filter(user["user_id"])})
    if not camp:
        raise HTTPException(404, "Campaign not found")
    role = "master" if camp.get("owner_id") == user["user_id"] else "player"
    if master and role != "master":
        raise HTTPException(403, "Only the master can do this")
    sections = SECTIONS if role == "master" else [s for s in camp.get("player_sections", ["characters", "tabletop"]) if s in SECTIONS]
    return {"camp": camp, "cid": str(camp["_id"]), "role": role, "uid": user["user_id"], "user": user, "sections": sections}


def visible(name: str, ctx: dict) -> dict | None:
    """Mongo predicate for what the caller may see in a collection; None = nothing."""
    if ctx["role"] == "master":
        return {}
    if name == "characters":
        return {} if "characters" in ctx["sections"] else {"owner_id": ctx["uid"]}
    return {"hidden": {"$ne": True}} if SECTION_OF[name] in ctx["sections"] else None


def campaign_out(camp: dict, ctx: dict) -> dict:
    gm = ctx["role"] == "master"
    members = [{"user_id": m["user_id"], "name": m.get("name", ""), **({"email": m.get("email", "")} if gm else {})} for m in camp.get("members", [])]
    out = {"id": str(camp["_id"]), "name": camp["name"], "description": camp.get("description", ""), "setting": camp.get("setting", ""), "image": camp.get("image", ""),
           "created_at": camp.get("created_at", ""), "role": ctx["role"], "player_sections": ctx["sections"] if not gm else camp.get("player_sections", ["characters", "tabletop"]),
           "owner_id": camp.get("owner_id", ""), "owner_name": camp.get("owner_name", ""), "members": members, "ruleset": camp.get("ruleset", "dnd2024")}
    if gm:
        out["invite_code"] = camp.get("invite_code", "")
    return out


def ctx_of(camp: dict, user: dict) -> dict:
    role = "master" if camp.get("owner_id") == user["user_id"] else "player"
    return {"camp": camp, "role": role, "sections": SECTIONS if role == "master" else [s for s in camp.get("player_sections", ["characters", "tabletop"]) if s in SECTIONS]}


@api.get("/")
async def root():
    return {"ok": True}


@api.get("/me")
async def me(user: User):
    return user


@api.get("/campaigns")
async def list_campaigns(user: User):
    docs = await db.campaigns.find(member_filter(user["user_id"])).sort("_id", -1).to_list(500)
    return [campaign_out(d, ctx_of(d, user)) for d in docs]


@api.post("/campaigns")
async def create_campaign(body: CampaignIn, user: User):
    doc = {"name": body.name, "description": body.description, "setting": body.setting, "image": body.image, "created_at": now_iso(),
           "owner_id": user["user_id"], "owner_email": user["email"], "owner_name": user["name"], "members": [],
           "invite_code": secrets.token_urlsafe(16), "player_sections": ["characters", "tabletop"], "ruleset": body.ruleset or "dnd2024"}
    res = await db.campaigns.insert_one(doc)
    doc["_id"] = res.inserted_id
    return campaign_out(doc, ctx_of(doc, user))


@api.get("/campaigns/{cid}")
async def get_campaign(cid: str, user: User):
    ctx = await access(cid, user)
    camp = ctx["camp"]
    if ctx["role"] == "master" and not camp.get("invite_code"):
        camp["invite_code"] = secrets.token_urlsafe(16)
        await db.campaigns.update_one({"_id": camp["_id"]}, {"$set": {"invite_code": camp["invite_code"], "owner_name": user["name"]}})
    return campaign_out(camp, ctx)


@api.put("/campaigns/{cid}")
async def update_campaign(cid: str, body: CampaignIn, user: User):
    ctx = await access(cid, user, master=True)
    patch = {"name": body.name, "description": body.description, "setting": body.setting, "image": body.image}
    if body.player_sections is not None:
        patch["player_sections"] = [s for s in SECTIONS if s in body.player_sections]
    if body.ruleset and body.ruleset != ctx["camp"].get("ruleset", "dnd2024"):
        if await db.characters.count_documents({"campaign_id": ctx["cid"], **LIVE}):
            raise HTTPException(409, "Characters already exist in this campaign")
        patch["ruleset"] = body.ruleset
    await db.campaigns.update_one({"_id": ctx["camp"]["_id"]}, {"$set": patch})
    return campaign_out({**ctx["camp"], **patch}, ctx)


@api.delete("/campaigns/{cid}")
async def delete_campaign(cid: str, user: User):
    ctx = await access(cid, user, master=True)
    await db.campaigns.update_one({"_id": ctx["camp"]["_id"]}, {"$set": {"is_deleted": True, "deleted_at": now_iso()}})
    return {"ok": True}


@api.post("/campaigns/{cid}/invite")
async def rotate_invite(cid: str, user: User):
    ctx = await access(cid, user, master=True)
    code = secrets.token_urlsafe(16)
    await db.campaigns.update_one({"_id": ctx["camp"]["_id"]}, {"$set": {"invite_code": code}})
    return {"invite_code": code}


@api.delete("/campaigns/{cid}/members/{member_id}")
async def remove_member(cid: str, member_id: str, user: User):
    ctx = await access(cid, user)
    if ctx["role"] != "master" and member_id != user["user_id"]:
        raise HTTPException(403, "Only the master can do this")
    await db.campaigns.update_one({"_id": ctx["camp"]["_id"]}, {"$pull": {"members": {"user_id": member_id}}})
    return {"ok": True}


async def invite_campaign(code: str) -> dict:
    camp = await db.campaigns.find_one({"invite_code": code, **LIVE}) if len(code) >= 16 else None
    if not camp:
        raise HTTPException(404, "Invite not valid")
    return camp


@api.get("/invites/{code}")
async def invite_info(code: str, user: User):
    camp = await invite_campaign(code)
    joined = camp.get("owner_id") == user["user_id"] or any(m["user_id"] == user["user_id"] for m in camp.get("members", []))
    return {"id": str(camp["_id"]), "name": camp["name"], "setting": camp.get("setting", ""), "image": camp.get("image", ""), "owner_name": camp.get("owner_name", ""), "joined": joined}


@api.post("/invites/{code}/join")
async def invite_join(code: str, user: User):
    camp = await invite_campaign(code)
    uid = user["user_id"]
    if camp.get("owner_id") != uid:
        await db.campaigns.update_one({"_id": camp["_id"], "members.user_id": {"$ne": uid}},
                                      {"$push": {"members": {"user_id": uid, "name": user["name"], "email": user["email"], "joined_at": now_iso()}}})
    return {"id": str(camp["_id"])}


async def hidden_entity_ids(ctx: dict) -> set | None:
    """Entity ids a player must not learn about; None = every entity."""
    if "world" not in ctx["sections"]:
        return None
    docs = await db.entities.find({"campaign_id": ctx["cid"], "$or": [{"hidden": True}, {"is_deleted": True}]}, {"_id": 1}).to_list(5000)
    return {str(d["_id"]) for d in docs}


def with_inbox(out: dict) -> dict:
    inbox = out.get("inbox") or {}
    moves = inbox.get("moves") or {}
    out["tokens"] = [{**t, "x": moves[t["id"]]["x"], "y": moves[t["id"]]["y"]} if t.get("id") in moves else t for t in out["tokens"]]
    known = {m.get("id") for m in out["chat"]}
    out["chat"] = out["chat"] + sorted((m for m in (inbox.get("chat") or {}).values() if m["id"] not in known), key=lambda m: m["ts"])
    return out


async def present(name: str, outs: list[dict], ctx: dict) -> list[dict]:
    """Strip what a player may not see from already-visible documents."""
    if ctx["role"] == "master":
        return outs
    hid = await hidden_entity_ids(ctx) if name in ("entities", "maps", "events") else set()
    gone = (lambda eid: True) if hid is None else (lambda eid: eid in hid)
    for o in outs:
        if name == "entities":
            o["links"] = [link for link in o["links"] if not gone(link.get("target_id"))]
        elif name == "maps":
            o["pins"] = [{**p, "entity_id": "" if gone(p.get("entity_id")) else p.get("entity_id", "")} for p in o["pins"]]
        elif name == "events" and gone(o["entity_id"]):
            o["entity_id"] = ""
        elif name == "sessions":
            with_inbox(o)
            g = o["map"].get("grid") or 50
            fog = set(o["fog"]) if o["fog_enabled"] else set()
            o["tokens"] = [t for t in o["tokens"] if not t.get("hidden") and f"{int((t.get('x', 0) + 1) // g)},{int((t.get('y', 0) + 1) // g)}" not in fog]
            o["handouts"] = [h for h in o["handouts"] if h.get("id") == o["shown_handout"]]
            o["notes"], o["inbox"] = "", {}
    return outs


async def load(name: str, doc_id: str, user: dict) -> tuple[dict, dict]:
    doc = await db[name].find_one({"_id": oid(doc_id), **LIVE})
    if not doc:
        raise HTTPException(404, "Not found")
    ctx = await access(doc["campaign_id"], user)
    pred = visible(name, ctx)
    if pred is None or (pred.get("owner_id") and doc.get("owner_id") != pred["owner_id"]) or ("hidden" in pred and doc.get("hidden")):
        raise HTTPException(404, "Not found")
    return doc, ctx


def can_write(name: str, ctx: dict, doc: dict | None) -> None:
    if ctx["role"] == "master":
        return
    if name != "characters" or (doc is not None and doc.get("owner_id") != ctx["uid"]):
        raise HTTPException(403, "Only the master can do this")


def register(name: str, Model: type[Scoped]) -> None:
    col = db[name]

    async def list_docs(cid: str, user: User):
        ctx = await access(cid, user)
        pred = visible(name, ctx)
        if pred is None:
            return []
        docs = await col.find({"campaign_id": ctx["cid"], **LIVE, **pred}).sort("_id", 1).to_list(5000)
        return await present(name, [Model.from_mongo(d).out() for d in docs], ctx)

    async def create_doc(cid: str, body: Model, user: User):  # type: ignore[valid-type]
        ctx = await access(cid, user)
        can_write(name, ctx, None)
        body.campaign_id, body.owner_id = ctx["cid"], ctx["uid"]
        if ctx["role"] != "master":
            body.hidden = False
        res = await col.insert_one(body.to_mongo())
        body.id = str(res.inserted_id)
        return body.out()

    async def get_doc(doc_id: str, user: User):
        doc, ctx = await load(name, doc_id, user)
        return (await present(name, [Model.from_mongo(doc).out()], ctx))[0]

    async def update_doc(doc_id: str, body: Model, user: User):  # type: ignore[valid-type]
        old, ctx = await load(name, doc_id, user)
        can_write(name, ctx, old)
        data = body.to_mongo()
        data["campaign_id"] = old["campaign_id"]
        data["created_at"] = old.get("created_at", data["created_at"])
        people = {ctx["camp"].get("owner_id")} | {m["user_id"] for m in ctx["camp"].get("members", [])}
        gm = ctx["role"] == "master"
        data["owner_id"] = body.owner_id if gm and name == "characters" and body.owner_id in people else old.get("owner_id", "")
        data["hidden"] = body.hidden if gm else old.get("hidden", False)
        update: dict = {"$set": data}
        if name == "sessions":
            inbox = old.get("inbox") or {}
            data.pop("inbox", None)
            seen = [f"inbox.{kind}.{k}" for kind in ("moves", "chat") for k, v in (inbox.get(kind) or {}).items() if v.get("ts", 0) <= body.inbox_seen]
            if seen:
                update["$unset"] = dict.fromkeys(seen, "")
        await col.update_one({"_id": old["_id"]}, update)
        return Model.from_mongo({**old, **data}).out()

    async def delete_doc(doc_id: str, user: User):
        old, ctx = await load(name, doc_id, user)
        can_write(name, ctx, old)
        await col.update_one({"_id": old["_id"]}, {"$set": {"is_deleted": True, "deleted_at": now_iso()}})
        return {"ok": True}

    api.add_api_route(f"/campaigns/{{cid}}/{name}", list_docs, methods=["GET"], name=f"list_{name}")
    api.add_api_route(f"/campaigns/{{cid}}/{name}", create_doc, methods=["POST"], name=f"create_{name}")
    api.add_api_route(f"/{name}/{{doc_id}}", get_doc, methods=["GET"], name=f"get_{name}")
    api.add_api_route(f"/{name}/{{doc_id}}", update_doc, methods=["PUT"], name=f"update_{name}")
    api.add_api_route(f"/{name}/{{doc_id}}", delete_doc, methods=["DELETE"], name=f"delete_{name}")


for _name, _model in MODELS.items():
    register(_name, _model)

TokenId = Annotated[str, Field(pattern=r"^[A-Za-z0-9]{1,24}$")]


class MoveIn(BaseModel):
    token_id: TokenId
    x: float
    y: float


class ChatIn(BaseModel):
    text: str = Field(default="", max_length=500)
    roll: dict[str, Any] | None = None


@api.post("/sessions/{sid}/move")
async def move_token(sid: str, body: MoveIn, user: User):
    doc, ctx = await load("sessions", sid, user)
    visible_tokens = (await present("sessions", [Session.from_mongo(doc).out()], ctx))[0]["tokens"]
    token = next((t for t in visible_tokens if t.get("id") == body.token_id), None)
    if not token:
        raise HTTPException(404, "Not found")
    if ctx["role"] != "master":
        ch = await db.characters.find_one({"_id": oid(token.get("ref", "")), "campaign_id": ctx["cid"], "owner_id": ctx["uid"], **LIVE}) if token.get("kind") == "character" else None
        if not ch:
            raise HTTPException(403, "You can only move your own character")
    m = doc.get("map") or {}
    g, size = m.get("grid") or 50, token.get("size") or 1
    x = min(max(round(body.x / g) * g, 0), max((m.get("cols", 30) - size) * g, 0))
    y = min(max(round(body.y / g) * g, 0), max((m.get("rows", 20) - size) * g, 0))
    await db.sessions.update_one({"_id": doc["_id"]}, {"$set": {f"inbox.moves.{body.token_id}": {"x": x, "y": y, "ts": time.time() * 1000}}})
    return {"x": x, "y": y}


@api.post("/sessions/{sid}/chat")
async def post_chat(sid: str, body: ChatIn, user: User):
    doc, ctx = await load("sessions", sid, user)
    roll = None
    if body.roll:
        roll = {"detail": str(body.roll.get("detail", ""))[:200], "total": int(body.roll.get("total", 0)), "crit": bool(body.roll.get("crit")), "fumble": bool(body.roll.get("fumble")), "rid": str(body.roll.get("rid", ""))[:16]}
        try:
            style = body.roll.get("style") or {}
            roll["dice"] = [[int(d[0]), int(d[1])] for d in (body.roll.get("dice") or [])[:30]]
            roll["style"] = {"theme": str(style.get("theme", ""))[:20], "color": str(style.get("color", ""))[:9]}
        except (TypeError, ValueError, IndexError, AttributeError):
            roll["dice"] = []
    if not roll and not body.text.strip():
        raise HTTPException(422, "Empty message")
    ts = time.time() * 1000
    msg = {"id": uuid.uuid4().hex[:12], "who": user["name"], "text": body.text.strip(), "roll": roll, "ts": ts}
    await db.sessions.update_one({"_id": doc["_id"]}, {"$set": {f"inbox.chat.{msg['id']}": msg}})
    return msg

# ---------- object storage ----------
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
APP_NAME = "grimvault"
MAX_UPLOAD = 25 * 1024 * 1024
storage_key = None


def init_storage(force: bool = False):
    global storage_key
    if storage_key and not force:
        return storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": os.environ.get("EMERGENT_LLM_KEY")}, timeout=30)
    resp.raise_for_status()
    storage_key = resp.json()["storage_key"]
    return storage_key


def put_object(path: str, data: bytes, content_type: str) -> dict:
    resp = requests.put(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage(), "Content-Type": content_type}, data=data, timeout=120)
    if resp.status_code == 404:
        resp = requests.put(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage(force=True), "Content-Type": content_type}, data=data, timeout=120)
    resp.raise_for_status()
    return resp.json()


def get_object(path: str) -> bytes:
    resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage()}, timeout=60)
    if resp.status_code == 404:
        resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": init_storage(force=True)}, timeout=60)
    resp.raise_for_status()
    return resp.content


@api.post("/files")
async def upload_file(user: User, file: UploadFile = File(...)):
    ctype = file.content_type or ""
    if not (ctype.startswith("image/") or ctype.startswith("audio/")):
        raise HTTPException(415, "Only image or audio files are allowed")
    data = await file.read()
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "File too large (max 25 MB)")
    name = file.filename or "file"
    ext = name.rsplit(".", 1)[-1].lower()[:8] if "." in name else "bin"
    path = f"{APP_NAME}/uploads/{uuid.uuid4()}.{ext}"
    try:
        result = await asyncio.to_thread(put_object, path, data, ctype)
    except Exception as exc:
        logger.error("upload failed: %s", exc)
        raise HTTPException(502, "Storage unavailable")
    key = secrets.token_urlsafe(18)
    doc = {"key": key, "owner_id": user["user_id"], "storage_path": result["path"], "original_filename": name, "content_type": ctype, "size": len(data), "is_deleted": False, "created_at": now_iso()}
    res = await db.files.insert_one(doc)
    fid = str(res.inserted_id)
    return {"id": fid, "url": f"/api/files/{fid}?k={key}", "name": name, "content_type": ctype}


@api.get("/files/{fid}")
async def download_file(fid: str, k: str = ""):
    record = await db.files.find_one({"_id": oid(fid), "is_deleted": False})
    if not record or (record.get("key") and not secrets.compare_digest(record["key"], k)):
        raise HTTPException(404, "File not found")
    try:
        data = await asyncio.to_thread(get_object, record["storage_path"])
    except Exception as exc:
        logger.error("download failed: %s", exc)
        raise HTTPException(502, "Storage unavailable")
    return Response(content=data, media_type=record["content_type"], headers={"Cache-Control": "public, max-age=31536000, immutable"})


app.include_router(api)
app.include_router(clerk_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    try:
        await asyncio.to_thread(init_storage)
    except Exception as exc:
        logger.error("Storage init failed: %s", exc)


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
