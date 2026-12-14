const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const STYLE =
  "Police identikit composite sketch of one human face, front view, head and shoulders only, hand-drawn graphite pencil on off-white paper, forensic artist style, neutral expression, plain empty background, monochrome, no text, no letters, no frame.";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const auth = req.headers.get("Authorization") || "";
    if (!auth.startsWith("Bearer ")) return new Response(JSON.stringify({ error: "not signed in" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const { description, sketch } = await req.json();
    if ((!description || !String(description).trim()) && !sketch) {
      return new Response(JSON.stringify({ error: "describe the face first" }), { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const key = Deno.env.get("OPENAI_API_KEY");
    if (!key) return new Response(JSON.stringify({ error: "OPENAI_API_KEY not configured" }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    let r: Response;
    if (sketch) {
      // The player drew a rough sketch: send it through the image-edit endpoint so the
      // generated identikit keeps the drawn proportions instead of starting from scratch.
      const blob = await (await fetch(sketch)).blob();
      const form = new FormData();
      form.append("model", "gpt-image-1");
      form.append("prompt", `${STYLE} The face: ${String(description || "as drawn").slice(0, 1200)}. Keep the layout and proportions of the provided sketch.`);
      form.append("image", blob, "sketch.png");
      r = await fetch("https://api.openai.com/v1/images/edits", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}` },
        body: form,
      });
    } else {
      r = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: "gpt-image-1", prompt: `${STYLE} The face: ${String(description).slice(0, 1200)}.`, size: "1024x1280", quality: "medium" }),
      });
    }
    if (!r.ok) {
      const detail = await r.text();
      return new Response(JSON.stringify({ error: "openai_error", detail: detail.slice(0, 300) }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const data = await r.json();
    const b64 = data.data?.[0]?.b64_json;
    const url = data.data?.[0]?.url;
    if (!b64 && !url) return new Response(JSON.stringify({ error: "no image returned" }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    return new Response(JSON.stringify({ url: b64 ? `data:image/png;base64,${b64}` : url }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message?.slice(0, 300) || "failed" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
