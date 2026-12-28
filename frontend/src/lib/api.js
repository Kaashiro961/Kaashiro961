import { useEffect } from "react";
import axios from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const BASE = process.env.REACT_APP_BACKEND_URL;
const http = axios.create({ baseURL: `${BASE}/api` });

http.interceptors.request.use(async (cfg) => {
  const token = await window.Clerk?.session?.getToken().catch(() => null);
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

const PLAN_MSG = {
  plan_campaigns: "Hai raggiunto il numero di campagne del tuo piano (Free e Giocatore 1, Avventuriero 3). Passa a un piano superiore per crearne altre.",
  plan_characters: "Il piano Free include 3 schede personaggio. Con Giocatore, Avventuriero o Master sono illimitate.",
  plan_ai: "Hai usato le 2 generazioni IA di prova. Con Giocatore o Avventuriero ne hai 10 al mese, con Master 40.",
  plan_manuals: "Hai raggiunto il limite di manuali PDF o di spazio del tuo piano. Passa a un piano superiore.",
  plan_pdf: "L'esportazione della scheda in PDF è dei piani Giocatore, Avventuriero e Master.",
  plan_players: "Questa campagna ha raggiunto il numero di giocatori del piano del master (Free e Giocatore 4, Avventuriero 5).",
  plan_call: "Webcam e microfono sono del piano Master del master.",
  plan_investigator: "Le campagne investigative si creano con Avventuriero, Master o il Pacchetto a Vita. Il Manuale da leggere è incluso anche nel piano Giocatore.",
  plan_share: "La condivisione dei manuali con i giocatori è del piano Master.",
  plan_board: "La lavagna degli indizi si sblocca con un abbonamento Avventuriero o Master del master, o con il Pacchetto Investigatore a Vita.",
  plan_export: "L'esportazione della campagna è del piano Master.",
  plan_solo: "Hai finito i turni con il master IA: Free 5 di prova, Giocatore e Avventuriero 40 al mese, Master 150 al mese.",
  plan_solo_tools: "Riassunto nel diario e indizi in bacheca dal gioco in solitaria sono del piano Master.",
  plan_identikit: "Le generazioni IA sono finite per il tuo piano.",
  plan_ai_char: "Personaggio e ritratto creati dall'IA e test della build sono dei piani Giocatore, Avventuriero e Master.",
};
http.interceptors.response.use((r) => r, async (err) => {
  const code = err.response?.status === 402 ? err.response.data?.detail : "";
  if (PLAN_MSG[code]) {
    const { toast } = await import("sonner");
    toast.error(PLAN_MSG[code], { id: code, duration: 8000, action: { label: "Vedi i piani", onClick: () => window.location.assign("/plan") } });
  }
  return Promise.reject(err);
});

export const TIER_NAME = { free: ["Free", "Gratuito"], player: ["Player", "Giocatore"], adv: ["Adventurer", "Avventuriero"], pro: ["Master", "Master"] };
export const planName = (me, L) => (!me ? "…" : me.pro_forever ? L("Master (owner, free forever)", "Master (proprietario, gratis per sempre)") : `${L(...TIER_NAME[me.tier] || TIER_NAME.free)}${me.trial ? ` · ${L("free trial", "prova gratuita")}` : ""}`);

export const api = {
  get: (p) => http.get(p).then((r) => r.data),
  postBlob: (p, body) => http.post(p, body, { responseType: "blob" }).then((r) => r.data),
  blob: (p) => http.get(p, { responseType: "blob" }).then((r) => r.data),
  post: (p, b) => http.post(p, b).then((r) => r.data),
  put: (p, b) => http.put(p, b).then((r) => r.data),
  del: (p) => http.delete(p).then((r) => r.data),
  // Files over 20 MB go up in 5 MB pieces (limit 100 MB, PDF or image).
  uploadBig: async (file, onProgress) => {
    const CH = 5 * 1024 * 1024, total = Math.ceil(file.size / CH), upload_id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
    let out = null;
    for (let i = 0; i < total; i++) {
      const fd = new FormData();
      Object.entries({ upload_id, index: i, total, size: file.size, name: file.name.slice(0, 200), ctype: file.type }).forEach(([k, v]) => fd.append(k, v));
      fd.append("file", file.slice(i * CH, (i + 1) * CH), "part");
      out = (await http.post("/files/chunk", fd, { timeout: 120000 })).data;
      onProgress?.(Math.round(((i + 1) / total) * 100));
    }
    return out;
  },
  upload: (file) => { const fd = new FormData(); fd.append("file", file); return http.post("/files", fd).then((r) => r.data); },
};
export const fileUrl = (u) => (u && u.startsWith("/api") ? BASE + u : u || "");
export const uid = () => Math.random().toString(36).slice(2, 10);

export function useList(cid, name) {
  return useQuery({ queryKey: [name, "list", cid], queryFn: () => api.get(`/campaigns/${cid}/${name}`), enabled: !!cid });
}
export function useDoc(name, id) {
  return useQuery({ queryKey: [name, "doc", id], queryFn: () => api.get(`/${name}/${id}`), enabled: !!id, retry: (n, e) => n < 2 && ![403, 404].includes(e?.response?.status) });
}
// Private content pack: only the owner account and the owner's campaigns receive it (null for everyone else).
export const usePack = (cid) => useQuery({ queryKey: ["pack", cid || ""], staleTime: Infinity, retry: false, queryFn: () => api.get(`/private/pack${cid ? `?campaign_id=${cid}` : ""}`).catch(() => null) });
// Live campaign: a tiny change counter is polled; only the lists that really changed are reloaded.
export function useLive(cid) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!cid) return undefined;
    let last = null, busy = false;
    const tick = async () => {
      if (busy || document.hidden) return;
      busy = true;
      const now = await api.get(`/campaigns/${cid}/rev`).catch(() => null);
      busy = false;
      if (!now) return;
      if (last) Object.keys(now).forEach((k) => { if (now[k] !== last[k]) qc.invalidateQueries({ queryKey: [k] }); });
      last = now;
    };
    tick();
    const iv = setInterval(tick, 3000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", tick); };
  }, [cid, qc]);
}
export function useCamp(cid) {
  const { data: camp, isError } = useDoc("campaigns", cid);
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: () => api.get("/me") });
  const gm = camp?.role === "master";
  return { camp, me, gm, isError, can: (section) => gm || !!camp?.player_sections?.includes(section) };
}
export function useMutate(name, cid) {
  const qc = useQueryClient();
  const onSuccess = () => qc.invalidateQueries({ queryKey: [name] });
  // Edits show at once; the server answer then confirms (or the refetch undoes) them.
  const onMutate = (b) => { const put = (x) => (x && x.id === b.id ? { ...x, ...b } : x); qc.setQueryData([name, "doc", b.id], put); qc.setQueryData([name, "list", cid], (l) => (Array.isArray(l) ? l.map(put) : l)); };
  return {
    create: useMutation({ mutationFn: (b) => api.post(`/campaigns/${cid}/${name}`, b), onSuccess }),
    update: useMutation({ mutationFn: (b) => api.put(`/${name}/${b.id}`, b), onMutate, onSuccess, onError: onSuccess }),
    remove: useMutation({ mutationFn: (id) => api.del(`/${name}/${id}`), onSuccess }),
  };
}
