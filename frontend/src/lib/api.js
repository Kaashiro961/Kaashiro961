import { supabase } from "@/lib/supabase";

// Error shape kept close to the old axios errors: e.response.status / e.response.data.detail
const fail = (status, detail) => {
  const e = new Error(detail);
  e.response = { status, data: { detail } };
  throw e;
};

const live = (q) => ({ ...q, is_deleted: false });

async function listRows(table, cid, order = "created_at") {
  const { data, error } = await supabase.from(table).select("*").eq("campaign_id", cid).eq("is_deleted", false).order(order);
  if (error) throw error;
  return data;
}

async function insertRow(table, row) {
  const { data, error } = await supabase.from(table).insert(row).select().single();
  if (error) fail(400, error.message);
  return data;
}

async function updateRow(table, id, patch) {
  const { data, error } = await supabase.from(table).update(patch).eq("id", id).select().single();
  if (error) fail(400, error.message);
  return data;
}

// jsonb `data` maps the old free-form document fields (level, abilities, tokens...)
const toRow = (b) => {
  const { id, campaign_id, name, hidden, created_at, ...rest } = b;
  return { ...(campaign_id !== undefined ? { campaign_id } : {}), ...(name !== undefined ? { name } : {}), ...(hidden !== undefined ? { hidden } : {}), data: rest };
};
const fromRow = (r) => ({ id: r.id, campaign_id: r.campaign_id, owner_id: r.user_id, name: r.name, hidden: r.hidden, created_at: r.created_at, is_deleted: r.is_deleted, ...r.data });

const CONTENT = {
  characters: "characters",
  entities: "entities",
  maps: "maps",
  events: "timeline_events",
  sessions: "sessions",
  homebrew: "homebrew",
};

async function ensureProfile() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  await supabase.from("profiles").upsert({ id: user.id, email: user.email || "" }).select().single();
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  return { user_id: user.id, email: data?.email || user.email || "", name: data?.nickname || (user.email || "Player").split("@")[0], nickname: data?.nickname || "", tier: "pro", plus: true, pro: true, pro_forever: false, pro_until: 0, pro_cancelled: false, has_subscription: false, trial: false, trial_used: true, inv: true, inv_pack: false, pack_offer_days: 0 };
}

export const api = {
  get: async (p) => {
    if (p === "/me") return ensureProfile();
    if (p === "/campaigns") {
      const { data: { user } } = await supabase.auth.getUser();
      const owned = supabase.from("campaigns").select("*").eq("is_deleted", false).order("created_at", { ascending: false });
      const { data: own } = await owned.eq("owner_id", user.id);
      const { data: memberRows, error } = await supabase.from("campaign_members").select("campaign_id").eq("user_id", user.id);
      if (error) throw error;
      const ids = (memberRows || []).map((m) => m.campaign_id);
      const { data: joined } = ids.length ? await supabase.from("campaigns").select("*").in("id", ids).eq("is_deleted", false).order("created_at", { ascending: false }) : { data: [] };
      return [...(own || []), ...(joined || [])].map(campOut);
    }
    if (p.startsWith("/campaigns/") && p.endsWith("/rev")) return {};
    const m = p.match(/^\/campaigns\/([^/]+)\/(characters|entities|maps|events|sessions|homebrew)$/);
    if (m) return (await listRows(CONTENT[m[2]], m[1])).map(fromRow);
    if (p.startsWith("/my/homebrew")) {
      const { data: { user } } = await supabase.auth.getUser();
      const { data, error } = await supabase.from("personal_homebrew").select("*").eq("user_id", user.id).order("name");
      if (error) throw error;
      return (data || []).map((d) => ({ id: d.id, kind: d.kind, name: d.name, data: d.data }));
    }
    if (p.startsWith("/solo/")) {
      const sid = p.split("/")[2];
      const { data, error } = await supabase.from("solo_sessions").select("*").eq("id", sid).maybeSingle();
      if (error || !data) fail(404, "Not found");
      return soloOut(data, true);
    }
    if (p.match(/^\/campaigns\/[^/]+\/solo$/)) {
      const cid = p.split("/")[2];
      const { data: { user } } = await supabase.auth.getUser();
      const { data } = await supabase.from("solo_sessions").select("*").eq("campaign_id", cid).eq("user_id", user.id).order("created_at", { ascending: false }).limit(30);
      return { credits: { used: 0, limit: 999, left: 999, renews: "", month: "", tier: "pro" }, sessions: (data || []).map((s) => soloOut(s)), pro: true, board: true };
    }
    if (p.startsWith("/campaigns/") && p.endsWith("/board")) {
      const cid = p.split("/")[2];
      const { data } = await supabase.from("campaigns").select("board").eq("id", cid).maybeSingle();
      return data?.board || { cards: [], pos: {}, links: [] };
    }
    if (p.startsWith("/private/pack")) return null;
    if (p.startsWith("/ai/credits")) return { used: 0, limit: 0, left: 0, renews: "", month: "", tier: "free" };
    if (p.startsWith("/identikit/") || p.includes("/story-import") || p.includes("/manuals")) {
      // AI-backed endpoints are not available in this self-hosted build.
      fail(404, "Not available");
    }
    // Single document: /<table>/<id>
    const d = p.match(/^\/(characters|entities|maps|events|sessions|homebrew)\/([0-9a-f-]{36})$/);
    if (d) {
      const table = CONTENT[d[1]];
      const { data, error } = await supabase.from(table).select("*").eq("id", d[2]).maybeSingle();
      if (error || !data) fail(404, "Not found");
      return fromRow(data);
    }
    const camp = p.match(/^\/campaigns\/([0-9a-f-]{36})$/);
    if (camp) {
      const { data, error } = await supabase.from("campaigns").select("*").eq("id", camp[1]).maybeSingle();
      if (error || !data) fail(404, "Campaign not found");
      return { ...campOut(data), role: "master" };
    }
    return {};
  },
  post: async (p, b = {}) => {
    const m = p.match(/^\/campaigns\/([^/]+)\/(characters|entities|maps|events|sessions|homebrew)$/);
    if (m) {
      const row = await insertRow(CONTENT[m[2]], toRow({ ...b, campaign_id: m[1] }));
      return fromRow(row);
    }
    if (p === "/campaigns") {
      const row = await insertRow("campaigns", { name: b.name, description: b.description || "", setting: b.setting || "", image: b.image || "", ruleset: b.ruleset || "dnd2024", invite_code: crypto.randomUUID().slice(0, 16) });
      return campOut(row);
    }
    if (p === "/my/homebrew") {
      const row = await insertRow("personal_homebrew", { kind: b.kind, name: b.name, data: b.data || {} });
      return { id: row.id, kind: row.kind, name: row.name, data: row.data };
    }
    if (p.match(/^\/campaigns\/[^/]+\/solo$/)) {
      const cid = p.split("/")[2];
      const { data: { user } } = await supabase.auth.getUser();
      const row = await insertRow("solo_sessions", { campaign_id: cid, user_id: user.id, name: b.name, role: b.role || "", goal: b.goal || "", sheet: b.sheet || "", mods: b.mods || {}, scene: b.scene || "", lang: b.lang || "it", codex: "", messages: [] });
      return soloOut(row, true);
    }
    if (p.endsWith("/board")) {
      const cid = p.split("/")[2];
      await updateRow("campaigns", cid, { board: b });
      return b;
    }
    if (p.endsWith("/join")) {
      const code = p.split("/")[2];
      const { data: camp } = await supabase.from("campaigns").select("id").eq("invite_code", code).maybeSingle();
      if (!camp) fail(404, "Invite not valid");
      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from("campaign_members").upsert({ campaign_id: camp.id, user_id: user.id });
      return { id: camp.id };
    }
    fail(404, "Not available");
  },
  put: async (p, b = {}) => {
    const d = p.match(/^\/(characters|entities|maps|events|sessions|homebrew)\/([0-9a-f-]{36})$/);
    if (d) {
      const row = await updateRow(CONTENT[d[1]], d[2], toRow(b));
      return fromRow(row);
    }
    if (p.match(/^\/campaigns\/[0-9a-f-]{36}$/)) {
      const cid = p.split("/")[2];
      const row = await updateRow("campaigns", cid, { name: b.name, description: b.description || "", setting: b.setting || "", image: b.image || "", ruleset: b.ruleset, player_sections: b.player_sections });
      return { ...campOut(row), role: "master" };
    }
    if (p === "/me/nickname") {
      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from("profiles").update({ nickname: b.nickname }).eq("id", user.id);
      return { ...(await ensureProfile()), name: b.nickname, nickname: b.nickname };
    }
    if (p.startsWith("/my/homebrew/")) {
      const hid = p.split("/")[3];
      const { error } = await supabase.from("personal_homebrew").update({ kind: b.kind, name: b.name, data: b.data || {} }).eq("id", hid);
      if (error) fail(404, "Not found");
      return { id: hid, kind: b.kind, name: b.name, data: b.data || {} };
    }
    if (p.match(/^\/campaigns\/[^/]+\/solo$/) || p.startsWith("/solo/")) {
      const sid = p.split("/")[2];
      await updateRow("solo_sessions", sid, { messages: b.messages || [] });
      return b;
    }
    fail(404, "Not available");
  },
  del: async (p) => {
    const d = p.match(/^\/(characters|entities|maps|events|sessions|homebrew)\/([0-9a-f-]{36})$/);
    if (d) {
      const { error } = await supabase.from(CONTENT[d[1]]).update({ is_deleted: true }).eq("id", d[2]);
      if (error) fail(400, error.message);
      return { ok: true };
    }
    if (p.match(/^\/campaigns\/[0-9a-f-]{36}$/)) {
      await supabase.from("campaigns").update({ is_deleted: true }).eq("id", p.split("/")[2]);
      return { ok: true };
    }
    if (p.startsWith("/my/homebrew/")) {
      await supabase.from("personal_homebrew").delete().eq("id", p.split("/")[3]);
      return { ok: true };
    }
    if (p.startsWith("/solo/")) {
      await supabase.from("solo_sessions").delete().eq("id", p.split("/")[2]);
      return { ok: true };
    }
    if (p.includes("/members/")) {
      const [, cid, , uid] = p.split("/");
      await supabase.from("campaign_members").delete().eq("campaign_id", cid).eq("user_id", uid);
      return { ok: true };
    }
    fail(404, "Not available");
  },
  blob: async () => fail(404, "Not available"),
  postBlob: async () => fail(404, "Not available"),
  upload: async () => fail(404, "Not available"),
  uploadBig: async () => fail(404, "Not available"),
};

function campOut(c) {
  return { id: c.id, name: c.name, description: c.description || "", setting: c.setting || "", image: c.image || "", created_at: c.created_at, role: "master", player_sections: c.player_sections || ["characters", "tabletop"], owner_id: c.owner_id, owner_name: "", members: [], ruleset: c.ruleset || "dnd2024", books_off: c.books_off || [], books: c.ruleset === "investigator" ? ["investigator"] : ["srd"] };
}

function soloOut(s, full = false) {
  const out = { id: s.id, campaign_id: s.campaign_id, name: s.name, role: s.role || "", goal: s.goal || "", mods: s.mods || {}, created_at: s.created_at, turns: (s.messages || []).filter((m) => m.role === "user" && !m.hidden && !m.roll).length };
  if (full) { out.messages = (s.messages || []).filter((m) => !m.hidden).map((m) => { const o = { role: m.role, content: m.content }; if (m.roll) o.roll = m.roll; return o; }); out.scene = s.scene || ""; out.codex = s.codex || ""; }
  return out;
}

export const fileUrl = (u) => (u && u.startsWith("/api") ? u : u || "");
export const uid = () => Math.random().toString(36).slice(2, 10);

// Calls a deployed Supabase Edge Function with the signed-in user's access token.
export async function aiFn(fn, body) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) fail(401, "not signed in");
  const res = await fetch(`${process.env.VITE_SUPABASE_URL}/functions/v1/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) fail(res.status, data.detail || data.error || "failed");
  return data;
}

export function useList(cid, name) { return { data: undefined, isLoading: false }; }
export function useDoc(name, id) { return { data: undefined, isLoading: false }; }
export const usePack = () => ({ data: null, isFetched: true });
export function useLive() {}
export function useCamp(cid) { return { camp: null, me: null, gm: true, isError: false, can: () => true }; }
export function useMutate(name, cid) {
  return { create: { mutateAsync: async (b) => api.post(`/campaigns/${cid}/${name}`, b) }, update: { mutateAsync: async (b) => api.put(`/${name}/${b.id}`, b) }, remove: { mutateAsync: async (id) => api.del(`/${name}/${id}`) } };
}
