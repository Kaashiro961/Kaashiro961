from fastapi.responses import StreamingResponse
import re
from fastapi import Form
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

import json
import requests
import stripe
from bson import ObjectId
from bson.errors import InvalidId
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import Response
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field
from pymongo import ASCENDING, IndexModel
from starlette.middleware.cors import CORSMiddleware

try:
    from backend.clerk_auth import clerk_router, require_user
    from backend import paypal_api as pp
except ModuleNotFoundError:
    from clerk_auth import clerk_router, require_user
    import paypal_api as pp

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
    "users": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True), IndexModel([("stripe_subscription_id", ASCENDING)], name="stripe_sub"), IndexModel([("paypal_subscription_id", ASCENDING)], name="paypal_sub"), IndexModel([("paypal_cancel_pending", ASCENDING)], name="pp_cancel_pending", sparse=True)],
    "payment_transactions": [IndexModel([("session_id", ASCENDING)], name="session_id"), IndexModel([("capture_id", ASCENDING)], name="capture_id", sparse=True),
                             IndexModel([("user_id", ASCENDING), ("provider", ASCENDING), ("lookup_key", ASCENDING), ("payment_status", ASCENDING), ("created_ts", ASCENDING)], name="pp_recent")],
    "paypal_events": [IndexModel([("status", ASCENDING), ("lock", ASCENDING)], name="status_lock")],
    "rtc_signals": [IndexModel([("at", ASCENDING)], name="ttl", expireAfterSeconds=120), IndexModel([("sid", ASCENDING), ("to", ASCENDING)], name="sid_to")],
    "rtc_peers": [IndexModel([("at", ASCENDING)], name="ttl", expireAfterSeconds=120), IndexModel([("sid", ASCENDING)], name="sid")],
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


Theme = Literal["", "classic", "noir", "epic", "horror"]  # visual atmosphere a manual gives its campaigns
Accent = Annotated[str, Field(pattern=r"^(#[0-9a-fA-F]{6})?$")]
Font = Literal["", "serif", "typewriter", "gothic", "fell", "clean"]


class Palette(BaseModel):
    bg: Accent = ""
    panel: Accent = ""
    text: Accent = ""
    font: Font = ""


class AtmoCustom(BaseModel):
    theme: Theme = ""
    accent: Accent = ""
    palette: Palette = Palette()


def camp_atmo(camp: dict) -> dict | None:
    """The manual's atmosphere, with the master's in-campaign retouch on top."""
    base = camp.get("atmo") or ({"theme": "noir", "accent": "", "name": ""} if camp.get("ruleset") == "investigator" else None)
    cu = camp.get("atmo_custom")
    return {**(base or {"name": ""}), **cu, "custom": True} if cu else base


class CampaignIn(BaseModel):
    name: Name
    description: str = Field(default="", max_length=5000)
    setting: str = Field(default="", max_length=200)
    image: str = Field(default="", max_length=500)
    player_sections: list[str] | None = None
    ruleset: Literal["dnd2024", "investigator"] | None = None
    manuals: list[str] = Field(default=[], max_length=60)
    base_manual: str = Field(default="", max_length=24)  # a Total Conversion manual of the library as base ruleset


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
    summary: str = Field(default="", max_length=400)
    secret: str = Field(default="", max_length=6000)
    extra: dict[str, Any] = {}


class Session(Scoped):
    map: dict[str, Any] = {}
    tokens: list[dict[str, Any]] = []
    props: list[dict[str, Any]] = []
    areas: list[dict[str, Any]] = []
    drawings: list[dict[str, Any]] = []
    fog: list[str] = []
    dark: list[str] = []
    walls: list[dict] = []
    pins: list[dict] = []
    pin_rolls: dict[str, Any] = {}
    fx: list[dict[str, Any]] = Field(default=[], max_length=60)
    fog_enabled: bool = False
    weather: Literal["none", "rain", "storm", "snow", "fog", "embers", "sand"] = "none"
    weather_level: int = Field(default=2, ge=1, le=3)
    vision: Literal["off", "live", "explored"] = "off"
    turn_mode: bool = False
    clock: int = Field(default=480, ge=0, le=10**8)
    moved: dict[str, Any] = {}
    acts: dict[str, Any] = {}
    reacted: dict[str, Any] = {}
    audio: dict[str, Any] = {}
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
    kind: Literal["monster", "magic_item", "equipment", "spell", "class", "subclass", "species", "rule", "manual", "background", "skill"]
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
    forever = doc.get("email", "").lower() in owner_emails()
    if (doc.get("pp_synced") or 0) < time.time() - 3600 and (doc.get("paypal_cancel_pending") or (doc.get("paypal_subscription_id") and not doc.get("pro_cancelled") and (doc.get("pro_until") or 0) < time.time() + 86400)):
        # Safety net if a PayPal webhook was missed: renewals near expiry and pending cancellations are re-read from PayPal (at most hourly).
        await db.users.update_one({"user_id": uid}, {"$set": {"pp_synced": time.time()}})
        with suppress(Exception):
            for old in doc.get("paypal_cancel_pending") or []:
                await pp_cancel_old(uid, old)
            if doc.get("paypal_subscription_id") and not doc.get("pro_cancelled"):
                await pp_sync_sub(doc["paypal_subscription_id"])
        doc = await db.users.find_one({"user_id": uid}) or doc
    if (doc.get("pro_until") or 0) <= time.time() and doc.get("pro_next_plan") and (doc.get("pro_next_until") or 0) > time.time():
        # The current plan ended: the cheaper plan bought in advance starts now (only if nothing changed in the meantime).
        await db.users.update_one({"user_id": uid, "pro_next_plan": doc["pro_next_plan"], "pro_next_until": doc["pro_next_until"], "pro_until": {"$lte": time.time()}},
                                  {"$set": {"pro_plan": doc["pro_next_plan"], "pro_until": doc["pro_next_until"], "pro_status": "active"}, "$unset": {"pro_next_plan": "", "pro_next_until": "", "pro_next_paid": ""}})
        doc = await db.users.find_one({"user_id": uid}) or doc
    until = doc.get("pro_until") or 0
    tier = tier_of(doc)
    pack = bool(doc.get("has_investigator_pack"))
    pack_at = doc.get("investigator_pack_purchased_at") or 0
    return {"tier": tier, "plus": tier != "free", "inv_pack": pack, "pack_offer_days": max(0, 30 - int((time.time() - pack_at) // 86400)) if pack and pack_at else 0, "inv": tier != "free" or pack, "inv_master": tier not in LOW or pack, "user_id": uid, "email": doc.get("email", ""), "name": doc.get("nickname") or doc.get("name", ""), "nickname": doc.get("nickname", ""), "avatar": doc.get("avatar", ""), "play_pref": doc.get("play_pref", ""), "onboarded": bool(doc.get("onboarded") or doc.get("nickname")), "pro": tier == "pro", "pro_forever": forever,
            "pro_until": until, "pro_cancelled": bool(doc.get("pro_cancelled")), "pro_plan": doc.get("pro_plan") or "",
            "has_subscription": bool(doc.get("stripe_subscription_id") or doc.get("paypal_subscription_id")), "pro_mode": doc.get("pro_mode") or ("stripe" if doc.get("stripe_subscription_id") else ""),
            "pro_status": doc.get("pro_status") or "", "paypal_manage": pp.manage_url(doc.get("pp_mode")) if doc.get("paypal_subscription_id") else "",
            "next_plan": doc.get("pro_next_plan") or "", "next_until": doc.get("pro_next_until") if doc.get("pro_next_paid") else 0, "next_charge": doc.get("pp_next_billing") or 0,
            "trial": not forever and until > time.time() and (doc.get("pro_plan") == "trial" or (doc.get("trial_until") or 0) > time.time()), "trial_used": bool(doc.get("trial_started"))}


def owner_emails() -> set:
    return {e.strip().lower() for e in os.environ.get("OWNER_EMAIL", "").split(",") if e.strip()}


FREE_CAMPAIGNS, FREE_PLAYERS, TRIAL_DAYS = 1, 4, 14
TRIAL_ON = True  # 14 free days once per account: deferred first charge (automatic renewal) or no payment (manual)

# Limits per plan: free, adv (Adventurer), pro. None = unlimited. Manuals: (how many, MB per file, MB in total).
LOW = ("free", "player")  # plans without the Master tools
CAMPAIGNS = {"free": 1, "player": 1, "adv": 3, "pro": None}
PLAYERS = {"free": 4, "player": 4, "adv": 5, "pro": None}
FREE_CHARACTERS = 3
AI_LIMIT = {"free": 2, "player": 10, "adv": 10, "pro": 40}
MANUALS = {"free": (1, 15, 15), "player": (1, 15, 15), "adv": (5, 25, 100), "pro": (None, 50, 500)}


def tier_of(doc: dict | None) -> str:
    doc = doc or {}
    if doc.get("email", "").lower() in owner_emails():
        return "pro"
    if (doc.get("pro_until") or 0) <= time.time():
        if not (doc.get("pro_next_plan") and (doc.get("pro_next_until") or 0) > time.time()):
            return "free"
        doc = {**doc, "pro_plan": doc["pro_next_plan"]}  # the cheaper plan bought in advance has started
    plan = str(doc.get("pro_plan") or "")
    return "player" if plan.startswith("player") else "adv" if plan.startswith(("adv", "trial")) else "pro"


async def owner_inv(camp: dict) -> bool:
    """Investigator's Handbook and clue board: any paid plan or trial of the master, or the lifetime pack."""
    if (camp.get("owner_email") or "").lower() in owner_emails():
        return True
    doc = await db.users.find_one({"user_id": camp.get("owner_id")}) or {}
    return tier_of(doc) not in LOW or bool(doc.get("has_investigator_pack"))


async def owner_tier(camp: dict) -> str:
    if (camp.get("owner_email") or "").lower() in owner_emails():
        return "pro"
    return tier_of(await db.users.find_one({"user_id": camp.get("owner_id")}))


async def owner_is_pro(camp: dict) -> bool:
    """Plan limits follow the master (owner) of the campaign."""
    if (camp.get("owner_email") or "").lower() in owner_emails():
        return True
    return await owner_tier(camp) == "pro"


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
    name = camp.get("owner_name") if role == "master" else next((m.get("name") for m in camp.get("members", []) if m["user_id"] == user["user_id"]), "")
    return {"camp": camp, "cid": str(camp["_id"]), "role": role, "uid": user["user_id"], "user": user, "sections": sections, "name": name or user["name"]}


def visible(name: str, ctx: dict) -> dict | None:
    """Mongo predicate for what the caller may see in a collection; None = nothing."""
    if ctx["role"] == "master":
        return {}
    if name == "characters":
        return {"$or": [{"hidden": {"$ne": True}}, {"owner_id": ctx["uid"]}]} if "characters" in ctx["sections"] else {"owner_id": ctx["uid"]}
    if name == "homebrew" and SECTION_OF[name] not in ctx["sections"]:  # building rules (manuals, classes, species, items) stay readable for character creation
        return {"hidden": {"$ne": True}, "kind": {"$in": ["manual", "class", "subclass", "species", "background", "skill", "spell", "equipment", "magic_item"]}}
    return {"hidden": {"$ne": True}} if SECTION_OF[name] in ctx["sections"] else None


def campaign_out(camp: dict, ctx: dict) -> dict:
    gm = ctx["role"] == "master"
    members = [{"user_id": m["user_id"], "name": m.get("name", "")} for m in camp.get("members", [])]
    mine = next((m for m in camp.get("members", []) if m["user_id"] == ctx.get("uid")), {})
    my_nick = bool(camp.get("owner_nick")) if gm else bool(mine.get("nick"))
    out = {"id": str(camp["_id"]), "name": camp["name"], "description": camp.get("description", ""), "setting": camp.get("setting", ""), "image": camp.get("image", ""),
           "created_at": camp.get("created_at", ""), "role": ctx["role"], "player_sections": ctx["sections"] if not gm else camp.get("player_sections", ["characters", "tabletop"]),
           "owner_id": camp.get("owner_id", ""), "owner_name": camp.get("owner_name", ""), "members": members, "my_name": ctx.get("name", ""), "my_nick": my_nick, "ruleset": camp.get("ruleset", "dnd2024"),
           "books_off": camp.get("books_off", []), "books": (["investigator"] if camp.get("ruleset") == "investigator" else ["srd"]) + (["pdf"] if camp.get("has_pdf") else []),
           "atmo": camp_atmo(camp), "atmo_off": bool(camp.get("atmo_off")), "base_manual": camp.get("base_manual", "")}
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


class NicknameIn(BaseModel):
    nickname: str = Field(min_length=3, max_length=24, pattern=r"^[A-Za-z0-9À-ÿ_\-\. ]+$")


@api.put("/me/nickname")
async def set_nickname(body: NicknameIn, user: User):
    """The public name of the account: shown to the table instead of the email."""
    nick = await save_nickname(user, body.nickname)
    return {**user, "name": nick, "nickname": nick}


async def save_nickname(user: dict, raw: str) -> str:
    nick = " ".join(raw.split())
    if len(nick) < 3:
        raise HTTPException(422, "Nickname troppo corto")
    if await db.users.find_one({"nick_key": nick.lower(), "env": ENV, "user_id": {"$ne": user["user_id"]}}):
        raise HTTPException(409, "Nickname già in uso")
    uid = user["user_id"]
    await db.users.update_one({"user_id": uid}, {"$set": {"nickname": nick, "nick_key": nick.lower()}})
    await db.campaigns.update_many({"owner_id": uid, "owner_nick": {"$ne": True}}, {"$set": {"owner_name": nick}})
    await db.campaigns.update_many({"members": {"$elemMatch": {"user_id": uid, "nick": {"$ne": True}}}}, {"$set": {"members.$[m].name": nick}}, array_filters=[{"m.user_id": uid, "m.nick": {"$ne": True}}])
    return nick


class CampNickIn(BaseModel):
    nickname: str = Field(default="", max_length=24, pattern=r"^([A-Za-z0-9À-ÿ_\-\. ]{3,24})?$")


@api.put("/campaigns/{cid}/nickname")
async def set_camp_nickname(cid: str, body: CampNickIn, user: User):
    """The name shown in this campaign only; empty = back to the account nickname."""
    ctx = await access(cid, user)
    nick = " ".join(body.nickname.split())
    name, custom = nick or user["name"], bool(nick)
    if ctx["role"] == "master":
        await db.campaigns.update_one({"_id": ctx["camp"]["_id"]}, {"$set": {"owner_name": name, "owner_nick": custom}})
    else:
        await db.campaigns.update_one({"_id": ctx["camp"]["_id"], "members.user_id": user["user_id"]}, {"$set": {"members.$.name": name, "members.$.nick": custom}})
    await bump(ctx["cid"], "campaigns")
    return {"name": name, "custom": custom}


class ProfileIn(BaseModel):
    nickname: str = Field(default="", max_length=24, pattern=r"^([A-Za-z0-9À-ÿ_\-\. ]{3,24})?$")
    avatar: str = Field(default="", max_length=300, pattern=r"^(/api/files/[A-Za-z0-9]+\?k=[A-Za-z0-9_-]+)?$")
    play_pref: Literal["", "gm", "player", "both"] = ""


@api.put("/me/profile")
async def set_profile(body: ProfileIn, user: User):
    """Welcome step (also when skipped) and Settings: optional nickname, avatar and whether they mostly master or play."""
    out = {**user}
    if body.nickname.strip():
        nick = await save_nickname(user, body.nickname)
        out.update(name=nick, nickname=nick)
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"avatar": body.avatar, "play_pref": body.play_pref, "onboarded": True}})
    return {**out, "avatar": body.avatar, "play_pref": body.play_pref, "onboarded": True}


@api.get("/campaigns")
async def list_campaigns(user: User):
    docs = await db.campaigns.find(member_filter(user["user_id"])).sort("_id", -1).to_list(500)
    return [campaign_out(d, ctx_of(d, user)) for d in docs]


@api.post("/campaigns")
async def create_campaign(body: CampaignIn, user: User):
    if body.ruleset == "investigator" and not user["inv_master"]:
        raise HTTPException(402, "plan_investigator")
    if CAMPAIGNS[user["tier"]] is not None and await db.campaigns.count_documents({"owner_id": user["user_id"], **LIVE}) >= CAMPAIGNS[user["tier"]]:
        raise HTTPException(402, "plan_campaigns")
    doc = {"name": body.name, "description": body.description, "setting": body.setting, "image": body.image, "created_at": now_iso(),
           "owner_id": user["user_id"], "owner_email": user["email"], "owner_name": user["name"], "members": [],
           "invite_code": secrets.token_urlsafe(16), "player_sections": ["characters", "tabletop"], "ruleset": body.ruleset or "dnd2024"}
    res = await db.campaigns.insert_one(doc)
    doc["_id"] = res.inserted_id
    for mid in [m for m in body.manuals[:60] if m != body.base_manual]:  # supplements of the master's library chosen for the new campaign
        man = await db.manuals.find_one({"_id": oid(mid), "owner_id": user["user_id"], "status": "ready"})
        if man:
            await apply_manual({**man, "mode": "add"}, str(res.inserted_id), user["user_id"])
    if body.base_manual:
        await set_base(str(res.inserted_id), body.base_manual, user)
    return campaign_out(await db.campaigns.find_one({"_id": res.inserted_id}), ctx_of(doc, user))


@api.get("/campaigns/{cid}")
async def get_campaign(cid: str, user: User):
    ctx = await access(cid, user)
    camp = ctx["camp"]
    if ctx["role"] == "master" and not camp.get("invite_code"):
        camp["invite_code"] = secrets.token_urlsafe(16)
        await db.campaigns.update_one({"_id": camp["_id"]}, {"$set": {"invite_code": camp["invite_code"], "owner_name": user["name"]}})
    tier = await owner_tier(camp)
    out = {**campaign_out(camp, ctx), "pro": tier == "pro", "tier": tier}
    if ctx["role"] == "master":  # same nickname twice = two different accounts: tell them apart
        joined = {m["user_id"]: m.get("joined_at", "") for m in camp.get("members", [])}
        counts = {r["_id"]: r["n"] async for r in db.characters.aggregate([{"$match": {"campaign_id": ctx["cid"], **LIVE}}, {"$group": {"_id": "$owner_id", "n": {"$sum": 1}}}])}
        out["members"] = [{**m, "joined_at": joined.get(m["user_id"], ""), "chars": counts.get(m["user_id"], 0)} for m in out["members"]]
    return out


@api.put("/campaigns/{cid}")
async def update_campaign(cid: str, body: CampaignIn, user: User):
    ctx = await access(cid, user, master=True)
    patch = {"name": body.name, "description": body.description, "setting": body.setting, "image": body.image}
    if body.player_sections is not None:
        patch["player_sections"] = [s for s in SECTIONS if s in body.player_sections]
    if body.ruleset == "investigator" and ctx["camp"].get("ruleset") != "investigator" and not user["inv_master"]:
        raise HTTPException(402, "plan_investigator")
    if body.ruleset and body.ruleset != ctx["camp"].get("ruleset", "dnd2024"):
        if await db.characters.count_documents({"campaign_id": ctx["cid"], **LIVE}):
            raise HTTPException(409, "Characters already exist in this campaign")
        patch["ruleset"] = body.ruleset
    await db.campaigns.update_one({"_id": ctx["camp"]["_id"]}, {"$set": patch})
    await bump(ctx["cid"], "campaigns")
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


# ---------- personal homebrew (private to its author, shown to the tables the author runs) ----------
class PersonalIn(BaseModel):
    kind: Literal["class", "rule"]
    name: str = Field(min_length=1, max_length=80)
    data: dict[str, str] = {}


def personal_out(d: dict) -> dict:
    return {"id": str(d["_id"]), "kind": d["kind"], "name": d["name"], "data": d.get("data") or {}}


def personal_data(body: PersonalIn) -> dict:
    return {k: str(body.data.get(k, ""))[:n] for k, n in (("hd", 200), ("prim", 200), ("saves", 200), ("train", 200), ("text", 20000), ("link", 500), ("file", 200), ("file_name", 120))}


@api.get("/my/homebrew")
async def my_homebrew(user: User):
    return [personal_out(d) async for d in db.personal_homebrew.find({"owner_id": user["user_id"]}).sort("name", 1)]


@api.post("/my/homebrew")
async def create_my_homebrew(body: PersonalIn, user: User):
    if await db.personal_homebrew.count_documents({"owner_id": user["user_id"]}) >= 200:
        raise HTTPException(429, "Too many entries")
    doc = {"owner_id": user["user_id"], "kind": body.kind, "name": body.name.strip(), "data": personal_data(body), "created_at": now_iso()}
    res = await db.personal_homebrew.insert_one(doc)
    return personal_out({**doc, "_id": res.inserted_id})


@api.put("/my/homebrew/{hid}")
async def update_my_homebrew(hid: str, body: PersonalIn, user: User):
    res = await db.personal_homebrew.find_one_and_update({"_id": oid(hid), "owner_id": user["user_id"]}, {"$set": {"kind": body.kind, "name": body.name.strip(), "data": personal_data(body)}}, return_document=True)
    if not res:
        raise HTTPException(404, "Not found")
    return personal_out(res)


@api.delete("/my/homebrew/{hid}")
async def delete_my_homebrew(hid: str, user: User):
    res = await db.personal_homebrew.delete_one({"_id": oid(hid), "owner_id": user["user_id"]})
    if not res.deleted_count:
        raise HTTPException(404, "Not found")
    return {"ok": True}


@api.get("/campaigns/{cid}/table-homebrew")
async def table_homebrew(cid: str, user: User):
    """The master's personal homebrew, read-only for the members of the campaign."""
    ctx = await access(cid, user)
    return [personal_out(d) async for d in db.personal_homebrew.find({"owner_id": ctx["camp"].get("owner_id")}).sort("name", 1)]


# ---------- private content (non-SRD material, owner's private class) ----------
PRIVATE_PACK = json.loads((ROOT_DIR / "private" / "pack.json").read_text())


@api.get("/private/pack")
async def private_pack(user: User, campaign_id: str = ""):
    """Only the owner account, and members of a campaign the owner runs, receive the private pack."""
    if not user["pro_forever"]:
        if not campaign_id:
            raise HTTPException(404, "Not found")
        camp = (await access(campaign_id, user))["camp"]
        owner = await db.users.find_one({"user_id": camp.get("owner_id")}) or {}
        if (camp.get("owner_email") or owner.get("email") or "").lower() not in owner_emails():
            raise HTTPException(404, "Not found")
    return PRIVATE_PACK


class BoardIn(BaseModel):
    cards: list[dict[str, Any]] = Field(default=[], max_length=300)
    pos: dict[str, dict[str, float]] = {}
    links: list[dict[str, str]] = Field(default=[], max_length=600)
    title: str | None = Field(default=None, max_length=80)
    size: Literal["compact", "standard", "large", "xl"] | None = None
    case_id: str | None = Field(default=None, max_length=24)


BOARD_META = ("title", "status", "case_id", "size", "opened_at", "note", "closed_at")


@api.get("/campaigns/{cid}/board")
async def get_board(cid: str, user: User):
    ctx = await access(cid, user)
    if not await owner_inv(ctx["camp"]):
        raise HTTPException(402, "plan_board")
    board = ctx["camp"].get("board") or {"cards": [], "pos": {}, "links": []}
    refs = [oid(c["ref"]) for c in board["cards"] if c.get("kind") == "entity" and ObjectId.is_valid(c.get("ref") or "")]
    dead = {str(e["_id"]) async for e in db.entities.find({"_id": {"$in": refs}, "campaign_id": cid, "type": "npc", "fields.Deceased": True}, {"_id": 1})} if refs else set()
    board = {**board, "cards": [{**c, "codex_dead": True} if c.get("ref") in dead else c for c in board["cards"]]}
    if ctx["camp"].get("owner_id") == user["user_id"]:
        return board
    return player_board(board)


def player_board(board: dict) -> dict:
    gone = {f"c:{c['id']}" for c in board["cards"] if c.get("hidden")}
    return {**{k: board[k] for k in BOARD_META if k in board}, "cards": [{k: v for k, v in c.items() if k != "secret"} for c in board["cards"] if not c.get("hidden")], "pos": {k: v for k, v in board.get("pos", {}).items() if k not in gone}, "links": [x for x in board.get("links", []) if x["a"] not in gone and x["b"] not in gone]}


@api.put("/campaigns/{cid}/board")
async def put_board(cid: str, body: BoardIn, user: User):
    ctx = await access(cid, user)
    if not await owner_inv(ctx["camp"]):
        raise HTTPException(402, "plan_board")
    master = ctx["camp"].get("owner_id") == user["user_id"]
    old = (ctx["camp"].get("board") or {})
    if body.case_id and old.get("case_id") and body.case_id != old["case_id"]:
        raise HTTPException(409, "case_changed")  # the board was switched to another case meanwhile
    old_cards = {c["id"]: c for c in old.get("cards", [])}
    keep = lambda c: {k: (c if master else old_cards.get(str(c.get("id")), {})).get(k) for k in ("hidden", "secret") if (c if master else old_cards.get(str(c.get("id")), {})).get(k)}  # noqa: E731
    cards = [{"id": str(c.get("id", ""))[:24], "kind": c.get("kind") if c.get("kind") in ("clue", "suspect", "place", "image", "face", "entity", "note") else "clue", "text": str(c.get("text", ""))[:80],
              **({"note": str(c["note"])[:1000]} if c.get("note") else {}), **keep(c), **({"at": old_cards[str(c.get("id"))]["at"]} if old_cards.get(str(c.get("id")), {}).get("at") else {}),
              **({"img": c["img"][:200]} if isinstance(c.get("img"), str) and c["img"].startswith("/api/files/") else {}),
              **({"ref": c["ref"][:40]} if isinstance(c.get("ref"), str) else {}),
              **({"dead": True} if c.get("dead") is True else {}),
              **({"etype": c["etype"][:20]} if isinstance(c.get("etype"), str) else {})} for c in body.cards]
    board = {"cards": cards, "pos": dict(list(body.pos.items())[:400]), "links": [{"id": x.get("id", "")[:24], "a": x.get("a", "")[:40], "b": x.get("b", "")[:40], "label": x.get("label", "")[:40]} for x in body.links],
             **{k: old[k] for k in BOARD_META if k in old}, **({"title": body.title.strip()} if body.title is not None else {}), **({"size": body.size} if body.size else {})}
    for c in cards:  # case timeline: when each clue became visible to the table
        if c.get("hidden"):
            c.pop("at", None)
        elif not c.get("at"):
            c["at"] = now_iso()
    if not master:  # players never see the master-only cards: keep them and their threads
        sent = {c["id"] for c in cards}
        hid = [c for c in old.get("cards", []) if c.get("hidden") and c["id"] not in sent]
        gone = {f"c:{c['id']}" for c in hid}
        board["cards"] += hid
        board["links"] += [x for x in old.get("links", []) if x["a"] in gone or x["b"] in gone]
        board["pos"] = {**{k: v for k, v in old.get("pos", {}).items() if k in gone}, **board["pos"]}
    await db.campaigns.update_one({"_id": ctx["camp"]["_id"]}, {"$set": {"board": board}})
    return board if master else player_board(board)


class CaseAction(BaseModel):
    action: Literal["close", "new", "open", "reopen"]
    id: str = Field(default="", max_length=24)
    title: str = Field(default="", max_length=80)
    note: str = Field(default="", max_length=300)


def blank_board(title: str) -> dict:
    return {"cards": [], "pos": {}, "links": [], "title": title, "status": "open", "case_id": uuid.uuid4().hex[:12], "opened_at": now_iso()}


def case_summary(b: dict, master: bool) -> dict:
    shown = [c for c in b.get("cards", []) if master or not c.get("hidden")]
    return {"id": b.get("case_id", ""), "title": b.get("title") or "", "status": b.get("status", "open"), "note": b.get("note", ""), "opened_at": b.get("opened_at", ""), "closed_at": b.get("closed_at", ""), "count": len(shown)}


@api.get("/campaigns/{cid}/cases")
async def list_cases(cid: str, user: User):
    """Case history: the board on the table plus every case saved before it."""
    ctx = await access(cid, user)
    if not await owner_inv(ctx["camp"]):
        raise HTTPException(402, "plan_board")
    master = ctx["camp"].get("owner_id") == user["user_id"]
    cur = ctx["camp"].get("board") or {}
    return {"active": {**case_summary(cur, master), "current": True}, "cases": [case_summary(b, master) for b in ctx["camp"].get("cases") or []]}


@api.post("/campaigns/{cid}/cases")
async def case_action(cid: str, body: CaseAction, user: User):
    """Close the current case, start a new board, switch to a saved case or reopen a closed one. Shared by the whole table."""
    ctx = await access(cid, user)
    if not await owner_inv(ctx["camp"]):
        raise HTTPException(402, "plan_board")
    cur = dict(ctx["camp"].get("board") or {"cards": [], "pos": {}, "links": []})
    cur.setdefault("case_id", uuid.uuid4().hex[:12])
    cur.setdefault("opened_at", now_iso())
    cases = list(ctx["camp"].get("cases") or [])
    n = len(cases) + 2
    if body.action == "reopen":
        cur.update(status="open")
        cur.pop("closed_at", None)
        nxt = cur
    elif body.action == "open":
        nxt = next((b for b in cases if b.get("case_id") == body.id), None)
        if not nxt:
            raise HTTPException(404, "Not found")
        cases = [b for b in cases if b.get("case_id") != body.id] + ([cur] if cur.get("cards") or cur.get("title") else [])
    else:
        if body.action == "close":
            cur.update(status="closed", closed_at=now_iso(), note=body.note.strip())
        if len(cases) >= 60:
            raise HTTPException(400, "too_many_cases")
        cases.append(cur)
        nxt = blank_board(body.title.strip() or f"Caso {n}")
    await db.campaigns.update_one({"_id": ctx["camp"]["_id"]}, {"$set": {"board": nxt, "cases": cases}})
    return {"ok": True}


@api.delete("/campaigns/{cid}/members/{member_id}")
async def remove_member(cid: str, member_id: str, user: User):
    ctx = await access(cid, user)
    if ctx["role"] != "master" and member_id != user["user_id"]:
        raise HTTPException(403, "Only the master can do this")
    await db.campaigns.update_one({"_id": ctx["camp"]["_id"]}, {"$pull": {"members": {"user_id": member_id}}})
    await bump(ctx["cid"], "campaigns")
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
    if camp.get("owner_id") != uid and not any(m["user_id"] == uid for m in camp.get("members", [])):
        if (cap := PLAYERS[await owner_tier(camp)]) is not None and len(camp.get("members", [])) >= cap:
            raise HTTPException(402, "plan_players")
        await db.campaigns.update_one({"_id": camp["_id"], "members.user_id": {"$ne": uid}},
                                      {"$push": {"members": {"user_id": uid, "name": user["name"], "email": user["email"], "joined_at": now_iso()}}})
        await bump(str(camp["_id"]), "campaigns")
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
    have = {a.get("id") for a in out["areas"]}
    out["areas"] = out["areas"] + [a for a in (inbox.get("areas") or {}).values() if a["id"] not in have]
    for w in (inbox.get("wards") or {}).values():
        ward = {k: w.get(k) for k in ("id", "spell", "by", "types", "conc", "until", "mark")}
        out["tokens"] = [{**t, "wards": [*(t.get("wards") or []), ward]} if t.get("id") == w["token_id"] and all(x.get("id") != w["id"] for x in t.get("wards") or []) else t for t in out["tokens"]]
    key = turn_key(out)
    acts = out.get("acts") or {}
    acts = {**acts} if acts.get("key") == key else {"key": key}
    for kind, a in (inbox.get("acts") or {}).items():
        if a.get("key") == key:
            acts[kind] = a["used"]
    out["acts"] = acts
    moved = out.get("moved") or {}
    moved = {**moved} if moved.get("key") == key else {"key": key}
    for tid, mv in moves.items():
        if mv.get("key") == key:
            moved[tid] = max(moved.get(tid, 0), mv.get("used", 0))
    out["moved"] = moved
    rnd = out.get("round") or 0
    out["reacted"] = {k: v for k, v in {**(out.get("reacted") or {}), **(inbox.get("reacted") or {})}.items() if v == rnd}
    return out


def turn_key(doc: dict) -> str:
    return f"{doc.get('round', 1)}:{doc.get('turn', 0)}"


def recent_pings(doc: dict) -> list[dict]:
    limit = time.time() * 1000 - 15000
    return [p for p in ((doc.get("inbox") or {}).get("pings") or {}).values() if p.get("ts", 0) > limit]


def _grid(doc: dict) -> tuple[float, int, int]:
    m = doc.get("map") or {}
    return m.get("grid") or 50, m.get("cols", 30), m.get("rows", 20)


def vision_cells(doc: dict) -> set[str]:
    """Cells within the vision radius of tokens, blocked by walls."""
    cells: set[str] = set()
    walls = blocking_walls(doc)
    for t in doc.get("tokens") or []:
        v = token_vision(t)
        if v > 0 and not t.get("hidden"):
            scan(doc, t, v, walls, lambda c, d: cells.add(c))
    return cells


def token_vision(t: dict) -> float:
    v = t.get("vision")
    return (12 if t.get("kind") == "character" else 0) if v is None else v


def token_dark(t: dict) -> float:
    dv = t.get("darkvision")
    return (token_vision(t) if t.get("kind") == "character" and token_vision(t) > 4 else 0) if dv is None else dv


def is_ally(t: dict) -> bool:
    return (t.get("side") or ("ally" if t.get("kind") == "character" else "enemy")) == "ally"


def blocking_walls(doc: dict) -> list[dict]:
    return [w for w in doc.get("walls") or [] if not (w.get("door") and w.get("open"))]


def _hits(ax: float, ay: float, bx: float, by: float, w: dict) -> bool:
    ex, ey = bx - ax, by - ay
    fx, fy = w.get("x2", 0) - w.get("x1", 0), w.get("y2", 0) - w.get("y1", 0)
    d = ex * fy - ey * fx
    if not d:
        return False
    t = ((w.get("x1", 0) - ax) * fy - (w.get("y1", 0) - ay) * fx) / d
    u = ((w.get("x1", 0) - ax) * ey - (w.get("y1", 0) - ay) * ex) / d
    return 1e-6 < t < 1 - 1e-6 and -1e-6 <= u <= 1 + 1e-6


def scan(doc: dict, t: dict, v: float, walls: list[dict], fn) -> None:
    """fn(cell, distance in squares) for every cell within v squares of t in line of sight."""
    g, cols, rows = _grid(doc)
    size = t.get("size") or 1
    tx, ty, r = t.get("x", 0) / g + size / 2, t.get("y", 0) / g + size / 2, v + size / 2
    for cy in range(max(0, int(ty - r) - 1), min(rows, int(ty + r) + 2)):
        for cx in range(max(0, int(tx - r) - 1), min(cols, int(tx + r) + 2)):
            d2 = (cx + 0.5 - tx) ** 2 + (cy + 0.5 - ty) ** 2
            if d2 <= r * r and not any(_hits(tx * g, ty * g, (cx + 0.5) * g, (cy + 0.5) * g, w) for w in walls):
                fn(f"{cx},{cy}", d2 ** 0.5 - size / 2)


def lit_cells(doc: dict) -> set[str]:
    """Darkness cells that can be seen: light sources on any token, darkvision of allied tokens."""
    cells: set[str] = set()
    walls = blocking_walls(doc)
    for t in doc.get("tokens") or []:
        v = max((t.get("light") or 0) + (t.get("dim") or 0), token_dark(t) if is_ally(t) else 0)
        if v > 0 and not t.get("hidden"):
            scan(doc, t, v, walls, lambda c, d: cells.add(c))
    return cells


def sight_of(doc: dict, viewers: list[dict]) -> set[str]:
    """Cells the viewing tokens see now (5E: lit areas, light sources in darkness, darkvision), mirrors sightOf in cast.js."""
    walls, dark, light, seen = blocking_walls(doc), set(doc.get("dark") or []), {}, set()
    for t in doc.get("tokens") or []:
        b, total = t.get("light") or 0, (t.get("light") or 0) + (t.get("dim") or 0)
        if total > 0 and not t.get("hidden"):
            scan(doc, t, total, walls, lambda c, d: light.__setitem__(c, True))
    for t in viewers:
        if t.get("hidden"):
            continue
        sight, dv = max(token_vision(t), 24), token_dark(t)

        def see(c: str, d: float, sight=sight, dv=dv) -> None:
            if (c not in dark and d <= sight) or (c in dark and ((light.get(c) and d <= sight) or d <= dv)):
                seen.add(c)
        scan(doc, t, max(sight, dv), walls, see)
    return seen


async def present(name: str, outs: list[dict], ctx: dict) -> list[dict]:
    """Strip what a player may not see from already-visible documents."""
    if ctx["role"] == "master":
        return outs
    if name == "homebrew":  # manual rules reach the whole table; the manual file itself only on Pro
        tier = await owner_tier(ctx["camp"])
        if tier != "pro":
            outs = [{**o, "data": {k: v for k, v in (o.get("data") or {}).items() if k != "file"}} if o.get("kind") == "manual" else o for o in outs]
    hid = await hidden_entity_ids(ctx) if name in ("entities", "maps", "events") else set()
    mine = {str(c["_id"]) async for c in db.characters.find({"campaign_id": ctx["cid"], "owner_id": ctx["uid"]}, {"_id": 1})} if name == "sessions" else set()
    gone = (lambda eid: True) if hid is None else (lambda eid: eid in hid)
    for o in outs:
        if name == "characters" and o.get("owner_id") != ctx["uid"]:
            o["secret"] = ""
        elif name == "entities":
            o["links"] = [link for link in o["links"] if not link.get("hidden") and not gone(link.get("target_id"))]
            o["fields"] = {k: v for k, v in (o.get("fields") or {}).items() if k not in ("Secret", "MasterNotes")}
        elif name == "maps":
            o["pins"] = [{**p, "entity_id": "" if gone(p.get("entity_id")) else p.get("entity_id", "")} for p in o["pins"]]
        elif name == "events" and gone(o["entity_id"]):
            o["entity_id"] = ""
        elif name == "sessions":
            o["pings"] = recent_pings(o)
            with_inbox(o)
            g = o["map"].get("grid") or 50
            fog = set(o["fog"]) if o["fog_enabled"] else set()
            blind = lambda c: False  # noqa: E731
            cell = lambda t: f"{int((t.get('x', 0) + 1) // g)},{int((t.get('y', 0) + 1) // g)}"  # noqa: E731
            if o["fog_enabled"] and o.get("vision", "off") != "off":
                allies = [t for t in o["tokens"] if is_ally(t)]
                if o.get("vision") == "explored" and fog:  # the party's memory grows even when the GM's browser is closed
                    party = sight_of(o, allies)
                    if fog & party:
                        await db.sessions.update_one({"_id": oid(o["id"])}, {"$pull": {"fog": {"$in": sorted(fog & party)}}})
                        fog -= party
                own = [t for t in allies if t.get("kind") == "character" and t.get("ref") in mine]
                seen = sight_of(o, own or allies)
                live = o.get("vision") == "live"
                blind = (lambda c: live and c not in seen)  # noqa: E731
                fog -= seen
                o["fog"] = sorted(fog)
                o["tokens"] = [t for t in o["tokens"] if not t.get("hidden") and cell(t) not in fog and (is_ally(t) or cell(t) in seen)]
            else:
                o["fog"] = sorted(fog)
                unlit = (set(o.get("dark") or []) - lit_cells(o)) if o["fog_enabled"] else set()
                o["tokens"] = [t for t in o["tokens"] if not t.get("hidden") and cell(t) not in fog and (is_ally(t) or cell(t) not in unlit)]
            # clue pins: never hidden ones, and without title, skill, DC or text (read via /inspect when close enough)
            rolls = o.get("pin_rolls") or {}
            o["pins"] = [{"id": p["id"], "x": p.get("x", 0), "y": p.get("y", 0), "state": pin_state(p, rolls), "solved": pin_open(p, rolls, mine)}
                         for p in o.get("pins") or [] if p.get("id") and pin_state(p, rolls) != "hidden" and cell(p) not in fog and not blind(cell(p))]
            o["pin_rolls"] = {}
            shown = {t.get("id") for t in o["tokens"]}
            o["fx"] = [{"id": f.get("id"), "token_id": f.get("token_id"), "n": f.get("n", 0), "type": f.get("type", "")} for f in o.get("fx") or [] if f.get("token_id") in shown]
            o["handouts"] = [h for h in o["handouts"] if h.get("id") == o["shown_handout"]]
            o["notes"], o["inbox"] = "", {}
    return outs


async def load(name: str, doc_id: str, user: dict) -> tuple[dict, dict]:
    doc = await db[name].find_one({"_id": oid(doc_id), **LIVE})
    if not doc:
        raise HTTPException(404, "Not found")
    ctx = await access(doc["campaign_id"], user)
    pred = visible(name, ctx)
    if pred is None or (pred.get("owner_id") and doc.get("owner_id") != pred["owner_id"]) or ("hidden" in pred and doc.get("hidden")) or ("$or" in pred and doc.get("hidden") and doc.get("owner_id") != ctx["uid"]):
        raise HTTPException(404, "Not found")
    return doc, ctx


async def bump(cid: str, name: str) -> None:
    """Change counter per campaign and collection: clients poll it and refresh only what changed."""
    await db.revs.update_one({"_id": str(cid)}, {"$inc": {name: 1}}, upsert=True)


@api.get("/campaigns/{cid}/rev")
async def campaign_rev(cid: str, user: User):
    ctx = await access(cid, user)
    doc = await db.revs.find_one({"_id": ctx["cid"]}) or {}
    return {k: v for k, v in doc.items() if k != "_id"}


class ClientError(BaseModel):
    message: str = Field(default="", max_length=600)
    stack: str = Field(default="", max_length=3000)
    url: str = Field(default="", max_length=300)


@api.post("/client-error")
async def client_error(body: ClientError, user: User):
    logger.error("CLIENT_ERROR url=%s msg=%s stack=%s", body.url, body.message, body.stack.replace("\n", " | "))
    return {"ok": True}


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
        if name == "characters" and user["tier"] == "free" and await db.characters.count_documents({"owner_id": ctx["uid"], **LIVE}) >= FREE_CHARACTERS:
            raise HTTPException(402, "plan_characters")
        if ctx["role"] != "master":
            body.hidden = False
        res = await col.insert_one(body.to_mongo())
        body.id = str(res.inserted_id)
        await bump(ctx["cid"], name)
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
        if name == "entities" and not gm:  # a player's edit never drops or creates master-only relationships
            hid = await hidden_entity_ids(ctx)
            unseen = [x for x in old.get("links", []) if x.get("hidden") or hid is None or x.get("target_id") in hid]
            data["links"] = [{k: v for k, v in x.items() if k != "hidden"} for x in data.get("links", [])] + unseen
            data["fields"] = {**{k: v for k, v in (data.get("fields") or {}).items() if k not in ("Secret", "MasterNotes")}, **{k: v for k, v in (old.get("fields") or {}).items() if k in ("Secret", "MasterNotes") and v}}
        update: dict = {"$set": data}
        if name == "sessions":
            inbox = old.get("inbox") or {}
            data.pop("inbox", None)
            data.pop("pin_rolls", None)  # written only by /pins/{pid}/roll
            seen = [f"inbox.{kind}.{k}" for kind in ("moves", "chat", "areas", "wards", "hits") for k, v in (inbox.get(kind) or {}).items() if v.get("ts", 0) <= body.inbox_seen]
            seen += [f"inbox.pings.{k}" for k, v in (inbox.get("pings") or {}).items() if v.get("ts", 0) < time.time() * 1000 - 15000]
            if seen:
                update["$unset"] = dict.fromkeys(seen, "")
            update["$inc"] = {"rev": 1}
        else:
            if name == "characters" and not gm and old.get("owner_id") != ctx["uid"]:
                data["secret"] = old.get("secret", "")
            await bump(old["campaign_id"], name)
        await col.update_one({"_id": old["_id"]}, update)
        return Model.from_mongo({**old, **data}).out()

    async def delete_doc(doc_id: str, user: User):
        old, ctx = await load(name, doc_id, user)
        can_write(name, ctx, old)
        await col.update_one({"_id": old["_id"]}, {"$set": {"is_deleted": True, "deleted_at": now_iso()}})
        await bump(old["campaign_id"], name)
        return {"ok": True}

    api.add_api_route(f"/campaigns/{{cid}}/{name}", list_docs, methods=["GET"], name=f"list_{name}")
    api.add_api_route(f"/campaigns/{{cid}}/{name}", create_doc, methods=["POST"], name=f"create_{name}")
    api.add_api_route(f"/{name}/{{doc_id}}", get_doc, methods=["GET"], name=f"get_{name}")
    api.add_api_route(f"/{name}/{{doc_id}}", update_doc, methods=["PUT"], name=f"update_{name}")
    api.add_api_route(f"/{name}/{{doc_id}}", delete_doc, methods=["DELETE"], name=f"delete_{name}")


for _name, _model in MODELS.items():
    register(_name, _model)

@api.get("/sessions/{sid}/poll")
async def poll_session(sid: str, user: User, rev: int = -1):
    """Cheap tabletop polling: nothing is rebuilt or sent when the scene has not changed since `rev`."""
    light = await db.sessions.find_one({"_id": oid(sid), **LIVE}, {"rev": 1, "campaign_id": 1})
    if not light:
        raise HTTPException(404, "Not found")
    online = await presence(sid, user["user_id"])
    if light.get("rev", 0) == rev:
        await access(light["campaign_id"], user)
        return {"same": True, "online": online}
    doc, ctx = await load("sessions", sid, user)
    out = (await present("sessions", [Session.from_mongo(doc).out()], ctx))[0]
    out["rev"], out["online"] = doc.get("rev", 0), online
    return out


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
    entry = {"x": x, "y": y, "ts": time.time() * 1000}
    if doc.get("turn_mode") and doc.get("initiative"):
        key = turn_key(doc)
        if ctx["role"] != "master" and active_token(doc) != body.token_id:
            raise HTTPException(403, "Not your turn")
        pend = ((doc.get("inbox") or {}).get("moves") or {}).get(body.token_id) or {}
        moved = doc.get("moved") or {}
        used = max(pend.get("used", 0) if pend.get("key") == key else 0, moved.get(body.token_id, 0) if moved.get("key") == key else 0)
        used += max(abs(x - token.get("x", 0)), abs(y - token.get("y", 0))) / g
        speed = token.get("speed")
        if ctx["role"] != "master" and used > (6 if speed is None else speed) + 1e-6:
            raise HTTPException(403, "Movement exhausted")
        entry.update(key=key, used=used)
    await db.sessions.update_one({"_id": doc["_id"]}, {"$inc": {"rev": 1}, "$set": {f"inbox.moves.{body.token_id}": entry}})
    return {"x": x, "y": y}


PIN_REACH = 2  # squares (3 m / 10 ft) between a character token and a clue pin


def pin_state(p: dict, rolls: dict) -> str:
    st = p.get("state") or ("hidden" if p.get("secret") else "available")
    if st == "available" and any(r.get("ok") for r in (rolls.get(p.get("id")) or {}).values()):
        return "unlocked"
    return st if st in ("hidden", "available", "unlocked") else "available"


def pin_open(p: dict, rolls: dict, mine: set) -> bool:
    """A player reads the secret text after a GM reveal, a pin with no check, or a success of one of their own characters."""
    return bool(p.get("revealed")) or not (p.get("skill") and p.get("dc")) or any(v.get("ok") for k, v in (rolls.get(p.get("id")) or {}).items() if k in mine)


async def reachable_pin(sid: str, pid: str, user: dict) -> tuple[dict, dict, dict, list, set]:
    """The pin a user may open: GM always; players only for visible pins next to one of their characters (returned in `near`)."""
    doc, ctx = await load("sessions", sid, user)
    pin = next((p for p in doc.get("pins") or [] if p.get("id") == pid), None)
    if not pin:
        raise HTTPException(404, "Not found")
    near, mine = [], set()
    if ctx["role"] != "master":
        view = (await present("sessions", [Session.from_mongo(doc).out()], ctx))[0]
        if not any(p["id"] == pid for p in view["pins"]):
            raise HTTPException(404, "Not found")
        g = (doc.get("map") or {}).get("grid") or 50
        mine = {str(c["_id"]) async for c in db.characters.find({"campaign_id": ctx["cid"], "owner_id": ctx["uid"], **LIVE}, {"_id": 1})}
        px, py = int((pin.get("x", 0) + 1) // g), int((pin.get("y", 0) + 1) // g)

        def close(t: dict) -> bool:
            tx, ty, n = int((t.get("x", 0) + 1) // g), int((t.get("y", 0) + 1) // g), (t.get("size") or 1) - 1
            return max(px - (tx + n), tx - px, 0) <= PIN_REACH and max(py - (ty + n), ty - py, 0) <= PIN_REACH
        near = list(dict.fromkeys(t["ref"] for t in view["tokens"] if t.get("kind") == "character" and t.get("ref") in mine and close(t)))
        if not near:
            raise HTTPException(403, "pin_too_far")
    return doc, ctx, pin, near, mine


def pin_view(doc: dict, pin: dict, near: list, mine: set, names: dict) -> dict:
    """What a player sees in the pin card: never the DC, the text only once opened."""
    rolls = doc.get("pin_rolls") or {}
    mine_rolls = (rolls.get(pin["id"]) or {})
    opened = pin_open(pin, rolls, mine)
    failed = any(v.get("ok") is False for k, v in mine_rolls.items() if k in mine)
    crit = any(v.get("ok") and v.get("d20") == 20 for k, v in mine_rolls.items() if k in mine)
    fumble = any(v.get("ok") is False and v.get("d20") == 1 for k, v in mine_rolls.items() if k in mine)
    allowed = pin.get("allowed") or []
    return {"id": pin["id"], "title": pin.get("title", ""), "skill": pin.get("skill", ""), "skill_n": pin.get("skill_n") or [], "state": pin_state(pin, rolls), "open": opened,
            "desc": pin.get("desc", "") if opened else "", "fail": pin.get("fail", "") if failed and not opened else "",
            "crit": pin.get("crit", "") if crit else "", "fumble": pin.get("fumble", "") if fumble and not opened else "", "rollable": bool(pin.get("skill") and pin.get("dc")),
            "chars": [{"id": c, "name": names.get(c, ""), "tried": c in mine_rolls, "ok": bool(mine_rolls.get(c, {}).get("ok")), "can": not allowed or c in allowed} for c in near]}


async def char_names(ids: list) -> dict:
    return {str(c["_id"]): c.get("name", "") async for c in db.characters.find({"_id": {"$in": [oid(x) for x in ids]}}, {"name": 1})}


@api.post("/sessions/{sid}/pins/{pid}/inspect")
async def inspect_pin(sid: str, pid: str, user: User):
    doc, ctx, pin, near, mine = await reachable_pin(sid, pid, user)
    if ctx["role"] == "master":
        return {**pin, "rolls": (doc.get("pin_rolls") or {}).get(pid) or {}}
    return pin_view(doc, pin, near, mine, await char_names(near))


class PinRollIn(BaseModel):
    character_id: str = Field(pattern=r"^[0-9a-f]{24}$")
    mod: int = Field(ge=-5, le=20)


@api.post("/sessions/{sid}/pins/{pid}/roll")
async def roll_pin(sid: str, pid: str, body: PinRollIn, user: User):
    """One skill check per character per pin, rolled on the server; the DC never leaves it."""
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}", pid):
        raise HTTPException(404, "Not found")
    doc, ctx, pin, near, mine = await reachable_pin(sid, pid, user)
    cid = body.character_id
    if ctx["role"] == "master" or cid not in near:
        raise HTTPException(403, "pin_too_far")
    dc = int(pin.get("dc") or 0)
    if not pin.get("skill") or dc <= 0:
        raise HTTPException(409, "no_check")
    allowed = pin.get("allowed") or []
    if allowed and cid not in allowed:
        raise HTTPException(403, "not_allowed")
    d20 = secrets.randbelow(20) + 1
    total = d20 + body.mod
    ok = d20 == 20 or (d20 != 1 and total >= dc)  # natural 20 always succeeds, natural 1 always fails
    names = await char_names(near)
    label = (pin.get("skill_n") or [None, None])[-1] or pin["skill"]
    ts = time.time() * 1000
    msg = {"id": uuid.uuid4().hex[:12], "who": names.get(cid) or user["name"], "text": f"{str(pin.get('title') or 'Indizio')[:80]} · {label}", "ts": ts,
           "roll": {"detail": f"d20 {d20} {body.mod:+d}", "total": total, "crit": d20 == 20, "fumble": d20 == 1, "rid": uuid.uuid4().hex[:12], "dice": [[20, d20]], "style": {"theme": "", "color": ""}}}
    entry = {"d20": d20, "mod": body.mod, "total": total, "ok": ok, "by": ctx["uid"], "ts": ts}
    res = await db.sessions.update_one({"_id": doc["_id"], f"pin_rolls.{pid}.{cid}": {"$exists": False}},
                                       {"$set": {f"pin_rolls.{pid}.{cid}": entry, f"inbox.chat.{msg['id']}": msg}, "$inc": {"rev": 1}})
    if not res.modified_count:
        raise HTTPException(409, "already_tried")
    doc.setdefault("pin_rolls", {}).setdefault(pid, {})[cid] = entry
    return {"ok": ok, "d20": d20, "mod": body.mod, "total": total, "clue": pin_view(doc, pin, near, mine, names)}


@api.delete("/sessions/{sid}/pins/{pid}/rolls/{cid}")
async def reset_pin_roll(sid: str, pid: str, cid: str, user: User):
    """GM only: removes an attempt (or all with cid='all') as if it never happened, e.g. after the GM's own test rolls."""
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}", pid) or not re.fullmatch(r"[0-9a-f]{24}|all", cid):
        raise HTTPException(404, "Not found")
    doc, ctx = await load("sessions", sid, user)
    if ctx["role"] != "master":
        raise HTTPException(403, "Only the master can do this")
    await db.sessions.update_one({"_id": doc["_id"]}, {"$unset": {f"pin_rolls.{pid}" + ("" if cid == "all" else f".{cid}"): ""}, "$inc": {"rev": 1}})
    return {"ok": True}


@api.post("/sessions/{sid}/pins/{pid}/board")
async def pin_to_board(sid: str, pid: str, user: User):
    """Pins the inspected clue on the campaign's clue board as a green Clue card (once per pin)."""
    doc, ctx, pin, _, mine = await reachable_pin(sid, pid, user)
    if ctx["role"] != "master" and not pin_open(pin, doc.get("pin_rolls") or {}, mine):
        raise HTTPException(403, "pin_locked")
    if not await owner_inv(ctx["camp"]):
        raise HTTPException(402, "plan_board")
    card_id = f"pin{pid}"[:24]
    note = str(pin.get("desc", "")).strip()
    rolls = (doc.get("pin_rolls") or {}).get(pid) or {}
    if pin.get("crit") and any(v.get("ok") and v.get("d20") == 20 for k, v in rolls.items() if ctx["role"] == "master" or k in mine):
        note = f"{note}\n\u2605 Successo critico: {str(pin['crit']).strip()}".strip()
    card = {"id": card_id, "kind": "clue", "text": (str(pin.get("title", "")).strip() or "Indizio")[:80], **({"note": note[:1000]} if note else {}), "at": now_iso()}
    camp = await db.campaigns.find_one({"_id": ctx["camp"]["_id"]}, {"board": 1})
    board = camp.get("board") or {"cards": [], "pos": {}, "links": []}
    if any(c.get("id") == card_id for c in board.get("cards", [])):
        return {"ok": True, "already": True}
    if not camp.get("board"):
        await db.campaigns.update_one({"_id": camp["_id"], "$or": [{"board": {"$exists": False}}, {"board": None}]}, {"$set": {"board": board}})
    await db.campaigns.update_one({"_id": camp["_id"], "board.cards.id": {"$ne": card_id}}, {"$push": {"board.cards": card}})
    return {"ok": True, "already": False}


def active_token(doc: dict) -> str:
    order = sorted(doc.get("initiative") or [], key=lambda i: -(i.get("init") or 0))
    return order[doc.get("turn", 0) % len(order)].get("tokenId", "") if order else ""


async def owns_token(doc: dict, token_id: str, ctx: dict) -> bool:
    token = next((t for t in doc.get("tokens") or [] if t.get("id") == token_id), None)
    if not token or token.get("kind") != "character":
        return False
    return bool(await db.characters.find_one({"_id": oid(token.get("ref", "")), "campaign_id": ctx["cid"], "owner_id": ctx["uid"], **LIVE}))


class PingIn(BaseModel):
    id: TokenId
    x: float
    y: float


class AreaIn(BaseModel):
    id: TokenId
    shape: Literal["circle", "cone", "square", "line"]
    size: float = Field(ge=0.5, le=60)
    color: str = Field(default="#f59e0b", pattern=r"^#[0-9a-fA-F]{6}$")
    label: str = Field(default="", max_length=80)
    dmg: str = Field(default="", pattern=r"^[a-z]{0,12}$")
    rot: float = 0
    x: float
    y: float


class RtcSignal(BaseModel):
    to: str = Field(max_length=64)
    data: dict[str, Any]


class RtcIn(BaseModel):
    send: list[RtcSignal] = Field(default=[], max_length=60)
    leave: bool = False


@api.post("/sessions/{sid}/ping")
async def ping(sid: str, body: PingIn, user: User):
    doc, ctx = await load("sessions", sid, user)
    old = {f"inbox.pings.{k}": "" for k, v in ((doc.get("inbox") or {}).get("pings") or {}).items() if v.get("ts", 0) < time.time() * 1000 - 15000}
    entry = {"id": body.id, "x": body.x, "y": body.y, "who": ctx["name"], "ts": time.time() * 1000}
    await db.sessions.update_one({"_id": doc["_id"]}, {"$inc": {"rev": 1}, "$set": {f"inbox.pings.{body.id}": entry}, **({"$unset": old} if old else {})})
    return entry


@api.post("/sessions/{sid}/area")
async def place_area(sid: str, body: AreaIn, user: User):
    doc, ctx = await load("sessions", sid, user)
    if len((doc.get("inbox") or {}).get("areas") or {}) >= 20:
        raise HTTPException(429, "Too many pending areas")
    entry = {**body.model_dump(), "by": ctx["name"], "ts": time.time() * 1000}
    await db.sessions.update_one({"_id": doc["_id"]}, {"$inc": {"rev": 1}, "$set": {f"inbox.areas.{body.id}": entry}})
    return entry


DamageType = Literal["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"]


class HitIn(BaseModel):
    id: TokenId
    by: TokenId
    token_id: TokenId
    n: int = Field(ge=1, le=999)
    type: str = Field(default="", max_length=20)
    ko: int | None = Field(default=None, ge=0, le=2)


@api.post("/characters/{char_id}/stabilize")
async def stabilize_character(char_id: str, user: User):
    """A companion's successful Medicine check: the downed character stops rolling death saves."""
    doc, _ = await load("characters", char_id, user)
    death = ((doc.get("extra") or {}).get("death") or {})
    if death.get("f", 0) >= 3:
        raise HTTPException(409, "Already dead")
    await db.characters.update_one({"_id": doc["_id"]}, {"$set": {"extra.death": {"s": 3, "f": death.get("f", 0), "h": secrets.randbelow(4) + 1}}})
    await bump(doc["campaign_id"], "characters")
    return {"ok": True}


@api.post("/sessions/{sid}/hit")
async def hit_token(sid: str, body: HitIn, user: User):
    """A player's attack hit: queued for the master's table, which applies resistances and hit points."""
    doc, ctx = await load("sessions", sid, user)
    if not await owns_token(doc, body.by, ctx):
        raise HTTPException(403, "Not your token")
    visible = (await present("sessions", [Session.from_mongo(doc).out()], ctx))[0]["tokens"]
    if not any(t.get("id") == body.token_id for t in visible):
        raise HTTPException(404, "Not found")
    if len((doc.get("inbox") or {}).get("hits") or {}) >= 40:
        raise HTTPException(429, "Too many pending hits")
    await db.sessions.update_one({"_id": doc["_id"]}, {"$inc": {"rev": 1}, "$set": {f"inbox.hits.{body.id}": {**body.model_dump(), "ts": time.time() * 1000}}})
    return {"ok": True}


class WardIn(BaseModel):
    id: TokenId
    token_id: TokenId
    spell: str = Field(default="", max_length=80)
    by: str = Field(default="", pattern=r"^[A-Za-z0-9]{0,24}$")
    types: list[DamageType] = Field(default=[], max_length=13)
    conc: bool = False
    mark: bool = False
    rounds: int | None = Field(default=None, ge=1, le=100)


@api.post("/sessions/{sid}/ward")
async def ward_token(sid: str, body: WardIn, user: User):
    doc, ctx = await load("sessions", sid, user)
    visible = (await present("sessions", [Session.from_mongo(doc).out()], ctx))[0]["tokens"]
    if not any(t.get("id") == body.token_id for t in visible):
        raise HTTPException(404, "Not found")
    if len((doc.get("inbox") or {}).get("wards") or {}) >= 20:
        raise HTTPException(429, "Too many pending wards")
    until = (doc.get("round") or 1) + body.rounds if body.rounds and doc.get("initiative") else None
    entry = {**body.model_dump(exclude={"rounds"}), "until": until, "ts": time.time() * 1000}
    await db.sessions.update_one({"_id": doc["_id"]}, {"$inc": {"rev": 1}, "$set": {f"inbox.wards.{body.id}": entry}})
    return entry


@api.post("/sessions/{sid}/endturn")
async def end_turn(sid: str, user: User):
    doc, ctx = await load("sessions", sid, user)
    if not doc.get("turn_mode") or not await owns_token(doc, active_token(doc), ctx):
        raise HTTPException(403, "Not your turn")
    await db.sessions.update_one({"_id": doc["_id"]}, {"$inc": {"rev": 1}, "$set": {"inbox.endturn": {"key": turn_key(doc), "ts": time.time() * 1000}}})
    return {"ok": True}


class ReactIn(BaseModel):
    token_id: TokenId


@api.post("/sessions/{sid}/react")
async def use_reaction(sid: str, body: ReactIn, user: User):
    """A player's character spends its one reaction for this round."""
    doc, ctx = await load("sessions", sid, user)
    if not doc.get("initiative") or not await owns_token(doc, body.token_id, ctx):
        raise HTTPException(403, "Not your token")
    rnd = doc.get("round") or 0
    if (doc.get("reacted") or {}).get(body.token_id) == rnd or ((doc.get("inbox") or {}).get("reacted") or {}).get(body.token_id) == rnd:
        raise HTTPException(409, "reaction_used")
    await db.sessions.update_one({"_id": doc["_id"]}, {"$inc": {"rev": 1}, "$set": {f"inbox.reacted.{body.token_id}": rnd}})
    return {"ok": True}


class ActIn(BaseModel):
    kind: Literal["action", "bonus", "reaction", "attacks", "spell", "death"]
    used: bool | int = Field(ge=0, le=20)


@api.post("/sessions/{sid}/act")
async def turn_act(sid: str, body: ActIn, user: User):
    doc, ctx = await load("sessions", sid, user)
    if not doc.get("initiative") or not await owns_token(doc, active_token(doc), ctx):
        raise HTTPException(403, "Not your turn")
    await db.sessions.update_one({"_id": doc["_id"]}, {"$inc": {"rev": 1}, "$set": {f"inbox.acts.{body.kind}": {"key": turn_key(doc), "used": body.used, "ts": time.time() * 1000}}})
    return {"ok": True}


@api.post("/sessions/{sid}/rtc")
async def rtc(sid: str, body: RtcIn, user: User):
    """Presence + signalling mailbox for the browser-to-browser call."""
    _, ctx = await load("sessions", sid, user)
    if not body.leave and not await owner_is_pro(ctx["camp"]):
        raise HTTPException(402, "plan_call")
    me, now = user["user_id"], datetime.now(timezone.utc)
    if body.leave:
        await db.rtc_peers.update_one({"sid": sid, "uid": me}, {"$set": {"ts": 0, "at": now}})
        return {"me": me, "peers": [], "signals": []}
    await db.rtc_peers.update_one({"sid": sid, "uid": me}, {"$set": {"name": ctx["name"], "ts": time.time(), "at": now}}, upsert=True)
    peers = await db.rtc_peers.find({"sid": sid, "ts": {"$gt": time.time() - 8}, "uid": {"$ne": me}}, {"_id": 0, "uid": 1, "name": 1}).to_list(12)
    live = {p["uid"] for p in peers}
    docs = [{"sid": sid, "to": s.to, "from": me, "data": s.data, "at": now, "delivered": False} for s in body.send if s.to in live and len(str(s.data)) < 30000]
    if docs:
        await db.rtc_signals.insert_many(docs)
    inbox = await db.rtc_signals.find({"sid": sid, "to": me, "delivered": False}).sort("at", 1).to_list(200)
    if inbox:
        await db.rtc_signals.update_many({"_id": {"$in": [d["_id"] for d in inbox]}}, {"$set": {"delivered": True}})
    return {"me": me, "peers": peers, "signals": [{"from": d["from"], "data": d["data"]} for d in inbox]}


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
    msg = {"id": uuid.uuid4().hex[:12], "who": ctx["name"], "text": body.text.strip(), "roll": roll, "ts": ts}
    await db.sessions.update_one({"_id": doc["_id"]}, {"$inc": {"rev": 1}, "$set": {f"inbox.chat.{msg['id']}": msg}})
    return msg

# ---------- object storage ----------
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
APP_NAME = "grimvault"
MAX_UPLOAD = 25 * 1024 * 1024
storage_key = None
UPLOADS_PER_DAY, UPLOAD_BYTES_PER_DAY = 100, 600 * 1024 * 1024
BIG_UPLOAD, CHUNK = 100 * 1024 * 1024, 5 * 1024 * 1024


def image_type(data: bytes) -> str:
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return ""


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


# ---------- identikit (AI face sketch) ----------
# Fal Universal Key supports queue inference through the Emergent proxy only, not Fal Platform APIs.
FAL_BASE = STORAGE_BASE.rstrip("/") + "/api/v1/fal"
IDENTIKIT_STYLE = ("Police identikit composite sketch of one human face, front view, head and shoulders only, hand-drawn graphite pencil on off-white paper, "
                   "forensic artist style, neutral expression, plain empty background, monochrome, no text, no letters, no frame.")


class FalCredits(Exception):
    pass


def fal_generate(endpoint: str, payload: dict) -> bytes:
    headers = {"Authorization": f"Bearer {os.environ['EMERGENT_LLM_KEY']}", "Content-Type": "application/json"}
    sub = requests.post(f"{FAL_BASE}/proxy", headers={**headers, "X-Fal-Target-Url": f"https://queue.fal.run/{endpoint}"}, json=payload, timeout=60)
    if sub.status_code == 402 or "daily_limit" in sub.text:
        raise FalCredits()
    sub.raise_for_status()
    urls = sub.json()
    for u in (urls["status_url"], urls["response_url"]):
        if not u.startswith(f"{FAL_BASE}/queue/"):
            raise RuntimeError("untrusted queue url")
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        try:
            status = requests.get(urls["status_url"], headers=headers, timeout=30).json()
        except (requests.ConnectionError, requests.Timeout):
            time.sleep(2)
            continue
        state = (status.get("status") or "").upper()
        if state in ("COMPLETED", "OK"):
            result = requests.get(urls["response_url"], headers=headers, timeout=60)
            result.raise_for_status()
            images = result.json().get("images") or []
            if not images:
                raise RuntimeError("no image returned")
            return requests.get(images[0]["url"], timeout=60).content
        if state in ("FAILED", "CANCELLED", "CANCELED", "ERROR"):
            raise RuntimeError(f"generation {state}")
        time.sleep(2)
    raise RuntimeError("timeout")


AI_MONTHLY = 40


async def ai_account(user: dict, campaign_id: str) -> str:
    """Every account spends its own monthly AI credits (no more sharing from the master)."""
    if campaign_id:
        await access(campaign_id, user)
    return user["user_id"]


def ai_month() -> tuple[str, str]:
    now = datetime.now(timezone.utc)
    nxt = datetime(now.year + (now.month == 12), now.month % 12 + 1, 1, tzinfo=timezone.utc)
    return now.strftime("%Y-%m"), nxt.date().isoformat()


async def ai_credits(account: str) -> dict:
    month, renews = ai_month()
    tier = tier_of(await db.users.find_one({"user_id": account}))
    if tier == "free":
        month, renews = "once", ""
    used = (await db.ai_usage.find_one({"owner_id": account, "month": month}) or {}).get("n", 0)
    return {"used": used, "limit": AI_LIMIT[tier], "left": max(0, AI_LIMIT[tier] - used), "renews": renews, "month": month, "tier": tier}


async def ai_spend(account: str, n: int = 1):
    """Atomically takes one credit (or gives it back with n=-1); 429 when the month is used up."""
    cr = await ai_credits(account)
    month = cr["month"]
    if n > 0 and cr["left"] <= 0:
        raise HTTPException(402 if cr["tier"] == "free" else 429, "plan_ai" if cr["tier"] == "free" else "ai_credits")
    await db.ai_usage.update_one({"owner_id": account, "month": month}, {"$inc": {"n": n}}, upsert=True)


@api.get("/ai/credits")
async def get_ai_credits(user: User, campaign_id: str = ""):
    return await ai_credits(await ai_account(user, campaign_id))


def fal_text(prompt: str) -> str:
    headers = {"Authorization": f"Bearer {os.environ['EMERGENT_LLM_KEY']}", "Content-Type": "application/json"}
    sub = requests.post(f"{FAL_BASE}/proxy", headers={**headers, "X-Fal-Target-Url": "https://queue.fal.run/fal-ai/any-llm"}, json={"prompt": prompt, "model": "google/gemini-2.5-flash"}, timeout=60)
    if sub.status_code == 402 or "daily_limit" in sub.text:
        raise FalCredits()
    sub.raise_for_status()
    urls = sub.json()
    for u in (urls["status_url"], urls["response_url"]):
        if not u.startswith(f"{FAL_BASE}/queue/"):
            raise RuntimeError("untrusted queue url")
    for _ in range(60):
        state = (requests.get(urls["status_url"], headers=headers, timeout=30).json().get("status") or "").upper()
        if state in ("COMPLETED", "OK"):
            return requests.get(urls["response_url"], headers=headers, timeout=60).json().get("output") or ""
        if state in ("FAILED", "CANCELLED", "CANCELED", "ERROR"):
            raise RuntimeError(f"generation {state}")
        time.sleep(2)
    raise RuntimeError("timeout")


HANDOUT_STYLE = {
    "letter": "a torn handwritten letter on aged yellowed paper, ink stains, creases, ragged edges",
    "news": "a vintage newspaper clipping from the 1920s, printed columns, bold headline, yellowed and frayed paper",
    "telegram": "a vintage telegram form with typewritten strips of text glued on, stamps and creases",
    "diary": "a page torn from an old diary, cursive handwriting in ink, date at the top, aged paper",
    "free": "a period prop for a mystery tabletop game, aged, realistic",
}


class AiIn(BaseModel):
    kind: Literal["suspect", "handout"]
    campaign_id: str
    prompt: str = Field(default="", max_length=600)
    style: Literal["letter", "news", "telegram", "diary", "free"] = "letter"


async def pin_card(camp_id, card: dict):
    await db.campaigns.update_one({"_id": camp_id}, {"$push": {"board.cards": card}})


async def run_ai(tid, account: str, user_id: str, camp: dict, body: AiIn):
    try:
        if body.kind == "suspect":
            ask = ("Sei l'assistente di un master di un gioco investigativo. Inventa un sospettato originale" + (f" per questo caso: {body.prompt}" if body.prompt else "") +
                   '. Rispondi SOLO con JSON valido, in italiano, con le chiavi: "nome", "occupazione", "tratto" (tratto distintivo), "alibi" (alibi dichiarato), "segreto" (segreto nascosto). Frasi brevi.')
            raw = await asyncio.to_thread(fal_text, ask)
            data = json.loads(raw[raw.index("{"):raw.rindex("}") + 1])
            sus = {k: str(data.get(k, ""))[:300] for k in ("nome", "occupazione", "tratto", "alibi", "segreto")}
            await pin_card(camp["_id"], {"id": secrets.token_hex(6), "kind": "suspect", "text": f"{sus['nome']} — {sus['occupazione']}"[:80], "note": f"Tratto: {sus['tratto']}\nAlibi: {sus['alibi']}"[:700], "secret": sus["segreto"], "at": now_iso()})
            is_master = camp.get("owner_id") == user_id
            await db.identikits.update_one({"_id": tid}, {"$set": {"status": "done", "data": sus if is_master else {**sus, "segreto": ""}}})
        else:
            prompt = f"{HANDOUT_STYLE[body.style]}. Content of the document: {body.prompt}. The text on the document is written in Italian and is legible. Photographed flat from above on a dark wooden desk."
            img = await asyncio.to_thread(fal_generate, "fal-ai/nano-banana", {"prompt": prompt, "num_images": 1, "output_format": "jpeg", "aspect_ratio": "3:4"})
            stored = await asyncio.to_thread(put_object, f"{APP_NAME}/uploads/{uuid.uuid4()}.jpg", img, "image/jpeg")
            key = secrets.token_urlsafe(18)
            res = await db.files.insert_one({"key": key, "owner_id": user_id, "storage_path": stored["path"], "original_filename": "handout.jpg", "content_type": "image/jpeg", "size": len(img), "is_deleted": False, "created_at": now_iso()})
            url = f"/api/files/{res.inserted_id}?k={key}"
            await pin_card(camp["_id"], {"id": secrets.token_hex(6), "kind": "image", "text": (body.prompt or "Documento")[:80], "img": url, "hidden": True})
            await db.identikits.update_one({"_id": tid}, {"$set": {"status": "done", "url": url}})
    except Exception as exc:
        await ai_spend(account, -1)
        logger.error("ai generation failed: %s", exc)
        await db.identikits.update_one({"_id": tid}, {"$set": {"status": "error", "error": "credits" if isinstance(exc, FalCredits) else "failed"}})


@api.post("/ai/generate")
async def ai_generate(body: AiIn, user: User):
    ctx = await access(body.campaign_id, user)
    if body.kind == "handout" and (ctx["camp"].get("owner_id") != user["user_id"] or not body.prompt.strip()):
        raise HTTPException(403, "Only the master creates scene documents")
    account = await ai_account(user, body.campaign_id)
    await ai_spend(account)
    res = await db.identikits.insert_one({"owner_id": user["user_id"], "status": "running", "ts": time.time()})
    task = asyncio.create_task(run_ai(res.inserted_id, account, user["user_id"], ctx["camp"], body))
    identikit_tasks.add(task)
    task.add_done_callback(identikit_tasks.discard)
    return {"id": str(res.inserted_id)}


class AiCharIn(BaseModel):
    campaign_id: str
    prompt: str = Field(min_length=3, max_length=1200)
    options: str = Field(min_length=10, max_length=24000)  # allowed ids, written by the creator from the campaign's rules
    level: int = Field(default=1, ge=1, le=20)
    lang: Literal["it", "en"] = "it"


class AiPortraitIn(BaseModel):
    campaign_id: str
    prompt: str = Field(min_length=3, max_length=1200)


class AiBuildIn(BaseModel):
    character_id: str
    mode: Literal["advice", "fight"]
    sheet: str = Field(min_length=10, max_length=8000)
    lang: Literal["it", "en"] = "it"


def ai_json(ask: str) -> dict:
    raw = fal_text(ask)
    data = json.loads(raw[raw.index("{"):raw.rindex("}") + 1])
    if not isinstance(data, dict):
        raise ValueError("not an object")
    return data


async def ai_paid(user: dict, campaign_id: str) -> str:
    """Character tools (AI character, portrait, build test) are for the paid plans; each use is one AI credit."""
    if user["tier"] == "free":
        raise HTTPException(402, "plan_ai_char")
    account = await ai_account(user, campaign_id)
    await ai_spend(account)
    return account


async def ai_run(account: str, fn, *args):
    try:
        return await asyncio.to_thread(fn, *args)
    except Exception as exc:
        await ai_spend(account, -1)
        logger.error("ai character tool failed: %s", exc)
        raise HTTPException(502, "credits" if isinstance(exc, FalCredits) else "ai_failed") from exc


@api.post("/ai/character")
async def ai_character(body: AiCharIn, user: User):
    """The AI fills the whole character creator from a description; the player reviews before saving."""
    account = await ai_paid(user, body.campaign_id)
    tongue = "inglese (English)" if body.lang == "en" else "italiano"
    ask = (f"Sei un esperto di creazione personaggi per giochi di ruolo compatibili con la 5ª Edizione. Dal concetto del giocatore crea un personaggio di livello {body.level}.\n"
           f"CONCETTO DEL GIOCATORE: {body.prompt}\n\nScegli SOLO tra queste opzioni e usa gli id esatti indicati prima dei due punti:\n{body.options}\n\n"
           "Rispondi SOLO con JSON valido con queste chiavi: name, species (id), lineage (stringa, vuota se non serve), cls (id), subclass (una delle sottoclassi della classe scelta se il livello è almeno 3, altrimenti \"\"), "
           "background (id), alignment (uno tra: Lawful Good, Neutral Good, Chaotic Good, Lawful Neutral, Neutral, Chaotic Neutral, Lawful Evil, Neutral Evil, Chaotic Evil), "
           "abilities (oggetto con str, dex, con, int, wis, cha che usa ESATTAMENTE i valori 15, 14, 13, 12, 10, 8 una volta ciascuno, adatti alla classe), "
           "bg_bonus (oggetto: +2 a una e +1 a un'altra delle caratteristiche consentite dal background, es. {\"str\": 2, \"con\": 1}), "
           "skills (lista di id di abilità scelti tra quelli della classe, quanti ne indica la classe, non quelli già dati dal background), "
           f"appearance (2-3 frasi), backstory (8-12 frasi), concept, motivation, likes, dislikes (una frase ciascuno), portrait_prompt (descrizione visiva in inglese per un ritratto). Testi in {tongue}.")
    data = await ai_run(account, ai_json, ask)
    txt = {k: str(data.get(k) or "")[:3000] for k in ("name", "species", "lineage", "cls", "subclass", "background", "alignment", "appearance", "backstory", "concept", "motivation", "likes", "dislikes", "portrait_prompt")}
    num = lambda o: {str(k)[:3]: int(v) for k, v in (o or {}).items() if str(k)[:3] in ("str", "dex", "con", "int", "wis", "cha") and isinstance(v, (int, float))} if isinstance(o, dict) else {}  # noqa: E731
    return {**txt, "abilities": num(data.get("abilities")), "bg_bonus": num(data.get("bg_bonus")), "skills": [str(s)[:40] for s in (data.get("skills") or [])][:12] if isinstance(data.get("skills"), list) else []}


@api.post("/ai/portrait")
async def ai_portrait(body: AiPortraitIn, user: User):
    account = await ai_paid(user, body.campaign_id)
    prompt = f"Fantasy tabletop role-playing game character portrait, painted illustration, head and shoulders, expressive face, dramatic soft light, plain dark background, no text, no frame. {body.prompt}"
    img = await ai_run(account, fal_generate, "fal-ai/nano-banana", {"prompt": prompt, "num_images": 1, "output_format": "jpeg", "aspect_ratio": "1:1"})
    stored = await asyncio.to_thread(put_object, f"{APP_NAME}/uploads/{uuid.uuid4()}.jpg", img, "image/jpeg")
    key = secrets.token_urlsafe(18)
    res = await db.files.insert_one({"key": key, "owner_id": user["user_id"], "storage_path": stored["path"], "original_filename": "portrait.jpg", "content_type": "image/jpeg", "size": len(img), "is_deleted": False, "created_at": now_iso()})
    return {"url": f"/api/files/{res.inserted_id}?k={key}"}


@api.post("/ai/build")
async def ai_build(body: AiBuildIn, user: User):
    """Build test: advice on the character, or a practice fight narrated round by round."""
    _, ctx = await load("characters", body.character_id, user)
    account = await ai_paid(user, ctx["cid"])
    tongue = "Scrivi in inglese (English)." if body.lang == "en" else "Scrivi in italiano."
    rules = "Manuale dell'Investigatore (5E investigativo)" if ctx["camp"].get("ruleset") == "investigator" else "regole 5E 2024 (SRD 5.2.1)"
    if body.mode == "advice":
        task = ("Analizza questa build come un giocatore esperto. Struttura: 'Punti forti' (3-5 punti), 'Punti deboli' (3-5 punti), 'Sinergie', 'Consigli' (4-6 consigli concreti su talenti, incantesimi, "
                "oggetti, caratteristiche e scelte per i prossimi livelli). Usa solo opzioni compatibili con le regole indicate. Righe brevi che iniziano con '• ' sotto ogni titolo.")
    else:
        task = ("Simula un combattimento di prova tra questo personaggio e UN mostro adatto al suo livello (grado di sfida circa uguale al livello; scegli un mostro classico della 5E). "
                "Presenta il mostro (CA, PF, attacchi), poi 3-6 round: per ogni round tira tu i dadi e scrivi i risultati (es. d20 14 +5 = 19 contro CA 15: colpito, 2d6+3 = 10 danni), "
                "usando i valori reali della scheda e le scelte tattiche migliori. Chiudi con 'Esito' e 'Cosa migliorare' (3-4 punti).")
    ask = f"Sei un master esperto di giochi di ruolo. Regole in uso: {rules}. {tongue}\n{task}\n\nSCHEDA DEL PERSONAGGIO:\n{body.sheet}"
    text = await ai_run(account, fal_text, ask)
    return {"text": str(text)[:12000], "credits": await ai_credits(account)}


class BooksIn(BaseModel):
    off: list[str] = Field(default=[], max_length=60)
    focus: str = Field(default="", max_length=24)  # the manual just switched on: wins over other Replace manuals


async def set_replace(cid: str, focus: str) -> list:
    """One Total Conversion manual at a time: when it is on, base rules and other Replace manuals switch off."""
    camp = await db.campaigns.find_one({"_id": oid(cid)}, {"books_off": 1})
    off = list((camp or {}).get("books_off") or [])
    repl = [str(d["_id"]) async for d in db.homebrew.find({"campaign_id": cid, "kind": "manual", "data.mode": "replace", **LIVE}, {"_id": 1})]
    if focus in repl and focus not in off:
        off = list(dict.fromkeys([*off, "core", *[r for r in repl if r != focus]]))
    await db.campaigns.update_one({"_id": oid(cid)}, {"$set": {"books_off": off}})
    return off


async def refresh_atmo(cid: str) -> None:
    """The campaign's atmosphere: from its active Total Conversion manual, else from an active supplement with one."""
    camp = await db.campaigns.find_one({"_id": oid(cid)}, {"books_off": 1, "ruleset": 1})
    off = set((camp or {}).get("books_off") or [])
    mans = [d async for d in db.homebrew.find({"campaign_id": cid, "kind": "manual", "data.theme": {"$nin": ["", None]}, **LIVE}).sort("_id", 1) if str(d["_id"]) not in off]
    pick = next((d for d in mans if (d.get("data") or {}).get("mode") == "replace"), mans[0] if mans else None)
    atmo = {"theme": pick["data"]["theme"], "accent": pick["data"].get("accent", ""), "palette": pick["data"].get("palette") or {}, "name": pick["name"]} if pick else None
    await db.campaigns.update_one({"_id": oid(cid)}, {"$set": {"atmo": atmo}})


CAMP_LOCKS: dict[str, asyncio.Lock] = {}


def camp_lock(cid: str) -> asyncio.Lock:
    """Serialises rule changes of one campaign (double clicks, two tabs)."""
    return CAMP_LOCKS.setdefault(cid, asyncio.Lock())


async def has_chars(cid: str) -> bool:
    return bool(await db.characters.count_documents({"campaign_id": cid, **LIVE}, limit=1))


async def set_base(cid: str, mid: str, user: dict) -> None:
    """Puts a library Total Conversion manual as base ruleset; the previous imported base is only switched off (its edits stay)."""
    camp = await db.campaigns.find_one({"_id": oid(cid)})
    old = camp.get("base_manual") or ""
    if old and old != mid:
        olds = [str(d["_id"]) async for d in db.homebrew.find({"campaign_id": cid, "kind": "manual", "data.library": old, **LIVE}, {"_id": 1})]
        await db.campaigns.update_one({"_id": camp["_id"]}, {"$addToSet": {"books_off": {"$each": olds}}})
    if mid:
        man = await db.manuals.find_one({"_id": oid(mid), "owner_id": user["user_id"], "status": "ready"})
        if not man:
            raise HTTPException(404, "Manual not found")
        here = await db.homebrew.find_one({"campaign_id": cid, "kind": "manual", "data.library": mid, **LIVE})
        if here:
            await db.homebrew.update_one({"_id": here["_id"]}, {"$set": {"data.mode": "replace"}})
            await db.campaigns.update_one({"_id": camp["_id"]}, {"$pull": {"books_off": str(here["_id"])}})
            await set_replace(cid, str(here["_id"]))
        else:
            await apply_manual({**man, "mode": "replace"}, cid, user["user_id"])
        await db.campaigns.update_one({"_id": camp["_id"]}, {"$set": {"base_manual": mid, "ruleset": "dnd2024"}})
    else:
        repl = [str(d["_id"]) async for d in db.homebrew.find({"campaign_id": cid, "kind": "manual", "data.mode": "replace", **LIVE}, {"_id": 1})]
        await db.campaigns.update_one({"_id": camp["_id"]}, {"$set": {"base_manual": ""}, "$addToSet": {"books_off": {"$each": repl}}})
        await db.campaigns.update_one({"_id": camp["_id"]}, {"$pull": {"books_off": "core"}})
    await refresh_atmo(cid)
    await bump(cid, "campaigns")
    await bump(cid, "homebrew")


class BaseIn(BaseModel):
    ruleset: Literal["dnd2024", "investigator"] = "dnd2024"
    manual: str = Field(default="", max_length=24)


@api.put("/campaigns/{cid}/base")
async def set_base_ruleset(cid: str, body: BaseIn, user: User):
    """Base ruleset (built-in 5E, Investigator, or an imported Total Conversion): free until the first character exists."""
    ctx = await access(cid, user, master=True)
    async with camp_lock(ctx["cid"]):
        if await has_chars(ctx["cid"]):
            raise HTTPException(409, "base_locked")
        if not body.manual and body.ruleset == "investigator" and ctx["camp"].get("ruleset") != "investigator" and not user["inv_master"]:
            raise HTTPException(402, "plan_investigator")
        if not body.manual:
            await db.campaigns.update_one({"_id": ctx["camp"]["_id"]}, {"$set": {"ruleset": body.ruleset}})
        await set_base(ctx["cid"], body.manual, user)
    return campaign_out(await db.campaigns.find_one({"_id": ctx["camp"]["_id"]}), ctx)


class AtmoIn(BaseModel):
    off: bool | None = None
    custom: AtmoCustom | None = None
    reset: bool = False


@api.put("/campaigns/{cid}/atmosphere")
async def set_atmosphere(cid: str, body: AtmoIn, user: User):
    """Master only: switch the atmosphere, retouch it for this campaign, or go back to the manual's own."""
    ctx = await access(cid, user, master=True)
    patch: dict = {} if body.off is None else {"atmo_off": body.off}
    if body.reset:
        patch["atmo_custom"] = None
    elif body.custom:
        if not body.custom.theme:
            raise HTTPException(422, "theme")
        patch["atmo_custom"] = body.custom.model_dump()
    if patch:
        await db.campaigns.update_one({"_id": ctx["camp"]["_id"]}, {"$set": patch})
        await bump(ctx["cid"], "campaigns")
    camp = await db.campaigns.find_one({"_id": ctx["camp"]["_id"]})
    return {"atmo_off": bool(camp.get("atmo_off")), "atmo": camp_atmo(camp)}


class ModeIn(BaseModel):
    mode: Literal["add", "replace"]


@api.put("/campaigns/{cid}/books/{mid}/mode")
async def set_book_mode(cid: str, mid: str, body: ModeIn, user: User):
    """Supplement (adds to the rules) or Total Conversion (replaces base rules): a base change, locked once characters exist."""
    ctx = await access(cid, user, master=True)
    async with camp_lock(ctx["cid"]):
        if await has_chars(ctx["cid"]):
            raise HTTPException(409, "base_locked")
        res = await db.homebrew.update_one({"_id": oid(mid), "campaign_id": ctx["cid"], "kind": "manual", **LIVE}, {"$set": {"data.mode": body.mode}})
        if not res.matched_count:
            raise HTTPException(404, "Manual not found")
        camp = await db.campaigns.find_one({"_id": ctx["camp"]["_id"]})
        off0 = list(camp.get("books_off") or [])
        if body.mode == "add" and mid not in off0 and "core" in off0:  # the active Total Conversion becomes a supplement: base rules come back
            off0 = [x for x in off0 if x != "core"]
        off = await normalize_books(ctx["cid"], off0, set(camp.get("books_off") or []) - ({"core"} if body.mode == "add" else set()), mid if body.mode == "replace" else "")
    await bump(ctx["cid"], "campaigns")
    await bump(ctx["cid"], "homebrew")
    return {"books_off": off}


async def normalize_books(cid: str, off: list, was: set, focus: str = "") -> list:
    """One Total Conversion at a time; while one is on the base rules stay off; base_manual and atmosphere follow."""
    docs = [d async for d in db.homebrew.find({"campaign_id": cid, "kind": "manual", **LIVE}, {"_id": 1, "data": 1})]
    ids = {str(d["_id"]) for d in docs}
    repl = {str(d["_id"]) for d in docs if (d.get("data") or {}).get("mode") == "replace"}
    off = [x for x in dict.fromkeys(off) if x == "core" or x in ids]
    if "core" in off and repl - was and not repl - set(off):  # the Total Conversion was switched off: base rules come back
        off = [x for x in off if x != "core"]
    active = repl - set(off)
    if len(active) > 1:
        keep = focus if focus in active else sorted((repl - was) & active or active)[0]
        off += [r for r in active if r != keep]
        active = {keep}
    if active and "core" not in off:
        off.append("core")
    if "core" in off and not ids - set(off):
        raise HTTPException(409, "Serve almeno un manuale attivo")
    lib = next(((d.get("data") or {}).get("library", "") for d in docs if str(d["_id"]) in active), "")
    await db.campaigns.update_one({"_id": oid(cid)}, {"$set": {"books_off": off, "base_manual": lib}})
    await refresh_atmo(cid)
    return off


@api.put("/campaigns/{cid}/books")
async def set_books(cid: str, body: BooksIn, user: User):
    """Which manuals are active in the campaign: "core" (built-in rules) and the ids of its manuals."""
    ctx = await access(cid, user, master=True)
    async with camp_lock(ctx["cid"]):
        camp = await db.campaigns.find_one({"_id": ctx["camp"]["_id"]})
        was = set(camp.get("books_off") or [])
        repl = {str(d["_id"]) async for d in db.homebrew.find({"campaign_id": ctx["cid"], "kind": "manual", "data.mode": "replace", **LIVE}, {"_id": 1})}
        changed = set(body.off) ^ was
        if ("core" in changed or changed & repl) and await has_chars(ctx["cid"]):
            raise HTTPException(409, "base_locked")
        off = await normalize_books(ctx["cid"], list(body.off), was, body.focus)
    await bump(ctx["cid"], "campaigns")
    return {"books_off": off}


class OnIn(BaseModel):
    on: bool


@api.put("/campaigns/{cid}/books/{mid}/on")
async def set_book_on(cid: str, mid: str, body: OnIn, user: User):
    """Switches one supplement on or off without touching the others (safe with quick clicks)."""
    ctx = await access(cid, user, master=True)
    async with camp_lock(ctx["cid"]):
        man = await db.homebrew.find_one({"_id": oid(mid), "campaign_id": ctx["cid"], "kind": "manual", **LIVE})
        if not man:
            raise HTTPException(404, "Manual not found")
        if (man.get("data") or {}).get("mode") == "replace":
            raise HTTPException(409, "use_base")
        await db.campaigns.update_one({"_id": ctx["camp"]["_id"]}, {"$pull": {"books_off": mid}} if body.on else {"$addToSet": {"books_off": mid}})
        await refresh_atmo(ctx["cid"])
        camp = await db.campaigns.find_one({"_id": ctx["camp"]["_id"]}, {"books_off": 1})
    await bump(ctx["cid"], "campaigns")
    return {"books_off": camp.get("books_off") or []}


# ---- Solo Play: the AI is the game master of the master's own campaign ----
SOLO_LIMIT = {"free": 5, "player": 40, "adv": 40, "pro": 150}
SOLO_MODEL = ("gemini", "gemini-2.5-flash")
SOLO_ROLL = re.compile(r"\[ROLL:\s*([^|\]]{1,40})\|\s*(?:DC|CD)\s*(\d{1,2})\s*\]", re.I)
SOLO_PROMPT = """Sei il Game Master di una partita in solitaria su Grimvault, un gioco di ruolo da tavolo compatibile con la 5ª Edizione (5E).
Tono: coinvolgente e misterioso, adatto all'ambientazione della campagna.
Regole che segui sempre:
- Rispondi nella lingua usata dal giocatore.
- Al massimo 2-3 paragrafi brevi, con dettagli sensoriali (luci, odori, suoni).
- Interpreta i PNG e i luoghi della campagna restando fedele al Codex qui sotto; non contraddirlo. I segreti non vanno rivelati apertamente: il giocatore li deve scoprire.
- Non decidere mai le azioni, i pensieri o le battute del personaggio del giocatore.
- Quando l'esito di un'azione è incerto NON narrarlo: chiudi il messaggio con una sola riga nel formato esatto [ROLL: Nome Abilità | DC N], con N tra 5 e 25 e l'abilità scelta fra quelle del personaggio, e fermati. Riceverai l'esito del tiro e allora lo narrerai.
- Negli altri casi termina sempre con una domanda o un invito chiaro alla prossima azione.
- Solo testo semplice: niente markdown, niente elenchi."""


async def solo_credits(user: dict) -> dict:
    tier = user["tier"]
    month, renews = ("once", "") if tier == "free" else ai_month()
    used = (await db.solo_usage.find_one({"owner_id": user["user_id"], "month": month}) or {}).get("n", 0)
    return {"used": used, "limit": SOLO_LIMIT[tier], "left": max(0, SOLO_LIMIT[tier] - used), "renews": renews, "month": month, "tier": tier}


async def solo_spend(user: dict, n: int = 1):
    cr = await solo_credits(user)
    if n > 0 and cr["left"] <= 0:
        raise HTTPException(402 if cr["tier"] != "pro" else 429, "plan_solo")
    await db.solo_usage.update_one({"owner_id": user["user_id"], "month": cr["month"]}, {"$inc": {"n": n}}, upsert=True)


def solo_chat(sid: str, system: str, history: list[dict] | None = None):
    from emergentintegrations.llm.chat import LlmChat
    return LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=sid, system_message=system,
                   initial_messages=[{"role": "system", "content": system}, *(history or [])]).with_model(*SOLO_MODEL)


async def solo_codex(camp: dict, cid: str, entity_id: str = "", ctx: dict | None = None) -> str:
    gm = not ctx or ctx["role"] == "master"  # players' solo games only see what the table can see, never the secrets
    plain = lambda s: re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", str(s or ""))).strip()  # noqa: E731
    out = [f"Campagna: {camp['name']}. Ambientazione: {camp.get('setting', '')}. {plain(camp.get('description'))[:800]}"]
    off = set(camp.get("books_off") or [])
    books = ([] if "core" in off else ["Manuale dell'Investigatore" if camp.get("ruleset") == "investigator" else "Regole base 5E (SRD 5.2.1)"])
    books += [d["name"] async for d in db.homebrew.find({"campaign_id": cid, "kind": "manual", **LIVE}, {"name": 1}) if str(d["_id"]) not in off]
    out.append("Manuali attivi (usa solo le loro regole e opzioni" + ("; conversione totale: non proporre classi, specie, abilità o oggetti della 5E base" if "core" in off else "") + "): " + ", ".join(books))
    out.append("CODEX DEL MONDO:")
    seen = {} if gm else visible("entities", ctx)
    hid = set() if gm else await hidden_entity_ids(ctx)
    async for e in db.entities.find({"campaign_id": cid, **LIVE, **(seen or {})}).sort("_id", 1).limit(80):
        if seen is None or hid is None or str(e["_id"]) in hid:
            continue
        sec = plain((e.get("fields") or {}).get("Secret")) if gm else ""
        out.append(f"- [{e.get('type', 'nota')}] {e['name']}: {plain(e.get('summary') or e.get('content'))[:220]}" + (f" (Segreto: {sec[:160]})" if sec else "") + (" <- LUOGO DI PARTENZA" if entity_id and str(e["_id"]) == entity_id else ""))
    cards = [c for c in (camp.get("board") or {}).get("cards", []) if c.get("kind") in ("clue", "suspect", "place", "note") and (gm or not c.get("hidden"))][:30]
    if cards:
        out.append("INDIZI SULLA BACHECA:")
        out += [f"- {c.get('text', '')}: {plain(c.get('note'))[:160]}" for c in cards]
    return "\n".join(out)[:8000]


class SoloIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    role: str = Field(default="", max_length=120)
    goal: str = Field(default="", max_length=300)
    sheet: str = Field(default="", max_length=600)
    mods: dict[str, int] = Field(default={}, max_length=40)
    scene: str = Field(default="", max_length=300)
    entity_id: str = Field(default="", max_length=24)
    lang: Literal["it", "en"] = "it"


def solo_out(s: dict, full: bool = False, who: str = "") -> dict:
    out = {"id": str(s["_id"]), "campaign_id": s["campaign_id"], "name": s["name"], "role": s.get("role", ""), "goal": s.get("goal", ""), "mods": s.get("mods", {}), "who": who,
           "created_at": s.get("created_at", ""), "turns": sum(1 for m in s.get("messages", []) if m["role"] == "user" and not m.get("hidden") and not m.get("roll"))}
    if full:
        out["messages"] = [{k: m.get(k) for k in ("role", "content", "roll") if m.get(k) is not None} for m in s.get("messages", []) if not m.get("hidden")]
    return out


async def my_solo(sid: str, user: dict) -> dict:
    s = await db.solo.find_one({"_id": oid(sid), "owner_id": user["user_id"]})
    if not s:
        raise HTTPException(404, "Not found")
    await access(s["campaign_id"], user)
    return s


@api.get("/campaigns/{cid}/solo")
async def list_solo(cid: str, user: User):
    ctx = await access(cid, user)
    docs = await db.solo.find({"campaign_id": ctx["cid"], "owner_id": user["user_id"]}).sort("_id", -1).to_list(30)
    out = {"credits": await solo_credits(user), "sessions": [solo_out(d) for d in docs], "pro": user["tier"] == "pro", "board": ctx["camp"].get("ruleset") == "investigator", "gm": ctx["role"] == "master", "table": []}
    if ctx["role"] == "master":  # the master reads the players' solo games to take notes
        names = {m["user_id"]: m.get("name", "") for m in ctx["camp"].get("members", [])}
        others = await db.solo.find({"campaign_id": ctx["cid"], "owner_id": {"$in": list(names)}}).sort("_id", -1).to_list(100)
        out["table"] = [solo_out(d, who=names.get(d["owner_id"], "")) for d in others]
    return out


@api.post("/campaigns/{cid}/solo")
async def create_solo(cid: str, body: SoloIn, user: User):
    ctx = await access(cid, user)
    if (await solo_credits(user))["left"] <= 0:
        raise HTTPException(402 if user["tier"] != "pro" else 429, "plan_solo")
    if await db.solo.count_documents({"campaign_id": ctx["cid"], "owner_id": user["user_id"]}) >= 30:
        raise HTTPException(409, "Troppe partite salvate: eliminane una")
    doc = {"campaign_id": ctx["cid"], "owner_id": user["user_id"], "name": body.name.strip(), "role": body.role.strip(), "goal": body.goal.strip(), "sheet": body.sheet.strip(),
           "mods": {str(k)[:40].lower(): max(-10, min(20, int(v))) for k, v in body.mods.items()}, "scene": body.scene.strip(), "lang": body.lang,
           "codex": await solo_codex(ctx["camp"], ctx["cid"], body.entity_id, ctx), "summary": "", "summarized": 0, "messages": [], "created_at": now_iso()}
    res = await db.solo.insert_one(doc)
    return solo_out({**doc, "_id": res.inserted_id}, full=True)


@api.get("/solo/{sid}")
async def get_solo(sid: str, user: User):
    s = await db.solo.find_one({"_id": oid(sid)})
    if not s:
        raise HTTPException(404, "Not found")
    ctx = await access(s["campaign_id"], user)
    if s["owner_id"] != user["user_id"] and ctx["role"] != "master":
        raise HTTPException(404, "Not found")
    who = next((m.get("name", "") for m in ctx["camp"].get("members", []) if m["user_id"] == s["owner_id"]), "")
    return {**solo_out(s, full=True, who=who), "mine": s["owner_id"] == user["user_id"]}


@api.delete("/solo/{sid}")
async def delete_solo(sid: str, user: User):
    s = await my_solo(sid, user)
    await db.solo.delete_one({"_id": s["_id"]})
    return {"ok": True}


class SoloRoll(BaseModel):
    d20: int = Field(ge=1, le=20)


class SoloTurn(BaseModel):
    text: str = Field(default="", max_length=1200)
    roll: SoloRoll | None = None


def solo_system(s: dict) -> str:
    skills = ", ".join(f"{k} {v:+d}" for k, v in (s.get("mods") or {}).items())
    tongue = "\n\nLINGUA: scrivi SEMPRE in inglese (English), anche se queste istruzioni e il Codex sono in italiano; traduci i contenuti del Codex mentre narri. Il nome dell'abilità nel tag [ROLL: ...] resta identico a quello nell'elenco delle abilità del personaggio." if s.get("lang") == "en" else "\n\nLINGUA: scrivi in italiano, a meno che il giocatore scriva in un'altra lingua."
    return (f"{SOLO_PROMPT}{tongue}\n\nPERSONAGGIO DEL GIOCATORE: {s['name']}" + (f", {s['role']}" if s.get("role") else "") + (f". {s['sheet']}" if s.get("sheet") else "") +
            (f". Obiettivo: {s['goal']}" if s.get("goal") else "") + (f"\nAbilità del personaggio: {skills}" if skills else "") + f"\n\n{s.get('codex', '')}" +
            (f"\n\nRIASSUNTO DEGLI EVENTI PRECEDENTI:\n{s['summary']}" if s.get("summary") else ""))


@api.post("/solo/{sid}/turn")
async def solo_turn(sid: str, body: SoloTurn, user: User):
    """One turn of the solo game, streamed. Opening scene and dice outcomes are free; every player message costs one turn."""
    from emergentintegrations.llm.chat import StreamDone, TextDelta, UserMessage
    s = await my_solo(sid, user)
    msgs = s.get("messages", [])
    last = msgs[-1] if msgs else None
    pending = SOLO_ROLL.search(last["content"]) if last and last["role"] == "assistant" else None
    charged, entry = False, None
    if not msgs:
        entry = {"role": "user", "hidden": True, "content": "Inizia la partita con la scena d'apertura, senza chiedere tiri di dado in questo primo messaggio. " + (f"Scena iniziale voluta dal giocatore: {s['scene']}" if s.get("scene") else "Scegli tu un aggancio dal Codex" + (" partendo dal luogo di partenza indicato." if "LUOGO DI PARTENZA" in s.get("codex", "") else "."))}
    elif body.roll:
        if not pending:
            raise HTTPException(409, "Nessun tiro richiesto")
        skill, dc, d20 = pending.group(1).strip(), max(1, min(30, int(pending.group(2)))), body.roll.d20
        mod = (s.get("mods") or {}).get(skill.lower(), 0)
        total = d20 + mod
        ok = d20 == 20 or (d20 != 1 and total >= dc)
        entry = {"role": "user", "roll": {"skill": skill, "dc": dc, "d20": d20, "mod": mod, "total": total, "ok": ok},
                 "content": f"[ESITO DEL TIRO — {skill}, CD {dc}: d20 {d20} {mod:+d} = {total} → {'SUCCESSO' if ok else 'FALLIMENTO'}{' (20 naturale)' if d20 == 20 else ' (1 naturale)' if d20 == 1 else ''}]. Narra cosa succede."}
    else:
        if not body.text.strip():
            raise HTTPException(422, "Scrivi cosa fai")
        entry = {"role": "user", "content": body.text.strip()}
        charged = True
    lock = await db.solo.update_one({"_id": s["_id"], "$or": [{"busy": {"$exists": False}}, {"busy": {"$lt": time.time() - 90}}]}, {"$set": {"busy": time.time()}})
    if not lock.modified_count:
        raise HTTPException(409, "Il master sta ancora rispondendo")
    try:
        if charged:
            await solo_spend(user)
    except HTTPException:
        await db.solo.update_one({"_id": s["_id"]}, {"$unset": {"busy": ""}})
        raise
    history = [{"role": m["role"], "content": m["content"]} for m in msgs[-10:]]
    while history and history[0]["role"] != "user":
        history.pop(0)
    chat = solo_chat(sid, solo_system(s), history)

    async def events():
        reply = []
        try:
            async for ev in chat.stream_message(UserMessage(text=entry["content"])):
                if isinstance(ev, TextDelta):
                    reply.append(ev.content)
                    yield f"data: {json.dumps({'delta': ev.content})}\n\n"
                elif isinstance(ev, StreamDone):
                    break
            text = "".join(reply).strip()
            if not text:
                raise RuntimeError("empty reply")
            await db.solo.update_one({"_id": s["_id"]}, {"$push": {"messages": {"$each": [entry, {"role": "assistant", "content": text}]}}, "$unset": {"busy": ""}})
            yield f"data: {json.dumps({'done': True, 'credits': await solo_credits(user), 'roll': entry.get('roll')})}\n\n"
        except Exception as exc:
            logger.error("solo turn failed: %s", exc)
            if charged:
                await solo_spend(user, -1)
            await db.solo.update_one({"_id": s["_id"]}, {"$unset": {"busy": ""}})
            yield f"data: {json.dumps({'error': 'budget' if 'budget' in str(exc).lower() or '402' in str(exc) else 'failed'})}\n\n"
            return
        total = len(msgs) + 2
        if total - s.get("summarized", 0) >= 20:  # keep the context small: fold everything but the last 10 messages into the summary
            with suppress(Exception):
                old = [*msgs, entry][s.get("summarized", 0):total - 10]
                ask = ("Riassumi in al massimo 150 parole questi eventi di una partita di ruolo, conservando nomi, indizi scoperti e decisioni prese. Solo il riassunto.\n" +
                       (f"Riassunto precedente: {s['summary']}\n" if s.get("summary") else "") + "Eventi:\n" + "\n".join(f"{'Giocatore' if m['role'] == 'user' else 'Master'}: {m['content'][:900]}" for m in old))
                short = await solo_chat(f"{sid}-sum", "Sei un assistente che riassume partite di ruolo.").send_message(UserMessage(text=ask))
                await db.solo.update_one({"_id": s["_id"]}, {"$set": {"summary": str(short)[:1500], "summarized": total - 10}})

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@api.post("/solo/{sid}/summary")
async def solo_summary(sid: str, user: User):
    """Master plan: the session condensed into bullet points and saved in the campaign timeline (hidden from players)."""
    from emergentintegrations.llm.chat import UserMessage
    s = await my_solo(sid, user)
    await access(s["campaign_id"], user, master=True)  # summaries and clue cards are master tools
    if user["tier"] != "pro":
        raise HTTPException(402, "plan_solo_tools")
    msgs = [m for m in s.get("messages", []) if not m.get("hidden")]
    if len(msgs) < 2:
        raise HTTPException(409, "La partita è appena cominciata")
    ask = (("Scrivi in inglese. " if s.get("lang") == "en" else "") + "Riassumi questa sessione di gioco in solitaria in 5-8 punti brevi (una riga ciascuno, che inizia con '• '): luoghi visitati, PNG incontrati, indizi scoperti, decisioni e questioni aperte. Solo i punti.\n" +
           (f"Eventi precedenti: {s['summary']}\n" if s.get("summary") else "") + "\n".join(f"{'Giocatore' if m['role'] == 'user' else 'Master'}: {m['content'][:700]}" for m in msgs[-40:]))
    try:
        text = str(await solo_chat(f"{sid}-log", "Sei un assistente che scrive il diario di una campagna di ruolo.").send_message(UserMessage(text=ask))).strip()[:4000]
    except Exception as exc:
        logger.error("solo summary failed: %s", exc)
        raise HTTPException(502, "Riassunto non riuscito")
    name = f"{'Solo session' if s.get('lang') == 'en' else 'Sessione in solitaria'} — {s['name']} ({datetime.now(timezone.utc).strftime('%d/%m/%Y')})"[:120]
    await db.events.insert_one(Event(name=name, description=text, hidden=True, campaign_id=s["campaign_id"], owner_id=user["user_id"]).to_mongo())
    return {"ok": True, "text": text, "name": name}


class SoloClue(BaseModel):
    text: str = Field(min_length=2, max_length=700)


@api.post("/solo/{sid}/clue")
async def solo_clue(sid: str, body: SoloClue, user: User):
    """Master plan: a discovery of the solo game becomes a card of the campaign clue board (master-only until revealed)."""
    s = await my_solo(sid, user)
    await access(s["campaign_id"], user, master=True)  # summaries and clue cards are master tools
    if user["tier"] != "pro":
        raise HTTPException(402, "plan_solo_tools")
    camp = await db.campaigns.find_one({"_id": oid(s["campaign_id"])})
    if camp.get("ruleset") != "investigator":
        raise HTTPException(409, "La bacheca indizi è delle campagne investigative")
    text = " ".join(body.text.split())
    await pin_card(camp["_id"], {"id": secrets.token_hex(6), "kind": "clue", "text": text[:80], "note": text[:700], "hidden": True})
    return {"ok": True}


BACKUP_COLS = ("entities", "characters", "sessions", "maps", "events", "homebrew")


async def export_data(cid: str, user: dict) -> dict:
    ctx = await access(cid, user)
    camp = ctx["camp"]
    if camp.get("owner_id") != user["user_id"]:
        raise HTTPException(403, "Only the master exports the campaign")
    if not await owner_is_pro(camp):
        raise HTTPException(402, "plan_export")
    data = {name: [MODELS[name].from_mongo(d).out() async for d in db[name].find({"campaign_id": cid, **LIVE}).sort("_id", 1)] for name in BACKUP_COLS}
    chars = data["characters"]
    faces = [{**f, "character": c["name"]} for c in chars for f in ((c.get("extra") or {}).get("notebook") or {}).get("faces", [])]
    return {"grimvault_backup": 2, "exported_at": now_iso(),
            "campaign": {"id": cid, "name": camp.get("name"), "description": camp.get("description", ""), "setting": camp.get("setting", ""), "image": camp.get("image", ""), "ruleset": camp.get("ruleset", ""),
                         "player_sections": camp.get("player_sections", ["characters", "tabletop"]), "books_off": camp.get("books_off", []),
                         "base_manual": camp.get("base_manual", ""), "atmo": camp.get("atmo"), "atmo_custom": camp.get("atmo_custom"), "atmo_off": bool(camp.get("atmo_off"))},
            **data, "identikits": faces, "board": camp.get("board") or {"cards": [], "pos": {}, "links": []}, "cases": camp.get("cases") or []}


class BackupIn(BaseModel):
    backup: dict[str, Any]


@api.post("/campaigns/import")
async def import_campaign(body: BackupIn, user: User):
    """A Grimvault backup (JSON) becomes a new campaign of the caller: same contents, new ids, no players."""
    b = body.backup
    src = b.get("campaign") if isinstance(b.get("campaign"), dict) else None
    if not src or not b.get("exported_at") or not isinstance(b.get("characters", []), list):
        raise HTTPException(422, "Questo file non è un backup di Grimvault")
    if CAMPAIGNS[user["tier"]] is not None and await db.campaigns.count_documents({"owner_id": user["user_id"], **LIVE}) >= CAMPAIGNS[user["tier"]]:
        raise HTTPException(402, "plan_campaigns")
    rows = {name: [d for d in (b.get(name) or []) if isinstance(d, dict)][:3000] for name in BACKUP_COLS}
    if sum(len(v) for v in rows.values()) > 6000:
        raise HTTPException(413, "Backup troppo grande")
    ruleset = src.get("ruleset") if src.get("ruleset") in ("dnd2024", "investigator") else "dnd2024"
    if ruleset == "investigator" and not user["inv_master"]:
        raise HTTPException(402, "plan_investigator")
    camp_id = ObjectId()
    ids = {str(src.get("id") or ""): str(camp_id)}
    for docs in rows.values():
        for d in docs:
            if re.fullmatch(r"[0-9a-f]{24}", str(d.get("id") or "")):
                ids[d["id"]] = str(ObjectId())
    ids.pop("", None)
    # Every reference (links, pins, tokens, board cards) follows the documents to their new ids.
    swap = lambda obj: json.loads(re.sub(r"[0-9a-f]{24}", lambda m: ids.get(m.group(0), m.group(0)), json.dumps(obj)))  # noqa: E731
    made = {}
    for name, docs in rows.items():
        out = []
        for d in swap(docs):
            try:
                m = MODELS[name].model_validate({**d, "campaign_id": str(camp_id), "owner_id": user["user_id"]})
            except Exception:
                continue
            doc = m.to_mongo()
            doc["_id"] = ObjectId(d["id"]) if ObjectId.is_valid(str(d.get("id") or "")) else ObjectId()
            out.append(doc)
        if out:
            await db[name].insert_many(out)
        made[name] = len(out)
    board = swap(b.get("board")) if isinstance(b.get("board"), dict) else None
    cases = [x for x in swap(b.get("cases")) if isinstance(x, dict)][:60] if isinstance(b.get("cases"), list) else []
    at = src.get("atmo") if isinstance(src.get("atmo"), dict) else None
    atmo = {"theme": at["theme"], "accent": str(at.get("accent") or "")[:7] if re.fullmatch(r"#[0-9a-fA-F]{6}", str(at.get("accent") or "")) else "", "name": str(at.get("name") or "")[:120]} if at and at.get("theme") in ("classic", "noir", "epic", "horror") else None
    if atmo:
        with suppress(ValueError):
            atmo["palette"] = Palette.model_validate(at.get("palette") or {}).model_dump()
    base = str(src.get("base_manual") or "")
    try:
        custom = AtmoCustom.model_validate(src["atmo_custom"]).model_dump() if isinstance(src.get("atmo_custom"), dict) else None
    except ValueError:
        custom = None
    base = base if re.fullmatch(r"[0-9a-f]{24}", base) and await db.manuals.find_one({"_id": oid(base), "owner_id": user["user_id"]}) else ""
    doc = {"_id": camp_id, "name": f"{str(src.get('name') or 'Campagna')[:180]} (importata)", "description": str(src.get("description") or "")[:5000], "setting": str(src.get("setting") or "")[:200],
           "image": str(src.get("image") or "")[:500] if str(src.get("image") or "").startswith("/api/files/") else "", "created_at": now_iso(), "owner_id": user["user_id"], "owner_email": user["email"], "owner_name": user["name"],
           "members": [], "ruleset": ruleset, "player_sections": [s for s in src.get("player_sections") or ["characters", "tabletop"] if s in SECTIONS], "books_off": [str(x) for x in swap(src.get("books_off") or [])][:60],
           "invite_code": secrets.token_urlsafe(16), "atmo": atmo, "atmo_custom": custom, "atmo_off": bool(src.get("atmo_off")), "base_manual": base, **({"board": board} if board else {}), **({"cases": cases} if cases else {})}
    await db.campaigns.insert_one(doc)
    return {"id": str(camp_id), "name": doc["name"], "made": made}


# ---- A campaign written as a PDF: the AI reads it into Codex entries and timeline events, the master keeps what he wants ----
STORY_TYPES = ("npc", "location", "settlement", "country", "organization", "deity", "religion", "species", "item", "note")
STORY_PROMPT = """Sei l'archivista di una campagna di gioco di ruolo. Dal testo qui sotto estrai gli elementi dell'ambientazione e della storia che vi compaiono.
Rispondi SOLO con un array JSON (anche vuoto: []). Mantieni la lingua del testo. Ogni elemento è uno di questi:
- {"kind": "entity", "type": "npc"|"location"|"settlement"|"country"|"organization"|"deity"|"religion"|"species"|"item"|"note", "name": "...", "summary": "una frase", "content": "descrizione completa in 1-4 paragrafi", "secret": "ciò che i giocatori non devono sapere, se c'è"}
- {"kind": "event", "name": "...", "year": numero intero o 0 se ignoto, "era": "...", "description": "cosa accade"}
Non inventare nulla che non sia nel testo. Ignora indici, crediti, regole di gioco e blocchi di statistiche.

TESTO:
"""


async def run_story(jid, uid: str, account: str, file: str):
    try:
        raw = await stored_bytes(file, uid)
        if not raw or raw[:5] != b"%PDF-":
            raise ValueError("pdf")
        import fitz
        def read():
            import io
            from PIL import Image as PILImage
            pics, seen_x = [], set()
            with fitz.open(stream=raw, filetype="pdf") as doc:
                txt = "\n".join(page.get_text() for page in doc)
                for n, page in enumerate(doc):
                    for info in page.get_images(full=True):
                        if len(pics) >= 12:
                            break
                        if info[0] in seen_x or info[2] < 700 or info[3] < 500:
                            continue
                        seen_x.add(info[0])
                        try:  # full-page or large pictures only: maps and big illustrations, not icons or decorations
                            im = PILImage.open(io.BytesIO(doc.extract_image(info[0])["image"])).convert("RGB")
                            im.thumbnail((2400, 2400))
                            buf = io.BytesIO()
                            im.save(buf, "JPEG", quality=85)
                            pics.append((n + 1, buf.getvalue()))
                        except Exception:
                            continue
            return txt, pics
        text, pics = await asyncio.to_thread(read)
        text = re.sub(r"[ \t]+", " ", text).strip()
        maps = []
        for page_no, data in pics:
            with suppress(Exception):
                stored = await asyncio.to_thread(put_object, f"{APP_NAME}/uploads/{uuid.uuid4()}.jpg", data, "image/jpeg")
                key = secrets.token_urlsafe(18)
                res = await db.files.insert_one({"key": key, "owner_id": uid, "storage_path": stored["path"], "original_filename": "mappa.jpg", "content_type": "image/jpeg", "size": len(data), "is_deleted": False, "created_at": now_iso()})
                maps.append({"kind": "map", "name": f"Mappa (pagina {page_no})", "image": f"/api/files/{res.inserted_id}?k={key}"})
        if len(text) < 200 and not maps:
            raise ValueError("notext")
        if len(text) < 200:
            await db.story_imports.update_one({"_id": jid}, {"$set": {"status": "review", "items": maps}})
            return
        chunks = [text[i:i + IMPORT_CHUNK] for i in range(0, len(text), IMPORT_CHUNK)][:IMPORT_MAX_CHUNKS]
        await db.story_imports.update_one({"_id": jid}, {"$set": {"total": len(chunks)}})
        seen, found = set(), list(maps)
        for n, chunk in enumerate(chunks):
            try:
                out = await asyncio.to_thread(fal_text, STORY_PROMPT + chunk)
                items = json.loads(out[out.index("["):out.rindex("]") + 1])
            except FalCredits:
                raise
            except Exception:
                items = []
            for it in items if isinstance(items, list) else []:
                if not isinstance(it, dict):
                    continue
                kind, name = it.get("kind"), str(it.get("name") or "").strip()[:150]
                if kind not in ("entity", "event") or not name or (kind, name.lower()) in seen or len(found) >= 400:
                    continue
                seen.add((kind, name.lower()))
                found.append({"kind": "entity", "type": it.get("type") if it.get("type") in STORY_TYPES else "note", "name": name, "summary": str(it.get("summary") or "")[:400], "content": str(it.get("content") or "")[:8000], "secret": str(it.get("secret") or "")[:2000]}
                             if kind == "entity" else {"kind": "event", "name": name, "year": int(it["year"]) if str(it.get("year") or "").lstrip("-").isdigit() else 0, "era": str(it.get("era") or "")[:80], "description": str(it.get("description") or "")[:4000]})
            await db.story_imports.update_one({"_id": jid}, {"$set": {"done": n + 1, "items": found}})
        await db.story_imports.update_one({"_id": jid}, {"$set": {"status": "review"}})
    except Exception as exc:
        logger.error("story import failed: %s", exc)
        got = (await db.story_imports.find_one({"_id": jid}) or {}).get("items")
        if not got:
            await ai_spend(account, -1)
        await db.story_imports.update_one({"_id": jid}, {"$set": {"status": "review" if got else "failed", "error": "credits" if isinstance(exc, FalCredits) else str(exc) if str(exc) in ("pdf", "notext") else "failed"}})


def story_out(d: dict | None) -> dict | None:
    return d and {"id": str(d["_id"]), "status": d["status"], "done": d.get("done", 0), "total": d.get("total", 0), "error": d.get("error"), "name": d.get("name", ""), "items": d.get("items") or [] if d["status"] == "review" else []}


class StoryIn(BaseModel):
    file: str = Field(pattern=r"^/api/files/[0-9a-f]{24}\?k=[A-Za-z0-9_-]+$")
    name: str = Field(default="", max_length=200)


@api.get("/campaigns/{cid}/story-import")
async def get_story_import(cid: str, user: User):
    ctx = await access(cid, user, master=True)
    return story_out(await db.story_imports.find_one({"campaign_id": ctx["cid"], "status": {"$in": ["running", "review", "failed"]}}, sort=[("_id", -1)]))


@api.post("/campaigns/{cid}/story-import")
async def start_story_import(cid: str, body: StoryIn, user: User):
    """The master's own campaign PDF read by the AI (one AI credit)."""
    ctx = await access(cid, user, master=True)
    if await db.story_imports.find_one({"owner_id": user["user_id"], "status": "running", "ts": {"$gt": time.time() - 1800}}):
        raise HTTPException(409, "Un'importazione è già in corso")
    account = await ai_account(user, "")
    await ai_spend(account)
    await db.story_imports.delete_many({"campaign_id": ctx["cid"]})
    res = await db.story_imports.insert_one({"campaign_id": ctx["cid"], "owner_id": user["user_id"], "name": body.name, "status": "running", "done": 0, "total": 0, "items": [], "ts": time.time()})
    task = asyncio.create_task(run_story(res.inserted_id, user["user_id"], account, body.file))
    import_tasks.add(task)
    task.add_done_callback(import_tasks.discard)
    return {"ok": True}


class StoryKeep(BaseModel):
    keep: list[int] = Field(default=[], max_length=400)


@api.post("/campaigns/{cid}/story-import/keep")
async def keep_story_import(cid: str, body: StoryKeep, user: User):
    ctx = await access(cid, user, master=True)
    job = await db.story_imports.find_one({"campaign_id": ctx["cid"], "status": {"$in": ["review", "failed"]}}, sort=[("_id", -1)])
    if not job:
        raise HTTPException(404, "Not found")
    items = [it for i, it in enumerate(job.get("items") or []) if i in set(body.keep)]
    ents = [Entity(name=it["name"], type=it["type"], summary=it["summary"], content=it["content"], fields={"Secret": it["secret"]} if it.get("secret") else {}, hidden=True, campaign_id=ctx["cid"], owner_id=user["user_id"]).to_mongo() for it in items if it["kind"] == "entity"]
    evs = [Event(name=it["name"], year=it["year"], era=it["era"], description=it["description"], hidden=True, campaign_id=ctx["cid"], owner_id=user["user_id"]).to_mongo() for it in items if it["kind"] == "event"]
    if ents:
        await db.entities.insert_many(ents)
        await bump(ctx["cid"], "entities")
    if evs:
        await db.events.insert_many(evs)
        await bump(ctx["cid"], "events")
    maps = [WorldMap(name=it["name"], image=it["image"], campaign_id=ctx["cid"], owner_id=user["user_id"]).to_mongo() for it in items if it["kind"] == "map"]
    if maps:
        await db.maps.insert_many(maps)
        await bump(ctx["cid"], "maps")
    await db.story_imports.delete_one({"_id": job["_id"]})
    return {"entities": len(ents), "events": len(evs), "maps": len(maps)}


# ---- Who is at the table: clients polling a scene are "online" for the next 20 seconds ----
_presence_sent: dict = {}
_presence_cache: dict = {}


async def presence(sid: str, uid: str) -> list[str]:
    now = time.time()
    if now - _presence_sent.get((sid, uid), 0) > 8:
        _presence_sent[(sid, uid)] = now
        await db.presence.update_one({"_id": f"{sid}:{uid}"}, {"$set": {"sid": sid, "uid": uid, "ts": now}}, upsert=True)
    at, who = _presence_cache.get(sid, (0, []))
    if now - at > 4:
        who = [d["uid"] async for d in db.presence.find({"sid": sid, "ts": {"$gt": now - 20}}, {"uid": 1})]
        _presence_cache[sid] = (now, who)
        if len(_presence_sent) > 5000:
            _presence_sent.clear()
    return who


@api.get("/campaigns/{cid}/export")
async def export_campaign(cid: str, user: User):
    """Backup for the Pro master: characters, identikits and the clue board."""
    return await export_data(cid, user)


async def file_bytes(url: str) -> bytes | None:
    """Bytes of an app-owned image referenced as /api/files/<id>?k=<key>."""
    try:
        fid, _, k = url.removeprefix("/api/files/").partition("?k=")
        rec = await db.files.find_one({"_id": oid(fid), "is_deleted": False})
        if not rec or not rec["content_type"].startswith("image/") or (rec.get("key") and rec["key"] != k):
            return None
        return await asyncio.to_thread(get_object, rec["storage_path"])
    except Exception:
        return None


def build_pdf(d: dict, imgs: dict) -> bytes:
    import io
    from xml.sax.saxutils import escape as esc
    from PIL import Image as PILImage
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    ss = getSampleStyleSheet()
    body = ParagraphStyle("b", parent=ss["BodyText"], fontName="Times-Roman", fontSize=10, leading=13)
    small = ParagraphStyle("s", parent=body, fontSize=8.5, leading=11, textColor=colors.HexColor("#555555"))
    h1 = ParagraphStyle("h1", parent=ss["Title"], fontName="Times-Bold", fontSize=24, textColor=colors.HexColor("#5b3a12"))
    h2 = ParagraphStyle("h2", parent=ss["Heading2"], fontName="Times-Bold", fontSize=15, textColor=colors.HexColor("#5b3a12"), spaceBefore=14, spaceAfter=6)
    P = lambda t, st=body: Paragraph(esc(str(t or "")).replace("\n", "<br/>"), st)  # noqa: E731

    def pic(url, w=32 * mm, px=500, maxh=None):
        raw = imgs.get(url)
        if not raw:
            return ""
        try:
            im = PILImage.open(io.BytesIO(raw)).convert("RGB")
            im.thumbnail((px, px))
            if maxh and w * im.height / im.width > maxh:
                w = maxh * im.width / im.height
            buf = io.BytesIO()
            im.save(buf, "JPEG", quality=80)
            buf.seek(0)
            return Image(buf, width=w, height=w * im.height / im.width)
        except Exception:
            return ""

    def box(rows, widths):
        t = Table(rows, colWidths=widths)
        t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#b9a27a")), ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#fbf6ea")), ("LEFTPADDING", (0, 0), (-1, -1), 6), ("RIGHTPADDING", (0, 0), (-1, -1), 6), ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6)]))
        return KeepTogether([t, Spacer(1, 5)])

    W = A4[0] - 36 * mm
    from reportlab.platypus import PageBreak
    plain = lambda t: re.sub(r"[ \t]+", " ", re.sub(r"<[^>]+>", " ", str(t or "").replace("</p>", "\n").replace("<br>", "\n"))).strip()  # noqa: E731
    ents, evs = d.get("entities") or [], d.get("events") or []
    front = pic(d["campaign"].get("image"), 174 * mm, 1600, 110 * mm)
    cover = ParagraphStyle("cv", parent=h1, fontSize=34, leading=40, alignment=1, spaceBefore=(12 if front else 70) * mm)
    mid = ParagraphStyle("mid", parent=body, alignment=1, fontSize=12, leading=16)
    story = ([front] if front else []) + [Paragraph(esc(d["campaign"]["name"] or "Campagna"), cover), Spacer(1, 6 * mm)]
    maps = [m for m in d.get("maps") or [] if imgs.get(m.get("image"))]
    if d["campaign"].get("setting"):
        story.append(Paragraph(esc(d["campaign"]["setting"]), mid))
    if d["campaign"].get("description"):
        story += [Spacer(1, 8 * mm), Paragraph(esc(plain(d["campaign"]["description"])[:1500]).replace("\n", "<br/>"), mid)]
    story += [Spacer(1, 14 * mm), Paragraph(f"Grimvault · esportata il {d['exported_at'][:10]}", ParagraphStyle("cs", parent=small, alignment=1)), PageBreak(), Paragraph("Indice", h2)]
    parts = [("Personaggi", len(d["characters"])), ("Codex del mondo", len(ents)), ("Cronologia", len(evs)), ("Mappe", len(maps)), ("Identikit", len(d["identikits"])), ("Lavagna degli indizi", len(d["board"]["cards"]))]
    story += [P(f"{i + 1}. {t}  ({n})") for i, (t, n) in enumerate(p for p in parts if p[1] or p[0] == "Personaggi")]
    story += [PageBreak(), Paragraph("Personaggi", h2)]
    AB = (("str", "FOR"), ("dex", "DES"), ("con", "COS"), ("int", "INT"), ("wis", "SAG"), ("cha", "CAR"))
    for c in d["characters"]:
        ab = c.get("abilities") or {}
        lines = [Paragraph(f"<b>{esc(c.get('name') or '')}</b>", body), P(" · ".join(str(x) for x in (c.get("species"), c.get("cls"), c.get("subclass"), f"livello {c.get('level', 1)}") if x), small),
                 P("   ".join(f"{l} {ab[k]}" for k, l in AB if k in ab) + (f"   PF {c['hp_current']}" if c.get("hp_current") is not None else ""))]
        if c.get("skills"):
            lines.append(P("Abilità: " + ", ".join(map(str, c["skills"])), small))
        if c.get("inventory"):
            lines.append(P("Inventario: " + ", ".join(str(i.get("name") or i.get("key") or "") for i in c["inventory"][:40]), small))
        for k, l in (("appearance", "Aspetto"), ("backstory", "Storia"), ("notes", "Note")):
            if c.get(k):
                lines.append(P(f"{l}: {str(c[k])[:900]}", small))
        story.append(box([[pic(c.get("portrait"), 26 * mm), lines]], [30 * mm, W - 30 * mm]))
    if not d["characters"]:
        story.append(P("Nessun personaggio.", small))
    if ents:
        story.append(Paragraph("Codex del mondo", h2))
        TYPES = {"npc": "Personaggi e PNG", "location": "Luoghi", "settlement": "Insediamenti", "country": "Nazioni e regni", "organization": "Organizzazioni", "deity": "Divinità", "religion": "Religioni", "species": "Popoli e specie", "item": "Oggetti e artefatti"}
        h3 = ParagraphStyle("h3", parent=body, fontName="Times-Bold", fontSize=12, textColor=colors.HexColor("#7a5520"), spaceBefore=8, spaceAfter=4)
        for ty in dict.fromkeys(e.get("type") or "note" for e in ents):
            story.append(Paragraph(esc(TYPES.get(ty, "Altre voci")), h3))
            for e in (x for x in ents if (x.get("type") or "note") == ty):
                lines = [Paragraph(f"<b>{esc(e.get('name') or '')}</b>" + (" <font size=8 color='#9b1c1c'>(nascosta ai giocatori)</font>" if e.get("hidden") else ""), body)]
                if e.get("summary"):
                    lines.append(P(plain(e["summary"]), small))
                if e.get("content"):
                    lines.append(P(plain(e["content"])[:2500]))
                sec = plain((e.get("fields") or {}).get("Secret"))
                if sec:
                    lines.append(P(f"Segreto: {sec[:800]}", ParagraphStyle("r2", parent=body, textColor=colors.HexColor("#9b1c1c"))))
                story.append(box([[pic(e.get("image"), 26 * mm), lines]], [30 * mm, W - 30 * mm]) if imgs.get(e.get("image")) else box([[lines]], [W]))
    if evs:
        story.append(Paragraph("Cronologia", h2))
        for e in sorted(evs, key=lambda x: x.get("year") or 0):
            story.append(box([[[Paragraph(f"<b>{esc(e.get('name') or '')}</b>", body), P(" · ".join(str(x) for x in (e.get("year") or "", e.get("era")) if x), small), P(plain(e.get("description"))[:2000])]]], [W]))
    for m in maps:
        names = {e.get("id"): e.get("name") for e in ents}
        pins = [names.get(p.get("entity_id")) or p.get("label") or p.get("name") for p in m.get("pins") or []]
        story += [PageBreak(), Paragraph(esc(f"Mappa — {m.get('name') or ''}"), h2), pic(m["image"], 174 * mm, 2000, 215 * mm)]
        if any(pins):
            story.append(P("Segnaposto: " + ", ".join(str(x) for x in pins if x), small))
    if maps:
        story.append(PageBreak())
    story.append(Paragraph("Identikit", h2))
    for f in d["identikits"]:
        story.append(box([[pic(f.get("url")), [Paragraph(f"<b>{esc(str(f.get('name') or 'Identikit'))}</b>", body), P(f"Taccuino di {f.get('character', '')}", small), P(f.get("desc", ""))]]], [36 * mm, W - 36 * mm]))
    if not d["identikits"]:
        story.append(P("Nessun identikit.", small))
    story.append(Paragraph("Lavagna degli indizi", h2))
    KIND = {"clue": "Indizio", "suspect": "Sospettato", "place": "Luogo", "image": "Immagine", "face": "Identikit", "entity": "Voce del Codex", "note": "Nota"}
    names = {f"c:{c['id']}": c.get("text", "") for c in d["board"]["cards"]}
    for c in d["board"]["cards"]:
        lines = [Paragraph(f"<b>{esc(c.get('text') or '')}</b>", body), P(KIND.get(c.get("kind"), "") + (" · solo master" if c.get("hidden") else "") + (f" · rivelato il {c['at'][:10]}" if c.get("at") else ""), small)]
        if c.get("note"):
            lines.append(P(c["note"]))
        if c.get("secret"):
            lines.append(P(f"Segreto: {c['secret']}", ParagraphStyle("r", parent=body, textColor=colors.HexColor("#9b1c1c"))))
        story.append(box([[pic(c.get("img")), lines]], [36 * mm, W - 36 * mm]))
    if not d["board"]["cards"]:
        story.append(P("Lavagna vuota.", small))
    links = [x for x in d["board"].get("links", []) if x["a"] in names and x["b"] in names]
    if links:
        story.append(Paragraph("Collegamenti", h2))
        story += [P(f"• {names[x['a']]}  —  {names[x['b']]}" + (f": {x['label']}" if x.get("label") else "")) for x in links]
    out = io.BytesIO()
    foot = lambda cv, doc: (cv.setFont("Times-Roman", 8), cv.setFillColor(colors.grey), cv.drawCentredString(A4[0] / 2, 10 * mm, f"Grimvault · {d['campaign']['name']} · pagina {doc.page}"))  # noqa: E731
    SimpleDocTemplate(out, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=18 * mm, title=d["campaign"]["name"] or "Grimvault").build(story, onFirstPage=foot, onLaterPages=foot)
    return out.getvalue()


@api.get("/campaigns/{cid}/export.pdf")
async def export_campaign_pdf(cid: str, user: User):
    d = await export_data(cid, user)
    urls = [u for u in dict.fromkeys([c.get("portrait") for c in d["characters"]] + [f.get("url") for f in d["identikits"]] + [c.get("img") for c in d["board"]["cards"]] + [e.get("image") for e in d.get("entities") or []] + [d["campaign"].get("image")] + [m.get("image") for m in d.get("maps") or []]) if isinstance(u, str) and u.startswith("/api/files/")][:160]
    imgs = dict(zip(urls, await asyncio.gather(*(file_bytes(u) for u in urls))))
    pdf = await asyncio.to_thread(build_pdf, d, imgs)
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": 'attachment; filename="grimvault-campagna.pdf"'})


class IdentikitIn(BaseModel):
    description: str = Field(default="", max_length=1500)
    sketch: str = Field(default="", max_length=1_500_000, pattern=r"^(data:image/(jpeg|png);base64,[A-Za-z0-9+/=]+)?$")
    campaign_id: str = ""


async def run_identikit(tid, user_id: str, body: IdentikitIn, account: str = ""):
    try:
        face = f" The face: {body.description}." if body.description else ""
        if body.sketch:
            prompt = "Redraw this rough drawing as a clean, realistic portrait sketch, keeping the same features and proportions." + face + " " + IDENTIKIT_STYLE
            data = await asyncio.to_thread(fal_generate, "fal-ai/nano-banana/edit", {"prompt": prompt, "image_urls": [body.sketch], "num_images": 1, "output_format": "jpeg", "aspect_ratio": "4:5"})
        else:
            data = await asyncio.to_thread(fal_generate, "fal-ai/nano-banana", {"prompt": IDENTIKIT_STYLE + face, "num_images": 1, "output_format": "jpeg", "aspect_ratio": "4:5"})
        stored = await asyncio.to_thread(put_object, f"{APP_NAME}/uploads/{uuid.uuid4()}.jpg", data, "image/jpeg")
        key = secrets.token_urlsafe(18)
        res = await db.files.insert_one({"key": key, "owner_id": user_id, "storage_path": stored["path"], "original_filename": "identikit.jpg", "content_type": "image/jpeg", "size": len(data), "is_deleted": False, "created_at": now_iso()})
        await db.identikits.update_one({"_id": tid}, {"$set": {"status": "done", "url": f"/api/files/{res.inserted_id}?k={key}"}})
    except FalCredits:
        await ai_spend(account, -1)
        await db.identikits.update_one({"_id": tid}, {"$set": {"status": "error", "error": "credits"}})
    except Exception as exc:
        await ai_spend(account, -1)
        logger.error("identikit failed: %s", exc)
        await db.identikits.update_one({"_id": tid}, {"$set": {"status": "error", "error": "failed"}})


identikit_tasks: set = set()


@api.post("/identikit")
async def start_identikit(body: IdentikitIn, user: User):
    if not body.description.strip() and not body.sketch:
        raise HTTPException(422, "Describe the face or draw it")
    account = await ai_account(user, body.campaign_id)
    await ai_spend(account)
    res = await db.identikits.insert_one({"owner_id": user["user_id"], "status": "running", "ts": time.time()})
    task = asyncio.create_task(run_identikit(res.inserted_id, user["user_id"], body, account))
    identikit_tasks.add(task)
    task.add_done_callback(identikit_tasks.discard)
    return {"id": str(res.inserted_id)}


@api.get("/identikit/{tid}")
async def identikit_status(tid: str, user: User):
    doc = await db.identikits.find_one({"_id": oid(tid), "owner_id": user["user_id"]})
    if not doc:
        raise HTTPException(404, "Not found")
    return {"status": doc["status"], "url": doc.get("url", ""), "error": doc.get("error", ""), "data": doc.get("data")}


@api.post("/files")
async def upload_file(user: User, file: UploadFile = File(...)):
    ctype = file.content_type or ""
    text_type = {"md": "text/markdown", "markdown": "text/markdown", "txt": "text/plain", "json": "application/json"}.get((file.filename or "").rpartition(".")[2].lower())
    if text_type:  # manuals as Markdown, plain text or JSON
        ctype = text_type
    if not (ctype.startswith("image/") or ctype.startswith("audio/") or ctype == "application/pdf" or text_type):
        raise HTTPException(415, "Sono ammessi solo immagini o audio")
    data = await file.read()
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "File troppo grande (massimo 25 MB)")
    if text_type:
        try:
            data.decode("utf-8")
        except UnicodeDecodeError:
            raise HTTPException(415, "Il file di testo deve essere in UTF-8")
    if ctype == "application/pdf" and data[:5] != b"%PDF-":
        raise HTTPException(415, "PDF non valido")
    if ctype.startswith("image/"):
        # Only raster images, recognised by their first bytes: SVG and other scriptable formats are refused.
        ctype = image_type(data)
        if not ctype:
            raise HTTPException(415, "Formato immagine non ammesso: usa PNG, JPG, WEBP o GIF")
    since = datetime.fromtimestamp(time.time() - 86400, timezone.utc).isoformat()
    today = await db.files.aggregate([{"$match": {"owner_id": user["user_id"], "created_at": {"$gt": since}}}, {"$group": {"_id": None, "n": {"$sum": 1}, "bytes": {"$sum": "$size"}}}]).to_list(1)
    if today and (today[0]["n"] >= UPLOADS_PER_DAY or today[0]["bytes"] + len(data) > UPLOAD_BYTES_PER_DAY):
        raise HTTPException(429, "Limite giornaliero di caricamenti raggiunto: riprova domani")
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


async def stored_bytes(url: str, owner_id: str) -> bytes | None:
    fid, _, k = url.removeprefix("/api/files/").partition("?k=")
    rec = await db.files.find_one({"_id": oid(fid), "owner_id": owner_id, "is_deleted": False})
    if not rec or rec.get("key") != k:
        return None
    return b"".join([await asyncio.to_thread(get_object, p) for p in rec.get("parts") or [rec["storage_path"]]])


IMPORT_CHUNK, IMPORT_MAX_CHUNKS = 12000, 25
HB_KINDS = ("monster", "spell", "class", "subclass", "species", "rule", "magic_item", "equipment", "background", "skill")
IMPORT_PROMPT = """Sei un archivista di manuali per giochi di ruolo compatibili con la 5a edizione. Dal testo qui sotto estrai SOLO i contenuti di gioco completi che vi compaiono: mostri, incantesimi, classi (o archetipi), sottoclassi, specie o culture, background, abilità, regole, oggetti magici, equipaggiamento (armi, armature, oggetti).
Rispondi SOLO con un array JSON (anche vuoto: []). Ogni elemento: {"kind": "monster"|"spell"|"class"|"subclass"|"species"|"background"|"skill"|"rule"|"magic_item"|"equipment", "name": "...", "data": {...}}. Mantieni la lingua del testo. Campi di data (stringhe salvo indicazione):
- monster: type, cr, ac (numero), hp (numero), speed, str, dex, con, int, wis, cha (numeri), traits, actions, desc
- spell: level (numero, 0 = trucchetto), school, cast, range, duration, comp, classes (classi che lo hanno, separate da virgola), desc
- class: hd, prim, saves, train (competenze in armi, armature, strumenti e abilità), caster ("Nessuno", "Completo" o "Mezzo"), abil (caratteristica da incantatore: "int", "wis" o "cha"), spells (incantesimi della lista di classe, separati da virgola, se ci sono), desc, levels (array di {"level": numero, "name": "nome del privilegio", "text": "cosa fa", "type": "azione"|"azione bonus"|"reazione"|"passivo", "uses": "es. 1/riposo breve, oppure vuoto"} per ogni privilegio di classe)
- subclass: class (nome della classe a cui appartiene), desc, levels (come per class)
- species (anche culture o popoli giocabili): size, speed, traits (tratti e virtù culturali, uno per riga come "Nome: effetto"), desc
- background: skills (abilità concesse, separate da virgola), tool, abil (caratteristiche che aumenta, separate da virgola), feat, equip, desc
- skill: abil (caratteristica: "str", "dex", "con", "int", "wis" o "cha"), desc, hide (true SOLO se il manuale dice di non usare un'abilità standard: allora name è il nome di quell'abilità)
- rule: desc
- magic_item: category, rarity, attunement (true/false), desc
- equipment: category ("Arma", "Armatura" o "Equipaggiamento"), cost, damage (es. "1d8"), damage_type (es. "taglienti"), properties, ac (formula, es. "12 + Des (max 2)"), weight, desc
Non inventare nulla che non sia nel testo. Ignora indici, crediti e narrativa.

TESTO:
"""
import_tasks: set = set()


class ImportIn(BaseModel):
    name: str = Field(default="Manuale", min_length=1, max_length=120)
    theme: Theme = ""
    accent: Accent = ""
    campaign_id: str = Field(default="", max_length=24)
    category: Literal["Regolamento", "Ambientazione", "Avventura", "Homebrew"] = "Regolamento"
    description: str = Field(default="", max_length=500)
    mode: Literal["add", "replace"] = "add"
    file: str = Field(max_length=200, pattern=r"^/api/files/[a-f0-9]{24}\?k=[A-Za-z0-9_\-]+$")


MANUAL_TYPES = {"application/pdf": "pdf", "text/markdown": "text", "text/plain": "text", "application/json": "json"}


def json_items(raw: bytes) -> list:
    """A JSON manual: [{kind, name, data}] or {"items": [...]}; no AI needed."""
    try:
        got = json.loads(raw.decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        raise HTTPException(422, "JSON non valido")
    got = got.get("items") if isinstance(got, dict) else got
    return collect(got if isinstance(got, list) else [], set(), [])


def collect(items: list, seen: set, found: list) -> list:
    for it in items:
        if not isinstance(it, dict):
            continue
        kind, name, data = it.get("kind"), str(it.get("name") or "").strip()[:120], it.get("data")
        if kind not in HB_KINDS or not name or not isinstance(data, dict) or (kind, name.lower()) in seen or len(found) >= 400:
            continue
        seen.add((kind, name.lower()))
        found.append({"kind": kind, "name": name, "data": clean_item(data)})
    return found


def clean_item(data: dict) -> dict:
    out = {}
    for k, v in list(data.items())[:20]:
        if k == "levels" and isinstance(v, list):
            out[k] = [{"level": max(1, min(20, int(x.get("level") or 1))), "name": str(x.get("name") or "")[:80], "text": str(x.get("text") or "")[:3000],
                       **({"type": str(x["type"])[:20]} if x.get("type") else {}), **({"uses": str(x["uses"])[:40]} if x.get("uses") else {})}
                      for x in v[:60] if isinstance(x, dict) and str(x.get("level") or "1").isdigit() and x.get("name")]
        elif isinstance(v, list):
            out[str(k)[:30]] = ("\n" if k == "traits" else ", ").join(str(x)[:400] for x in v[:40])[:8000]
        else:
            out[str(k)[:30]] = v if isinstance(v, (int, float, bool)) else str(v)[:8000]
    return out


async def run_import(mid, uid: str, account: str, file: str, fmt: str = "pdf"):
    """Reads the PDF or text manual into a list of found entries; the owner then reviews what to keep."""
    try:
        raw = await stored_bytes(file, uid)
        if fmt == "text":
            text, pages = (raw or b"").decode("utf-8", "replace"), None
        else:
            if not raw or raw[:5] != b"%PDF-":
                raise ValueError("pdf")
            import fitz
            def read():
                with fitz.open(stream=raw, filetype="pdf") as doc:
                    return "\n".join(page.get_text() for page in doc), doc.page_count
            text, pages = await asyncio.to_thread(read)
        text = re.sub(r"[ \t]+", " ", text).strip()
        if len(text) < (20 if fmt == "text" else 200):
            raise ValueError("notext")
        chunks = [text[i:i + IMPORT_CHUNK] for i in range(0, len(text), IMPORT_CHUNK)]
        cut = len(chunks) > IMPORT_MAX_CHUNKS
        chunks = chunks[:IMPORT_MAX_CHUNKS]
        await db.manuals.update_one({"_id": mid}, {"$set": {"total": len(chunks), "pages": pages, "cut": cut}})
        seen, found, failed = set(), [], 0
        for n, chunk in enumerate(chunks):
            items = None
            for _ in range(2):  # one retry per chunk: a failed chunk must never pass silently
                try:
                    out = await asyncio.to_thread(fal_text, IMPORT_PROMPT + chunk)
                    items = json.loads(out[out.index("["):out.rindex("]") + 1])
                    break
                except FalCredits:
                    raise
                except Exception as exc:
                    logger.warning("manual chunk %s failed: %s", n, exc)
            if not isinstance(items, list):
                failed += 1
                items = []
            collect(items, seen, found)
            await db.manuals.update_one({"_id": mid}, {"$set": {"done": n + 1, "items": found}})
        if failed:
            raise ValueError("partial")
        await db.manuals.update_one({"_id": mid}, {"$set": {"status": "ready", "error": None}})
        await sync_copies(mid)
    except Exception as exc:
        logger.error("manual import failed: %s", exc)
        await ai_spend(account, -1)  # incomplete reading: the credit comes back, the manual waits for a retry
        await db.manuals.update_one({"_id": mid}, {"$set": {"status": "stored", "error": "credits" if isinstance(exc, FalCredits) else str(exc) if str(exc) in ("pdf", "notext", "partial") else "failed"}})


async def sync_copies(mid) -> None:
    """The library manual is the source: its rules, type and atmosphere reach every campaign that already uses it."""
    d = await db.manuals.find_one({"_id": oid(str(mid))})
    if not d:
        return
    async for copy in db.homebrew.find({"kind": "manual", "data.library": str(d["_id"]), **LIVE}):
        cid, hid = copy["campaign_id"], str(copy["_id"])
        await db.homebrew.update_one({"_id": copy["_id"]}, {"$set": {"name": d["name"], "data.theme": d.get("theme", ""), "data.accent": d.get("accent", ""), "data.palette": d.get("palette") or {}}})
        # same kind + name keeps its id (characters built on it keep their class/species); new entries are added, removed ones retired
        have = {(x["kind"], x["name"].lower()): x async for x in db.homebrew.find({"campaign_id": cid, "data.manual": hid, **LIVE})}
        keep, docs = set(), []
        for it in d.get("items") or []:
            data = {**it["data"], "source": "pdf", "manual": hid}
            old = have.get((it["kind"], it["name"].lower()))
            if old:
                keep.add(old["_id"])
                await db.homebrew.update_one({"_id": old["_id"]}, {"$set": {"name": it["name"], "data": data}})
            else:
                docs.append(Homebrew(kind=it["kind"], name=it["name"], data=data, campaign_id=cid, owner_id=copy["owner_id"]).to_mongo())
        gone = [x["_id"] for x in have.values() if x["_id"] not in keep]
        if gone:
            await db.homebrew.update_many({"_id": {"$in": gone}}, {"$set": {"is_deleted": True, "deleted_at": now_iso()}})
        if docs:
            await db.homebrew.insert_many(docs)
        await refresh_atmo(cid)
        await bump(cid, "homebrew")
        await bump(cid, "campaigns")


def manual_out(d: dict, full: bool = False) -> dict:
    items = d.get("items") or []
    counts: dict = {}
    for it in items:
        counts[it["kind"]] = counts.get(it["kind"], 0) + 1
    return {"id": str(d["_id"]), **{k: d.get(k) for k in ("name", "status", "done", "total", "pages", "cut", "error", "file", "size", "category", "description")}, "fmt": d.get("fmt", "pdf"), "mode": d.get("mode", "add"), "theme": d.get("theme", ""), "accent": d.get("accent", ""), "palette": d.get("palette") or {}, "bookmarks": d.get("bookmarks") or [], "shared": d.get("shared") or [], "counts": counts, **({"items": items} if full else {})}


async def my_manual(mid: str, user: dict) -> dict:
    d = await db.manuals.find_one({"_id": oid(mid), "owner_id": user["user_id"]})
    if not d:
        raise HTTPException(404, "Manual not found")
    return d


STYLE_ASK = ("These are pages of a tabletop RPG manual. Turn its look into a DARK web app theme. Reply ONLY with JSON: "
             '{"theme": closest mood among "classic","noir","epic","horror", "accent": "#rrggbb" the manual\'s main highlight colour for titles and buttons (bright enough on dark), '
             '"bg": "#rrggbb" very dark page background tinted like the manual (lightness under 12%), "panel": "#rrggbb" card colour a little lighter than bg, '
             '"text": "#rrggbb" light readable text colour, "font": the manual\'s title lettering among "serif","typewriter","gothic","fell","clean"}')


@api.post("/my/manuals/{mid}/style")
async def manual_style(mid: str, user: User):
    """The AI looks at the manual's pages and gives it a matching atmosphere (colours, lettering, closest backdrop)."""
    d = await my_manual(mid, user)
    if user["tier"] in LOW:
        raise HTTPException(402, "plan_style")
    raw = await stored_bytes(d["file"], user["user_id"]) if d.get("fmt", "pdf") == "pdf" else None
    if not raw or raw[:5] != b"%PDF-":
        raise HTTPException(415, "pdf_only")
    import base64
    import fitz
    from emergentintegrations.llm.chat import ImageContent, UserMessage

    def shots() -> list[str]:
        with fitz.open(stream=raw, filetype="pdf") as doc:
            n = doc.page_count
            return [base64.b64encode(doc[i].get_pixmap(dpi=45).tobytes("png")).decode() for i in sorted({0, min(1, n - 1), n // 3, n // 2})]
    imgs = await asyncio.to_thread(shots)
    account = await ai_account(user, "")
    await ai_spend(account)
    try:
        reply = await solo_chat(f"style-{mid}-{int(time.time())}", "You are a graphic designer.").send_message(UserMessage(text=STYLE_ASK, file_contents=[ImageContent(i) for i in imgs]))
        js = json.loads(re.search(r"\{.*\}", reply, re.S).group(0))
        st = AtmoCustom.model_validate({"theme": js.get("theme") if js.get("theme") in ("classic", "noir", "epic", "horror") else "classic", "accent": js.get("accent", ""),
                                        "palette": {k: js.get(k, "") for k in ("bg", "panel", "text", "font")}})
    except Exception as e:  # unreadable answer: the manual keeps its current look and the credit comes back
        logger.warning("manual style failed: %s", e)
        await ai_spend(account, -1)
        raise HTTPException(502, "style_failed") from e
    patch = {"theme": st.theme, "accent": st.accent, "palette": st.palette.model_dump()}
    await db.manuals.update_one({"_id": d["_id"]}, {"$set": patch})
    await sync_meta(d["_id"])
    return manual_out({**d, **patch})



@api.post("/my/manuals")
async def import_manual(body: ImportIn, user: User):
    """A PDF manual read by the AI into the owner's library (Pro, one AI credit)."""
    uid = user["user_id"]
    if body.campaign_id and (await access(body.campaign_id, user))["camp"].get("owner_id") != uid:
        raise HTTPException(403, "Only the master imports a manual")
    if await db.manuals.find_one({"owner_id": uid, "status": "running", "ts": {"$gt": time.time() - 1800}}):
        raise HTTPException(409, "Un'importazione è già in corso")
    count, per_file, total = MANUALS[user["tier"]]
    rec = await db.files.find_one({"_id": oid(body.file.removeprefix("/api/files/").partition("?")[0]), "owner_id": uid, "is_deleted": False})
    if not rec:
        raise HTTPException(404, "File not found")
    mine = [m async for m in db.manuals.find({"owner_id": uid, "status": {"$ne": "error"}}, {"size": 1})]
    if (count is not None and len(mine) >= count) or rec["size"] > per_file * 1024 * 1024 or sum(m.get("size", 0) for m in mine) + rec["size"] > total * 1024 * 1024:
        raise HTTPException(402, "plan_manuals")
    fmt = MANUAL_TYPES.get(rec["content_type"])
    if not fmt:
        raise HTTPException(415, "Serve un file PDF, Markdown, TXT o JSON")
    items = json_items(await stored_bytes(body.file, uid) or b"") if fmt == "json" else []
    if fmt == "json" and not items:
        raise HTTPException(422, "Il JSON non contiene contenuti riconosciuti")
    ai = fmt != "json" and user["tier"] not in LOW
    account = await ai_account(user, "") if ai else ""
    if ai:
        await ai_spend(account)  # charged before saving: with no credits left nothing is stored
    res = await db.manuals.insert_one({"owner_id": uid, "size": rec["size"], "name": body.name.strip()[:120], "category": body.category, "description": body.description.strip(), "file": body.file, "fmt": fmt, "mode": body.mode,
                                       "theme": body.theme, "accent": body.accent, "status": "running" if ai else "ready", "done": 0, "total": 0, "items": items, "bookmarks": [], "shared": [], "ts": time.time()})
    if ai:  # one step: the AI reads it straight into the library
        await start_read(await db.manuals.find_one({"_id": res.inserted_id}), user, account)
    return {"id": str(res.inserted_id)}


async def start_read(d: dict, user: dict, account: str = "") -> None:
    uid = user["user_id"]
    if not account:
        account = await ai_account(user, "")
        await ai_spend(account)
    await db.manuals.update_one({"_id": d["_id"]}, {"$set": {"status": "running", "done": 0, "total": 0, "items": [], "error": None, "ts": time.time()}})
    task = asyncio.create_task(run_import(d["_id"], uid, account, d["file"], d.get("fmt", "pdf")))
    import_tasks.add(task)
    task.add_done_callback(import_tasks.discard)


@api.post("/my/manuals/{mid}/read")
async def read_manual(mid: str, user: User):
    """Retry: the AI reads the stored PDF or text into playable rules (Adventurer or Master plan, one AI credit)."""
    d = await my_manual(mid, user)
    uid = user["user_id"]
    if user["tier"] in LOW:
        raise HTTPException(402, "plan_manual_ai")
    if (d["status"] == "running" and d.get("ts", 0) > time.time() - 1800) or (d["status"] == "ready" and d.get("items")) or d.get("fmt") == "json":
        raise HTTPException(409, "Questo manuale è già stato letto")
    if await db.manuals.find_one({"owner_id": uid, "status": "running", "ts": {"$gt": time.time() - 1800}}):
        raise HTTPException(409, "Un'importazione è già in corso")
    await start_read(d, user)
    return {"ok": True}


class Bookmark(BaseModel):
    page: int = Field(ge=1, le=5000)
    label: str = Field(min_length=1, max_length=80)


class ManualEdit(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    category: Literal["Regolamento", "Ambientazione", "Avventura", "Homebrew"] | None = None
    description: str | None = Field(default=None, max_length=500)
    mode: Literal["add", "replace"] | None = None
    theme: Theme | None = None
    accent: Accent | None = None
    palette: Palette | None = None
    bookmarks: list[Bookmark] | None = Field(default=None, max_length=100)
    shared: list[str] | None = Field(default=None, max_length=30)


@api.put("/my/manuals/{mid}")
async def edit_manual(mid: str, body: ManualEdit, user: User):
    d = await my_manual(mid, user)
    patch = body.model_dump(exclude_none=True)
    if "shared" in patch:  # Pro masters share a PDF, read-only, with the players of their own campaigns
        if patch["shared"] and user["tier"] != "pro":
            raise HTTPException(402, "plan_share")
        for cid in patch["shared"]:
            await access(cid, user, master=True)
    await db.manuals.update_one({"_id": d["_id"]}, {"$set": patch})
    if {"name", "theme", "accent", "palette"} & set(patch):
        await sync_meta(d["_id"])
    return manual_out({**d, **patch})


async def sync_meta(mid) -> None:
    """Name and atmosphere edits of a library manual reach the campaigns using it (their rules stay untouched)."""
    d = await db.manuals.find_one({"_id": mid})
    async for copy in db.homebrew.find({"kind": "manual", "data.library": str(mid), **LIVE}):
        await db.homebrew.update_one({"_id": copy["_id"]}, {"$set": {"name": d["name"], "data.theme": d.get("theme", ""), "data.accent": d.get("accent", ""), "data.palette": d.get("palette") or {}}})
        await refresh_atmo(copy["campaign_id"])
        await bump(copy["campaign_id"], "campaigns")
        await bump(copy["campaign_id"], "homebrew")


@api.get("/campaigns/{cid}/manuals")
async def campaign_manuals(cid: str, user: User):
    """PDFs to consult at the table: the caller's own library plus those the Pro master shares with this campaign."""
    ctx = await access(cid, user)
    uid, owner = user["user_id"], ctx["camp"].get("owner_id")
    q = [{"owner_id": uid}] + ([{"owner_id": owner, "shared": cid}] if owner != uid and await owner_is_pro(ctx["camp"]) else [])
    out = []
    async for d in db.manuals.find({"$or": q}).sort("_id", -1).limit(80):
        mine = d["owner_id"] == uid
        out.append({"id": str(d["_id"]), "name": d["name"], "category": d.get("category"), "file": d.get("file"), "bookmarks": d.get("bookmarks") or [], "mine": mine})
    return out


@api.get("/my/manuals")
async def list_manuals(user: User):
    out = []
    async for d in db.manuals.find({"owner_id": user["user_id"]}).sort("_id", -1).limit(50):
        if d["status"] == "running" and d.get("ts", 0) < time.time() - 1800:
            d["status"] = "ready" if d.get("items") else "stored"
        out.append(manual_out(d))
    return out


@api.get("/my/manuals-usage")
async def manuals_usage(user: User):
    count, per_file, total = MANUALS[user["tier"]]
    mine = [m async for m in db.manuals.find({"owner_id": user["user_id"], "status": {"$ne": "error"}}, {"size": 1})]
    return {"used": sum(m.get("size", 0) for m in mine), "limit": total * 1024 * 1024, "count": len(mine), "max_count": count, "max_file": per_file * 1024 * 1024, "tier": user["tier"]}


@api.get("/my/manuals/{mid}")
async def get_manual(mid: str, user: User):
    return manual_out(await my_manual(mid, user), full=True)


class KeepIn(BaseModel):
    keep: list[int] = Field(max_length=400)
    edits: dict[str, dict[str, Any]] = Field(default={}, max_length=400)  # index -> {name, data} changed in the preview


@api.post("/my/manuals/{mid}/keep")
async def keep_manual(mid: str, body: KeepIn, user: User):
    """The owner's review: only the ticked entries stay in the manual, with the owner's edits."""
    d = await my_manual(mid, user)
    if d["status"] in ("running", "stored"):
        raise HTTPException(409, "Importazione non ancora completata")
    keep = set(body.keep)
    items = []
    for i, it in enumerate(d.get("items") or []):
        if i not in keep:
            continue
        ed = body.edits.get(str(i)) or {}
        name = str(ed.get("name") or it["name"]).strip()[:120] or it["name"]
        data = clean_item(ed["data"]) if isinstance(ed.get("data"), dict) else it["data"]
        items.append({"kind": it["kind"], "name": name, "data": data})
    await db.manuals.update_one({"_id": d["_id"]}, {"$set": {"items": items, "status": "ready"}})
    await sync_copies(d["_id"])
    return manual_out({**d, "items": items, "status": "ready"})


class UseIn(BaseModel):
    campaign_id: str = Field(max_length=24)


@api.post("/my/manuals/{mid}/use")
async def use_manual(mid: str, body: UseIn, user: User):
    """Copies a reviewed manual of the library into one of the owner's campaigns."""
    d = await my_manual(mid, user)
    await access(body.campaign_id, user, master=True)
    if d["status"] != "ready":
        raise HTTPException(409, "Rivedi prima i contenuti del manuale")
    async with camp_lock(body.campaign_id):
        if await db.homebrew.find_one({"campaign_id": body.campaign_id, "kind": "manual", "data.library": mid, **LIVE}):
            raise HTTPException(409, "Questo manuale è già in questa campagna")
        if d.get("mode") == "replace" and await has_chars(body.campaign_id):
            raise HTTPException(409, "base_locked")
        added = await apply_manual(d, body.campaign_id, user["user_id"])
        if d.get("mode") == "replace":
            await db.campaigns.update_one({"_id": oid(body.campaign_id)}, {"$set": {"base_manual": mid}})
    await bump(body.campaign_id, "campaigns")
    await bump(body.campaign_id, "homebrew")
    return {"ok": True, "added": added}


async def apply_manual(d: dict, cid: str, uid: str) -> int:
    mid = str(d["_id"])
    man = await db.homebrew.insert_one(Homebrew(kind="manual", name=d["name"], data={"file": d.get("file", ""), "file_name": d["name"], "pages": d.get("pages"), "library": mid, "mode": d.get("mode", "add"), "theme": d.get("theme", ""), "accent": d.get("accent", ""), "palette": d.get("palette") or {}}, campaign_id=cid, owner_id=uid).to_mongo())
    docs = [Homebrew(kind=it["kind"], name=it["name"], data={**it["data"], "source": "pdf", "manual": str(man.inserted_id)}, campaign_id=cid, owner_id=uid).to_mongo() for it in d.get("items") or []]
    if docs:
        await db.homebrew.insert_many(docs)
    await db.campaigns.update_one({"_id": oid(cid)}, {"$set": {"has_pdf": True}})
    if d.get("mode") == "replace":
        await set_replace(cid, str(man.inserted_id))
    await refresh_atmo(cid)
    return len(docs)


@api.delete("/my/manuals/{mid}")
async def delete_library_manual(mid: str, user: User):
    d = await my_manual(mid, user)
    await db.manuals.delete_one({"_id": d["_id"]})
    with suppress(Exception):
        await db.files.update_one({"_id": oid(str(d.get("file", "")).removeprefix("/api/files/").partition("?")[0]), "owner_id": user["user_id"]}, {"$set": {"is_deleted": True}})
    return {"ok": True}


@api.delete("/campaigns/{cid}/homebrew/manual/{mid}")
async def delete_manual(cid: str, mid: str, user: User):
    """Removes a manual together with everything that was read from it."""
    await access(cid, user, master=True)
    gone = {"$set": {"is_deleted": True, "deleted_at": now_iso()}}
    await db.homebrew.update_one({"_id": oid(mid), "campaign_id": cid, "kind": "manual"}, gone)
    res = await db.homebrew.update_many({"campaign_id": cid, "data.manual": mid, **LIVE}, gone)
    return {"ok": True, "removed": res.modified_count}


@api.get("/campaigns/{cid}/homebrew/import")
async def import_status(cid: str, user: User):
    await access(cid, user)
    d = await db.imports.find_one({"campaign_id": cid}, sort=[("_id", -1)])
    return {k: d.get(k) for k in ("status", "done", "total", "added", "error", "pages", "cut")} if d else {}


class SheetSection(BaseModel):
    title: str = Field(max_length=80)
    rows: list[list[str]] = Field(default=[], max_length=80)
    text: str = Field(default="", max_length=12000)


class SheetIn(BaseModel):
    subtitle: str = Field(default="", max_length=300)
    stats: list[list[str]] = Field(default=[], max_length=24)
    sections: list[SheetSection] = Field(default=[], max_length=20)


def build_sheet(name: str, body: SheetIn, portrait: bytes | None) -> bytes:
    import io
    from xml.sax.saxutils import escape as esc
    from PIL import Image as PILImage
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    ss = getSampleStyleSheet()
    b = ParagraphStyle("b", parent=ss["BodyText"], fontName="Times-Roman", fontSize=9.5, leading=12.5)
    sm = ParagraphStyle("s", parent=b, fontSize=7.5, leading=9, textColor=colors.HexColor("#6b5a3a"), alignment=1)
    big = ParagraphStyle("v", parent=b, fontName="Times-Bold", fontSize=14, leading=17, alignment=1)
    h1 = ParagraphStyle("h1", parent=ss["Title"], fontName="Times-Bold", fontSize=22, alignment=0, textColor=colors.HexColor("#5b3a12"), spaceAfter=2)
    h2 = ParagraphStyle("h2", parent=b, fontName="Times-Bold", fontSize=12, textColor=colors.HexColor("#5b3a12"), spaceBefore=10, spaceAfter=4)
    P = lambda t, st=b: Paragraph(esc(str(t or "")).replace("\n", "<br/>"), st)  # noqa: E731
    W = A4[0] - 32 * mm
    head = [Paragraph(esc(name), h1), P(body.subtitle)]
    pic = ""
    if portrait:
        try:
            im = PILImage.open(io.BytesIO(portrait)).convert("RGB")
            im.thumbnail((400, 400))
            buf = io.BytesIO()
            im.save(buf, "JPEG", quality=82)
            buf.seek(0)
            pic = Image(buf, width=28 * mm, height=28 * mm * im.height / im.width)
        except Exception:
            pic = ""
    top = Table([[head, pic]], colWidths=[W - 32 * mm, 32 * mm])
    top.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
    story = [top, Spacer(1, 6)]
    stats = [s for s in body.stats if len(s) >= 2]
    for i in range(0, len(stats), 6):
        row = stats[i:i + 6]
        t = Table([[[P(v, big), P(l, sm)] for l, v in ((s[0], s[1]) for s in row)]], colWidths=[W / 6] * len(row), hAlign="LEFT")
        t.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#b9a27a")), ("INNERGRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#d8c9a8")), ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#fbf6ea")), ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5)]))
        story += [t, Spacer(1, 4)]
    for sec in body.sections:
        if not sec.rows and not sec.text.strip():
            continue
        story.append(Paragraph(esc(sec.title), h2))
        rows = [[P(c) for c in r[:4]] for r in sec.rows if r]
        if rows:
            n = max(len(r) for r in rows)
            rows = [r + [P("")] * (n - len(r)) for r in rows]
            t = Table(rows, colWidths=[W * 0.34] + [W * 0.66 / (n - 1)] * (n - 1) if n > 1 else [W])
            t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LINEBELOW", (0, 0), (-1, -1), 0.3, colors.HexColor("#d8c9a8")), ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2), ("LEFTPADDING", (0, 0), (-1, -1), 2)]))
            story.append(t)
        if sec.text.strip():
            story.append(P(sec.text))
    out = io.BytesIO()
    foot = lambda cv, doc: (cv.setFont("Times-Roman", 8), cv.setFillColor(colors.grey), cv.drawCentredString(A4[0] / 2, 9 * mm, f"Grimvault · {name} · pagina {doc.page}"))  # noqa: E731
    SimpleDocTemplate(out, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=14 * mm, bottomMargin=16 * mm, title=name).build(story, onFirstPage=foot, onLaterPages=foot)
    return out.getvalue()


HANDBOOK = ROOT_DIR / "private" / "handbook.pdf"
handbook_pages: dict = {}


def handbook_page(n: int) -> bytes | None:
    import fitz
    if n not in handbook_pages:
        with fitz.open(HANDBOOK) as doc:
            handbook_pages["count"] = doc.page_count
            if not 1 <= n <= doc.page_count:
                return None
            handbook_pages[n] = doc[n - 1].get_pixmap(dpi=110).tobytes("jpeg")
    return handbook_pages[n]


@api.get("/investigator/handbook")
async def handbook_info(user: User):
    if not user["inv"]:
        raise HTTPException(402, "plan_investigator")
    await asyncio.to_thread(handbook_page, 1)
    return {"pages": handbook_pages["count"], "can_download": handbook_download(user)}


def handbook_download(user: dict) -> bool:
    """Pack owners and paying subscribers download the file; the free trial only reads it."""
    return user["inv_pack"] or (user["tier"] != "free" and not user["trial"])


@api.get("/investigator/handbook.pdf")
async def handbook_file(user: User):
    if not handbook_download(user):
        raise HTTPException(402, "plan_investigator")
    return Response(content=await asyncio.to_thread(HANDBOOK.read_bytes), media_type="application/pdf", headers={"Content-Disposition": 'attachment; filename="Investigators-Handbook.pdf"', "Cache-Control": "no-store, private"})


@api.get("/investigator/handbook/page/{n}")
async def handbook_read(n: int, user: User):
    """The Handbook is read-only: one rendered page at a time, never the file."""
    if not user["inv"]:
        raise HTTPException(402, "plan_investigator")
    img = await asyncio.to_thread(handbook_page, n)
    if not img:
        raise HTTPException(404, "Page not found")
    return Response(content=img, media_type="image/jpeg", headers={"Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff"})


@api.post("/characters/{char_id}/sheet.pdf")
async def character_pdf(char_id: str, body: SheetIn, user: User):
    doc, ctx = await load("characters", char_id, user)
    if user["tier"] == "free":
        raise HTTPException(402, "plan_pdf")
    portrait = await file_bytes(doc["portrait"]) if str(doc.get("portrait") or "").startswith("/api/files/") else None
    pdf = await asyncio.to_thread(build_sheet, doc.get("name") or "Personaggio", body, portrait)
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": 'attachment; filename="scheda.pdf"'})


@api.post("/files/chunk")
async def upload_chunk(user: User, upload_id: str = Form(pattern=r"^[a-f0-9]{32}$"), index: int = Form(ge=0, le=40), total: int = Form(ge=1, le=40), size: int = Form(ge=1),
                       name: str = Form(default="file", max_length=200), ctype: str = Form(default=""), file: UploadFile = File(...)):
    """Large attachments (PDF or image, up to 100 MB) arrive in 5 MB pieces, each stored as its own object."""
    if size > BIG_UPLOAD:
        raise HTTPException(413, "File troppo grande (massimo 100 MB)")
    if ctype not in ("application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif") or total != -(-size // CHUNK) or index >= total:
        raise HTTPException(415, "Sono ammessi solo PDF o immagini")
    data = await file.read()
    if len(data) > CHUNK or (index < total - 1 and len(data) != CHUNK):
        raise HTTPException(400, "Pezzo non valido")
    uid = user["user_id"]
    if index == 0:
        if (ctype == "application/pdf" and data[:5] != b"%PDF-") or (ctype.startswith("image/") and image_type(data) != ctype):
            raise HTTPException(415, "Il file non corrisponde al tipo dichiarato")
        since = datetime.fromtimestamp(time.time() - 86400, timezone.utc).isoformat()
        today = await db.files.aggregate([{"$match": {"owner_id": uid, "created_at": {"$gt": since}}}, {"$group": {"_id": None, "n": {"$sum": 1}, "bytes": {"$sum": "$size"}}}]).to_list(1)
        if today and (today[0]["n"] >= UPLOADS_PER_DAY or today[0]["bytes"] + size > UPLOAD_BYTES_PER_DAY):
            raise HTTPException(429, "Limite giornaliero di caricamenti raggiunto: riprova domani")
        await db.uploads.update_one({"_id": upload_id}, {"$set": {"owner_id": uid, "size": size, "total": total, "ctype": ctype, "parts": {}, "ts": time.time()}}, upsert=True)
    up = await db.uploads.find_one({"_id": upload_id, "owner_id": uid})
    if not up or up["total"] != total or up["size"] != size or len(up["parts"]) != index:
        raise HTTPException(409, "Caricamento non valido: riprova")
    try:
        stored = await asyncio.to_thread(put_object, f"{APP_NAME}/uploads/{upload_id}.part{index:02d}", data, "application/octet-stream")
    except Exception as exc:
        logger.error("chunk upload failed: %s", exc)
        raise HTTPException(502, "Storage unavailable")
    parts = {**up["parts"], str(index): {"path": stored["path"], "n": len(data)}}
    if index < total - 1:
        await db.uploads.update_one({"_id": upload_id}, {"$set": {"parts": parts}})
        return {"done": False}
    if sum(p["n"] for p in parts.values()) != size:
        raise HTTPException(400, "Dimensione non corrispondente")
    key = secrets.token_urlsafe(18)
    res = await db.files.insert_one({"key": key, "owner_id": uid, "storage_path": parts["0"]["path"], "parts": [parts[str(i)]["path"] for i in range(total)], "original_filename": name, "content_type": up["ctype"], "size": size, "is_deleted": False, "created_at": now_iso()})
    await db.uploads.delete_one({"_id": upload_id})
    fid = str(res.inserted_id)
    return {"done": True, "id": fid, "url": f"/api/files/{fid}?k={key}", "name": name, "content_type": up["ctype"]}


@api.get("/files/{fid}")
async def download_file(fid: str, k: str = ""):
    record = await db.files.find_one({"_id": oid(fid), "is_deleted": False})
    if not record or (record.get("key") and not secrets.compare_digest(record["key"], k)):
        raise HTTPException(404, "File not found")
    if record.get("parts"):
        async def pieces():
            for p in record["parts"]:
                yield await asyncio.to_thread(get_object, p)
        inline = record["content_type"] in ("image/png", "image/jpeg", "image/gif", "image/webp")
        fname = re.sub(r"[^A-Za-z0-9._-]", "_", record.get("original_filename") or "file")[:80]
        return StreamingResponse(pieces(), media_type=record["content_type"] if inline else "application/octet-stream", headers={"Content-Length": str(record["size"]), "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", **({} if inline else {"Content-Disposition": f'attachment; filename="{fname}"'})})
    try:
        data = await asyncio.to_thread(get_object, record["storage_path"])
    except Exception as exc:
        logger.error("download failed: %s", exc)
        raise HTTPException(502, "Storage unavailable")
    ctype = record["content_type"]
    safe = ctype in ("image/png", "image/jpeg", "image/gif", "image/webp") or ctype.startswith("audio/")
    headers = {"Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox"}
    if not safe:  # older uploads (e.g. SVG) are only ever downloaded, never rendered
        headers["Content-Disposition"] = "attachment"
    return Response(content=data, media_type=ctype if safe else "application/octet-stream", headers=headers)


# ---------- plans & payments (Stripe) ----------
stripe.api_key = os.environ.get("STRIPE_SECRET_KEY") or "sk_test_emergent"
PLANS = {"pro_monthly": 31, "pro_yearly": 366, "adv_monthly": 31, "adv_yearly": 366, "player_monthly": 31, "player_yearly": 366}
PACK = "inv_pack"  # Investigator's Handbook, one-off lifetime purchase


class CheckoutIn(BaseModel):
    lookup_key: Literal["pro_monthly", "pro_yearly", "adv_monthly", "adv_yearly", "player_monthly", "player_yearly", "inv_pack"]
    origin_url: str = Field(pattern=r"^https?://[^/\s]+$", max_length=200)


def _create_checkout(body: CheckoutIn, user: dict):
    loyal = user["inv_pack"] and body.lookup_key != PACK and not body.lookup_key.startswith("player")  # owners of the Investigator pack pay the loyalty price
    prices = stripe.Price.list(lookup_keys=[body.lookup_key + ("_pack" if loyal else "")], active=True, limit=1).data
    if not prices:
        raise HTTPException(500, "Price not found")
    kwargs = dict(line_items=[{"price": prices[0].id, "quantity": 1}], mode="payment" if body.lookup_key == PACK else "subscription", customer_email=user["email"] or None,
                  success_url=f"{body.origin_url}/payment/success?session_id={{CHECKOUT_SESSION_ID}}", cancel_url=f"{body.origin_url}/payment/cancel",
                  metadata={"user_id": user["user_id"], "lookup_key": body.lookup_key})
    if loyal and body.lookup_key.endswith("monthly") and user["pack_offer_days"] > 0:
        kwargs["discounts"] = [{"coupon": "pack_intro_adv" if body.lookup_key.startswith("adv") else "pack_intro_pro"}]
    if TRIAL_ON and body.lookup_key != PACK and not user["trial_used"]:  # 14 free days on the first subscription (paused for now)
        kwargs["subscription_data"] = {"trial_period_days": TRIAL_DAYS}
        kwargs["metadata"]["trial"] = "1"
    try:
        session = stripe.checkout.Session.create(**kwargs, managed_payments={"enabled": True})
    except stripe.error.InvalidRequestError as e:
        msg = (e.user_message or str(e)).lower()
        if "managed" not in msg and "ineligible" not in msg:
            raise
        session = stripe.checkout.Session.create(**kwargs, automatic_tax={"enabled": True}, billing_address_collection="required")
    return session, prices[0]


@api.post("/payments/checkout")
async def create_checkout(body: CheckoutIn, user: User):
    raise HTTPException(410, "stripe_closed")  # new purchases go through PayPal (/api/paypal/checkout)


async def _stripe_checkout_unused(body: CheckoutIn, user: User):
    paid = user["tier"] != "free" and not user["trial"]
    if body.lookup_key == PACK:
        if user["inv_pack"]:
            raise HTTPException(400, "Already owned")
    elif user["pro_forever"] or (paid and (user["tier"] == "pro" or (user["tier"] == "adv" and not body.lookup_key.startswith("pro")) or body.lookup_key.startswith("player"))):
        raise HTTPException(400, "Already on this plan: use the customer portal to change it")
    session, price = await asyncio.to_thread(_create_checkout, body, user)
    await db.payment_transactions.insert_one({"session_id": session.id, "user_id": user["user_id"], "origin": body.origin_url, "lookup_key": body.lookup_key, "trial": (session.get("metadata") or {}).get("trial") == "1", "amount": float(price.unit_amount or 0) / 100,
                                              "currency": price.currency, "status": "initiated", "payment_status": "pending", "created_at": now_iso(), "updated_at": now_iso()})
    return {"checkout_url": session.url, "session_id": session.id}


async def pack_email(rec: dict):
    """Purchase confirmation of the Investigator pack (transactional, sent once per payment)."""
    from html import escape
    from emailer import EMAIL_FROM_NAME, send_email
    u = await db.users.find_one({"user_id": rec["user_id"]}) or {}
    origin = str(rec.get("origin") or "")
    if not u.get("email") or not origin.startswith("https://"):
        return
    html = (f'<table role="presentation" width="100%"><tr><td style="padding:24px;font-family:Georgia,serif;color:#222">'
            f'<h2 style="color:#5b3a12">Welcome to the Investigation, Detective!</h2>'
            f'<p>Ciao {escape(u.get("nickname") or u.get("name") or "")}, il tuo acquisto del <strong>Pacchetto Investigatore a Vita</strong> è confermato.</p>'
            f'<p>Il Manuale dell\'Investigatore e la Lavagna degli Indizi sono sbloccati per sempre sul tuo account. Puoi leggere il manuale direttamente nella pagina Manuali.</p>'
            f'<p>Come possessore del manuale hai anche: 50% di sconto sui primi 3 mesi di Adventurer o Pro se ti abboni entro 30 giorni, e un prezzo ridotto per sempre sugli abbonamenti.</p>'
            f'<p><a href="{escape(origin)}/manuali" style="color:#b45309">Apri la pagina Manuali</a></p>'
            f'<p style="font-size:12px;color:#888">Inviato da {escape(EMAIL_FROM_NAME)}. Non ti chiederemo mai password o dati della carta via email.</p></td></tr></table>')
    try:
        await send_email(to=[u["email"]], subject="Grimvault: il tuo Pacchetto Investigatore è attivo", html=html, idempotency_key=f"inv-pack-{rec['session_id']}")
    except Exception as exc:
        logger.warning("pack email not sent: %s", exc)


async def mark_paid(session_id: str, subscription: str | None):
    """Idempotent: the first caller (webhook or status poll) flips the record and grants Pro."""
    res = await db.payment_transactions.find_one_and_update({"session_id": session_id, "payment_status": {"$ne": "paid"}},
                                                            {"$set": {"status": "completed", "payment_status": "paid", "stripe_subscription_id": subscription, "updated_at": now_iso()}})
    if not res:
        return
    if res["lookup_key"] == PACK:
        await db.users.update_one({"user_id": res["user_id"]}, {"$set": {"has_investigator_pack": True, "investigator_pack_purchased_at": time.time()}})
        await pack_email(res)
        return res["user_id"]
    u = await db.users.find_one({"user_id": res["user_id"]}) or {}
    same = str(u.get("pro_plan") or "").split("_")[0] == res["lookup_key"].split("_")[0]
    until = (max(time.time(), u.get("pro_until") or 0) if same else time.time()) + PLANS[res["lookup_key"]] * 86400
    trial = {}
    if res.get("trial"):
        until = time.time() + (TRIAL_DAYS + 1) * 86400
        trial = {"trial_started": now_iso(), "trial_until": time.time() + TRIAL_DAYS * 86400}
    old = u.get("stripe_subscription_id")
    if old and subscription and old != subscription:  # upgrade: the previous subscription stops
        with suppress(stripe.error.StripeError):
            await asyncio.to_thread(stripe.Subscription.cancel, old)
    await db.users.update_one({"user_id": res["user_id"]}, {"$set": {"pro_until": until, "pro_plan": res["lookup_key"], "stripe_subscription_id": subscription, "pro_cancelled": False, **trial}})
    return res["user_id"]


@api.get("/payments/status/{session_id}")
async def payment_status(session_id: str):
    record = await db.payment_transactions.find_one({"session_id": session_id})
    if not record:
        raise HTTPException(404, "Transaction not found")
    if record.get("payment_status") != "paid":
        with suppress(stripe.error.StripeError):
            s = await asyncio.to_thread(stripe.checkout.Session.retrieve, session_id)
            if s.payment_status in ("paid", "no_payment_required") and s.status == "complete":
                await mark_paid(session_id, s.subscription)
                await db.users.update_one({"user_id": record["user_id"]}, {"$set": {"stripe_customer_id": s.customer}})
                await db.payment_transactions.update_one({"session_id": session_id}, {"$set": {"amount": (s.amount_total or 0) / 100, "currency": s.currency, "amount_charged": True}})
                record = await db.payment_transactions.find_one({"session_id": session_id})
    elif not record.get("amount_charged"):
        with suppress(stripe.error.StripeError):
            s = await asyncio.to_thread(stripe.checkout.Session.retrieve, session_id)
            await db.payment_transactions.update_one({"session_id": session_id}, {"$set": {"amount": (s.amount_total or 0) / 100, "currency": s.currency, "amount_charged": True}})
            record = await db.payment_transactions.find_one({"session_id": session_id})
    return {"session_id": record["session_id"], "status": record["status"], "payment_status": record["payment_status"], "amount": record.get("amount", 0), "currency": record.get("currency", "eur")}


class PortalIn(BaseModel):
    origin_url: str = Field(pattern=r"^https?://[^/\\s]+$", max_length=200)


def _portal_url(u: dict, return_url: str) -> str:
    customer = u.get("stripe_customer_id") or stripe.Subscription.retrieve(u["stripe_subscription_id"]).customer
    return stripe.billing_portal.Session.create(customer=customer, return_url=return_url).url


@api.post("/payments/portal")
async def customer_portal(body: PortalIn, user: User):
    """Stripe Customer Portal: card, invoices, cancellation. Only for the caller's own subscription."""
    u = await db.users.find_one({"user_id": user["user_id"]}) or {}
    if not u.get("stripe_subscription_id"):
        raise HTTPException(404, "No subscription")
    try:
        return {"url": await asyncio.to_thread(_portal_url, u, f"{body.origin_url}/impostazioni")}
    except stripe.error.StripeError as exc:
        logger.error("portal failed: %s", exc)
        raise HTTPException(502, "Portal unavailable")


@api.post("/payments/cancel")
async def cancel_subscription(user: User):
    u = await db.users.find_one({"user_id": user["user_id"]}) or {}
    if u.get("paypal_subscription_id"):
        if not await pp_cancel_sub(u["paypal_subscription_id"], "Annullato dall'utente in Grimvault"):
            raise HTTPException(502, "paypal_unavailable")
        drop = {"pro_next_plan": "", "pro_next_until": 0} if not u.get("pro_next_paid") else {}  # a scheduled cheaper plan was never paid: cancelling drops it
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"pro_cancelled": True, "pro_status": "cancelled", "pro_mode": "manual", **drop}})
        return {"ok": True}
    if not u.get("stripe_subscription_id"):
        raise HTTPException(404, "No subscription")
    await asyncio.to_thread(stripe.Subscription.modify, u["stripe_subscription_id"], cancel_at_period_end=True)
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"pro_cancelled": True}})
    return {"ok": True}


# Stripe events only touch accounts still on Stripe: after a switch to PayPal (pro_mode set) the PayPal entitlement wins.
STRIPE_OWNED = {"pro_mode": {"$nin": ["manual", "auto", "trial"]}}


@api.post("/stripe/webhook")
async def stripe_webhook(request: Request):
    payload = await request.body()
    try:
        event = stripe.Webhook.construct_event(payload, request.headers.get("stripe-signature", ""), os.environ.get("STRIPE_WEBHOOK_SECRET", ""))
    except (ValueError, stripe.error.SignatureVerificationError):
        raise HTTPException(400, "Invalid signature")
    obj, kind = event["data"]["object"], event["type"]
    if kind == "checkout.session.completed" and obj.get("payment_status") in ("paid", "no_payment_required"):
        await mark_paid(obj["id"], obj.get("subscription"))
        rec = await db.payment_transactions.find_one({"session_id": obj["id"]})
        if rec and obj.get("customer"):
            await db.users.update_one({"user_id": rec["user_id"]}, {"$set": {"stripe_customer_id": obj["customer"]}})
    elif kind == "checkout.session.expired":
        await db.payment_transactions.update_one({"session_id": obj["id"], "payment_status": {"$ne": "paid"}}, {"$set": {"status": "expired", "payment_status": "expired", "updated_at": now_iso()}})
    elif kind in ("customer.subscription.updated", "customer.subscription.deleted"):
        # Changes made in the Customer Portal: plan switch, cancellation, end of the subscription.
        if kind.endswith("deleted") or obj.get("status") in ("canceled", "unpaid", "incomplete_expired"):
            await db.users.update_one({"stripe_subscription_id": obj["id"], **STRIPE_OWNED}, {"$set": {"pro_until": time.time(), "pro_cancelled": True}})
        else:
            item = ((obj.get("items") or {}).get("data") or [{}])[0]
            key, end = str((item.get("price") or {}).get("lookup_key") or "").removesuffix("_pack"), item.get("current_period_end") or obj.get("current_period_end")
            patch = {"pro_cancelled": bool(obj.get("cancel_at_period_end")), **({"pro_plan": key} if key in PLANS else {}), **({"pro_until": end + 2 * 86400} if end and obj.get("status") in ("active", "trialing") else {})}
            await db.users.update_one({"stripe_subscription_id": obj["id"], **STRIPE_OWNED}, {"$set": patch})
    elif kind == "invoice.paid" and obj.get("billing_reason") == "subscription_cycle":
        sub = obj.get("subscription") or ((obj.get("parent") or {}).get("subscription_details") or {}).get("subscription")
        ends = [ln.get("period", {}).get("end") or 0 for ln in (obj.get("lines") or {}).get("data", [])]
        if sub and ends:
            await db.users.update_one({"stripe_subscription_id": sub, **STRIPE_OWNED}, {"$set": {"pro_until": max(ends) + 2 * 86400}})
    return {"status": "ok"}


# ---------- PayPal: automatic renewal (billing subscriptions) or manual payment (orders) ----------
PP_KEYS = Literal["pro_monthly", "pro_yearly", "adv_monthly", "adv_yearly", "player_monthly", "player_yearly", "inv_pack"]
FAM = lambda k: str(k or "").split("_")[0]  # noqa: E731
RANK = {"free": 0, "player": 1, "adv": 2, "pro": 3}


class PayPalIn(BaseModel):
    lookup_key: PP_KEYS
    mode: Literal["auto", "manual"] = "manual"
    origin_url: str = Field(pattern=r"^https://[^/\s]+$", max_length=200)


class PayPalConfirmIn(BaseModel):
    kind: Literal["order", "sub"]
    id: str = Field(min_length=5, max_length=60, pattern=r"^[A-Za-z0-9\-]+$")


async def pp_config() -> dict:
    await pp.token()  # also tells whether the saved keys are Live or Sandbox
    return await db.paypal_config.find_one({"_id": pp.mode()}) or {"_id": pp.mode()}


async def pp_ready(origin: str) -> dict:
    """Products, plans and the webhook exist in the PayPal account of this environment (created once)."""
    cfg = await pp_config()
    new = await pp.ensure_catalog(cfg)
    url = f"{origin}/api/paypal/webhook"
    hooks = dict(new.get("webhooks") or {})
    try:
        hooks[url.replace(".", "_")] = await pp.ensure_webhook(url, {url: hooks.get(url.replace(".", "_"))})
    except pp.PayPalError as exc:  # a preview URL PayPal refuses must not block the payment itself
        logger.warning("paypal webhook not registered for %s: %s", url, exc)
    new["webhooks"] = hooks
    await db.paypal_config.replace_one({"_id": pp.mode()}, new, upsert=True)
    return new


async def pp_price(user: dict, key: str, mode: str) -> tuple[str, str, bool]:
    """(amount in EUR, PayPal plan key, welcome offer) for this user; only the server decides the price."""
    loyal = user["inv_pack"] and key != PACK and FAM(key) != "player"
    price_key = f"{key}_pack" if loyal else key
    intro = loyal and key in pp.INTRO and (user["pack_offer_days"] > 0 or mode == "manual")
    if intro and mode == "manual":  # paid one by one: the offer covers the first 3 monthly payments or the first yearly one
        used = await db.payment_transactions.count_documents({"user_id": user["user_id"], "provider": "paypal", "kind": "order", "intro": True, "payment_status": "paid", "lookup_key": key})
        # started inside the 30 days: the remaining discounted payments stay valid after the window
        intro = used < (3 if key.endswith("monthly") else 1) and (user["pack_offer_days"] > 0 or used > 0)
    amount = pp.INTRO[key] if intro else pp.PRICES[price_key]
    return amount, (f"{key}_intro" if intro and mode == "auto" else price_key), intro


@api.post("/paypal/quote")
async def paypal_quote(body: PayPalIn, user: User):
    """The exact price the checkout will ask for this user (welcome offer limits, free trial and deferred start included)."""
    mode = "manual" if body.lookup_key == PACK else body.mode
    amount, plan_key, intro = await pp_price(user, body.lookup_key, mode)
    after = pp.PRICES[plan_key.removesuffix("_intro") + "_pack"] if plan_key.endswith("_intro") else ""
    u = await db.users.find_one({"user_id": user["user_id"]}) or {}
    start, trial = pp_start(user, u, body.lookup_key) if body.lookup_key != PACK else (0, False)
    if mode == "manual":
        trial, start = False, start if pp_lower(user, u, body.lookup_key) else 0
    return {"amount": amount, "intro": intro, "after": after, "start": start or (time.time() + TRIAL_DAYS * 86400 if trial else 0), "trial": trial,
            "lower": pp_lower(user, u, body.lookup_key), "trial_free": trial_free(user) and body.lookup_key != PACK}


def pp_lower(user: dict, u: dict, key: str) -> bool:
    """A cheaper plan while a higher one is still paid: it starts when the current one ends."""
    return key != PACK and not user["trial"] and user["tier"] != "free" and RANK[FAM(key)] < RANK[user["tier"]] and (u.get("pro_until") or 0) > time.time()


def trial_free(user: dict) -> bool:
    return TRIAL_ON and not user["trial_used"] and not user["pro_forever"] and user["tier"] == "free"


def pp_start(user: dict, u: dict, key: str) -> tuple[float, bool]:
    """When the automatic renewal charges first: after 14 free days on the first plan, at the current expiry when the
    same plan is already paid (manual to automatic, trial, old Stripe), otherwise now (0)."""
    if trial_free(user):
        return 0, True  # the 14 free days are a trial cycle of the PayPal plan: they start when the buyer approves
    if (FAM(u.get("pro_plan")) == FAM(key) or pp_lower(user, u, key)) and (u.get("pro_until") or 0) > time.time() and not user["pro_forever"]:
        return max(float(u["pro_until"]), time.time() + 600), False  # PayPal needs a start a little in the future
    return 0, False


_pp_locks: dict = {}


def pp_lock(uid: str) -> asyncio.Lock:
    """One payment update at a time per account (return page, webhooks and retries can arrive together)."""
    return _pp_locks.setdefault(uid, asyncio.Lock())


class TrialIn(BaseModel):
    lookup_key: Literal["pro_monthly", "pro_yearly", "adv_monthly", "adv_yearly", "player_monthly", "player_yearly"]


@api.post("/paypal/trial")
async def paypal_trial(body: TrialIn, user: User):
    """14 free days without PayPal (manual payment): once per account, then the plan goes back to Free unless paid."""
    if not trial_free(user):
        raise HTTPException(400, "trial_used")
    now = time.time()
    res = await db.users.update_one({"user_id": user["user_id"], "trial_started": {"$in": [None, 0]}, "pro_until": {"$not": {"$gt": now}}, "pro_next_plan": {"$in": [None, ""]}},
                                    {"$set": {"pro_plan": body.lookup_key, "pro_until": now + TRIAL_DAYS * 86400, "trial_started": now, "trial_until": now + TRIAL_DAYS * 86400,
                                              "pro_mode": "trial", "pro_cancelled": True, "pro_status": "trial", "pp_granted_at": now}})
    if not res.modified_count:
        raise HTTPException(400, "trial_used")
    return {"ok": True, "until": now + TRIAL_DAYS * 86400}


@api.post("/paypal/checkout")
async def paypal_checkout(body: PayPalIn, request: Request, user: User):
    hosts = {request.headers.get(h, "").split(",")[0].strip() for h in ("host", "x-forwarded-host", "x-original-host")} - {""}
    allowed = {h.strip() for h in os.environ.get("PAYPAL_SITE_HOSTS", "").split(",") if h.strip()}
    site = body.origin_url.removeprefix("https://")
    if site not in hosts or (allowed and site not in allowed):
        logger.warning("paypal checkout refused origin %s (hosts %s)", body.origin_url, hosts)
        raise HTTPException(400, "bad_origin")  # the webhook and return pages are only ever registered on this site's own address
    u = await db.users.find_one({"user_id": user["user_id"]}) or {}
    paid = user["tier"] != "free" and not user["trial"]
    if body.lookup_key == PACK:
        if user["inv_pack"]:
            raise HTTPException(400, "Already owned")
    elif user["pro_forever"]:
        raise HTTPException(400, "already_plan")
    elif u.get("pro_next_plan") and u.get("pro_next_paid") and FAM(u["pro_next_plan"]) != FAM(body.lookup_key) and pp_lower(user, u, body.lookup_key):
        raise HTTPException(400, "next_pending")  # only a cheaper plan already PAID in advance blocks another one; a scheduled renewal is simply replaced
    elif paid and RANK[FAM(body.lookup_key)] == RANK[user["tier"]] and u.get("paypal_subscription_id") and not u.get("pro_cancelled"):
        raise HTTPException(400, "already_plan")  # same plan again: only a manual payment adds days, never a second subscription
    mode = "manual" if body.lookup_key == PACK else body.mode
    recent = await db.payment_transactions.find_one({"user_id": user["user_id"], "provider": "paypal", "lookup_key": body.lookup_key, "kind": "sub" if mode == "auto" else "order",
                                                     "payment_status": "pending", "approve_url": {"$exists": True}, "created_ts": {"$gt": time.time() - 600}}, sort=[("created_ts", -1)])
    if recent:  # a double click, or coming back within 10 minutes, reopens the same PayPal checkout instead of a second one
        return {"approve_url": recent["approve_url"], "id": recent["session_id"], "kind": recent["kind"], "amount": f"{recent['amount']:.2f}"}
    try:
        cfg = await pp_ready(body.origin_url)
        if mode == "auto" and not (cfg.get("webhooks") or {}).get(f"{body.origin_url}/api/paypal/webhook".replace(".", "_")):
            raise HTTPException(502, "paypal_webhook")  # renewals arrive by webhook: no automatic renewal without it
        amount, plan_key, intro = await pp_price(user, body.lookup_key, mode)
        ref = f"{user['user_id']}-{body.lookup_key}-{mode}-{uuid.uuid4().hex}"  # repeated clicks are caught above by the pending checkout lookup
        back = f"{body.origin_url}/payment/paypal"
        if mode == "auto":
            start, trial = pp_start(user, u, body.lookup_key)
            when = {"start_time": datetime.fromtimestamp(start, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")} if start else {}
            data = await pp.call("POST", "/v1/billing/subscriptions", {"plan_id": cfg["plans"][plan_key + ("_trial" if trial else "")], "custom_id": user["user_id"], "quantity": "1", **when,
                                 "application_context": {"brand_name": "Grimvault", "locale": "it-IT", "shipping_preference": "NO_SHIPPING", "user_action": "SUBSCRIBE_NOW",
                                                         "return_url": f"{back}?kind=sub", "cancel_url": f"{body.origin_url}/payment/cancel"}}, request_id=f"gv-sub-{ref}")
        else:
            start, trial = 0, False
            label = pp.NAMES["inv" if body.lookup_key == PACK else FAM(body.lookup_key)] + ("" if body.lookup_key == PACK else " · 1 mese" if "monthly" in body.lookup_key else " · 1 anno")
            data = await pp.call("POST", "/v2/checkout/orders", {"intent": "CAPTURE", "purchase_units": [{"reference_id": ref, "custom_id": user["user_id"], "description": f"{label} (IVA inclusa)",
                                 "amount": {"currency_code": "EUR", "value": amount, "breakdown": {"item_total": {"currency_code": "EUR", "value": amount}}},
                                 "items": [{"name": label[:127], "sku": body.lookup_key, "quantity": "1", "category": "DIGITAL_GOODS", "unit_amount": {"currency_code": "EUR", "value": amount}}]}],
                                 "payment_source": {"paypal": {"experience_context": {"brand_name": "Grimvault", "locale": "it-IT", "shipping_preference": "NO_SHIPPING", "user_action": "PAY_NOW",
                                                                                     "return_url": f"{back}?kind=order", "cancel_url": f"{body.origin_url}/payment/cancel"}}}}, request_id=f"gv-order-{ref}")
    except pp.PayPalError as exc:
        logger.error("paypal checkout failed: %s", exc)
        raise HTTPException(502, "paypal_unavailable")
    approve = pp.link(data, "approve", "payer-action")
    if not approve:
        raise HTTPException(502, "paypal_unavailable")
    await db.payment_transactions.update_one({"session_id": data["id"]}, {"$setOnInsert": {"session_id": data["id"], "approve_url": approve, "provider": "paypal", "kind": "sub" if mode == "auto" else "order", "pp_mode": pp.mode(), "user_id": user["user_id"], "created_ts": time.time(),
                                              "origin": body.origin_url, "lookup_key": body.lookup_key, "plan_key": plan_key, "amount": float(amount), "amounts": sorted({amount, pp.PRICES[plan_key.removesuffix("_intro") + ("_pack" if plan_key.endswith("_intro") else "")]}) if mode == "auto" else [amount],
                                              "currency": "eur", "intro": intro, "start": start, "trial": trial, "status": "initiated", "payment_status": "pending", "created_at": now_iso(), "updated_at": now_iso()}}, upsert=True)
    return {"approve_url": approve, "id": data["id"], "kind": "sub" if mode == "auto" else "order", "amount": amount}


async def pp_cancel_sub(sid: str, reason: str) -> bool:
    """True only when PayPal confirms the subscription is cancelled (a 422 is checked, never assumed)."""
    try:
        await pp.call("POST", f"/v1/billing/subscriptions/{sid}/cancel", {"reason": reason})
        return True
    except pp.PayPalError as exc:
        logger.warning("paypal cancel %s: %s", sid, exc)
        if exc.status != 422:
            return False
    try:
        return (await pp.call("GET", f"/v1/billing/subscriptions/{sid}")).get("status") in ("CANCELLED", "EXPIRED")
    except pp.PayPalError:
        return False


async def pp_cancel_old(uid: str, old: str):
    """Stops a replaced automatic renewal; if PayPal cannot be reached it is retried later, never forgotten."""
    if await pp_cancel_sub(old, "Passaggio a un altro piano Grimvault"):
        await db.users.update_one({"user_id": uid}, {"$pull": {"paypal_cancel_pending": old}})
    else:
        await db.users.update_one({"user_id": uid}, {"$addToSet": {"paypal_cancel_pending": old}})


async def pp_grant_order(rec: dict, capture: dict):
    """A captured manual payment: lifetime pack, or 31/366 days added to what is left on the same plan.
    The grant is computed once and stored on the transaction, then written to the account, then the transaction is marked paid:
    a crash in between is repaired by the next confirm or webhook retry, which reapplies the same stored grant."""
    amt = capture.get("amount") or {}
    if capture.get("status") != "COMPLETED" or amt.get("currency_code") != "EUR" or amt.get("value") not in rec["amounts"]:
        return False
    async with pp_lock(rec["user_id"]):
        return await _pp_grant_order(rec, capture)


async def _pp_grant_order(rec: dict, capture: dict):
    cur = await db.payment_transactions.find_one({"_id": rec["_id"]}) or rec
    if cur.get("payment_status") == "paid":
        return True
    if not cur.get("grant"):
        u = await db.users.find_one({"user_id": rec["user_id"]}) or {}
        now = time.time()
        if rec["lookup_key"] == PACK:
            patch = {"has_investigator_pack": True, "investigator_pack_purchased_at": now}
        else:
            days = PLANS[rec["lookup_key"]] * 86400
            same = FAM(u.get("pro_plan")) == FAM(rec["lookup_key"]) and (u.get("pro_until") or 0) > now
            lower = (u.get("pro_until") or 0) > now and RANK[FAM(rec["lookup_key"])] < RANK[tier_of(u)] and not (u.get("trial_until") or 0) > now
            if lower:  # cheaper plan: queued after the current one, whose days stay untouched
                base = u.get("pro_next_until") if FAM(u.get("pro_next_plan")) == FAM(rec["lookup_key"]) and (u.get("pro_next_until") or 0) > u["pro_until"] else u["pro_until"]
                patch = {"pro_next_plan": rec["lookup_key"], "pro_next_until": base + days, "pro_next_paid": True, "pro_mode": "manual", "pro_cancelled": True, "paypal_subscription_id": None}
            else:
                until = (max(now, u.get("pro_until") or 0) if same else now) + days
                patch = {"pro_until": until, "pro_plan": rec["lookup_key"], "pro_mode": "manual", "pro_status": "active", "pro_cancelled": True, "paypal_subscription_id": None, "trial_until": 0}
                if not same:  # a higher plan replaces any cheaper plan that was waiting for the old expiry
                    patch.update(pro_next_plan="", pro_next_until=0, pro_next_paid=False)
                elif u.get("pro_next_paid") and (u.get("pro_next_until") or 0) > (u.get("pro_until") or 0):
                    patch["pro_next_until"] = u["pro_next_until"] + (until - u["pro_until"])  # the cheaper plan paid in advance moves after the renewal
        old = u.get("paypal_subscription_id") if rec["lookup_key"] != PACK and not u.get("pro_cancelled") else None
        await db.payment_transactions.update_one({"_id": rec["_id"], "grant": {"$exists": False}},
                                                 {"$set": {"grant": patch, "grant_at": now, "cancel_old": old, "capture_id": capture.get("id"), "prev_until": u.get("pro_until") or 0,
                                                           "prev_plan": u.get("pro_plan"), "granted_until": patch.get("pro_until"), "updated_at": now_iso()}})
        cur = await db.payment_transactions.find_one({"_id": rec["_id"]})
    u = await db.users.find_one({"user_id": rec["user_id"]}) or {}
    grant, mark = dict(cur["grant"]), {"pp_last_grant": str(rec["_id"]), "pp_granted_at": time.time()}
    if u.get("pp_last_grant") != str(rec["_id"]) and (u.get("pp_granted_at") or 0) > (cur.get("grant_at") or 0) and rec["lookup_key"] != PACK:
        # Retry after a newer grant: only this payment's days are added where the same plan still is, nothing else is overwritten.
        days = PLANS[rec["lookup_key"]] * 86400
        field = "pro_until" if FAM(u.get("pro_plan")) == FAM(rec["lookup_key"]) else "pro_next_until" if FAM(u.get("pro_next_plan")) == FAM(rec["lookup_key"]) else ""
        if field:
            await db.users.update_one({"user_id": rec["user_id"]}, {"$set": mark, "$inc": {field: days}})
        else:
            logger.error("paypal payment %s granted late on a replaced plan: check it for a refund", rec["session_id"])
            await db.users.update_one({"user_id": rec["user_id"]}, {"$set": mark})
    else:
        await db.users.update_one({"user_id": rec["user_id"]}, {"$set": {**grant, **mark}})
    if cur.get("cancel_old"):
        await pp_cancel_old(rec["user_id"], cur["cancel_old"])
    res = await db.payment_transactions.find_one_and_update({"_id": rec["_id"], "payment_status": {"$ne": "paid"}},
                                                            {"$set": {"status": "completed", "payment_status": "paid", "updated_at": now_iso()}})
    if res and rec["lookup_key"] == PACK:
        await pack_email(rec)
    return True


async def pp_sync_sub(sub_id: str) -> str:
    """Reads the subscription from PayPal (never from the browser or the event body) and mirrors it on the account."""
    rec = await db.payment_transactions.find_one({"session_id": sub_id, "provider": "paypal"})
    if not rec:
        return "unknown"
    sub = await pp.call("GET", f"/v1/billing/subscriptions/{sub_id}")
    if sub.get("custom_id") != rec["user_id"]:
        return "mismatch"
    st, bi = sub.get("status"), sub.get("billing_info") or {}
    async with pp_lock(rec["user_id"]):
        return await _pp_sync_sub(sub_id, sub, st, bi)


async def _pp_sync_sub(sub_id: str, sub: dict, st: str, bi: dict) -> str:
    rec = await db.payment_transactions.find_one({"session_id": sub_id, "provider": "paypal"})
    last = bi.get("last_payment") or {}
    ts = lambda s: datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp() if s else 0  # noqa: E731
    u = await db.users.find_one({"user_id": rec["user_id"]}) or {}
    mine = u.get("paypal_subscription_id") == sub_id
    # Approved after a newer purchase (by another checkout): it must never replace that newer plan.
    stale = not mine and rec.get("payment_status") not in ("paid", "scheduled") and u.get("pp_last_grant") != str(rec["_id"]) and (u.get("pp_granted_at") or 0) > (rec.get("created_ts") or 0)
    days = PLANS[rec["lookup_key"]] * 86400
    if st == "ACTIVE" and last and (last.get("amount") or {}).get("currency_code") == "EUR" and (last.get("amount") or {}).get("value") in rec["amounts"]:
        end = ts(bi.get("next_billing_time")) or ts(last.get("time")) + days
        unpaid = rec.get("payment_status") != "paid"
        if stale:  # already charged: the money counts as days on top (or after) the current plan, and this renewal stops
            now = time.time()
            if FAM(u.get("pro_plan")) == FAM(rec["lookup_key"]) or RANK[FAM(rec["lookup_key"])] > RANK[tier_of(u)]:
                same = FAM(u.get("pro_plan")) == FAM(rec["lookup_key"])
                extra = {"pro_until": (max(now, u.get("pro_until") or 0) if same else now) + days, "pro_plan": rec["lookup_key"]}
            else:
                base = max(u.get("pro_until") or 0, u.get("pro_next_until") or 0) if FAM(u.get("pro_next_plan")) == FAM(rec["lookup_key"]) else (u.get("pro_until") or 0)
                extra = {"pro_next_plan": rec["lookup_key"], "pro_next_until": base + days, "pro_next_paid": True}
            await db.users.update_one({"user_id": rec["user_id"]}, {"$set": {**extra, "pp_last_grant": str(rec["_id"]), "pp_granted_at": now}})
            await pp_cancel_old(rec["user_id"], sub_id)
            await db.payment_transactions.update_one({"_id": rec["_id"]}, {"$set": {"status": "superseded", "payment_status": "paid", "updated_at": now_iso()}})
            return "paid"
        keep = (u.get("pro_until") or 0) if mine or (unpaid and FAM(u.get("pro_plan")) == FAM(rec["lookup_key"])) else 0  # days already paid on the same plan are kept
        until = max(end + 2 * 86400, keep)
        if unpaid or mine:  # account first, then the transaction: a crash in between is redone by the next sync
            old = u.get("paypal_subscription_id")
            done = {"pro_next_plan": "", "pro_next_until": "", "pro_next_paid": ""} if FAM(u.get("pro_next_plan")) == FAM(rec["lookup_key"]) or (unpaid and RANK[FAM(rec["lookup_key"])] > RANK.get(FAM(u.get("pro_plan")), 0)) else {}
            extra = {}
            if not done and u.get("pro_next_paid") and (u.get("pro_next_until") or 0) > (u.get("pro_until") or 0) and until > (u.get("pro_until") or 0):
                extra["pro_next_until"] = u["pro_next_until"] + (until - u["pro_until"])  # a cheaper plan paid in advance moves after the renewal
            if rec.get("trial") and not u.get("trial_started"):
                extra["trial_started"] = time.time()
            if unpaid:
                extra.update(pp_granted_at=time.time(), pp_last_grant=str(rec["_id"]))
            await db.users.update_one({"user_id": rec["user_id"]}, {"$set": {"pro_until": until, "pro_plan": rec["lookup_key"], "pro_mode": "auto", "pro_status": "active", "pp_mode": rec.get("pp_mode"),
                                                                             "pro_cancelled": False, "paypal_subscription_id": sub_id, "pp_synced": time.time(), "trial_until": 0, "pp_next_billing": end, **extra},
                                                                    **({"$unset": done} if done else {})})
            if unpaid and old and old != sub_id:
                await pp_cancel_old(rec["user_id"], old)
            await db.payment_transactions.update_one({"_id": rec["_id"], "payment_status": {"$ne": "paid"}}, {"$set": {"status": "completed", "payment_status": "paid", "updated_at": now_iso()}})
        return "paid"
    if st == "ACTIVE" and (rec.get("start") or rec.get("trial")) and (rec.get("payment_status") != "paid") and (rec.get("payment_status") != "scheduled" or mine):
        # Approved with a later first charge (free trial, switch at expiry, cheaper plan): nothing paid yet, the access already granted stays.
        nb = ts(bi.get("next_billing_time")) or rec.get("start") or 0
        if rec.get("payment_status") != "scheduled":
            if stale or (rec.get("trial") and u.get("trial_started")):
                # An old checkout approved after a newer purchase (or a second trial): it is stopped, the newer plan stays.
                await pp_cancel_old(rec["user_id"], sub_id)
                await db.payment_transactions.update_one({"_id": rec["_id"]}, {"$set": {"status": "superseded", "payment_status": "superseded", "updated_at": now_iso()}})
                return "cancelled"
            old = u.get("paypal_subscription_id")
            patch = {"pro_mode": "auto", "pro_cancelled": False, "paypal_subscription_id": sub_id, "pp_synced": time.time(), "pp_mode": rec.get("pp_mode"), "pp_next_billing": nb,
                     "pp_granted_at": time.time(), "pp_last_grant": str(rec["_id"])}
            if rec.get("trial"):
                patch.update(pro_plan=rec["lookup_key"], pro_status="trial", trial_started=time.time(), trial_until=nb, pro_until=nb)
            elif RANK[FAM(rec["lookup_key"])] < RANK[tier_of(u)] and (u.get("pro_until") or 0) > time.time():
                patch.update(pro_next_plan=rec["lookup_key"], pro_next_until=nb + 2 * 86400, pro_next_paid=False)
            else:
                patch.update(pro_plan=rec["lookup_key"], pro_status="active", pro_until=max(nb, u.get("pro_until") or 0), pro_next_plan="", pro_next_until=0, pro_next_paid=False)
            await db.users.update_one({"user_id": rec["user_id"]}, {"$set": patch})
            if old and old != sub_id:
                await pp_cancel_old(rec["user_id"], old)
            await db.payment_transactions.update_one({"_id": rec["_id"], "payment_status": {"$ne": "paid"}}, {"$set": {"payment_status": "scheduled", "status": "scheduled", "updated_at": now_iso()}})
        return "scheduled"
    if st == "ACTIVE" or st in ("APPROVAL_PENDING", "APPROVED"):
        return "pending"
    if mine:  # cancelled, expired or suspended: the paid period stays, the renewal stops; a cheaper plan not yet paid is dropped
        drop = {"pro_next_plan": "", "pro_next_until": 0} if not u.get("pro_next_paid") else {}
        await db.users.update_one({"user_id": rec["user_id"]}, {"$set": {"pro_cancelled": True, "pp_synced": time.time(), "pro_status": "suspended" if st == "SUSPENDED" else "cancelled", **drop}})
    await db.payment_transactions.update_one({"_id": rec["_id"]}, {"$set": {"subscription_status": st, "updated_at": now_iso()}})
    return st.lower() if st else "unknown"


@api.post("/paypal/confirm")
async def paypal_confirm(body: PayPalConfirmIn, user: User):
    """Called when the buyer comes back from PayPal: nothing is granted until PayPal confirms it."""
    rec = await db.payment_transactions.find_one({"session_id": body.id, "provider": "paypal", "user_id": user["user_id"]})
    if not rec or rec["kind"] != body.kind:
        raise HTTPException(404, "Not found")
    if rec["payment_status"] == "paid" and body.kind == "order":
        return {"status": "paid", "amount": rec["amount"], "lookup_key": rec["lookup_key"]}
    try:
        if body.kind == "sub":
            status = await pp_sync_sub(body.id)
        else:
            order = await pp.call("GET", f"/v2/checkout/orders/{body.id}")
            unit = (order.get("purchase_units") or [{}])[0]
            if (unit.get("amount") or {}).get("value") not in rec["amounts"] or (unit.get("amount") or {}).get("currency_code") != "EUR":
                raise HTTPException(409, "amount_mismatch")
            if order.get("status") == "APPROVED":
                order = await pp.call("POST", f"/v2/checkout/orders/{body.id}/capture", {}, request_id=f"gv-capture-{body.id}")
            caps = ((order.get("purchase_units") or [{}])[0].get("payments") or {}).get("captures") or []
            cap = caps[0] if caps else {}
            if cap.get("status") == "COMPLETED":
                status = "paid" if await pp_grant_order(rec, cap) else "failed"
            elif cap.get("status") in ("DECLINED", "FAILED"):
                status = "failed"
            else:
                status = "pending" if order.get("status") in ("APPROVED", "COMPLETED", "PAYER_ACTION_REQUIRED") or cap else "cancelled"
            if status == "failed":
                await db.payment_transactions.update_one({"_id": rec["_id"], "payment_status": {"$ne": "paid"}}, {"$set": {"status": "failed", "payment_status": "failed", "updated_at": now_iso()}})
    except pp.PayPalError as exc:
        logger.error("paypal confirm failed: %s", exc)
        if exc.status == 422:
            return {"status": "failed"}
        raise HTTPException(502, "paypal_unavailable")
    u = await db.users.find_one({"user_id": user["user_id"]}) or {}
    queued = status == "paid" and FAM(u.get("pro_next_plan")) == FAM(rec["lookup_key"]) and (u.get("pro_until") or 0) > time.time()
    return {"status": status, "amount": rec["amount"], "lookup_key": rec["lookup_key"], "queued": queued, "starts": u.get("pro_until") if queued else 0}


async def pp_failed_email(rec: dict):
    from html import escape
    from emailer import EMAIL_FROM_NAME, send_email
    u = await db.users.find_one({"user_id": rec["user_id"]}) or {}
    if not u.get("email"):
        return
    html = (f'<div style="font-family:Georgia,serif;color:#222;padding:24px"><h2 style="color:#5b3a12">Il rinnovo del tuo piano Grimvault non è riuscito</h2>'
            f'<p>Ciao {escape(u.get("nickname") or u.get("name") or "")}, PayPal non è riuscito ad addebitare il rinnovo. Il piano resta attivo mentre PayPal riprova.</p>'
            f'<p><a href="{pp.manage_url()}" style="color:#b45309">Aggiorna il metodo di pagamento su PayPal</a></p>'
            f'<p style="font-size:12px;color:#888">Inviato da {escape(EMAIL_FROM_NAME)}. Non ti chiederemo mai password o dati della carta via email.</p></div>')
    with suppress(Exception):
        await send_email(to=[u["email"]], subject="Grimvault: rinnovo non riuscito", html=html, idempotency_key=f"pp-failed-{rec['session_id']}-{int(time.time() // 86400)}")


async def pp_refund(capture_id: str = "", sale_id: str = ""):
    """Full refund: the access given by that payment goes away; partial refunds are only recorded."""
    if capture_id:
        cap = await pp.call("GET", f"/v2/payments/captures/{capture_id}")
        rec = await db.payment_transactions.find_one({"capture_id": capture_id, "provider": "paypal"})
        if not rec:
            return
        full = cap.get("status") == "REFUNDED"
        await db.payment_transactions.update_one({"_id": rec["_id"]}, {"$set": {"status": "refunded" if full else "partially_refunded", "updated_at": now_iso()}})
        if not full or rec.get("refunded"):
            return
        if rec["lookup_key"] == PACK:
            await db.users.update_one({"user_id": rec["user_id"]}, {"$set": {"has_investigator_pack": False}})
            await db.payment_transactions.update_one({"_id": rec["_id"]}, {"$set": {"refunded": True}})
            return
        u = await db.users.find_one({"user_id": rec["user_id"]}) or {}
        days, now = PLANS[rec["lookup_key"]] * 86400, time.time()
        g = rec.get("grant") or {}
        field = "pro_next_until" if "pro_next_until" in g else "pro_until"
        end = g.get(field) or rec.get("granted_until") or 0
        unused = max(0, end - max(now, end - days))  # only the part of the refunded period not yet used
        if field == "pro_until" and rec.get("granted_until") and abs((u.get("pro_until") or 0) - rec["granted_until"]) < 5 and (rec.get("prev_until") or 0) > now:
            patch = {"pro_until": rec["prev_until"], "pro_plan": rec.get("prev_plan")}
        elif field == "pro_next_until" and FAM(u.get("pro_next_plan")) == FAM(rec["lookup_key"]):
            left = (u.get("pro_next_until") or 0) - unused
            # nothing of the booked cheaper plan left: the booking goes away, so it never blocks a new choice
            patch = {"pro_next_until": left} if left > (u.get("pro_until") or 0) else {"pro_next_plan": "", "pro_next_until": 0, "pro_next_paid": False}
        elif field == "pro_next_until" and FAM(u.get("pro_plan")) == FAM(rec["lookup_key"]) and unused:  # the booked plan already started
            patch = {"pro_until": max(now, (u.get("pro_until") or 0) - unused)}
        elif field == "pro_until" and FAM(u.get("pro_plan")) == FAM(rec["lookup_key"]) and unused:
            patch = {"pro_until": max(now, (u.get("pro_until") or 0) - unused)}
        else:  # period already used, or a plan already replaced: the current plan is not touched
            await db.payment_transactions.update_one({"_id": rec["_id"]}, {"$set": {"refunded": True}})
            return
        await db.users.update_one({"user_id": rec["user_id"]}, {"$set": patch})
        await db.payment_transactions.update_one({"_id": rec["_id"]}, {"$set": {"refunded": True}})  # marked only after the access change
        return
    sale = await pp.call("GET", f"/v1/payments/sale/{sale_id}")
    rec = await db.payment_transactions.find_one({"session_id": sale.get("billing_agreement_id"), "provider": "paypal"})
    if not rec:
        return
    full = sale.get("state") == "refunded"
    if not full or await db.paypal_refunds.find_one({"_id": f"{sale_id}:full"}):
        return  # partial refunds are only recorded by PayPal; a full one is applied once
    u = await db.users.find_one({"user_id": rec["user_id"]}) or {}
    paid_at = datetime.fromisoformat(str(sale.get("create_time") or "1970-01-01T00:00:00Z").replace("Z", "+00:00")).timestamp()
    unused = max(0, paid_at + PLANS[rec["lookup_key"]] * 86400 - time.time())  # a period already used up is not taken back
    if unused and u.get("paypal_subscription_id") == rec["session_id"]:
        await db.users.update_one({"user_id": rec["user_id"]}, {"$set": {"pro_until": max(time.time(), (u.get("pro_until") or 0) - unused)}})
    await db.paypal_refunds.update_one({"_id": f"{sale_id}:full"}, {"$setOnInsert": {"user_id": rec["user_id"], "at": now_iso()}}, upsert=True)


async def pp_handle(event: dict):
    kind, res = event.get("event_type", ""), event.get("resource") or {}
    if kind.startswith("BILLING.SUBSCRIPTION."):
        await pp_sync_sub(res.get("id", ""))
        if kind == "BILLING.SUBSCRIPTION.PAYMENT.FAILED":
            rec = await db.payment_transactions.find_one({"session_id": res.get("id"), "provider": "paypal"})
            u = rec and await db.users.find_one({"user_id": rec["user_id"]})
            if u and u.get("paypal_subscription_id") == res.get("id"):
                await db.users.update_one({"user_id": rec["user_id"]}, {"$set": {"pro_status": "past_due"}})
                await pp_failed_email(rec)
    elif kind == "PAYMENT.SALE.COMPLETED" and res.get("billing_agreement_id"):
        await pp_sync_sub(res["billing_agreement_id"])
    elif kind in ("PAYMENT.SALE.REFUNDED", "PAYMENT.SALE.REVERSED"):
        await pp_refund(sale_id=res.get("sale_id") or res.get("id", ""))
    elif kind in ("PAYMENT.CAPTURE.REFUNDED", "PAYMENT.CAPTURE.REVERSED"):
        up = next((x["href"] for x in res.get("links", []) if x.get("rel") == "up"), "")
        await pp_refund(capture_id=up.rstrip("/").rsplit("/", 1)[-1] if up else res.get("id", ""))
    elif kind.startswith("PAYMENT.CAPTURE."):
        order_id = ((res.get("supplementary_data") or {}).get("related_ids") or {}).get("order_id")
        rec = order_id and await db.payment_transactions.find_one({"session_id": order_id, "provider": "paypal"})
        if not rec:
            return
        if kind == "PAYMENT.CAPTURE.COMPLETED":
            await pp_grant_order(rec, await pp.call("GET", f"/v2/payments/captures/{res['id']}"))
        else:
            await db.payment_transactions.update_one({"_id": rec["_id"], "payment_status": {"$ne": "paid"}}, {"$set": {"status": "failed", "payment_status": "failed", "updated_at": now_iso()}})


@api.post("/paypal/webhook")
async def paypal_webhook(request: Request):
    raw = await request.body()
    url = f"https://{request.headers.get('host', '')}/api/paypal/webhook"
    hook = ((await pp_config()).get("webhooks") or {}).get(url.replace(".", "_"))
    try:
        ok = await pp.verify_webhook(request.headers, raw, hook or "")
    except pp.PayPalError as exc:
        logger.error("paypal webhook verification error: %s", exc)
        raise HTTPException(503, "verification_unavailable")
    if not ok:
        raise HTTPException(400, "Invalid signature")
    event = json.loads(raw)
    eid = str(event.get("id") or "")
    if not eid:
        raise HTTPException(400, "missing id")
    prev = await db.paypal_events.find_one_and_update({"_id": eid, "status": {"$ne": "done"}, "$or": [{"status": "failed"}, {"lock": {"$lt": time.time() - 120}}]},
                                                      {"$set": {"status": "processing", "lock": time.time()}})
    if not prev:
        try:
            await db.paypal_events.insert_one({"_id": eid, "type": event.get("event_type"), "status": "processing", "lock": time.time(), "at": now_iso()})
        except Exception:
            return {"status": "duplicate"}  # already done, or being handled right now
    try:
        await pp_handle(event)
    except Exception as exc:
        logger.error("paypal event %s failed: %s", eid, exc)
        await db.paypal_events.update_one({"_id": eid}, {"$set": {"status": "failed", "error": str(exc)[:300]}})
        raise HTTPException(500, "retry")
    await db.paypal_events.update_one({"_id": eid}, {"$set": {"status": "done", "done_at": now_iso()}})
    return {"status": "ok"}


async def pp_cancel_retry():
    """Replaced automatic renewals that PayPal could not cancel yet are retried every 30 minutes, without waiting for the user."""
    while True:
        await asyncio.sleep(1800)
        with suppress(Exception):
            async for u in db.users.find({"paypal_cancel_pending.0": {"$exists": True}}, {"user_id": 1, "paypal_cancel_pending": 1}):
                for old in u.get("paypal_cancel_pending") or []:
                    await pp_cancel_old(u["user_id"], old)


async def stop_stripe_renewals():
    """Existing Stripe subscriptions stop at the end of the paid period: nobody is charged by Stripe any more.
    Accounts that fail (Stripe unreachable) stay marked as not stopped and are retried every 6 hours."""
    while True:
        failed = 0
        async for u in db.users.find({"stripe_subscription_id": {"$nin": [None, ""]}, "stripe_stopped": {"$ne": True}}):
            try:
                await asyncio.to_thread(stripe.Subscription.modify, u["stripe_subscription_id"], cancel_at_period_end=True)
            except stripe.error.InvalidRequestError as exc:
                if getattr(exc, "code", "") != "resource_missing" and "canceled" not in str(exc).lower():
                    failed += 1
                    logger.warning("stripe renewal not stopped for %s: %s", u.get("user_id"), exc)
                    continue
            except stripe.error.StripeError as exc:
                failed += 1
                logger.warning("stripe renewal not stopped for %s: %s", u.get("user_id"), exc)
                continue
            await db.users.update_one({"_id": u["_id"]}, {"$set": {"stripe_stopped": True}})
            await db.users.update_one({"_id": u["_id"], **STRIPE_OWNED}, {"$set": {"pro_cancelled": True}})  # a PayPal renewal flag is never overwritten
        await db.paypal_config.update_one({"_id": f"stripe_stopped_{ENV}"}, {"$set": {"at": now_iso(), "failed": failed}}, upsert=True)
        await asyncio.sleep(6 * 3600)


app.include_router(api)
app.include_router(clerk_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


async def stripe_catalog():
    """Prices and coupons exist in every Stripe account the app runs on (idempotent)."""
    try:
        from setup_stripe import sync
        await asyncio.to_thread(sync)
    except Exception as exc:
        logger.error("Stripe catalog sync failed: %s", exc)


@app.on_event("startup")
async def startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    app.state.stripe_task = asyncio.create_task(stripe_catalog())
    app.state.stripe_stop = asyncio.create_task(stop_stripe_renewals())
    app.state.pp_retry = asyncio.create_task(pp_cancel_retry())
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
