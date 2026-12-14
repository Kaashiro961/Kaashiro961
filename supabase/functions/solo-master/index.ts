const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const SOLO_PROMPT = `You are the Game Master of a solo tabletop RPG session compatible with 5th Edition.
Tone: engaging and mysterious, fitting the campaign setting.
Rules you always follow:
- Answer in the language the player uses.
- At most 2-3 short paragraphs, with sensory details (lights, smells, sounds).
- Portray NPCs and places faithfully; never reveal secrets openly.
- Never decide the player character's actions, thoughts or words.
- When the outcome of an action is uncertain, DO NOT narrate it: end the message with exactly one line in the format [ROLL: Skill Name | DC N], with N between 5 and 25, then stop.
- Otherwise always end with a question or a clear invitation to the next action.
- Plain text only: no markdown, no lists.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const auth = req.headers.get("Authorization") || "";
    if (!auth.startsWith("Bearer ")) return new Response(JSON.stringify({ error: "not signed in" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const { name, role, goal, mods, scene, codex, history } = await req.json();
    const key = Deno.env.get("OPENAI_API_KEY");
    if (!key) return new Response(JSON.stringify({ error: "OPENAI_API_KEY not configured" }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const skills = Object.entries(mods || {}).map(([k, v]) => `${k} ${v > 0 ? "+" : ""}${v}`).join(", ");
    const system = `${SOLO_PROMPT}\n\nPLAYER CHARACTER: ${name}${role ? `, ${role}` : ""}.${goal ? ` Goal: ${goal}.` : ""}${skills ? `\nCharacter skills: ${skills}` : ""}${scene ? `\nOpening scene requested by the player: ${scene}` : ""}\n\nWORLD CODEX:\n${codex || "(none)"}`;

    const msgs = [{ role: "system", content: system }, ...((history || []).slice(-12).map((m) => ({ role: m.role, content: m.content })))];

    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: "gpt-4o-mini", messages: msgs, max_tokens: 700, temperature: 0.8 }),
    });
    if (!r.ok) {
      const detail = await r.text();
      return new Response(JSON.stringify({ error: "openai_error", detail: detail.slice(0, 300) }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const data = await r.json();
    const text = (data.choices?.[0]?.message?.content || "").trim();
    if (!text) return new Response(JSON.stringify({ error: "empty reply" }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    return new Response(JSON.stringify({ text }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message?.slice(0, 300) || "failed" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
