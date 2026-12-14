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

- Emergent platform dependencies fully removed: Clerk auth wrapper, Emergent overlay/visual-edit packages, Emergent object storage (`integrations.emergentagent.com`), and the `emergentintegrations` LLM library; Clerk/Emergent deps removed from package.json.
- Original backend was FastAPI + MongoDB, which Bolt's preview can't run; replaced entirely with Bolt Database (Supabase). Old Python server/tests are obsolete and candidates for deletion.
- Supabase schema: tables for profiles (replacing Clerk users), campaigns, members, characters, world entries, maps, timeline events, sessions, homebrew, manuals, solo sessions. Row-level security with a membership helper function; owner/member access rules per table; owner-scoped so users only see their own campaigns.
- Frontend data layer: axios backend client replaced with a Supabase-backed API mirroring the old endpoint shapes.
- Frontend env reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (already exposed in the environment).
- Auth credentials use Supabase email/password; no secrets are stored in the repo.
- Production build passes after fixes (e.g., removed leftover `AuthPage` wrapper clashing with the imported page).

## Open questions & assumptions

- AI features (solo AI game master, identikit portraits, PDF auto-import) are not yet wired; they need a Supabase Edge Function calling OpenAI or Gemini. Required env vars for the user to add: `OPENAI_API_KEY` and/or `GEMINI_API_KEY`, plus an image-generation key of their choice (the old Emergent image endpoint is gone).
- File uploads and PDF reading currently return "not available"; need wiring to Supabase Storage (a public bucket was created).
- Stripe payments endpoints are disconnected; awaiting user decision on restoring them.
- Awaiting confirmation before deleting the obsolete Python backend/tests.