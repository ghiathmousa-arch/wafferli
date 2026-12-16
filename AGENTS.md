<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Wafferli (وفرلي) — rules for coding agents

Local offers + ordering platform for Damascus. Monorepo: `apps/web` (Next.js: landing `/`, store dashboard `/store`, admin `/admin`, API `/api/v1`), `apps/mobile` (Expo, Android APK only), `packages/db` (Prisma), `packages/shared` (Zod + types + constants), `packages/core` (pure business logic).

## Read before you write anything
1. `docs/TECH-PLAN.md` — the source of truth for every technical decision (schema, API shape, auth, security, jobs, notifications). Do not invent alternatives; if something is missing or wrong, write it in `docs/REQUESTS.md` and ask Ghiath.
2. `docs/EXECUTION-PLAN.md` — what to build, in which order, who owns which files, and how each section is tested.
3. Current official docs for Next.js 16, Prisma 7, Expo SDK, NativeWind. Do not rely on memory for these.

## Working loop (every section)
- One branch per section: `feat/<section>-<slug>`.
- Done = local gate + server gate both pass, and the section's "done when" condition is met:
  - Local: `pnpm lint`, `pnpm typecheck`, `pnpm test` green + the manual check listed in the plan.
  - Server: Vercel Preview + Neon `preview` branch, same manual check, CI green. Mobile tested on a real Android phone.
- Never start the next section while the current one is not ✅.
- At the end of every session: update the section status in `docs/EXECUTION-PLAN.md` and add one line to `docs/LOG.md` (date, agent, what was done, what is left).

## Ownership (two agents run in parallel, each in its own git worktree)
- **Agent A (server & logic):** `packages/db`, `packages/core`, `packages/shared`, `apps/web/app/api/**`, `apps/web/server/**`. Only Agent A writes migrations and changes API contracts.
- **Agent B (clients & infra):** `apps/mobile/**`, web UI routes and `apps/web/components/**`, `.github/**`, `scripts/**`.
- Never edit files owned by the other agent. Need a change there → add an entry to `docs/REQUESTS.md`.
- Dependencies: add only inside your own workspace (`pnpm --filter <name> add`). Root `package.json` / shared upgrades go in a separate small branch merged first (one lockfile).
- No UI screen is built before its design exists in Ghiath's design canvas.

## Hard rules
- TypeScript strict. No `any` without a comment explaining why.
- All business rules live in `packages/core` as pure functions with Vitest tests. The server is always the authority; the app may reuse core only to preview totals.
- Money = integers in new Syrian lira. Orders store snapshots. Counters are derived, not stored.
- Every endpoint: validate input with Zod from `packages/shared`, check role AND ownership, return the unified response shape.
- Secrets only in `.env.local` / Vercel env. Never commit keys. Keep `.env.example` updated with names only.
- Never run `prisma db push` against `preview` or `main`. Use `migrate dev` locally and `migrate deploy` in deploys. Destructive migrations are done in two releases.
- UI text is Arabic only, RTL. Code, identifiers, commits and comments in English.
- Do not commit, merge to `main`, delete branches, or change git remotes unless Ghiath asks.
