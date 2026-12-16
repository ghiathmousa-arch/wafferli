# Wafferli (وفرلي)

Local offers and ordering platform for Damascus. pnpm + Turborepo monorepo.

- `apps/web`: Next.js (landing, store dashboard, admin, API)
- `packages/db`: Prisma schema and client
- `packages/shared`: Zod schemas, types, constants
- `packages/core`: pure business logic

## Getting started

Requires Node 24 and pnpm (`corepack enable`).

```bash
pnpm install
pnpm --filter web dev   # http://localhost:3000
```

Other root scripts: `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm format`.

Rules for contributors and agents: `AGENTS.md`. Plans: `docs/`.
