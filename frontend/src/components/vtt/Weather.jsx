import { useEffect, useRef } from "react";
import { playEffect } from "@/lib/ambience";

const rnd = (a, b) => a + Math.random() * (b - a);

export function Weather({ kind, level = 2 }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current, c = cv.getContext("2d");
    let raf, W = 0, H = 0, flash = 0, nextFlash = performance.now() + rnd(2500, 6000), last = performance.now();
    const fit = () => { W = cv.width = cv.clientWidth; H = cv.height = cv.clientHeight; };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(cv);
    const wet = kind === "rain" || kind === "storm", heavy = kind === "storm" ? level + 1 : level;
    const count = { rain: 110 * heavy, storm: 110 * heavy, snow: 70 * level, embers: 35 * level, sand: 160 * level, fog: 5 + level * 3 }[kind] || 0;
    const wind = kind === "storm" ? 0.35 : kind === "sand" ? 1 : 0.14;
    const make = (init) => {
      if (wet) return { x: rnd(-0.2, 1.1) * W, y: init ? rnd(0, H) : -20, z: rnd(0.4, 1), end: rnd(0.15, 1) * H };
      if (kind === "snow") return { x: rnd(0, W), y: init ? rnd(0, H) : -5, z: rnd(0.3, 1), ph: rnd(0, 6) };
      if (kind === "embers") return { x: rnd(0, W), y: init ? rnd(0, H) : H + 5, z: rnd(0.4, 1), ph: rnd(0, 6) };
      if (kind === "sand") return { x: init ? rnd(0, W) : -10, y: rnd(0, H), z: rnd(0.3, 1) };
      return { x: rnd(-0.2, 1) * W, y: rnd(0, H), r: rnd(0.25, 0.5) * Math.max(W, H), v: rnd(4, 14), a: rnd(0.05, 0.11) * level };
    };
    const ps = Array.from({ length: count }, () => make(true)), splashes = [];
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      c.clearRect(0, 0, W, H);
      if (wet) { c.fillStyle = `rgba(8,16,34,${0.07 * heavy})`; c.fillRect(0, 0, W, H); }
      if (kind === "sand") { c.fillStyle = `rgba(190,140,70,${0.06 * level})`; c.fillRect(0, 0, W, H); }
      if (kind === "snow") { c.fillStyle = `rgba(200,220,255,${0.025 * level})`; c.fillRect(0, 0, W, H); }
      ps.forEach((p, i) => {
        if (wet) {
          const v = (700 + 500 * p.z) * (kind === "storm" ? 1.3 : 1), len = 12 + 16 * p.z;
          p.y += v * dt; p.x -= v * wind * dt;
          c.strokeStyle = `rgba(175,205,255,${0.18 + 0.3 * p.z})`; c.lineWidth = 0.6 + p.z;
          c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + len * wind, p.y - len); c.stroke();
          if (p.y > p.end) { if (splashes.length < 90) splashes.push({ x: p.x, y: p.end, t: 0 }); ps[i] = make(false); }
        } else if (kind === "snow") {
          p.y += (25 + 45 * p.z) * dt; p.ph += dt; p.x += Math.sin(p.ph) * 18 * dt + 8 * dt;
          c.fillStyle = `rgba(255,255,255,${0.35 + 0.55 * p.z})`; c.beginPath(); c.arc(p.x, p.y, 1 + 2.2 * p.z, 0, 6.3); c.fill();
          if (p.y > H + 5 || p.x > W + 5) ps[i] = make(false);
        } else if (kind === "embers") {
          p.y -= (30 + 50 * p.z) * dt; p.ph += dt * 2; p.x += Math.sin(p.ph) * 22 * dt;
          const a = 0.4 + 0.5 * Math.abs(Math.sin(p.ph * 2.3));
          c.fillStyle = `rgba(${240 + 15 * p.z},${120 + 80 * p.z},40,${a})`; c.shadowColor = "#f97316"; c.shadowBlur = 8;
          c.beginPath(); c.arc(p.x, p.y, 1 + 1.8 * p.z, 0, 6.3); c.fill(); c.shadowBlur = 0;
          if (p.y < -5) ps[i] = make(false);
        } else if (kind === "sand") {
          p.x += (350 + 450 * p.z) * dt; p.y += 30 * dt;
          c.strokeStyle = `rgba(225,185,120,${0.15 + 0.3 * p.z})`; c.lineWidth = 1; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - 14 * p.z, p.y - 1); c.stroke();
          if (p.x > W + 20) ps[i] = make(false);
        } else {
          p.x += p.v * dt; if (p.x - p.r > W) p.x = -p.r;
          const gr = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
          gr.addColorStop(0, `rgba(205,215,225,${p.a})`); gr.addColorStop(1, "rgba(205,215,225,0)");
          c.fillStyle = gr; c.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
        }
      });
      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i]; s.t += dt * 3.5;
        if (s.t >= 1) { splashes.splice(i, 1); continue; }
        c.strokeStyle = `rgba(190,215,255,${0.45 * (1 - s.t)})`; c.lineWidth = 1; c.beginPath(); c.ellipse(s.x, s.y, 2 + 9 * s.t, 1 + 3.5 * s.t, 0, 0, 6.3); c.stroke();
      }
      if (kind === "storm") {
        if (now > nextFlash) { flash = 1; nextFlash = now + rnd(5000, 14000) / level; setTimeout(() => playEffect("thunder"), rnd(300, 1400)); }
        if (flash > 0.01) { c.fillStyle = `rgba(225,235,255,${0.5 * flash * (Math.random() > 0.3 ? 1 : 0.3)})`; c.fillRect(0, 0, W, H); flash *= 0.9; }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [kind, level]);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" data-testid={`vtt-weather-${kind}`} data-level={level} />;
}
