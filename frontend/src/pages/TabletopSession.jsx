import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BookUser, BrickWall, ChevronLeft, ChevronRight, CloudFog, Eraser, Eye, Hand, MousePointer2, Pencil, RotateCcw, Ruler, Search, Shapes, Sparkles, UserPlus, Video, Volume2, VolumeX, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LangSwitch } from "@/App";
import { DiceStyle } from "@/components/DiceStyle";
import Board from "@/pages/Board";
import { TableManuals } from "@/components/ManualLibrary";
import { restTraits } from "@/components/Traits";

export const sideOf = (t) => t.side || (t.kind === "character" ? "ally" : "enemy");
import { Modal } from "@/components/common";
import { Waypoints } from "lucide-react";
import { replayRoll, roll3d } from "@/lib/dice3d";
import { usePickRolls } from "@/components/DicePicker";
import { VttCanvas } from "@/components/vtt/VttCanvas";
import { CallStrip, useCall } from "@/components/vtt/VttCall";
import { CastBar, CastPicker } from "@/components/vtt/VttCast";
import { AreaDamage, CharSheet, MonsterSheet, dmgKey, doubleDice, effectOf, resistFactor } from "@/components/vtt/MonsterSheet";
import { FX } from "@/components/vtt/VttFx";
import { derive, fmt, mod } from "@/lib/charcalc";
import { CONDITIONS } from "@/data/catalog";
import { DMG_TYPES, charResist } from "@/components/ResistChips";
import { AddTokenDialog, AudioPanel, ChatPanel, DicePanel, InitiativePanel, MapPanel, SelectionPanel, Swatches, makeMsg, spawnToken } from "@/components/vtt/VttPanels";
import { CodexDrawer } from "@/components/vtt/VttCodex";
import { PinEditor, PinInspect } from "@/components/vtt/VttPins";
import { DEFAULT_MAP } from "@/pages/Tabletop";
import { api, fileUrl, uid, useCamp, useDoc, useList } from "@/lib/api";
import { audioOn, enableAudio, localVolume, playEffect, playTrack, setAmbience, setLocalVolume, stopAll } from "@/lib/ambience";
import { attackMode, modeNote, spellRange, edgeCells, actsOf, addCond, condMeta, dropCond, rollSave, addWard, dropConc, holdsConc, isConc, wardOf, activeToken, castMessage, movedOf, tokenSpeed, turnKey, sightOf, isAlly, isMark, markedBy, hasMark, markDie } from "@/lib/cast";
import { useCompendium } from "@/lib/compendium";
import { useL } from "@/lib/i18n";
import { boardLabel, hasBoard } from "@/lib/atmo";

const nextTurn = (p) => (p.initiative.length ? (p.turn + 1 >= p.initiative.length ? { turn: 0, round: p.round + 1 } : { turn: p.turn + 1 }) : {});

export default function TabletopSession() {
  const { cid, sid } = useParams();
  const { L, N } = useL();
  const qc = useQueryClient();
  const { data, isError } = useDoc("sessions", sid);
  const [s, setS] = useState(null);
  const [saved, setSaved] = useState(true);
  const [tool, setTool] = useState("select");
  const [opts, setOpts] = useState({ color: "#f59e0b", width: 4, shape: "circle", size: 4, brush: 1, fogMode: "", fogLayer: "fog", wallKind: "wall" });
  const [codexOpen, setCodexOpen] = useState(false);
  const [pinEdit, setPinEdit] = useState(null), [pinView, setPinView] = useState(null);
  const openPin = (p) => {
    if (master) return setPinEdit((s.pins || []).find((q) => q.id === p.id) || p);
    return api.post(`/sessions/${sid}/pins/${p.id}/inspect`).then(setPinView, (e) => toast.error(e.response?.status === 403 ? L("Move your character within 3 m (2 squares) to inspect this clue.", "Avvicina il tuo personaggio entro 3 m (2 quadretti) per esaminare l'indizio.") : L("This clue is not available.", "Indizio non disponibile.")));
  };
  const [sideOpen, setSideOpen] = useState(() => localStorage.getItem("gv-vtt-side") !== "closed");
  const toggleSide = () => setSideOpen((o) => { localStorage.setItem("gv-vtt-side", o ? "closed" : "open"); return !o; });
  const [gm, setGm] = useState(true);
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState("initiative");
  const [adding, setAdding] = useState(false);
  const [handout, setHandout] = useState(null);
  const [pings, setPings] = useState([]);
  const [cast, setCast] = useState(null);
  const [picking, setPicking] = useState(false);
  const [aimPick, setAimPick] = useState(null);
  const [boardOpen, setBoardOpen] = useState(false);
  const onHitRef = useRef(null), koSeen = useRef({});
  const [areaJob, setAreaJob] = useState(null);
  const sheetSeen = useRef({}), tokSeen = useRef({});
  const [sound, setSound] = useState(audioOn());
  const [vol, setVol] = useState(localVolume());
  const rev = useRef(-1);
  const [online, setOnline] = useState([]);
  const latest = useRef(null), timer = useRef(null), seen = useRef(0), hold = useRef(0), castDone = useRef(false), seenPings = useRef(null), lastSfx = useRef(null);
  const { camp, me, gm: master } = useCamp(cid);
  const player = !!camp && !master;
  const { data: characters = [] } = useList(cid, "characters");
  const comp = useCompendium(cid);
  const call = useCall(sid);
  const [params, setParams] = useSearchParams();
  const [dismissed, setDismissed] = useState("");
  const mine = new Set(characters.filter((c) => c.owner_id === me?.user_id).map((c) => c.id));

  useEffect(() => { if (data && !latest.current) { const init = { ...data, inbox: {}, map: { ...DEFAULT_MAP, ...data.map } }; seen.current = data.inbox_seen || 0; latest.current = init; setS(init); } }, [data]);
  useEffect(() => { if (player) { setGm(false); setTool("select"); } }, [player]);
  const flush = useCallback(() => {
    clearTimeout(timer.current); timer.current = null;
    const body = latest.current;
    if (!master) return Promise.resolve();
    return api.put(`/sessions/${sid}`, body).then(() => { qc.setQueryData(["sessions", "doc", sid], body); setSaved(true); }).catch(() => toast.error("Save failed"));
  }, [sid, qc, master]);
  const update = useCallback((patch) => {
    if (!master) {
      const cur = latest.current, p = typeof patch === "function" ? patch(cur) : patch;
      const moved = p.tokens?.find((t) => { const o = cur.tokens.find((x) => x.id === t.id); return o && (o.x !== t.x || o.y !== t.y); });
      const msg = p.chat && p.chat.length > cur.chat.length ? p.chat[p.chat.length - 1] : null;
      const area = p.areas && p.areas.length > cur.areas.length ? p.areas[p.areas.length - 1] : null;
      if (!moved && !msg && !area) return;
      hold.current = Date.now() + 1500;
      const local = { ...cur, ...(moved ? { tokens: p.tokens, ...(p.moved ? { moved: p.moved } : {}) } : {}), ...(msg ? { chat: p.chat } : {}), ...(area ? { areas: p.areas } : {}) };
      latest.current = local; setS(local);
      if (moved) api.post(`/sessions/${sid}/move`, { token_id: moved.id, x: moved.x, y: moved.y }).catch((e) => { hold.current = 0; toast.error(e?.response?.status === 403 ? L("Move not allowed now", "Movimento non consentito ora") : "Move failed"); });
      if (msg) api.post(`/sessions/${sid}/chat`, { text: msg.text, roll: msg.roll }).catch(() => {});
      if (area) api.post(`/sessions/${sid}/area`, { id: area.id, shape: area.shape, size: area.size, color: area.color, label: area.label, rot: area.rot, x: area.x, y: area.y, ...(area.dmg ? { dmg: area.dmg } : {}) }).catch(() => {});
      return;
    }
    const next = { ...latest.current, ...(typeof patch === "function" ? patch(latest.current) : patch) };
    latest.current = next; setS(next); setSaved(false);
    clearTimeout(timer.current); timer.current = setTimeout(flush, 500);
  }, [flush, master, sid, L]);
  const showPing = useCallback((p) => { setPings((x) => [...x, p]); setTimeout(() => setPings((x) => x.filter((q) => q.id !== p.id)), 3000); }, []);
  useEffect(() => {
    if (!camp) return undefined;
    let busy = false;
    const iv = setInterval(async () => {
      if (busy || !latest.current) return;
      busy = true;
      const d = await api.get(`/sessions/${sid}/poll?rev=${rev.current}`).catch(() => null);
      busy = false;
      if (d?.online) setOnline((o) => (o.join() === d.online.join() ? o : d.online));
      if (!d || d.same || !latest.current) return;
      rev.current = d.rev;
      const incoming = d.pings || Object.values(d.inbox?.pings || {});
      if (!seenPings.current) seenPings.current = new Set(incoming.map((p) => p.id));
      incoming.forEach((p) => { if (!seenPings.current.has(p.id)) { seenPings.current.add(p.id); showPing(p); } });
      if (!master) { if (Date.now() > hold.current) { const next = { ...d, map: { ...DEFAULT_MAP, ...d.map } }; latest.current = next; setS(next); } return; }
      const fresh = (o) => Object.entries(o || {}).filter(([, v]) => v.ts > seen.current);
      const moves = fresh(d.inbox?.moves), chats = fresh(d.inbox?.chat).map(([, v]) => v).sort((a, b) => a.ts - b.ts), areas = fresh(d.inbox?.areas).map(([, v]) => v), wards = fresh(d.inbox?.wards).map(([, v]) => v), acts = fresh(d.inbox?.acts), hits = fresh(d.inbox?.hits).map(([, v]) => v).sort((a, b) => a.ts - b.ts);
      const end = d.inbox?.endturn?.key === turnKey(latest.current);
      const reacts = Object.entries(d.inbox?.reacted || {}).filter(([k, v]) => v === (latest.current.round || 0) && (latest.current.reacted || {})[k] !== v);
      if (!moves.length && !chats.length && !areas.length && !wards.length && !acts.length && !hits.length && !end && !reacts.length) return;
      seen.current = Math.max(seen.current, ...moves.map(([, v]) => v.ts), ...chats.map((v) => v.ts), ...areas.map((v) => v.ts), ...wards.map((v) => v.ts), ...acts.map(([, v]) => v.ts), ...hits.map((v) => v.ts));
      hits.forEach((h) => onHitRef.current?.([{ id: h.token_id, n: h.n, type: h.type, ko: h.ko }]));
      update((p) => {
        const key = turnKey(p), moved = p.moved?.key === key ? { ...p.moved } : { key };
        moves.forEach(([id, mv]) => { if (mv.key === key) moved[id] = Math.max(moved[id] || 0, mv.used || 0); });
        const done = actsOf(p), turnActs = { ...done }; acts.forEach(([kind, a]) => { if (a.key === key) turnActs[kind] = a.used; });
        return { inbox_seen: seen.current, moved, acts: turnActs, reacted: { ...(p.reacted || {}), ...Object.fromEntries(reacts) }, pin_rolls: d.pin_rolls || p.pin_rolls || {}, tokens: wards.reduce((ts, w) => addWard(ts, w.token_id, { id: w.id, spell: w.spell, by: w.by, types: w.types || [], conc: w.conc, until: w.until, ...(w.mark ? { mark: true } : {}) }), p.tokens.map((t) => { const mv = moves.find(([id]) => id === t.id); return mv ? { ...t, x: mv[1].x, y: mv[1].y } : t; })),
          chat: [...p.chat, ...chats.filter((c) => !p.chat.some((x) => x.id === c.id))].slice(-200),
          areas: [...p.areas, ...areas.filter((a) => !p.areas.some((x) => x.id === a.id)).map(({ ts, by, ...a }) => a)], ...(end ? nextTurn(p) : {}) };
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [camp, master, sid, update, showPing]);
  useEffect(() => {
    if (!master || !s || s.vision !== "explored" || !s.fog_enabled || !s.fog.length) return;
    const lit = sightOf(s, s.tokens.filter(isAlly)).seen;
    if (s.fog.some((c) => lit.has(c))) update((p) => ({ fog: p.fog.filter((c) => !lit.has(c)) }));
  }, [s, master, update]);
  useEffect(() => {
    const id = params.get("cast");
    if (!id || castDone.current || !s || !camp || !comp.spells.length) return;
    const spell = comp.spells.find((x) => x.id === id), ch = characters.find((c) => c.id === params.get("ch"));
    if (!spell || (params.get("ch") && !ch)) return;
    castDone.current = true;
    setCast({ spell, ch: ch || null, tokenId: s.tokens.find((t) => t.kind === "character" && t.ref === ch?.id)?.id || "", slot: params.get("slot") || "", pin: null });
    setParams({}, { replace: true });
  }, [params, s, camp, comp, characters, setParams]);
  const shownRolls = useRef(null);
  useEffect(() => {
    if (!s) return;
    if (!shownRolls.current) { shownRolls.current = new Set(s.chat.map((c) => c.id)); return; }
    s.chat.forEach((c) => { if (!shownRolls.current.has(c.id)) { shownRolls.current.add(c.id); if (c.roll) replayRoll(c.roll); } });
  }, [s]);
  const audio = s?.audio, tracks = s?.tracks;
  useEffect(() => {
    if (!audio && !tracks) return;
    const id = audio?.sfx?.id || "";
    if (lastSfx.current === null || !sound) lastSfx.current = id;
    if (!sound) return;
    setAmbience(audio?.amb || []);
    const t = (tracks || []).find((x) => x.id === audio?.track && x.kind === "file");
    playTrack(t ? fileUrl(t.url) : "");
    if (id && id !== lastSfx.current) playEffect(audio.sfx.k);
    lastSfx.current = id;
  }, [audio, tracks, sound]);
  useEffect(() => () => stopAll(), []);
  const selId = selected?.kind === "token" ? selected.id : "";
  useEffect(() => { if (selId && master && ["monster", "character"].includes(latest.current?.tokens.find((t) => t.id === selId)?.kind)) setTab("sheet"); }, [selId, master]);
  const tokensNow = s?.tokens;
  useEffect(() => {
    if (!master || !tokensNow) return;
    const pull = {};
    tokensNow.forEach((t) => {
      const ch = t.kind === "character" && characters.find((c) => c.id === t.ref);
      if (!ch) return;
      const sheet = ch.hp_current ?? t.hp;
      if (sheetSeen.current[ch.id] !== sheet) { sheetSeen.current[ch.id] = sheet; if (t.hp !== sheet) pull[t.id] = sheet; tokSeen.current[t.id] = sheet; return; }
      if (tokSeen.current[t.id] !== undefined && tokSeen.current[t.id] !== t.hp) {
        sheetSeen.current[ch.id] = t.hp;
        api.put(`/characters/${ch.id}`, { ...ch, hp_current: t.hp }).then(() => qc.invalidateQueries({ queryKey: ["characters"] }), () => {});
      }
      tokSeen.current[t.id] = t.hp;
    });
    if (Object.keys(pull).length) update((p) => ({ tokens: p.tokens.map((t) => (t.id in pull ? { ...t, hp: pull[t.id] } : t)) }));
  }, [tokensNow, characters, master, update, qc]);
  useEffect(() => () => { if (timer.current) flush(); qc.invalidateQueries({ queryKey: ["sessions", "list"] }); }, [flush, qc]);

  const turnNow = s ? turnKey(s) : "", lastTurn = useRef(null);
  useEffect(() => {
    const cur = latest.current;
    if (!master || !cur) return;
    const prev = lastTurn.current, fight = cur.initiative.length > 0;
    lastTurn.current = { key: turnKey(cur), active: fight ? activeToken(cur) : "" };
    if (!prev || prev.key === lastTurn.current.key) return;
    const nameOf = (c) => N(CONDITIONS.find((x) => x.id === c)?.n || [c, c]), lines = [], drop = [];
    const bonus = (t, ab) => { if (t.kind === "character") { const ch = characters.find((c) => c.id === t.ref); return ch ? derive(ch).saves.find((x) => x.k === ab)?.bonus || 0 : 0; } const m = comp.monsters.find((x) => x.key === t.ref); return m ? mod(m.abilities[["str", "dex", "con", "int", "wis", "cha"].indexOf(ab)]) : 0; };
    cur.tokens.forEach((t) => Object.entries(t.cond_meta || {}).forEach(([c, m]) => {
      if (!(t.conditions || []).some((x) => x === c || CONDITIONS.find((k) => k.id === c)?.n.includes(x))) return;
      if (m.until && (!fight || cur.round >= m.until)) { drop.push([t.id, c]); lines.push(`${t.name}: ${nameOf(c)} ${L("ends", "termina")}`); return; }
      if (m.ab && fight && t.id === prev.active) {
        const sv = rollSave(dropCond(t, c), m.ab, bonus(t, m.ab), m.dc || 10);
        lines.push(`${t.name}: ${L("end-of-turn save", "TS di fine turno")} ${L("DC", "CD")} ${m.dc || 10} → ${sv.auto ? L("auto-fail", "fallisce in automatico") : sv.d + sv.b} ${sv.ok ? `✓ ${nameOf(c)} ${L("ends", "termina")}` : `✗ ${L("still", "resta")} ${nameOf(c)}`}`);
        if (sv.ok) drop.push([t.id, c]);
      }
    }));
    if (lines.length) update((p) => ({ tokens: p.tokens.map((t) => drop.filter(([id]) => id === t.id).reduce((x, [, c]) => dropCond(x, c), t)), chat: [...p.chat, ...lines.map((x) => makeMsg("DM", x))].slice(-200) }));
  }, [master, turnNow]); // eslint-disable-line react-hooks/exhaustive-deps
  // Back on your feet from 0 HP: no Action on that turn (bonus action, reaction and movement only).
  const hpSeen = useRef({});
  useEffect(() => {
    const cur = latest.current;
    if (!master || !cur) return;
    const fight = cur.initiative.length > 0, act = fight ? activeToken(cur) : "", rose = [];
    cur.tokens.forEach((t) => { const was = hpSeen.current[t.id]; hpSeen.current[t.id] = t.hp; if (t.kind === "character" && t.hp_max > 0 && was !== undefined && was <= 0 && t.hp > 0) rose.push(t.id); });
    const start = cur.tokens.find((t) => t.id === act && t.no_action && t.hp > 0);
    if (!fight || (!rose.length && !start)) return;
    const now = rose.includes(act) || !!start, name = cur.tokens.find((t) => t.id === act)?.name;
    update((p) => ({ tokens: p.tokens.map((t) => (t.id === act ? { ...t, no_action: false } : rose.includes(t.id) ? { ...t, no_action: true } : t)),
      ...(now ? { acts: { ...actsOf(p), action: true }, chat: [...p.chat, makeMsg("DM", `${name}: ${L("just back up, no Action this turn (bonus action, reaction and movement only)", "si è appena rialzato, niente Azione in questo turno (solo azione bonus, reazione e movimento)")}`)].slice(-200) } : {}) }));
  }, [master, tokensNow, turnNow]); // eslint-disable-line react-hooks/exhaustive-deps
  const wardRound = s?.round, fightingNow = !!s?.initiative?.length;
  useEffect(() => {
    const cur = latest.current;
    if (!master || !cur) return;
    const over = (w) => w.until && (w.until <= cur.round || !cur.initiative.length);
    const ended = cur.tokens.flatMap((t) => (t.wards || []).filter(over).map((w) => `${t.name}: ${w.spell} ${L("ends", "termina")}`));
    if (ended.length) update((p) => ({ tokens: p.tokens.map((t) => (t.wards?.some(over) ? { ...t, wards: t.wards.filter((w) => !over(w)) } : t)), chat: [...p.chat, ...ended.map((x) => makeMsg("DM", x))].slice(-200) }));
  }, [master, wardRound, fightingNow]); // eslint-disable-line react-hooks/exhaustive-deps
  const selRef = selected?.kind === "token" ? s?.tokens.find((t) => t.id === selected.id)?.ref : "";
  const testChar = characters.find((c) => c.id === selRef && c.extra?.test && (master || mine.has(c.id)));
  usePickRolls("vtt", !!testChar);

  if (isError) return <p className="p-8 text-muted-foreground" data-testid="session-missing">{L("Scene not found.", "Scena non trovata.")}</p>;
  if (!s || !camp) return null;
  const shown = player ? s.handouts[0] && s.handouts[0].id !== dismissed && s.handouts[0] : handout;
  const closeHandout = () => { if (player) setDismissed(s.handouts[0]?.id || ""); else { setHandout(null); update({ shown_handout: "" }); } };
  const tools = [["select", MousePointer2, L("Select & move", "Seleziona e sposta")], ["pan", Hand, L("Pan", "Sposta la vista")], ["measure", Ruler, L("Measure", "Misura")], ["draw", Pencil, L("Draw", "Disegna")], ["erase", Eraser, L("Erase drawing", "Cancella disegno")], ["area", Shapes, L("Spell area", "Area incantesimo")], ["fog", CloudFog, L("Lighting & fog", "Luce e nebbia")], ["wall", BrickWall, L("Walls & doors", "Muri e porte")], ["pin", Search, L("Place clue pin", "Piazza pin indizio")]].filter(([k]) => master || ["select", "pan", "measure"].includes(k)).filter(([k]) => !["fog", "wall"].includes(k) || camp?.tier !== "free");
  const tabs = [["initiative", L("Initiative", "Iniziativa")], ["dice", L("Dice", "Dadi")], ["chat", "Chat"], ["sheet", L("Sheet", "Scheda")], ["audio", "Audio"], ["map", L("Map", "Mappa")], ["manuals", L("Manuals", "Manuali")]].filter(([k]) => master || !["audio", "map"].includes(k));
  const selTok = selected?.kind === "token" ? s.tokens.find((t) => t.id === selected.id) : null;
  const g = s.map.grid, fighting = s.initiative.length > 0, active = fighting ? activeToken(s) : "", turns = s.turn_mode && fighting;
  const activeTok = s.tokens.find((t) => t.id === active);
  const ownsActive = !!activeTok && activeTok.kind === "character" && mine.has(activeTok.ref);
  const casters = master ? s.tokens : s.tokens.filter((t) => t.kind === "character" && mine.has(t.ref));
  const toggleSound = async () => { if (sound) { stopAll(); setSound(false); } else setSound(await enableAudio()); };
  const onPing = (x, y) => { const id = uid(); seenPings.current?.add(id); showPing({ id, x, y, who: "" }); api.post(`/sessions/${sid}/ping`, { id, x, y }).catch(() => {}); };
  const moveCheck = (t, nx, ny) => {
    if (!turns) return null;
    const used = movedOf(s, t.id) + Math.max(Math.abs(nx - t.x), Math.abs(ny - t.y)) / g, key = turnKey(s);
    if (player && t.id !== active) return L("It is not your turn", "Non è il tuo turno");
    if (player && used > tokenSpeed(t) + 1e-6) return L("Not enough movement left this turn", "Movimento insufficiente per questo turno");
    return t.id === active ? { moved: { ...(s.moved?.key === key ? s.moved : { key }), [t.id]: used } } : null;
  };
  const acts = actsOf(s), canAct = master || ownsActive;
  const setAct = (kind, used) => { if (!fighting || !canAct) return; if (master) update((p) => ({ acts: { ...actsOf(p), [kind]: used } })); else { const next = { ...latest.current, acts: { ...actsOf(latest.current), [kind]: used } }; hold.current = Date.now() + 2500; latest.current = next; setS(next); api.post(`/sessions/${sid}/act`, { kind, used }).catch(() => {}); } };
  // Attacks spend the Action (after `n` attacks with Extra Attack / Multiattack); with no Action left they spend the Bonus action.
  const markReact = (tokenId) => {
    if (master) return update((p) => ({ reacted: { ...(p.reacted || {}), [tokenId]: p.round || 0 } }));
    const next = { ...latest.current, reacted: { ...(latest.current.reacted || {}), [tokenId]: latest.current.round || 0 } };
    hold.current = Date.now() + 2500; latest.current = next; setS(next);
    return api.post(`/sessions/${sid}/react`, { token_id: tokenId }).catch(() => toast.error(L("Reaction already used this round", "Reazione già usata in questo round"), { id: "turn" }));
  };
  const onAct = (tokenId, kind, n = 1) => {
    if (kind === "reaction" && fighting) markReact(tokenId);
    if (tokenId !== active || !fighting) return;
    if (kind === "action" && n > 1) { const done = (actsOf(latest.current).attacks || 0) + 1; setAct("attacks", done); if (done >= n) setAct("action", true); } else setAct(kind, true);
  };
  const ACT_IT = { action: "l'Azione", bonus: "l'Azione bonus", reaction: "la Reazione" };
  const turnCheck = (tokenId, want) => {
    const a = actsOf(latest.current), on = fighting && tokenId === active, no = (msg) => { toast.error(msg, { id: "turn", description: L("The master can restore it by clicking the chip in the turn bar.", "Il master può ripristinarla cliccando l'etichetta nella barra del turno.") }); return null; };
    const tk = latest.current.tokens.find((t) => t.id === tokenId);
    if (tk?.kind === "character" && tk.hp_max > 0 && tk.hp <= 0) { toast.error(L("At 0 HP you can only roll death saves", "A 0 PF puoi solo tirare i tiri salvezza contro morte"), { id: "turn" }); return null; }
    if (want === "reaction" && fighting && (latest.current.reacted || {})[tokenId] === (latest.current.round || 0)) return no(L("Reaction already used this round: it comes back at the next round", "Reazione già usata in questo round: torna al prossimo round"));
    if (want === "attack") return !on || !a.action ? "action" : !a.bonus ? "bonus" : no(L("No Action or Bonus action left this turn", "Non hai più né Azione né Azione bonus in questo turno"));
    return on && a[want] ? no(L(`You already used ${want} this turn`, `Hai già usato ${ACT_IT[want]} in questo turno`)) : want;
  };
  const endTurn = () => (master ? update(nextTurn) : api.post(`/sessions/${sid}/endturn`).then(() => toast.success(L("Turn ended", "Turno terminato")), () => toast.error(L("It is not your turn", "Non è il tuo turno"))));
  const confirmCast = async (geo, slot, law) => {
    const { spell, ch } = cast, kind = /bonus/i.test(spell.cast || "") ? "bonus" : /react|reazion/i.test(spell.cast || "") ? "reaction" : "action";
    const myTurn = fighting && cast.tokenId === active, slotSpell = !spell.monster && spell.level > 0;
    if (turnCheck(cast.tokenId, kind) === null) return undefined;
    if (myTurn && slotSpell && actsOf(latest.current).spell) return toast.error(L("You already cast a spell with a slot this turn: only cantrips now", "Hai già lanciato un incantesimo con slot in questo turno: ora solo trucchetti"), { id: "turn" });
    // Spell attacks: the target is clicked on the map, inside the range of the spell.
    const sp = ch ? derive(ch).spell : null, casterTok = s.tokens.find((t) => t.id === cast.tokenId);
    const isAtk = !spell.monster && !geo.area && !!sp && !!casterTok && /spell attack|attacco con incantesimo/i.test([].concat(spell.desc).join(" "));
    let tgt = null, markTgt = null;
    if (isMark(spell)) {
      if (!casterTok) return toast.error(L("Put the caster's token on the map first", "Metti prima sulla mappa il segnalino di chi lancia"));
      const r = spellRange(spell) || 18, got = await pickTarget({ tokenId: cast.tokenId, name: N(spell.n), norm: r, long: r });
      if (!got?.token) return undefined;
      markTgt = got.token;
    }
    const pre = effectOf([].concat(spell.desc).join(" ")), single = !isAtk && !geo.area && !spell.monster && ((pre.dice && (FX[dmgKey(pre.type)] || /regains?|recupera|riacquista/i.test([].concat(spell.desc).map((x) => N(x)).join(" ")))) || /(\d+)\s*(?:hit points|punti ferita|pf)\s*(?:or fewer|or less|o meno|o inferiori)/i.test([].concat(spell.desc).map((x) => N(x)).join(" ")));
    if (isAtk || single) { const r = spellRange(spell), cells = r > 0 ? r : 1; const got = await pickTarget({ tokenId: cast.tokenId, name: N(spell.n), norm: cells, long: cells }); if (got === undefined) return undefined; tgt = got?.token || null; if (single && !tgt) return toast.error(L("Choose a target on the map: no slot was spent", "Scegli un bersaglio sulla mappa: nessuno slot consumato"), { id: "turn" }); }
    onAct(cast.tokenId, kind);
    if (myTurn && slotSpell) setAct("spell", true);
    const who = ch?.name || s.tokens.find((t) => t.id === cast.tokenId)?.name || me?.name || "DM";
    if (slot && ch) {
      const used = ch.extra?.slots_used || {};
      const ok = await api.put(`/characters/${ch.id}`, { ...ch, extra: slot === "free" ? { ...ch.extra, hm_used: (ch.extra?.hm_used || 0) + 1 } : { ...ch.extra, slots_used: { ...used, [slot]: (used[slot] || 0) + 1 } } }).then(() => true, () => false);
      if (!ok) return toast.error(L("Could not spend the slot", "Impossibile consumare lo slot"));
      qc.invalidateQueries({ queryKey: ["characters"] });
    }
    if (law.illegal) toast.warning(L("Illegal casting", "Lancio illegale"), { description: law.tag });
    const ward = markTgt ? { types: [], conc: true, mark: true } : wardOf(spell), wTypes = ward ? ward.types || [cast.wardType || ward.pick[0]] : [], wId = markTgt?.id || cast.wardTarget || cast.tokenId;
    const wTok = ward && s.tokens.find((t) => t.id === wId), IT = Object.fromEntries(DMG_TYPES);
    const wNote = markTgt ? ` → ${markTgt.name} ${L("is marked", "è marchiato")}` : wTok ? ` · ${wTok.name}: ${L("resistance to", "resistenza a")} ${wTypes.length > 5 ? L("all damage", "tutti i danni") : wTypes.map((k) => L(k, IT[k].toLowerCase())).join(", ")}` : "";
    const wd = wTok ? { id: uid(), spell: N(spell.n), by: cast.tokenId || "", types: wTypes, conc: !!ward.conc, until: ward.rounds && s.initiative.length ? s.round + ward.rounds : null, ...(ward.mark ? { mark: true } : {}) } : null;
    const conc = isConc(spell) && cast.tokenId, broke = conc && holdsConc(s.tokens, cast.tokenId);
    if (wTok && !master) api.post(`/sessions/${sid}/ward`, { id: wd.id, token_id: wId, spell: wd.spell, by: wd.by, types: wTypes, conc: wd.conc, mark: !!ward.mark, rounds: ward.rounds || null }).catch(() => toast.error(L("Could not apply the resistance", "Resistenza non applicata")));
    const text = (spell.monster ? `${who} ${L("uses", "usa")} ${N(spell.n)}` : castMessage(who, spell, slot === "free" ? "" : slot, law, L, N) + (slot === "free" ? ` (${L("free use", "uso gratuito")})` : "")) + wNote + (master && broke ? ` · ${L("previous concentration ends", "la concentrazione precedente termina")}` : "");
    const fx = effectOf([].concat(spell.desc).join(" "));
    const descTxt = [].concat(spell.desc).map((x) => N(x)).join(" "), above = Math.max(0, (Number(slot) || spell.level || 0) - (spell.level || 0));
    const up = descTxt.match(/(\d+)d(\d+)\s*(?:for each|per ogni)[^.]{0,25}(?:level|livello)/i);
    const scale = (dice) => { const m = (dice || "").match(/^(\d+)d(\d+)(.*)$/); return m && up && above && up[2] === m[2] ? `${Number(m[1]) + Number(up[1]) * above}d${m[2]}${m[3]}` : dice; };
    const area = geo.area ? { id: uid(), ...geo.area, color: opts.color, label: N(spell.n), ...(fx.dice && FX[dmgKey(fx.type)] ? { dmg: dmgKey(fx.type) } : {}) } : null;
    update((p) => ({ chat: [...p.chat, makeMsg(master ? "DM" : me?.name || "", text)].slice(-200), ...(area ? { areas: [...p.areas, area] } : {}), ...(master && (wd || conc) ? { tokens: wd ? addWard(conc ? dropConc(p.tokens, cast.tokenId) : p.tokens, wId, wd) : dropConc(p.tokens, cast.tokenId) } : {}) }));
    setCast(null);
    if (isAtk) {
      const say = (label, r) => update((p) => ({ chat: [...p.chat, makeMsg(`${who} · ${label}`, "", r)].slice(-200) }));
      const m = attackMode(casterTok, tgt, g, "normal"), r = await roll3d(`1d20${fmt(sp.atk)}`, m.mode);
      if (!r) return undefined;
      const ac = tgt ? acOf(tgt) : null, hit = r.crit || (!r.fumble && (ac == null || r.total >= ac));
      const verdict = r.crit ? L("CRITICAL HIT!", "COLPO CRITICO!") : r.fumble ? L("critical miss", "fallimento critico") : ac == null ? "" : hit ? L("hit", "colpito") : L("miss", "mancato");
      say(`${N(spell.n)} · ${L("spell attack", "attacco con incantesimo")}${tgt ? ` → ${tgt.name}${ac != null ? ` (${L("AC", "CA")} ${ac})` : ""}` : ""}${verdict ? ` · ${verdict}` : ""}${modeNote(m, L, N)}`, r);
      if (!hit || !fx.dice) return undefined;
      const d = await roll3d(r.crit ? doubleDice(scale(fx.dice)) : scale(fx.dice));
      if (!d) return undefined;
      say(`${N(spell.n)} · ${L("damage", "danni")} ${fx.type}${r.crit ? ` · ${L("critical, dice doubled", "critico, dadi raddoppiati")}` : ""}`, d);
      if (tgt && hasMark(latest.current.tokens.find((t) => t.id === tgt.id), cast.tokenId)) {
        const die = markDie(rangerLv(ch)), x = await roll3d(r.crit ? doubleDice(die) : die);
        if (x) { say(`${L("Hunter's Mark", "Marchio del Cacciatore")} · ${L("force damage", "danni da forza")}`, x); if (master) onHit([{ id: tgt.id, n: x.total, type: "force", ko: 0 }]); else sendHit(cast.tokenId, tgt.id, { n: x.total, type: "force", ko: 0 }); }
      }
      if (tgt) { const ko = r.crit ? 2 : 1; if (master) onHit([{ id: tgt.id, n: d.total, type: fx.type, ko }]); else sendHit(cast.tokenId, tgt.id, { n: d.total, type: fx.type, ko }); }
      return undefined;
    }
    // Spells that hit one target without an attack roll: automatic damage (Magic Missile), "dies under N HP" (Power Word Kill), or a target's save.
    const kill = descTxt.match(/(\d+)\s*(?:hit points|punti ferita|pf)\s*(?:or fewer|or less|o meno|o inferiori)/i);
    if (tgt && (fx.dice || kill) && !(master && area)) {
      const tell = (label, r) => update((p) => ({ chat: [...p.chat, makeMsg(`${who} · ${label}`, "", r)].slice(-200) }));
      const apply = (n, type) => (master ? onHit([{ id: tgt.id, n, type, ko: 0 }]) : n < 0 ? undefined : sendHit(cast.tokenId, tgt.id, { n, type, ko: 0 }));
      if (kill && tgt.hp != null && tgt.hp <= Number(kill[1])) { tell(`${N(spell.n)} → ${tgt.name} · ${L("drops dead", "muore all'istante")}`); apply(tgt.hp + (tgt.hp_max || 0), ""); return undefined; }
      const heal = /regains?|recupera|riacquista/i.test(descTxt);
      if (!fx.dice || (!heal && !FX[dmgKey(fx.type)])) { if (kill) tell(`${N(spell.n)} → ${tgt.name} · ${L("no effect: too many hit points", "nessun effetto: troppi punti ferita")}`); return undefined; }
      const hm = heal && ch && sp && /spellcasting (?:ability )?modifier|caratteristica da incantatore/i.test(descTxt) ? derive(ch).mods[sp.abil] || 0 : 0;
      if (heal) { const hd = await roll3d(`${scale(fx.dice)}${hm ? fmt(hm) : ""}`); if (hd) { tell(`${N(spell.n)} → ${tgt.name} · ${L("healing", "cura")}`, hd); apply(-hd.total, ""); } return undefined; }
      let half = false;
      if (fx.ability) {
        const dc = fx.dc || (ch ? derive(ch).spell?.dc : 0) || 10, sv = await roll3d(`1d20${fmt(saveBonus(tgt, fx.ability))}`);
        if (!sv) return undefined;
        const ok = sv.total >= dc;
        tell(`${tgt.name} · ${L("save", "tiro salvezza")} ${fx.ability.toUpperCase()} ${L("DC", "CD")} ${dc} · ${ok ? L("success", "riuscito") : L("failure", "fallito")}`, sv);
        if (ok && !/half (?:as much )?(?:the )?damage|met[aà] (?:dei |di quei )?danni|danni dimezzati/i.test(descTxt)) return undefined;
        half = ok;
      }
      const darts = /three (?:glowing )?darts|tre dardi/i.test(descTxt) ? 3 + above : 0, dm = fx.dice.match(/^(\d+)d(\d+)(?:([+-])(\d+))?$/);
      const dice = darts && dm ? `${Number(dm[1]) * darts}d${dm[2]}${dm[4] ? `${dm[3]}${Number(dm[4]) * darts}` : ""}` : scale(fx.dice);
      const d = await roll3d(dice);
      if (!d) return undefined;
      const n = half ? Math.floor(d.total / 2) : d.total;
      tell(`${N(spell.n)} → ${tgt.name} · ${L("damage", "danni")} ${fx.type || ""}${half ? ` · ${L("halved", "dimezzati")}` : ""}`, { ...d, total: n });
      apply(n, fx.type);
      return undefined;
    }
    if ((area && fx.dice) || (master && fx.ability && fx.cond)) setAreaJob({ area, range: area ? 0 : spellRange(spell) || 0, name: N(spell.n), casterId: cast.tokenId, fx: { ...fx, dice: scale(fx.dice), dc: fx.dc || (ch ? derive(ch).spell?.dc : 0) || 10 } });
    else if (!spell.monster && !wd && !markTgt && !area && descTxt) {
      update((p) => ({ chat: [...p.chat, makeMsg(`${who} · ${N(spell.n)}`, `${L("Effect to apply by the table", "Effetto da applicare al tavolo")}: ${descTxt.slice(0, 400)}`)].slice(-200) }));
      toast.info(L("This spell's effect is applied by hand", "L'effetto di questo incantesimo si applica a mano"), { description: descTxt.slice(0, 160) });
    }
    setCast(null);
    return undefined;
  };
  const saveBonus = (t, ab) => {
    if (t.kind === "character") { const ch = characters.find((c) => c.id === t.ref); return ch ? derive(ch).saves.find((x) => x.k === ab)?.bonus || 0 : 0; }
    const m = comp.monsters.find((x) => x.key === t.ref);
    return m ? mod(m.abilities[["str", "dex", "con", "int", "wis", "cha"].indexOf(ab)]) : 0;
  };
  const onCond = ({ id, ability, dc, cond, name, rounds, repeat }) => update((p) => {
    const t = p.tokens.find((x) => x.id === id), cn = CONDITIONS.find((c) => c.id === cond);
    if (!t || !cn) return {};
    const b = ability ? saveBonus(t, ability) : 0, sv = ability ? rollSave(t, ability, b, dc || 10) : { ok: false }, ok = sv.ok;
    const text = `${name} · ${t.name}: ${ability ? `${L("save", "TS")} ${L("DC", "CD")} ${dc || 10} → ${sv.auto ? L("auto-fail", "fallisce in automatico") : sv.d + b}${sv.dis ? ` (${L("disadv.", "svant.")})` : ""} ${ok ? "✓" : "✗"} ` : ""}${ok ? L("no effect", "nessun effetto") : N(cn.n)}`;
    return { chat: [...p.chat, makeMsg("DM", text)].slice(-200), ...(ok ? {} : { tokens: p.tokens.map((x) => (x.id === id ? addCond(x, cond, condMeta(p, { ability, dc }, rounds || 0, !!repeat && !!ability)) : x)) }) };
  });
  const rangerLv = (c) => (c ? derive(c).parts.find((x) => x.id === "ranger")?.level || 0 : 0);
  // Moving the mark to a new creature (Bonus action, no slot) once the marked one is at 0 HP.
  const moveMark = async (by) => {
    const old = markedBy(s.tokens, by), w = old?.wards.find((x) => x.mark && x.by === by);
    if (!w || turnCheck(by, "bonus") === null) return;
    const got = await pickTarget({ tokenId: by, name: w.spell, norm: 18, long: 18 });
    if (!got?.token) return;
    onAct(by, "bonus");
    const wd = { id: uid(), spell: w.spell, by, types: [], conc: true, until: null, mark: true };
    if (!master) api.post(`/sessions/${sid}/ward`, { id: wd.id, token_id: got.token.id, spell: wd.spell, by, types: [], conc: true, mark: true }).catch(() => toast.error(L("Mark not moved", "Marchio non spostato")));
    update((p) => ({ chat: [...p.chat, makeMsg(master ? "DM" : me?.name || "", `${s.tokens.find((t) => t.id === by)?.name || ""}: ${w.spell} → ${got.token.name}`)].slice(-200), ...(master ? { tokens: addWard(p.tokens, got.token.id, wd) } : {}) }));
  };
  const acOf = (t) => { if (t.kind === "character") { const c = characters.find((x) => x.id === t.ref); return c ? derive(c).ac : null; } const m = t.kind === "monster" && comp.monsters.find((x) => x.key === t.ref), n = parseInt(m ? m.ac : t.ac, 10); return Number.isFinite(n) ? n : null; };
  const pickTarget = (o) => new Promise((resolve) => setAimPick((prev) => { prev?.resolve(undefined); return { ...o, resolve }; }));
  const endAim = (v) => { aimPick?.resolve(v); setAimPick(null); };
  const aimOk = (t) => { const a = s.tokens.find((x) => x.id === aimPick.tokenId); return !!a && edgeCells(a, t, g) <= aimPick.long - 0.5; };
  const onAimToken = (t) => { const a = s.tokens.find((x) => x.id === aimPick.tokenId); if (!a) return endAim(undefined); const dist = edgeCells(a, t, g); if (dist > aimPick.long - 0.5) return toast.error(L(`${t.name} is out of reach`, `${t.name} è fuori portata`), { id: "aim" }); return endAim({ token: t, far: dist > aimPick.norm - 0.5 }); };
  const sendHit = (by, token_id, h) => api.post(`/sessions/${sid}/hit`, { id: uid(), by, token_id, n: h.n, type: h.type || "", ...(h.ko != null ? { ko: h.ko } : {}) }).catch(() => toast.error(L("Damage not applied", "Danni non applicati")));
  // Damage on a character already at 0 HP: one death-save failure, two on a critical hit.
  const koFails = (list) => list.forEach((h) => {
    const t = latest.current.tokens.find((x) => x.id === h.id), ch = t?.kind === "character" && characters.find((c) => c.id === t.ref), add = h.ko ?? 1;
    if (!ch) return;
    if (t.hp > 0 || !t.hp_max) { delete koSeen.current[ch.id]; return; }
    if (h.n <= 0 || !add) return;
    const dz = ch.extra?.death || {}, f = Math.min(3, Math.max(dz.f || 0, koSeen.current[ch.id] || 0) + add);
    koSeen.current[ch.id] = f;
    api.put(`/characters/${ch.id}`, { ...ch, extra: { ...ch.extra, death: { s: f >= 3 ? 0 : Math.min(dz.s || 0, 2), f } } }).then(() => qc.invalidateQueries({ queryKey: ["characters"] }), () => {});
    update((p) => ({ chat: [...p.chat, makeMsg("DM", `${t.name}: ${L("hit while down", "colpito a terra")} → ${add} ${L(add > 1 ? "death-save failures" : "death-save failure", add > 1 ? "fallimenti ai TS contro morte" : "fallimento ai TS contro morte")} (${f}/3)${f >= 3 ? ` · ${L("dead", "morto")}` : ""}`)].slice(-200) }));
  });
  // In combat a downed character rolls one death save, on its own turn.
  const deathTurn = (tokenId) => (!fighting ? null : { block: tokenId !== active ? L("Death save: wait for your turn", "Tiro contro morte: aspetta il tuo turno") : acts.death ? L("Already rolled this turn", "Hai già tirato in questo turno") : "", done: () => setAct("death", true) });
  // Game clock (minutes). Stable characters come round with 1 HP when their hours have passed.
  const advance = (min) => {
    const lines = [];
    s.tokens.forEach((t) => {
      const ch = t.kind === "character" && characters.find((c) => c.id === t.ref), dz = ch?.extra?.death;
      if (!ch || t.hp > 0 || !dz || (dz.s || 0) < 3 || (dz.f || 0) >= 3) return;
      const left = (dz.left ?? (dz.h || 1) * 60) - min, up = left <= 0;
      if (up) lines.push(`${ch.name} ${L("comes round with 1 HP", "riprende conoscenza con 1 PF")}`);
      api.put(`/characters/${ch.id}`, { ...ch, ...(up ? { hp_current: 1 } : {}), extra: { ...ch.extra, death: up ? null : { ...dz, left } } }).then(() => qc.invalidateQueries({ queryKey: ["characters"] }), () => {});
    });
    update((p) => ({ clock: (p.clock ?? 480) + min, chat: [...p.chat, ...lines.map((x) => makeMsg("DM", x))].slice(-200) }));
  };
  // Rests from the table: the clock moves on and every character on the map rests.
  const rest = (long) => {
    if (!window.confirm(long ? L("Long rest for the whole party (8 hours)?", "Riposo lungo per tutto il gruppo (8 ore)?") : L("Short rest (1 hour)?", "Riposo breve (1 ora)?"))) return;
    if (long) s.tokens.forEach((t) => { const ch = t.kind === "character" && characters.find((c) => c.id === t.ref); if (ch) api.put(`/characters/${ch.id}`, { ...ch, hp_current: derive(ch).hp, hp_temp: 0, extra: { ...ch.extra, slots_used: {}, hd_used: 0, psi_used: 0, hm_used: 0, traits: restTraits(ch, derive(ch), true), res: {}, death: null } }).then(() => qc.invalidateQueries({ queryKey: ["characters"] }), () => {}); });
    advance(long ? 480 : 60);
    update((p) => ({ chat: [...p.chat, makeMsg("DM", long ? L("Long rest: 8 hours pass, hit points and resources restored.", "Riposo lungo: passano 8 ore, punti ferita e risorse ripristinati.") : L("Short rest: 1 hour passes. Spend hit dice from your sheet.", "Riposo breve: passa 1 ora. Spendete i dadi vita dalla scheda."))].slice(-200) }));
  };
  const clock = s.clock ?? 480, clockText = `${L("Day", "Giorno")} ${Math.floor(clock / 1440) + 1} · ${String(Math.floor((clock % 1440) / 60)).padStart(2, "0")}:${String(clock % 60).padStart(2, "0")}`;
  const stabilize = (t) => api.post(`/characters/${t.ref}/stabilize`).then(() => qc.invalidateQueries({ queryKey: ["characters"] }), () => toast.error(L("Could not stabilize", "Stabilizzazione non riuscita")));
  const downState = (t) => { const dz = characters.find((c) => c.id === t.ref)?.extra?.death || {}; return (dz.s || 0) >= 3 || (dz.f || 0) >= 3; };
  const onHit = (list) => { if (master) koFails(list); return applyHit(list); };
  const applyHit = (list) => update((p) => {
    const lines = [], broken = [], fxs = [];
    let tokens = p.tokens.map((t) => {
      const h = list.find((x) => x.id === t.id);
      if (!h) return t;
      const cr = t.kind === "character" ? charResist(characters.find((c) => c.id === t.ref)) : {};
      const f = h.n > 0 ? resistFactor(t.kind === "monster" ? comp.monsters.find((m) => m.key === t.ref) : null, h.type, { resist: [...(cr.resist || []), ...(t.resist || []), ...(t.wards || []).flatMap((w) => w.types)], immune: [...(cr.immune || []), ...(t.immune || [])] }) : 1, n = Math.floor(h.n * f);
      const hp = Math.max(0, Math.min(t.hp_max || t.hp - n, t.hp - n));
      fxs.push({ id: uid(), token_id: t.id, n, type: dmgKey(h.type) });
      lines.push(`${t.name}: ${n >= 0 ? `-${n}` : `+${-n}`} ${L("HP", "PF")}${sideOf(t) === "ally" ? ` (${hp}/${t.hp_max})` : ""}${f === 0 ? ` · ${L("immune to", "immune a")} ${h.type}` : f < 1 ? ` · ${L("resistant to", "resistente a")} ${h.type}` : ""}${hp === 0 ? ` · ${L("down!", "a terra!")}` : ""}`);
      const onlyMark = t.kind === "character" && rangerLv(characters.find((c) => c.id === t.ref)) >= 13 && !p.tokens.some((x) => x.wards?.some((w) => w.conc && w.by === t.id && !w.mark));
      if (n > 0 && holdsConc(p.tokens, t.id) && !(onlyMark && hp > 0)) {
        const dc = Math.max(10, Math.floor(n / 2)), d20 = 1 + Math.floor(Math.random() * 20), b = saveBonus(t, "con"), ok = hp > 0 && d20 + b >= dc;
        lines.push(`${t.name}: ${L("concentration", "concentrazione")} ${L("DC", "CD")} ${dc} → ${d20 + b} ${ok ? `✓ ${L("held", "mantenuta")}` : `✗ ${L("lost, the spell ends", "persa, l'incantesimo termina")}`}`);
        if (!ok) broken.push(t.id);
      }
      return { ...t, hp };
    });
    tokens = broken.reduce(dropConc, tokens);
    return { tokens, fx: [...(p.fx || []).slice(-12), ...fxs].slice(-60), chat: [...p.chat, ...lines.map((x) => makeMsg("DM", x))].slice(-200) };
  });
  onHitRef.current = onHit;
  const selCh = selTok?.kind === "character" ? characters.find((c) => c.id === selTok.ref) : null;

  return (
    <div className="flex h-full flex-col" data-testid="vtt-session">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b px-3">
        <Link to={`/c/${cid}/tabletop`} className="text-muted-foreground hover:text-amber-400" data-testid="vtt-back" aria-label="back"><ArrowLeft className="h-4 w-4" /></Link>
        <Input readOnly={player} className="h-8 w-56 border-transparent bg-transparent font-display text-amber-100 hover:border-input" value={s.name} onChange={(e) => e.target.value && update({ name: e.target.value })} data-testid="vtt-name" />
        <span className="flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs text-amber-200" data-testid="vtt-clock"><span data-testid="vtt-clock-text">{clockText}</span>
          {master && [[10, "+10m"], [60, "+1h"], [480, "+8h"]].map(([m, l]) => <button key={m} className="rounded px-1 text-[10px] text-muted-foreground hover:bg-accent hover:text-amber-300" title={L("Advance the game clock", "Fai avanzare l'orologio di gioco")} onClick={() => advance(m)} data-testid={`vtt-clock-${m}`}>{l}</button>)}
          {master && <><button className="rounded px-1 text-[10px] text-muted-foreground hover:bg-accent hover:text-amber-300" onClick={() => rest(false)} data-testid="vtt-rest-short">{L("Short rest", "Riposo breve")}</button><button className="rounded px-1 text-[10px] text-muted-foreground hover:bg-accent hover:text-amber-300" onClick={() => rest(true)} data-testid="vtt-rest-long">{L("Long rest", "Riposo lungo")}</button></>}</span>
        {camp && <span className="flex items-center gap-1.5" data-testid="vtt-online">{[{ user_id: camp.owner_id, name: camp.owner_name || "Master", gm: true }, ...(camp.members || [])].map((p) => { const on = online.includes(p.user_id); return (
          <span key={p.user_id} title={`${p.name}${p.gm ? " (master)" : ""}: ${on ? L("at the table", "al tavolo") : L("not connected", "non collegato")}`} className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] ${on ? "border-emerald-400/50 text-emerald-100" : "text-muted-foreground opacity-60"}`} data-testid={`vtt-online-${p.user_id}`} data-online={on}>
            <span className={`h-2 w-2 rounded-full ${on ? "bg-emerald-400" : "bg-slate-600"}`} />{(p.name || "?").split(" ")[0].slice(0, 12)}</span>); })}</span>}
        <span className="eyebrow" data-testid="vtt-save-state">{player ? L("Live", "Dal vivo") : saved ? L("Saved", "Salvato") : L("Saving…", "Salvataggio…")}</span>
        <div className="ml-auto flex items-center gap-2">
          {tool === "draw" && <><Swatches value={opts.color} onChange={(color) => setOpts({ ...opts, color })} testid="draw-colors" /><input type="range" min={2} max={14} value={opts.width} onChange={(e) => setOpts({ ...opts, width: Number(e.target.value) })} className="w-20 accent-amber-500" data-testid="draw-width" /></>}
          {tool === "area" && <><select className="sel h-8 w-28" value={opts.shape} onChange={(e) => setOpts({ ...opts, shape: e.target.value })} data-testid="area-shape">{[["circle", L("Sphere", "Sfera")], ["cone", L("Cone", "Cono")], ["square", L("Cube", "Cubo")], ["line", L("Line", "Linea")]].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <Input type="number" min={1} max={40} className="h-8 w-16" value={opts.size} onChange={(e) => setOpts({ ...opts, size: Math.max(1, Number(e.target.value) || 1) })} data-testid="area-size" title={L("Size in squares", "Dimensione in quadretti")} /><Swatches value={opts.color} onChange={(color) => setOpts({ ...opts, color })} /></>}
          {tool === "fog" && <>
            {!s.fog_enabled && <Button size="sm" onClick={() => update({ fog_enabled: true })} data-testid="fog-enable-inline">{L("Turn fog on", "Attiva la nebbia")}</Button>}
            <div className="flex overflow-hidden rounded-md border" data-testid="fog-layer">{[["fog", L("Unexplored", "Inesplorato"), "bg-zinc-950 text-slate-100", L("Solid black: paint to hide, erase to reveal by hand", "Nero pieno: dipingi per nascondere, cancella per rivelare a mano")], ["dark", L("Darkness", "Buio"), "bg-indigo-950 text-indigo-100", L("Darkness zone: seen only with a light source or darkvision", "Zona di buio: si vede solo con una fonte di luce o la scurovisione")], ["lit", L("Lit", "Illuminato"), "bg-amber-200 text-amber-950", L("Lit zone (gaslight, daylight): seen as soon as a token has line of sight", "Zona illuminata (lampioni, luce del giorno): si vede appena un segnalino ha la linea di vista")]].map(([k, l, on, tip]) => <button key={k} onClick={() => setOpts({ ...opts, fogLayer: k })} data-testid={`fog-layer-${k}`} data-on={opts.fogLayer === k} title={tip} className={`px-2.5 py-1 text-xs transition-colors ${opts.fogLayer === k ? `${on} ring-1 ring-inset ring-amber-400` : "text-muted-foreground hover:bg-accent"}`}>{l}</button>)}</div>
            {opts.fogLayer !== "lit" && <select className="sel h-8 w-32" value={opts.fogMode} onChange={(e) => setOpts({ ...opts, fogMode: e.target.value })} data-testid="fog-mode">{[["", L("Auto", "Automatico")], ["cover", L("Paint", "Dipingi")], ["reveal", L("Erase", "Cancella")]].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
            <select className="sel h-8 w-28" value={opts.brush} onChange={(e) => setOpts({ ...opts, brush: Number(e.target.value) })} data-testid="fog-brush" title={L("Brush", "Pennello")}>{[1, 3, 5, 9].map((n) => <option key={n} value={n}>{n}×{n}</option>)}</select>
            <Button size="sm" variant="outline" data-testid="fog-reset-explored" title={L("Cover the whole map again: players must explore it from scratch", "Ricopre tutta la mappa: i giocatori dovranno esplorarla da capo")} onClick={() => { if (window.confirm(L("Reset the explored fog? Every area goes back to unexplored.", "Azzerare l'esplorazione? Tutte le aree tornano inesplorate."))) update((p) => ({ fog_enabled: true, fog: Array.from({ length: p.map.cols * p.map.rows }, (_, i) => `${i % p.map.cols},${Math.floor(i / p.map.cols)}`) })); }}><RotateCcw className="mr-1 h-3.5 w-3.5" />{L("Reset explored", "Azzera esplorazione")}</Button></>}
          {tool === "wall" && <div className="flex overflow-hidden rounded-md border" data-testid="wall-kind">{[["wall", L("Wall", "Muro")], ["door", L("Door", "Porta")], ["erase", L("Erase", "Cancella")]].map(([k, l]) => <button key={k} onClick={() => setOpts({ ...opts, wallKind: k })} data-testid={`wall-kind-${k}`} className={`px-2.5 py-1 text-xs transition-colors ${opts.wallKind === k ? "bg-amber-500 text-slate-950" : "text-muted-foreground hover:bg-accent"}`}>{l}</button>)}<span className="hidden px-2 py-1 text-[11px] text-muted-foreground lg:inline">{L("Drag along grid lines · click a door square to open/close", "Trascina lungo le linee della griglia · clicca il quadratino di una porta per aprirla/chiuderla")}</span></div>}
          {master && <Button size="sm" variant={gm ? "secondary" : "default"} onClick={() => setGm(!gm)} data-testid="vtt-view-toggle"><Eye className="mr-1 h-4 w-4" />{gm ? L("GM view", "Vista Master") : L("Player view", "Vista giocatori")}</Button>}
          <Button size="sm" variant={call.on ? "default" : "outline"} onClick={() => (call.on ? call.leave() : camp?.pro === false ? toast.error(L("Webcam and microphone are part of the master's Pro plan.", "Webcam e microfono sono del piano Pro del master."), { action: master ? { label: L("See plans", "Vedi i piani"), onClick: () => window.location.assign("/plan") } : undefined }) : call.join())} data-testid="call-toggle" title={L("Webcam and microphone", "Webcam e microfono")}><Video className="mr-1 h-4 w-4" />{call.on ? L("In call", "In chiamata") : L("Call", "Chiamata")}</Button>
          <button onClick={toggleSound} data-testid="sound-toggle" title={sound ? L("Mute the scene sounds", "Silenzia i suoni della scena") : L("Turn the scene sounds on", "Attiva i suoni della scena")} className={`rounded-full border p-1.5 transition-colors hover:border-amber-500/50 ${sound ? "text-amber-300" : (audio?.amb?.length || audio?.track) ? "animate-pulse text-red-300" : "text-muted-foreground"}`}>{sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</button>
          {sound && <input type="range" min={0} max={1} step={0.05} value={vol} onChange={(e) => { const v = Number(e.target.value); setVol(v); setLocalVolume(v); }} className="w-16 accent-amber-500" data-testid="sound-volume" title={L("My volume", "Il mio volume")} />}
          <DiceStyle pro={!!me?.plus} /><LangSwitch />
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <div className="flex w-12 shrink-0 flex-col items-center gap-1 border-r py-2" data-testid="vtt-tools">
          {tools.map(([k, Icon, label]) => <button key={k} title={label} aria-label={label} onClick={() => setTool(k)} data-testid={`tool-${k}`} className={`rounded-md p-2 transition-colors ${tool === k ? "bg-amber-500 text-slate-950" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}><Icon className="h-4 w-4" /></button>)}
          <div className="my-1 h-px w-6 bg-border" />
          {hasBoard(camp) && <button title={boardLabel(camp, L)} aria-label="clue board" onClick={() => setBoardOpen(true)} data-testid="tool-board" className="rounded-md p-2 hover:bg-accent"><Waypoints className="h-4 w-4" /></button>}
          <button title={L("Cast a spell", "Lancia un incantesimo")} aria-label="cast spell" onClick={() => setPicking(true)} data-testid="tool-cast" className={`rounded-md p-2 hover:bg-accent ${cast ? "bg-amber-500 text-slate-950" : "text-violet-300"}`}><Sparkles className="h-4 w-4" /></button>
          {master && <button title={L("Codex Characters & NPCs", "Personaggi & PNG dal Codex")} aria-label="codex npcs" onClick={() => setCodexOpen(!codexOpen)} data-testid="tool-codex" className={`rounded-md p-2 hover:bg-accent ${codexOpen ? "bg-amber-500 text-slate-950" : "text-orange-300"}`}><BookUser className="h-4 w-4" /></button>}
          {master && <button title={L("Add token", "Aggiungi segnalino")} aria-label="add token" onClick={() => setAdding(true)} data-testid="tool-add-token" className="rounded-md p-2 text-amber-400 hover:bg-accent"><UserPlus className="h-4 w-4" /></button>}
        </div>
        <div className="relative min-w-0 flex-1">
          <VttCanvas showHp={() => true} downOf={(t) => { if (!t.hp_max || t.hp > 0) return ""; if (t.kind !== "character") return "dead"; const dz = characters.find((c) => c.id === t.ref)?.extra?.death || {}; return (dz.f || 0) >= 3 ? "dead" : "down"; }} artOf={(t) => (t.kind === "monster" ? comp.monsters.find((m) => m.key === t.ref)?.image : "")} charArt={(t) => (t.kind === "character" ? characters.find((c) => c.id === t.ref)?.portrait : "") || ""} s={s} update={update} tool={tool} opts={opts} gm={gm} selected={selected} setSelected={setSelected} pings={pings} onPing={onPing} active={active} moveCheck={moveCheck} aim={aimPick ? { ...aimPick, ok: aimOk } : null} onAimToken={onAimToken}
            cast={cast} onCastPoint={(pin) => setCast((c) => c && { ...c, pin })}
            canDrag={player ? (kind, item) => kind === "token" && item.kind === "character" && mine.has(item.ref) : null} onPlaced={() => {}} onDropToken={master ? (t, x, y) => spawnToken(s, update, t, [x, y]) : null} mine={mine} onPinPlace={master ? (x, y) => setPinEdit({ x, y }) : null} onPin={openPin} />
          {master && codexOpen && <CodexDrawer cid={cid} onPick={(t) => spawnToken(s, update, t)} onClose={() => setCodexOpen(false)} />}
          <button onClick={toggleSide} data-testid="vtt-side-toggle" aria-label={sideOpen ? "collapse panel" : "expand panel"} title={sideOpen ? L("Hide the side panel", "Nascondi il pannello laterale") : L("Show the side panel", "Mostra il pannello laterale")} className="absolute right-0 top-1/2 z-30 flex h-14 w-5 -translate-y-1/2 items-center justify-center rounded-l-md border border-r-0 bg-card/95 text-muted-foreground shadow-lg transition-colors hover:bg-amber-500 hover:text-slate-950">{sideOpen ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}</button>
          {aimPick && <div className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full border border-red-500/60 bg-background/95 px-4 py-2 text-sm shadow-xl" data-testid="aim-bar">
            <span><b className="text-red-300">{aimPick.name}</b>: {L("click the target on the map", "clicca il bersaglio sulla mappa")} <span className="text-xs text-muted-foreground">({L("reach", "portata")} {aimPick.norm * 1.5}{aimPick.long > aimPick.norm ? `/${aimPick.long * 1.5}` : ""} m)</span></span>
            <Button size="sm" variant="secondary" className="h-7" onClick={() => endAim(null)} data-testid="aim-none">{L("Roll without target", "Tira senza bersaglio")}</Button>
            <Button size="sm" variant="outline" className="h-7" onClick={() => endAim(undefined)} data-testid="aim-cancel">{L("Cancel", "Annulla")}</Button>
          </div>}
          {cast && !aimPick && <CastBar s={s} cast={cast} setCast={setCast} onConfirm={confirmCast} onChange={() => setPicking(true)} canSpend={!!cast.ch && (master || mine.has(cast.ch.id))} />}
          <CallStrip call={call} me={me?.name} />
          {master && !cast && <SelectionPanel s={s} update={update} selected={selected} setSelected={setSelected} />}
          {fighting && <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full border border-amber-400/50 bg-card/95 px-4 py-1.5 text-sm shadow-lg" data-testid="turn-banner">
            <span>{L("Turn", "Turno")}: <b className="text-amber-200" data-testid="turn-name">{activeTok?.name || "—"}</b></span>
            {turns && activeTok && <span className="font-mono text-xs text-muted-foreground" data-testid="turn-move">{L("Movement", "Movimento")} {(movedOf(s, active) * 1.5).toFixed(1)}/{(tokenSpeed(activeTok) * 1.5).toFixed(1)} m</span>}
            <span className="flex items-center gap-1" data-testid="turn-acts">{[["action", L("Action", "Azione")], ["bonus", L("Bonus action", "Azione bonus")], ["reaction", L("Reaction", "Reazione")]].map(([k, l]) => <button key={k} disabled={!canAct} onClick={() => { setAct(k, !acts[k]); if (k === "action" && acts[k]) { setAct("attacks", 0); setAct("spell", false); } }} data-testid={`turn-act-${k}`} data-used={acts[k] ? "yes" : "no"} title={acts[k] ? L("Used: click to restore", "Usata: clicca per ripristinarla") : L("Available: click to mark as used", "Disponibile: clicca per segnarla usata")} className={`rounded-full border px-2 py-0.5 text-xs transition-colors ${acts[k] ? "border-slate-700 text-slate-500 line-through" : "border-emerald-400/60 bg-emerald-500/10 text-emerald-200"}`}>{l}</button>)}</span>
            {(master || (turns && ownsActive)) && <Button size="sm" className="h-7" onClick={endTurn} data-testid="turn-end">{L("End turn", "Fine turno")}</Button>}
          </div>}
          <div className="pointer-events-none absolute left-3 top-3 rounded bg-card/80 px-2 py-1 text-[11px] text-muted-foreground">{L("Middle-click or double-click to ping: everyone sees it", "Clic con la rotellina o doppio clic per segnalare: lo vedono tutti")}</div>
        </div>
        <aside className={`flex w-80 shrink-0 flex-col border-l bg-card/60 ${sideOpen ? "" : "hidden"}`} data-testid="vtt-side">
          <div className="flex border-b" data-testid="vtt-tabs">{tabs.map(([k, l]) => <button key={k} onClick={() => setTab(k)} data-testid={`vtt-tab-${k}`} className={`flex-1 px-1 py-2.5 text-xs transition-colors ${tab === k ? "border-b-2 border-amber-500 text-amber-300" : "text-muted-foreground hover:text-foreground"}`}>{l}</button>)}</div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {tab === "initiative" && <InitiativePanel s={s} update={update} readOnly={player} playerOf={(tid) => { const t = s.tokens.find((x) => x.id === tid), c = t?.kind === "character" && characters.find((x) => x.id === t.ref); return !c ? "" : c.owner_id === camp.owner_id ? camp.owner_name || "" : camp.members?.find((m) => m.user_id === c.owner_id)?.name || ""; }} />}
            {tab === "dice" && <DicePanel update={update} />}
            {tab === "manuals" && <TableManuals cid={cid} />}
            {tab === "chat" && <ChatPanel s={s} update={update} />}
            {tab === "sheet" && selCh && (master || mine.has(selCh.id)) && <CharSheet deathTurn={deathTurn} moveMark={moveMark} stabilize={stabilize} downState={downState} turnCheck={turnCheck} pickTarget={pickTarget} sendHit={master ? null : sendHit} onAct={onAct} acOf={acOf} grid={g} onCond={onCond} onSave={(patch) => api.put(`/characters/${selCh.id}`, { ...selCh, ...patch }).then(() => qc.invalidateQueries({ queryKey: ["characters"] }), () => toast.error("Save failed"))} token={selTok} ch={selCh} spells={comp.spells} update={update} tokens={s.tokens} onHit={master ? onHit : null} who={master ? "" : me?.name}
              onCast={(spell) => setCast({ spell, tokenId: selTok.id, ch: selCh, slot: "", pin: null })} />}
            {tab === "sheet" && !(selCh && (master || mine.has(selCh.id))) && <MonsterSheet turnCheck={turnCheck} pickTarget={pickTarget} sendHit={master ? null : sendHit} onAct={onAct} acOf={acOf} grid={g} onHit={master ? onHit : null} onCond={onCond} tokens={s.tokens} onArea={(spell) => setCast({ spell, tokenId: selTok.id, ch: null, slot: "", pin: null })} token={selTok} monster={selTok?.kind === "monster" ? comp.monsters.find((m) => m.key === selTok.ref) : null} update={update} />}
            {tab === "audio" && <AudioPanel s={s} update={update} enable={async () => setSound(await enableAudio())} />}
            {tab === "map" && <MapPanel s={s} update={update} setHandout={(h) => { setHandout(h); update({ shown_handout: h.id }); }} />}
          </div>
        </aside>
      </div>
      {pinEdit && <PinEditor pin={pinEdit} ruleset={camp?.ruleset} chars={characters} rolls={s.pin_rolls?.[pinEdit.id]} onReset={(cid) => api.del(`/sessions/${sid}/pins/${pinEdit.id}/rolls/${cid}`).then(() => { update((p) => { const all = { ...(p.pin_rolls || {}) }; if (cid === "all") delete all[pinEdit.id]; else { const one = { ...(all[pinEdit.id] || {}) }; delete one[cid]; all[pinEdit.id] = one; } return { pin_rolls: all }; }); toast.success(L("Attempt removed: the character can roll again", "Tentativo cancellato: il personaggio può ritirare")); }, () => toast.error(L("Could not remove it", "Cancellazione non riuscita")))} onClose={() => setPinEdit(null)} onDelete={() => { update((p) => ({ pins: (p.pins || []).filter((q) => q.id !== pinEdit.id) })); setPinEdit(null); }} onSave={(pin) => { update((p) => ({ pins: (p.pins || []).some((q) => q.id === pin.id) ? p.pins.map((q) => (q.id === pin.id ? pin : q)) : [...(p.pins || []), pin] })); setPinEdit(null); }} />}
      {pinView && <PinInspect sid={sid} clue={pinView} chars={characters} board={hasBoard(camp)} onClose={() => setPinView(null)} />}
      <Modal open={boardOpen} onClose={() => setBoardOpen(false)} title={boardLabel(camp, L)} wide testid="vtt-board">
        {boardOpen && <Board embedded onShow={master ? (c) => { const h = { id: uid(), name: c.text, image: c.img }; update((p) => ({ handouts: [...p.handouts, h], shown_handout: h.id })); setHandout(h); setBoardOpen(false); } : null} />}
      </Modal>
      {areaJob && <AreaDamage s={s} job={areaJob} characters={characters} monsters={comp.monsters} onHit={master ? onHit : (list) => list.forEach((h) => sendHit(areaJob.casterId, h.id, h))} update={update} onClose={() => setAreaJob(null)} />}
      {master && <AddTokenDialog cid={cid} open={adding} onClose={() => setAdding(false)} s={s} update={update} />}
      {picking && <CastPicker open onClose={() => setPicking(false)} s={s} characters={characters} spells={comp.spells} casters={casters} fallback={player ? characters.find((c) => mine.has(c.id)) : null} tokenId={cast?.tokenId || (selected?.kind === "token" && casters.some((t) => t.id === selected.id) ? selected.id : "")}
        onPick={(spell, tokenId, ch) => { setCast({ spell, tokenId, ch: ch || null, slot: "", pin: null }); setPicking(false); }} />}
      {shown && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-8" onClick={closeHandout} data-testid="handout-overlay">
        <button className="absolute right-6 top-6 text-white" aria-label="close"><X className="h-6 w-6" /></button>
        <img src={fileUrl(shown.image)} alt={shown.name} className="max-h-full max-w-full rounded-lg border" />
      </div>}
    </div>
  );
}
