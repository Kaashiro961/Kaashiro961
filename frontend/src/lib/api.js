import axios from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const BASE = process.env.REACT_APP_BACKEND_URL;
const http = axios.create({ baseURL: `${BASE}/api` });

http.interceptors.request.use(async (cfg) => {
  const token = await window.Clerk?.session?.getToken();
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

export const api = {
  get: (p) => http.get(p).then((r) => r.data),
  post: (p, b) => http.post(p, b).then((r) => r.data),
  put: (p, b) => http.put(p, b).then((r) => r.data),
  del: (p) => http.delete(p).then((r) => r.data),
  upload: (file) => { const fd = new FormData(); fd.append("file", file); return http.post("/files", fd).then((r) => r.data); },
};
export const fileUrl = (u) => (u && u.startsWith("/api") ? BASE + u : u || "");
export const uid = () => Math.random().toString(36).slice(2, 10);

export function useList(cid, name) {
  return useQuery({ queryKey: [name, "list", cid], queryFn: () => api.get(`/campaigns/${cid}/${name}`), enabled: !!cid });
}
export function useDoc(name, id) {
  return useQuery({ queryKey: [name, "doc", id], queryFn: () => api.get(`/${name}/${id}`), enabled: !!id, retry: false });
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
  return {
    create: useMutation({ mutationFn: (b) => api.post(`/campaigns/${cid}/${name}`, b), onSuccess }),
    update: useMutation({ mutationFn: (b) => api.put(`/${name}/${b.id}`, b), onSuccess }),
    remove: useMutation({ mutationFn: (id) => api.del(`/${name}/${id}`), onSuccess }),
  };
}
