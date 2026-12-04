# Grimvault — PRD

## Problem statement
Persistent D&D 2024 web app, rebuilt from scratch (Dec 2026): campaign-first structure, step-by-step character creator, World Anvil-style worldbuilding, Rollcamp-style single-screen VTT, rules compendium with global search, homebrew creators. No sample data, no authentication (single-user workspace), IT/EN switch, Rollcamp-inspired dark slate + amber UI.

## Architecture
- Backend: FastAPI (`/app/backend/server.py`), MongoDB via motor, generic campaign-scoped CRUD factory (`entities, characters, sessions, maps, events, homebrew`), soft delete (`is_deleted`), Emergent object storage for image/audio uploads (`/api/files`).
- Frontend: React (CRA, JS), Tailwind, shadcn, TanStack Query. Rules data in `src/data/rules.js` and `src/data/catalog.js`; derived stats in `src/lib/charcalc.js`; unified compendium index in `src/lib/compendium.js`.
- Routes: `/` campaigns; `/c/:cid/{characters, tabletop, world, maps, timeline, graph, compendium, homebrew}`.

## Implemented (2026-12-04)
- Campaigns: create / edit / delete, overview with counts.
- Character creator: 6 steps (basics + species grouped Common/Eberron/Lorwyn/Ravenloft/Warcraft/Exotic/Legacy 2014, class, abilities with standard array / point buy / manual, background + starting equipment A/B, spells & feats with limits, review + portrait), live preview; sheet with rolls, HP, inventory from compendium + homebrew, AC from equipped armor.
- World: codex with 14 entry types, rich editor with images, relationships + backlinks, maps with pins, timeline, relationship graph.
- VTT: SVG canvas with grid, tokens (characters, monsters, homebrew, custom), HP/conditions/hidden, measure, freehand draw/erase, spell areas, fog of war, weather, pings (middle click / double click), image props, handouts, initiative, dice (adv/dis), chat, audio (uploads, YouTube, synth SFX), DM/player view, autosave.
- Compendium: 9 sections (98 spells, 97 equipment, 35 magic items, 35 monsters, 63 feats, 15 conditions, 60 species, 12 classes, 16 backgrounds) + homebrew; global search palette (Ctrl+K).
- Homebrew: monster / magic item / equipment, step-by-step or quick form.

## Known limits
- Rule descriptions are Italian only (names bilingual; class feature names English).
- Non-Common species carry short summaries only; Exotic group lists only the entries visible on the reference page.
- Ability score increases from levels are not auto-applied (use Manual scores).
- Testing covered backend fully and core UI flows; VTT fog/draw/audio upload, map pins and timeline editing were smoke-tested only in part.

## Backlog
- P1: guided level-up, spell slot tracking, subclass feature text.
- P1: more compendium content (full spell and monster lists), English descriptions.
- P2: campaign cover image, graph drag layout, token auras, session notes export.
- Low: disable campaign save button when name is empty; rename `token-monster-search` test id.
