# سجل الشغل

سطر بنهاية كل جلسة: التاريخ · الوكيل · شو انعمل · شو باقي.

- 2026-12-16 · Claude · حطّينا TECH-PLAN وEXECUTION-PLAN وقواعد الوكلاء بـ AGENTS.md · باقي: المرحلة 0 كلها
- 2026-12-16 · Claude · **ROOT READY** · 0.2 + 0.3 للجذر و`apps/web` و`packages/*`: monorepo بـ pnpm 12.29 + Turborepo، والمكتبات كلها، وshadcn مع RTL، وPrisma 7.10.1 بـ schema فاضي بلا migrate. نجحوا محلياً: `pnpm install` و`turbo build` و`typecheck` و`lint`، و`localhost:3000` رجّع 200. `pnpm test` بيمرق بس ما في اختبارات لسا · باقي: `apps/mobile`، والحسابات (0.1)، والتجارب (0.4)
  - `nodeLinker: hoisted` بـ `pnpm-workspace.yaml` مو بـ `.npmrc`: pnpm 12 ما عاد يقرا هالإعداد من `.npmrc`، وتوثيق Expo بيحطّه بنفس المكان.
  - نسخ مثبّتة عن قصد: TypeScript 6.0 (typescript-eslint ما بيدعم 7)، ESLint 9 (إضافات eslint-config-next ما بتدعم 10)، Prisma 7.10.1 (`latest` صار 8 RC)، React 19.3.0 (النسخة بمثال توثيق Expo، حتى ما يصير في نسختين).
  - `minimumReleaseAgeExclude` بـ `pnpm-workspace.yaml` ضافه pnpm لأن Next 16.5.2 كان عمره أقل من يوم. بينمسح بعد 2026-12-16 19:00 UTC.
  - `typescript-eslint` و`@types/node` مضافين للجذر فوق قائمة 0.3 (لازمين لفحص `packages/*`). و`apps/web/AGENTS.md` بيولّده `next dev` لحاله.
