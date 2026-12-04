import asyncio
import logging
import os
import uuid
from contextlib import suppress
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Any, Literal

import requests
from bson import ObjectId
from bson.errors import InvalidId
from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI, File, HTTPException, UploadFile
from fastapi.responses import Response
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field
from pymongo import ASCENDING, IndexModel
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

SCOPED = ["entities", "characters", "sessions", "maps", "events", "homebrew"]
INDEXES: dict[str, list[IndexModel]] = {
    name: [IndexModel([("campaign_id", ASCENDING)], name="campaign_id")] for name in SCOPED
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


class Campaign(BaseDocument):
    name: Name
    description: str = ""
    setting: str = ""
    image: str = ""


class Scoped(BaseDocument):
    campaign_id: str = ""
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
    notes: str = ""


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


async def campaign_or_404(cid: str) -> dict:
    doc = await db.campaigns.find_one({"_id": oid(cid), **LIVE})
    if not doc:
        raise HTTPException(404, "Campaign not found")
    return doc


@api.get("/")
async def root():
    return {"ok": True}


@api.get("/campaigns")
async def list_campaigns():
    docs = await db.campaigns.find(LIVE).sort("_id", -1).to_list(500)
    return [Campaign.from_mongo(d).out() for d in docs]


@api.post("/campaigns")
async def create_campaign(body: Campaign):
    res = await db.campaigns.insert_one(body.to_mongo())
    body.id = str(res.inserted_id)
    return body.out()


@api.get("/campaigns/{cid}")
async def get_campaign(cid: str):
    return Campaign.from_mongo(await campaign_or_404(cid)).out()


@api.put("/campaigns/{cid}")
async def update_campaign(cid: str, body: Campaign):
    old = await campaign_or_404(cid)
    data = body.to_mongo()
    data["created_at"] = old.get("created_at", data["created_at"])
    await db.campaigns.replace_one({"_id": oid(cid)}, data)
    body.id = cid
    return body.out()


@api.delete("/campaigns/{cid}")
async def delete_campaign(cid: str):
    await campaign_or_404(cid)
    await db.campaigns.update_one({"_id": oid(cid)}, {"$set": {"is_deleted": True, "deleted_at": now_iso()}})
    return {"ok": True}


def register(name: str, Model: type[Scoped]) -> None:
    col = db[name]

    async def list_docs(cid: str):
        docs = await col.find({"campaign_id": cid, **LIVE}).sort("_id", 1).to_list(5000)
        return [Model.from_mongo(d).out() for d in docs]

    async def create_doc(cid: str, body: Model):  # type: ignore[valid-type]
        await campaign_or_404(cid)
        body.campaign_id = cid
        res = await col.insert_one(body.to_mongo())
        body.id = str(res.inserted_id)
        return body.out()

    async def get_doc(doc_id: str):
        doc = await col.find_one({"_id": oid(doc_id), **LIVE})
        if not doc:
            raise HTTPException(404, "Not found")
        return Model.from_mongo(doc).out()

    async def update_doc(doc_id: str, body: Model):  # type: ignore[valid-type]
        old = await col.find_one({"_id": oid(doc_id), **LIVE})
        if not old:
            raise HTTPException(404, "Not found")
        data = body.to_mongo()
        data["campaign_id"] = old["campaign_id"]
        data["created_at"] = old.get("created_at", data["created_at"])
        await col.replace_one({"_id": old["_id"]}, data)
        return Model.from_mongo({**data, "_id": old["_id"]}).out()

    async def delete_doc(doc_id: str):
        res = await col.update_one({"_id": oid(doc_id), **LIVE}, {"$set": {"is_deleted": True, "deleted_at": now_iso()}})
        if not res.matched_count:
            raise HTTPException(404, "Not found")
        return {"ok": True}

    api.add_api_route(f"/campaigns/{{cid}}/{name}", list_docs, methods=["GET"], name=f"list_{name}")
    api.add_api_route(f"/campaigns/{{cid}}/{name}", create_doc, methods=["POST"], name=f"create_{name}")
    api.add_api_route(f"/{name}/{{doc_id}}", get_doc, methods=["GET"], name=f"get_{name}")
    api.add_api_route(f"/{name}/{{doc_id}}", update_doc, methods=["PUT"], name=f"update_{name}")
    api.add_api_route(f"/{name}/{{doc_id}}", delete_doc, methods=["DELETE"], name=f"delete_{name}")


for _name, _model in MODELS.items():
    register(_name, _model)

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
async def upload_file(file: UploadFile = File(...)):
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
    doc = {"storage_path": result["path"], "original_filename": name, "content_type": ctype, "size": len(data), "is_deleted": False, "created_at": now_iso()}
    res = await db.files.insert_one(doc)
    fid = str(res.inserted_id)
    return {"id": fid, "url": f"/api/files/{fid}", "name": name, "content_type": ctype}


@api.get("/files/{fid}")
async def download_file(fid: str):
    record = await db.files.find_one({"_id": oid(fid), "is_deleted": False})
    if not record:
        raise HTTPException(404, "File not found")
    try:
        data = await asyncio.to_thread(get_object, record["storage_path"])
    except Exception as exc:
        logger.error("download failed: %s", exc)
        raise HTTPException(502, "Storage unavailable")
    return Response(content=data, media_type=record["content_type"], headers={"Cache-Control": "public, max-age=31536000, immutable"})


app.include_router(api)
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
