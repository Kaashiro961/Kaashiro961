# Project memory

## Product intent & audience

- TTRPG campaign manager (migrated from an Emergent AI export): users create campaigns with characters, world entries (entities), maps, timeline events, sessions, personal homebrew, manuals, and a solo-play mode with an AI game master. Includes identikit character portraits, PDF auto-import of manuals, and file uploads.
- Audience: tabletop players/game masters managing campaigns and solo sessions.

## Brand personality & voice

- (Not yet inferred; no explicit brand guidance given.)

## Visual design & UX direction

- Frontend originally Create React App, now migrated to Vite. Existing screens retained as-is; no redesign performed yet.
- Two dedicated auth screens (sign-in, sign-up) with email/password; auth state exposed via a Supabase-backed context in the app shell.

## Decisions, constraints & rationale

- Emergent platform dependencies fully removed (Clerk auth, Emergent overlay/storage/LLM packages); old FastAPI + MongoDB backend replaced entirely with Bolt Database (Supabase). Old Python server/tests are obsolete and candidates for deletion.
- Supabase schema: profiles, campaigns, members, characters, world entries, maps, timeline events, sessions, homebrew, manuals, solo sessions; row-level security with membership helper, owner/member access rules.
- Frontend data layer is a Supabase-backed API mirroring old endpoint shapes; env reads `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`. No secrets in repo.
- AI backend: two deployed Supabase Edge Functions, both using OpenAI directly (Gemini not needed):
  - **Solo AI master**: receives character, goal, skill modifiers, World Codex, last 12 exchanges (gpt-4o-mini). Outputs `[ROLL: Skill | DC n]` lines for uncertain outcomes; the app converts these to roll buttons and feeds dice results back. Exchanges persisted to the solo session.
  - **Portrait generator** (identikit): forensic pencil-sketch style via OpenAI images; supports image-edit mode so a user-drawn sketch's proportions are preserved.
- Functions are called from the frontend (Solo.jsx solo turn streaming; Notebook.jsx identikit) with the Supabase session token; shared headers inlined into each function rather than a shared folder (deployer treats folders as functions). A leftover Clerk file in the chat screen was replaced with real Supabase auth; a dead auth folder deleted.
- Requires `OPENAI_API_KEY` in the project secrets; until set, AI features return a "not configured" message. Production build passes.
- Project layout: app lives in a `frontend/` subfolder; a root-level `package.json` wrapper was added whose start/build commands pass through to the frontend so Bolt's dev server (which runs from the project root) can find and launch it. Frontend dev script is `start` (not `dev`), which the wrapper accounts for. Last leftover Emergent config removed from the frontend build setup; dev server compiles cleanly on port 3000.

## Open questions & assumptions

- "AI generator (Pro)" panel (suspect cards, scene handouts) and solo summary tool still call the discontinued old service and error out; need their own functions if restored.
- File uploads and PDF manual import still unwired; a public Supabase Storage bucket exists awaiting connection.
- Stripe payments endpoints disconnected; awaiting user decision on restoring them.
- Awaiting confirmation before deleting the obsolete Python backend/tests.