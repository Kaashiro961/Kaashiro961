import { createClient } from "@supabase/supabase-js";

const url = process.env.VITE_SUPABASE_URL;
const anon = process.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anon) {
  // Visible but non-fatal: the app still renders and shows a setup hint on auth pages.
  console.warn("Supabase URL/anon key missing: sign-in will not work until they are set.");
}

export const supabase = createClient(url || "http://localhost", anon || "missing", {
  auth: { persistSession: true, autoRefreshToken: true },
});
