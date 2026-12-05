import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Video, VideoOff } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useL } from "@/lib/i18n";

const ICE = { iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }] };

// Browser-to-browser call: every participant connects directly to every other one.
export function useCall(sid) {
  const { L } = useL();
  const [on, setOn] = useState(false);
  const [peers, setPeers] = useState({});
  const [local, setLocal] = useState(null);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const st = useRef({ pcs: {}, out: [], stream: null, timer: null, me: "" });

  const drop = useCallback((uid) => { const pc = st.current.pcs[uid]; if (pc) { pc.close(); delete st.current.pcs[uid]; } setPeers((p) => { const n = { ...p }; delete n[uid]; return n; }); }, []);
  const connect = useCallback((uid, name) => {
    const s = st.current;
    if (s.pcs[uid]) return s.pcs[uid];
    const pc = new RTCPeerConnection(ICE);
    s.pcs[uid] = pc;
    s.stream?.getTracks().forEach((t) => pc.addTrack(t, s.stream));
    if (!s.stream?.getVideoTracks().length) pc.addTransceiver("video", { direction: "recvonly" });
    if (!s.stream?.getAudioTracks().length) pc.addTransceiver("audio", { direction: "recvonly" });
    pc.onicecandidate = (e) => e.candidate && s.out.push({ to: uid, data: { ice: e.candidate.toJSON() } });
    pc.ontrack = (e) => setPeers((p) => ({ ...p, [uid]: { name, stream: e.streams[0], state: pc.connectionState } }));
    pc.onconnectionstatechange = () => { if (["failed", "closed"].includes(pc.connectionState)) drop(uid); else setPeers((p) => (p[uid] ? { ...p, [uid]: { ...p[uid], state: pc.connectionState } } : p)); };
    setPeers((p) => ({ ...p, [uid]: p[uid] || { name, stream: null, state: "new" } }));
    return pc;
  }, [drop]);

  const tick = useCallback(async () => {
    const s = st.current, send = s.out.splice(0, 60);
    const res = await api.post(`/sessions/${sid}/rtc`, { send }).catch(() => null);
    if (!res) { s.out.unshift(...send); return; }
    s.me = res.me;
    const live = new Set(res.peers.map((p) => p.uid));
    Object.keys(s.pcs).forEach((uid) => { if (!live.has(uid)) drop(uid); });
    for (const p of res.peers) {
      if (s.pcs[p.uid] || s.me > p.uid) continue;
      const pc = connect(p.uid, p.name);
      await pc.setLocalDescription(await pc.createOffer());
      s.out.push({ to: p.uid, data: { sdp: pc.localDescription.toJSON() } });
    }
    for (const sig of res.signals) {
      const name = res.peers.find((p) => p.uid === sig.from)?.name || "";
      try {
        if (sig.data.sdp?.type === "offer") {
          if (s.pcs[sig.from]) drop(sig.from);
          const pc = connect(sig.from, name);
          await pc.setRemoteDescription(sig.data.sdp);
          await pc.setLocalDescription(await pc.createAnswer());
          s.out.push({ to: sig.from, data: { sdp: pc.localDescription.toJSON() } });
        } else if (sig.data.sdp?.type === "answer") await s.pcs[sig.from]?.setRemoteDescription(sig.data.sdp);
        else if (sig.data.ice) await s.pcs[sig.from]?.addIceCandidate(sig.data.ice);
      } catch (e) { console.warn("call signal", e); }
    }
  }, [sid, connect, drop]);

  const leave = useCallback(() => {
    const s = st.current;
    clearInterval(s.timer); s.timer = null;
    Object.keys(s.pcs).forEach(drop);
    s.stream?.getTracks().forEach((t) => t.stop());
    s.stream = null; s.out = [];
    setLocal(null); setOn(false); setPeers({});
    api.post(`/sessions/${sid}/rtc`, { leave: true }).catch(() => {});
  }, [sid, drop]);

  const join = useCallback(async () => {
    const s = st.current;
    if (!navigator.mediaDevices?.getUserMedia) return toast.error(L("This browser cannot use camera and microphone here", "Questo browser non può usare webcam e microfono qui"));
    let stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: { width: 320, height: 240, frameRate: 15 } }).catch(() => null);
    let video = !!stream;
    if (!stream) stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
    if (!stream) toast.warning(L("No camera or microphone allowed: you will only see and hear the others", "Webcam e microfono non consentiti: vedrai e sentirai solo gli altri"));
    else if (!video) toast.info(L("Microphone only", "Solo microfono"));
    s.stream = stream; setLocal(stream); setCam(video); setMic(!!stream); setOn(true);
    tick(); s.timer = setInterval(tick, 1500);
    return undefined;
  }, [tick, L]);

  const toggle = (kind) => {
    const tracks = kind === "mic" ? st.current.stream?.getAudioTracks() : st.current.stream?.getVideoTracks();
    if (!tracks?.length) return;
    const next = !tracks[0].enabled;
    tracks.forEach((t) => { t.enabled = next; });
    (kind === "mic" ? setMic : setCam)(next);
  };
  useEffect(() => () => { if (st.current.timer) leave(); }, [leave]);
  return { on, join, leave, peers, local, mic, cam, toggle };
}

function Tile({ stream, name, muted, state, testid }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream || null; }, [stream]);
  const hasVideo = !!stream?.getVideoTracks().some((t) => t.enabled);
  return (
    <div className="relative h-24 w-32 overflow-hidden rounded-lg border bg-slate-900 shadow-lg" data-testid={testid}>
      <video ref={ref} autoPlay playsInline muted={muted} className={`h-full w-full object-cover ${hasVideo ? "" : "opacity-0"}`} />
      {!hasVideo && <div className="absolute inset-0 flex items-center justify-center font-display text-2xl text-amber-300">{(name || "?").slice(0, 2).toUpperCase()}</div>}
      <div className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1.5 py-0.5 text-[11px] text-slate-100">{name}{state && state !== "connected" ? " …" : ""}</div>
    </div>
  );
}

export function CallStrip({ call, me }) {
  const { L } = useL();
  if (!call.on) return null;
  const btn = "rounded-full border bg-card/90 p-2 transition-colors hover:border-amber-500/60";
  return (
    <div className="absolute right-3 top-3 z-10 flex max-w-[60%] flex-wrap items-start justify-end gap-2" data-testid="call-strip">
      <Tile stream={call.local} name={me || L("You", "Tu")} muted testid="call-tile-me" />
      {Object.entries(call.peers).map(([uid, p]) => <Tile key={uid} stream={p.stream} name={p.name} state={p.state} testid={`call-tile-${uid}`} />)}
      <div className="flex flex-col gap-1.5">
        <button className={btn} onClick={() => call.toggle("mic")} title={L("Microphone", "Microfono")} data-testid="call-mic">{call.mic ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4 text-red-400" />}</button>
        <button className={btn} onClick={() => call.toggle("cam")} title={L("Camera", "Webcam")} data-testid="call-cam">{call.cam ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4 text-red-400" />}</button>
        <button className={`${btn} text-red-400`} onClick={call.leave} title={L("Leave call", "Esci dalla chiamata")} data-testid="call-leave"><PhoneOff className="h-4 w-4" /></button>
      </div>
    </div>
  );
}
